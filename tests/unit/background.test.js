// The background worker is the only context that holds the API key and the
// only one that can spend tokens on a provider. Everything it exposes
// travels over chrome.runtime.onMessage, so the sender checks in
// extension/background/service-worker.js are the extension's whole access
// control: what a content script may ask for, and what never crosses back
// into a page. Until now that surface was exercised only by the
// headless-Chromium smoke test (tests/integration/smoke.mjs), which cannot
// run without a browser binary. These tests import the worker against a
// fake `chrome` and pin the same guarantees without one.

import { test } from "node:test";
import assert from "node:assert/strict";

const EXT_ID = "factit-test-id";
const EXT_ORIGIN = `chrome-extension://${EXT_ID}`;

// The three senders the worker must tell apart. A content script carries the
// tab it runs in; an extension page (the settings page) carries its
// chrome-extension:// URL and origin; anything else is not ours.
const CONTENT_SCRIPT = { id: EXT_ID, tab: { id: 7 }, url: "https://news.example.com/story" };
const EXTENSION_PAGE = { id: EXT_ID, url: `${EXT_ORIGIN}/options/options.html`, origin: EXT_ORIGIN };
const FOREIGN = { id: "another-extension", tab: { id: 7 }, url: "https://evil.example/" };

const KEY = "sk-test-0123456789abcdef";

// A valid ArticleDocument (articleDocumentProblem accepts it), so tests that
// must be refused before a provider call are refused for the reason under
// test and not by the shape check.
const ARTICLE = {
  schema_version: "1.0",
  content_hash: "a".repeat(64),
  document: {
    url: "https://news.example.com/story",
    domain: "news.example.com",
    title: "Council approves transit plan",
    author: null,
    published_at: null,
    language: "en",
    content: "The city council voted 7-2 to approve the transit plan on Tuesday. ".repeat(12),
    truncated: false,
    links: [],
    images: [],
  },
};

function memoryArea(initial = {}) {
  const data = structuredClone(initial);
  return {
    data,
    accessLevel: null,
    async get(key) {
      const keys = Array.isArray(key) ? key : [key];
      const out = {};
      for (const k of keys) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(obj) { for (const [k, v] of Object.entries(obj)) data[k] = structuredClone(v); },
    async remove(key) { for (const k of Array.isArray(key) ? key : [key]) delete data[k]; },
    async setAccessLevel(level) { this.accessLevel = level; },
  };
}

let caseId = 0;

// A fresh worker per case: `chrome` is a global the module reads at import
// time, and the query string defeats the ES module cache.
async function loadWorker({ settings = null } = {}) {
  const area = memoryArea(settings ? { settings } : {});
  const chrome = {
    record: { openedSettings: 0, listeners: [] },
    runtime: {
      id: EXT_ID,
      getURL: (path = "") => `${EXT_ORIGIN}/${path}`,
      getManifest: () => ({ version: "1.6.1" }),
      onInstalled: { addListener() {} },
      onMessage: { addListener: (fn) => chrome.record.listeners.push(fn) },
      openOptionsPage: () => { chrome.record.openedSettings += 1; },
    },
    storage: { local: area },
    action: { onClicked: { addListener() {} } },
    tabs: { sendMessage: async () => {} },
  };
  globalThis.chrome = chrome;
  await import(`../../extension/background/service-worker.js?case=${++caseId}`);

  return {
    chrome,
    area,
    /**
     * Deliver one message and resolve with whatever sendResponse received, or
     * undefined when the worker ignores the message. Returning false from the
     * listener closes the channel in Chrome: the answer was either given
     * synchronously or there is none.
     */
    ask(message, sender) {
      const listener = chrome.record.listeners[0];
      return new Promise((resolve) => {
        let settled = false;
        const respond = (value) => { if (!settled) { settled = true; resolve(value); } };
        const kept = listener(message, sender, respond);
        if (kept !== true) queueMicrotask(() => { if (!settled) { settled = true; resolve(undefined); } });
      });
    },
  };
}

test("worker start restricts chrome.storage.local to trusted contexts (SEC-SECRETS-001)", async () => {
  const worker = await loadWorker();
  assert.deepEqual(worker.area.accessLevel, { accessLevel: "TRUSTED_CONTEXTS" });
});

test("a content script gets the interface language and a key-present flag, nothing else", async () => {
  const worker = await loadWorker({
    settings: {
      provider: "anthropic", apiKey: KEY, model: "claude-sonnet-5-5",
      uiLanguage: "pt", inputPricePerM: "3", outputPricePerM: "15",
    },
  });
  const reply = await worker.ask({ type: "FACTIT_UI_PREFS" }, CONTENT_SCRIPT);
  // deepEqual pins the exact shape: no key, no model, no base URL, no prices.
  assert.deepEqual(reply, { language: "pt", hasApiKey: true });
  assert.doesNotMatch(JSON.stringify(reply), /sk-test|model|Price|anthropic/);
});

test("hasApiKey is a yes/no, and a keyless local endpoint still counts as ready", async () => {
  const cloud = await loadWorker({ settings: { provider: "openai", apiKey: "" } });
  assert.deepEqual(await cloud.ask({ type: "FACTIT_UI_PREFS" }, CONTENT_SCRIPT), { language: "auto", hasApiKey: false });

  // A local OpenAI-compatible server may need no key at all.
  const local = await loadWorker({
    settings: { provider: "openai-compatible", apiKey: "", model: "llama3", baseUrl: "http://localhost:11434/v1" },
  });
  assert.deepEqual(await local.ask({ type: "FACTIT_UI_PREFS" }, CONTENT_SCRIPT), { language: "auto", hasApiKey: true });
});

test("messages from another extension id are ignored completely", async () => {
  const worker = await loadWorker({ settings: { provider: "openai", apiKey: KEY } });
  for (const message of [
    { type: "FACTIT_PING" },
    { type: "FACTIT_UI_PREFS" },
    { type: "FACTIT_TEST_PROVIDER" },
    { type: "FACTIT_ANALYZE", article: ARTICLE },
  ]) {
    assert.equal(await worker.ask(message, FOREIGN), undefined, message.type);
  }
});

test("a page context cannot reach the endpoints that cost money or touch stored data", async () => {
  const worker = await loadWorker({ settings: { provider: "openai", apiKey: KEY } });
  for (const type of [
    "FACTIT_TEST_PROVIDER", // would spend tokens
    "FACTIT_CACHE_STATS",
    "FACTIT_CACHE_CLEAR",
    "FACTIT_USAGE_STATS",
    "FACTIT_USAGE_RESET",
  ]) {
    assert.equal(await worker.ask({ type }, CONTENT_SCRIPT), undefined, type);
  }
  // The one thing a content script may still ask for is the settings page.
  assert.equal(await worker.ask({ type: "FACTIT_OPEN_SETTINGS" }, CONTENT_SCRIPT), undefined);
  assert.equal(worker.chrome.record.openedSettings, 1);
});

test("an extension page cannot submit an article for analysis or open settings", async () => {
  const worker = await loadWorker({ settings: { provider: "openai", apiKey: KEY } });
  assert.equal(await worker.ask({ type: "FACTIT_ANALYZE", article: ARTICLE }, EXTENSION_PAGE), undefined);
  assert.equal(await worker.ask({ type: "FACTIT_OPEN_SETTINGS" }, EXTENSION_PAGE), undefined);
  assert.equal(worker.chrome.record.openedSettings, 0);
});

test("an analysis without a key is refused before any request is made", async () => {
  const worker = await loadWorker({ settings: { provider: "openai", apiKey: "" } });
  let requests = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { requests += 1; throw new Error("network disabled in tests"); };
  try {
    const reply = await worker.ask({ type: "FACTIT_ANALYZE", article: ARTICLE }, CONTENT_SCRIPT);
    assert.equal(reply.ok, false);
    assert.equal(reply.error.kind, "config");
    assert.match(reply.error.message, /API key/);
    assert.doesNotMatch(JSON.stringify(reply), /sk-test/);
    assert.equal(requests, 0, "nothing leaves the browser without a key");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("a message payload that is not an article document is refused", async () => {
  const worker = await loadWorker();
  const broken = {
    ...ARTICLE,
    document: { ...ARTICLE.document, content: "Too short to analyse." },
  };
  for (const article of [null, {}, { ...ARTICLE, content_hash: "not-a-hash" }, broken]) {
    const reply = await worker.ask({ type: "FACTIT_ANALYZE", article }, CONTENT_SCRIPT);
    assert.equal(reply.ok, false);
    assert.equal(reply.error.kind, "invalid_output");
  }
});

const ANALYSIS_JSON = JSON.stringify({
  assessment: { confidence: 0.5, rationale: "r" },
  source_transparency: { named_sources: true },
  claims: [],
  concerns: [],
  framing: { detected: false },
  summary: "s",
});

// What an OpenAI-compatible endpoint returns for a completion.
const COMPLETION = {
  model: "gpt-4o-mini-2024",
  choices: [{ message: { role: "assistant", content: ANALYSIS_JSON }, finish_reason: "stop" }],
  usage: { prompt_tokens: 100, completion_tokens: 50 },
};

test("a full analysis sends the key only to the configured provider, then caches the result", async () => {
  const worker = await loadWorker({ settings: { provider: "openai", apiKey: KEY } });
  const calls = [];
  const logged = [];
  const realFetch = globalThis.fetch;
  const realConsole = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => JSON.stringify(COMPLETION),
    };
  };
  for (const level of Object.keys(realConsole)) console[level] = (...args) => logged.push(args.map((a) => String(a)).join(" "));
  try {
    const reply = await worker.ask({ type: "FACTIT_ANALYZE", article: ARTICLE }, CONTENT_SCRIPT);
    assert.equal(reply.ok, true);
    assert.equal(reply.cached, false);
    assert.equal(calls.length, 1, "exactly one request");
    assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions", "the key goes to the provider's own origin");
    assert.equal(calls[0].init.headers.authorization, `Bearer ${KEY}`);
    assert.equal(calls[0].init.body.includes(KEY), false, "the key is never in the request body");
    assert.doesNotMatch(JSON.stringify(reply), /sk-test/, "the reply never carries the key");

    // Cached under the content hash, and counted once in the running totals.
    assert.ok(worker.area.data[`analysis:${ARTICLE.content_hash}`]);
    assert.equal(worker.area.data.usage_totals.requests, 1);
    assert.equal(worker.area.data.usage_totals.input_tokens, 100);

    // A second message for the same content is answered from the cache: no
    // second request, and the reply says so.
    const again = await worker.ask({ type: "FACTIT_ANALYZE", article: ARTICLE }, CONTENT_SCRIPT);
    assert.equal(again.cached, true);
    assert.equal(calls.length, 1, "a cached result costs no tokens");

    // The key is never written to the console, at any level.
    assert.doesNotMatch(logged.join("\n"), /sk-test/);
  } finally {
    for (const [level, fn] of Object.entries(realConsole)) console[level] = fn;
    globalThis.fetch = realFetch;
  }
});

test("cache lookups: a content script gets a miss object, an extension page nothing", async () => {
  const worker = await loadWorker();
  const hitless = { type: "FACTIT_LOOKUP", content_hash: "b".repeat(64) };
  assert.deepEqual(await worker.ask(hitless, CONTENT_SCRIPT), { ok: true, result: null });
  assert.equal(await worker.ask(hitless, EXTENSION_PAGE), undefined);
});

test("ping answers with the manifest version; unknown types get no reply", async () => {
  const worker = await loadWorker();
  assert.deepEqual(await worker.ask({ type: "FACTIT_PING" }, CONTENT_SCRIPT), { type: "FACTIT_PONG", version: "1.6.1" });
  assert.equal(await worker.ask({ type: "FACTIT_NOPE" }, CONTENT_SCRIPT), undefined);
  assert.equal(await worker.ask({ nope: true }, CONTENT_SCRIPT), undefined);
});

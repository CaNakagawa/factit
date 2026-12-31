// Fact It bar: states, wording thresholds, and text-only rendering of
// untrusted model strings. jsdom provides the DOM and shadow roots.

import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { loadClassicScript } from "../helpers/load-script.js";

const dom = new JSDOM("<!DOCTYPE html><html><head></head><body><p>page</p></body></html>", { url: "https://example.com/" });
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
loadClassicScript(new URL("../../extension/ui/derive.js", import.meta.url));
loadClassicScript(new URL("../../extension/ui/top-bar.js", import.meta.url));
const { createTopBar } = globalThis.FactIt;
const D = globalThis.FactIt.derive;

const claim = (over = {}) => ({ id: "c", text: "t", type: "FACTUAL", support: "ATTRIBUTED", attribution: "CLEAR", evidence_type: "NAMED_SOURCE", evidence: "e", concerns: [], gap: "", inference: "", ...over });

function result(overrides = {}) {
  const base = {
    schema_version: "2.4",
    assessment: { status: "NO_SIGNIFICANT_CONCERNS", confidence: 0.45, rationale: "r", verification_level: "AI_PRELIMINARY", external_verification: "NOT_PERFORMED" },
    source_transparency: {},
    claims: [claim(), claim({ id: "c2" }), claim({ id: "c3" })],
    concerns: [],
    framing: { detected: false },
    summary: "s",
    ...overrides,
  };
  return base;
}

// Join every text node of the bar in document order; textContent alone would
// glue adjacent spans, and the selectors below must not depend on nesting.
const text = (bar) => {
  const walker = dom.window.document.createTreeWalker(bar.root.querySelector(".bar"), dom.window.NodeFilter.SHOW_TEXT);
  const parts = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node.textContent.trim());
  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ");
};

test("status wording is descriptive, never a verdict or a verification demand", () => {
  for (const label of Object.values(D.STATUS_LABEL)) {
    for (const banned of [/fake/i, /\blie/i, /propaganda/i, /\btrue\b/i, /\bfalse\b/i, /verif/i]) assert.doesNotMatch(label, banned);
  }
});

test("bar mounts once in a closed shadow root and starts idle", () => {
  const bar = createTopBar();
  const host = document.getElementById("factit-bar-host");
  assert.ok(host);
  assert.equal(host.shadowRoot, null, "closed shadow root is not reachable from the page");
  assert.equal(host.dataset.factitState, "idle");
  assert.match(text(bar), /Fact It/);
  assert.match(text(bar), /Not analyzed/);
  assert.match(text(bar), /Analyze/);
  assert.match(text(bar), /AI preliminary/);

  createTopBar();
  assert.equal(document.querySelectorAll("#factit-bar-host").length, 1, "re-creating replaces, never duplicates");
});

test("idle Analyze button triggers the handler; nothing runs by itself", () => {
  let calls = 0;
  const bar = createTopBar({ onAnalyze: () => calls++ });
  assert.equal(calls, 0);
  bar.root.querySelector("button:not(.close)").click();
  assert.equal(calls, 1);
});

test("loading, no-article and result states", () => {
  const bar = createTopBar();
  bar.setLoading();
  assert.equal(bar.host.dataset.factitState, "loading");
  assert.match(text(bar), /Analyzing/);

  bar.setNoArticle();
  assert.equal(bar.host.dataset.factitState, "no-article");

  bar.setResult(result());
  assert.equal(bar.host.dataset.factitState, "result");
  const t = text(bar);
  assert.match(t, /No significant concerns/);
  assert.match(t, /AI preliminary · not externally verified/);
  assert.doesNotMatch(t, /%|need review|need(s)? (external )?verification|Article support|framing/i, "banner: status only, no score, no verification demand, no framing");
  assert.equal(bar.root.querySelector(".dot").style.background, "rgb(34, 197, 94)");
  assert.match(bar.root.querySelector(".dot").title, /not a statement that the article is true/);

  bar.setResult(result({ assessment: { ...result().assessment, status: "REVIEW_RECOMMENDED" }, claims: [claim({ concerns: ["MATERIAL_MISSING_CONTEXT"] }), claim({ id: "c2", concerns: ["AMBIGUOUS_ATTRIBUTION"] })] }));
  assert.match(text(bar), /Review recommended 2 concerns/);
  assert.equal(bar.root.querySelector(".dot").style.background, "rgb(245, 158, 11)");

  bar.setResult(result({ assessment: { ...result().assessment, status: "SIGNIFICANT_CONCERNS" }, claims: [claim({ concerns: ["INTERNAL_CONTRADICTION"] })], concerns: [{ type: "HEADLINE_CONTRADICTS_BODY", severity: "SIGNIFICANT", note: "n", claim_ids: [] }] }));
  assert.match(text(bar), /Significant concerns 2 issues/);
  assert.equal(bar.root.querySelector(".dot").style.background, "rgb(239, 68, 68)");

  bar.setResult(result({ claims: [], assessment: { ...result().assessment, confidence: 0.2 } }));
  assert.match(text(bar), /No verifiable claims found/);
});

test("result rendering never turns model strings into markup", () => {
  const bar = createTopBar();
  bar.setResult(result({ summary: "<img src=x onerror=alert(1)>", claims: [claim({ text: "<b>x</b>" })] }));
  assert.equal(bar.root.querySelectorAll("img, b, script").length, 0);
});

test("error state: Retry for transient errors, Open settings for config/auth; message is text", () => {
  let analyze = 0;
  let settings = 0;
  const bar = createTopBar({ onAnalyze: () => analyze++, onOpenSettings: () => settings++ });

  bar.setError({ kind: "rate_limit", message: "Too many <script>alert(1)</script> requests" });
  assert.equal(bar.host.dataset.factitState, "error");
  assert.match(text(bar), /Analysis failed — Wait a moment, then try again\. \(Too many <script>alert\(1\)<\/script> requests\)/);
  assert.equal(bar.root.querySelectorAll("script").length, 0);
  bar.root.querySelector("button:not(.close)").click();
  assert.equal(analyze, 1);

  bar.setError({ kind: "auth", message: "The provider rejected the API key." });
  assert.match(text(bar), /Analysis failed — Check the API key in settings\. \(The provider rejected the API key\.\)/);
  const button = bar.root.querySelector("button:not(.close)");
  assert.equal(button.textContent, "Open settings");
  button.click();
  assert.equal(settings, 1);

  bar.setError(undefined);
  assert.match(text(bar), /Analysis failed — Unknown error/);

  bar.setError({ kind: "extension_reloaded", message: "Fact It was updated. Reload this page and try again." });
  assert.equal(bar.root.querySelectorAll("button:not(.close)").length, 0, "no Retry when the extension context is gone");
  assert.match(text(bar), /Reload this page/);
});

// The bar used to show the raw kind slug ("Analysis failed (not_found): ...")
// and offered Retry for every non-config/auth error, including the ones that
// are only fixed in settings. Each kind now leads with what to do next.
test("error state: a plain-language next step and the right control for every kind", () => {
  let analyze = 0;
  let settings = 0;
  const bar = createTopBar({ onAnalyze: () => analyze++, onOpenSettings: () => settings++, onDetails: () => {} });
  const cases = [
    ["config", "A base URL is required for this provider.", "Check the provider settings.", "Open settings"],
    ["not_found", "The model `x` does not exist.", "Check the model name and base URL in settings.", "Open settings"],
    ["invalid_request", "maximum context length exceeded", "Check the model and its limits in settings.", "Open settings"],
    ["invalid_response", "Provider returned a non-JSON response.", "Check the base URL in settings.", "Open settings"],
    ["billing", "Insufficient credit.", "Check your provider account's credit or plan, then try again.", "Retry"],
    ["network", "Request failed: Failed to fetch", "Check your connection, then try again.", "Retry"],
    ["server", "HTTP 500", "Try again in a moment.", "Retry"],
    ["rate_limit", "Too many requests.", "Wait a moment, then try again.", "Retry"],
    ["invalid_output", "The model did not return valid JSON.", "Try again, or choose another model in settings.", "Retry"],
    ["truncated_output", "The model's answer was cut off before it was complete.", "Try again, or choose another model in settings.", "Retry"],
    ["refused", "The model declined to analyze this article.", "Try again, or analyze another article.", "Retry"],
  ];
  for (const [kind, message, hint, label] of cases) {
    bar.setError({ kind, message });
    const shown = text(bar);
    assert.ok(!shown.includes(kind), `${kind}: the internal kind slug is not shown`);
    assert.match(shown, new RegExp(`Analysis failed — ${hint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\(`), `${kind}: the hint leads`);
    assert.ok(shown.includes(message), `${kind}: the provider message is kept`);
    assert.equal(bar.root.querySelector(".text").title, `Analysis failed — ${hint} (${message})`, `${kind}: the full text stays in the title`);
    const buttons = [...bar.root.querySelectorAll(".bar button:not(.close)")];
    assert.deepEqual(buttons.map((b) => b.textContent), [label], `${kind}: one control, ${label}`);
    buttons[0].click();
  }
  assert.equal(settings, 4, "config/not_found/invalid_request/invalid_response open settings");
  assert.equal(analyze, 7, "transient and model-output errors retry");

  // A kind with no hint keeps just the message; unknown stays retryable.
  bar.setError({ kind: "extension_reloaded", message: "Fact It was updated. Reload this page and try again." });
  assert.match(text(bar), /Analysis failed — Fact It was updated\. Reload this page and try again\./);
  assert.equal(bar.root.querySelectorAll(".bar button:not(.close)").length, 0);
  bar.setError({ kind: "unknown", message: "Something odd." });
  assert.match(text(bar), /Analysis failed — Something odd\./);
  assert.equal(bar.root.querySelector(".bar button:not(.close)").textContent, "Retry");

  // The pointer cursor belongs to the result state only.
  bar.setResult(result());
  assert.equal(bar.root.querySelector(".bar").style.cursor, "pointer");
  bar.setLoading();
  assert.equal(bar.root.querySelector(".bar").style.cursor, "", "no clickable cursor when the bar cannot open details");
  bar.setError({ kind: "server", message: "HTTP 500" });
  assert.equal(bar.root.querySelector(".bar").style.cursor, "");
});

test("dismiss removes the bar from the page", () => {
  const bar = createTopBar();
  bar.root.querySelector("button.close").click();
  assert.equal(document.getElementById("factit-bar-host"), null);
});

test("bar pushes the page down instead of covering it, and restores it on dismiss", () => {
  const html = document.documentElement;
  html.style.marginTop = "5px";
  const bar = createTopBar();
  assert.equal(html.style.getPropertyValue("margin-top"), "33px");
  assert.equal(html.style.getPropertyPriority("margin-top"), "important");

  createTopBar();
  assert.equal(html.style.getPropertyValue("margin-top"), "33px", "re-creating does not shift twice");

  const again = createTopBar();
  again.dismiss();
  assert.equal(html.style.getPropertyValue("margin-top"), "5px");
  assert.equal(html.style.getPropertyPriority("margin-top"), "");
  bar.dismiss();
  assert.equal(html.style.getPropertyValue("margin-top"), "5px", "dismissing twice is harmless");
  html.style.removeProperty("margin-top");
});

test("cached results are marked in the bar", () => {
  const bar = createTopBar();
  bar.setResult(result(), { cached: true });
  assert.match(text(bar), /No significant concerns from cache/);
  bar.setResult(result());
  assert.doesNotMatch(text(bar), /from cache/);
});

test("verification metadata never changes the banner", () => {
  const bar = createTopBar();
  const r = result();
  r.assessment.external_verification = "CONTRADICTED";
  for (const c of r.claims) c.external_verification_required = true;
  bar.setResult(r);
  assert.match(text(bar), /No significant concerns/);
  assert.equal(bar.root.querySelector(".dot").style.background, "rgb(34, 197, 94)");
});

test("without an API key the bar offers setup, not an Analyze that can only fail", () => {
  let analyze = 0;
  let settings = 0;
  const bar = createTopBar({ onAnalyze: () => analyze++, onOpenSettings: () => settings++ });

  bar.setNeedsKey();
  assert.equal(bar.host.dataset.factitState, "needs-key");
  assert.match(text(bar), /Add your API key to analyze this page/);
  assert.doesNotMatch(text(bar), /Analysis failed|Not analyzed/);
  const button = bar.root.querySelector("button:not(.close)");
  assert.equal(button.textContent, "Set up API key");
  button.click();
  assert.equal(settings, 1);
  assert.equal(analyze, 0);

  // The provider's missing-key error lands in the same state.
  bar.setError({ kind: "config", message: "An API key is required." });
  assert.equal(bar.host.dataset.factitState, "needs-key");

  // Other config errors still read as a failure, with the full text kept.
  bar.setError({ kind: "config", message: "A base URL is required for this provider." });
  assert.equal(bar.host.dataset.factitState, "error");
  assert.equal(bar.root.querySelector(".text").title, "Analysis failed — Check the provider settings. (A base URL is required for this provider.)");
});

// A role="status" container announces its whole contents on every update
// (implicit aria-atomic="true"), so controls must not live inside it.
test("the live region announces the status sentence only, never the controls", () => {
  let analyze = 0;
  let settings = 0;
  let details = 0;
  const bar = createTopBar({ onAnalyze: () => analyze++, onOpenSettings: () => settings++, onDetails: () => details++ });
  const region = bar.root.querySelector('[role="status"]');
  assert.ok(region, "the bar has a live region");
  assert.equal(region.getAttribute("aria-live"), "polite");
  assert.equal(region.getAttribute("aria-atomic"), "true");
  assert.ok(bar.root.querySelector(".bar").contains(region), "the live region is inside the bar");
  assert.equal(bar.root.querySelector(".bar").getAttribute("role"), null, "no second, wider live region around the controls");

  const states = [
    ["idle", () => bar.setIdle(), /Not analyzed/],
    ["loading", () => bar.setLoading(), /Analyzing/],
    ["needs-key", () => bar.setNeedsKey(), /Add your API key/],
    ["no-article", () => bar.setNoArticle(), /No article detected/],
    ["too-short", () => bar.setTooShort(), /Not enough of the article was read/],
    ["result", () => bar.setResult(result()), /No significant concerns/],
    ["error", () => bar.setError({ kind: "rate_limit", message: "Too many requests." }), "Analysis failed — Wait a moment, then try again. (Too many requests.)"],
  ];
  for (const [state, apply, expected] of states) {
    apply();
    assert.equal(bar.root.querySelector('[role="status"]'), region, `${state}: the live region persists across updates`);
    const sentence = region.textContent;
    assert.ok(typeof expected === "string" ? sentence.includes(expected) : expected.test(sentence), `${state}: the sentence is announced`);
    assert.equal(region.querySelectorAll("button").length, 0, `${state}: no button inside the live region`);
    assert.equal(region.querySelectorAll("button, a, input, select, textarea, [tabindex]").length, 0, `${state}: nothing focusable inside the live region`);
    assert.equal(region.getAttribute("role"), "status", `${state}: the region keeps its role`);
  }

  // Every control of the bar is reachable and still outside the announcement.
  bar.setResult(result());
  const regionText = region.textContent;
  assert.doesNotMatch(regionText, /AI preliminary · not externally verified|Details/);
  const outside = [...bar.root.querySelectorAll(".bar button")].filter((b) => !region.contains(b));
  assert.equal(outside.length, bar.root.querySelectorAll(".bar button").length, "all buttons sit outside the live region");
  assert.deepEqual(outside.map((b) => b.textContent), ["Details", "✕"]);
  assert.match(text(bar), /No significant concerns.*AI preliminary · not externally verified.*Details/, "the translated label and control still render");
  outside[0].click();
  assert.equal(details, 1);
  assert.match(text(bar), /No significant concerns/, "a click on Details does not change the status");

  bar.setIdle();
  assert.match(text(bar), /Not analyzed.*Analyze.*AI preliminary/, "idle keeps its wording and Analyze control");
  assert.equal(analyze, 0, "rendering never runs an analysis");
  bar.setNeedsKey();
  bar.root.querySelector(".bar button:not(.close)").click();
  assert.equal(settings, 1);
});

// A live region must stay in the DOM: a screen reader may miss an update
// when the region node itself is removed and re-inserted, even if its
// content changed. Only the children may change between states.
test("the live region stays mounted while its contents change", async () => {
  const bar = createTopBar({ onAnalyze: () => {}, onOpenSettings: () => {}, onDetails: () => {} });
  const region = bar.root.querySelector('[role="status"]');
  const main = region.parentNode;
  assert.ok(main.contains(region), "the live region starts inside .main");
  const records = [];
  const observer = new dom.window.MutationObserver((batch) => records.push(...batch));
  observer.observe(bar.root.querySelector(".bar"), { childList: true, subtree: true });

  const states = [
    () => bar.setLoading(),
    () => bar.setNeedsKey(),
    () => bar.setNoArticle(),
    () => bar.setTooShort(),
    () => bar.setIdle(),
    () => bar.setResult(result()),
    () => bar.setError({ kind: "rate_limit", message: "Too many requests." }),
  ];
  for (const apply of states) {
    apply();
    assert.equal(bar.root.querySelector('[role="status"]'), region, "the same node is still the live region");
    assert.ok(region.isConnected && main.contains(region), "the live region stays inside .main");
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  observer.disconnect();
  const detached = records.filter((record) =>
    [...record.removedNodes].some((node) => node === region || node === main || (node.contains && node.contains(region))),
  );
  assert.equal(detached.length, 0, "the live region is never detached from the DOM on a state change");
  assert.ok(region.textContent.length > 0, "and the last sentence is in place");
});

test("the status dot is decorative: the words carry the status, the colour does not", () => {
  const bar = createTopBar();
  const r = result();
  bar.setResult(r);
  const dot = bar.root.querySelector(".dot");
  assert.equal(dot.getAttribute("aria-hidden"), "true", "the colour dot is not announced as an element of the message");
  assert.match(dot.title, /not a statement that the article is true/, "the meaning stays available on hover");
  assert.equal(dot.title, D.status(r).meaning);
  assert.match(bar.root.querySelector('[role="status"]').textContent, /No significant concerns/, "the status is still readable as words");

  // With no claims the label states the situation in words instead of a colour.
  bar.setResult(result({ claims: [] }));
  assert.match(bar.root.querySelector('[role="status"]').textContent, /No verifiable claims found/);
});

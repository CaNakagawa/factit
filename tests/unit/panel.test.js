// Panel (schema 2.2): summary first, detailed tabs on demand, concern-based
// status, text-only rendering of untrusted strings. jsdom provides the DOM.

import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { loadClassicScript } from "../helpers/load-script.js";

const dom = new JSDOM("<!DOCTYPE html><html><head></head><body></body></html>", { url: "https://example.com/" });
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
for (const f of ["ui/i18n.js", "ui/derive.js", "ui/top-bar.js", "ui/panel.js"]) loadClassicScript(new URL(`../../extension/${f}`, import.meta.url));
const { createTopBar, createPanel, i18n } = globalThis.FactIt;

const claim = (over = {}) => ({
  id: "c1", text: "Microsoft released fixes for CVE-2026-85889.", type: "FACTUAL", support: "ATTRIBUTED", attribution: "CLEAR",
  evidence_type: "PRIMARY_DOCUMENT", evidence: "Microsoft advisory, linked", concerns: [], gap: "", inference: "", ...over,
});

function result(overrides = {}) {
  return {
    schema_version: "2.4",
    assessment: { status: "NO_SIGNIFICANT_CONCERNS", confidence: 0.8, rationale: "Every claim is attributed to Microsoft or the CVE record and the statements agree with each other.", verification_level: "AI_PRELIMINARY", external_verification: "NOT_PERFORMED" },
    source_transparency: { named_sources: true, primary_references: true, direct_quotes: true },
    claims: [
      claim(),
      claim({ id: "c2", text: "The vulnerability has a CVSS score of 10.0.", evidence_type: "OFFICIAL_RECORD", evidence: "CVE record" }),
      claim({ id: "c3", text: "Microsoft says no customer action is required.", evidence_type: "DIRECT_QUOTE", evidence: "quoted statement" }),
    ],
    concerns: [],
    framing: { detected: false, type: null, strength: null, confidence: 0.2, observations: [] },
    summary: "An ordinary vulnerability report; statements are attributed and consistent.",
    meta: { provider: "openai-compatible", model: "deepseek-chat", prompt_version: "2.3.0", schema_version: "2.4", analyzed_at: "2026-09-18T00:00:00.000Z", usage: { input_tokens: 5650, output_tokens: 900 }, validation_issues: [], migrated_from: null },
    ...overrides,
  };
}

function concerning() {
  return result({
    assessment: { status: "SIGNIFICANT_CONCERNS", confidence: 0.7, rationale: "The headline claims proof the body withdraws, and the minister allegation has nothing behind it.", verification_level: "AI_PRELIMINARY", external_verification: "NOT_PERFORMED" },
    claims: [
      claim({ id: "c1", text: "The study found a correlation between X and Y.", evidence_type: "PRIMARY_DOCUMENT", evidence: "study, linked" }),
      claim({ id: "c2", text: "The minister diverted funds to a foundation.", type: "ALLEGATION", support: "UNSUPPORTED_WITHIN_ARTICLE", attribution: "NONE", evidence_type: "NO_EVIDENCE_SHOWN", evidence: "", concerns: ["UNSUPPORTED_SERIOUS_ALLEGATION"], gap: "No document or statement is presented.", inference: "That the minister acted in bad faith." }),
      claim({ id: "c3", text: "Sales rose 3% in the quarter.", concerns: ["MISLEADING_STATISTIC"], gap: "Compared against a holiday quarter." }),
    ],
    concerns: [{ type: "HEADLINE_CONTRADICTS_BODY", severity: "SIGNIFICANT", note: "Headline: 'Study proves X causes Y'.", claim_ids: ["c1"] }],
    framing: { detected: true, type: "POLITICAL", strength: "MODERATE", confidence: 0.6, observations: ["Only one party's reaction is quoted", "Loaded terms in the lead"] },
  });
}

// Join text nodes with spaces; textContent alone glues adjacent blocks.
const text = (node) => {
  const parts = [];
  const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3) parts.push(c.nodeValue); else walk(c); } };
  walk(node);
  return parts.join(" ").replace(/\s+/g, " ").trim();
};

function mount(r, opts = {}) {
  const bar = createTopBar();
  const panel = createPanel(bar.root);
  panel.setResult(r, opts);
  panel.open();
  return { bar, panel, root: bar.root, el: bar.root.querySelector(".panel") };
}

test("Summary for an ordinary article: green status, zero concerns, no verification warnings, no percentage", () => {
  const { bar, el } = mount(result(), { article: { author: "Jane Roe", published_at: "2026-09-18T00:00:00Z" } });
  assert.equal(bar.host.dataset.factitView, "summary");
  const t = text(el);
  assert.match(t, /Status No significant concerns detected/);
  assert.match(t, /not a statement that the article is true/);
  assert.match(t, /AI PRELIMINARY · NO EXTERNAL VERIFICATION PERFORMED/);
  assert.match(t, /metadata about Fact It, not a concern about the article/);
  const counters = [...el.querySelectorAll(".counter")].map((c) => `${c.querySelector(".n").textContent} ${c.querySelector(".l").textContent}`);
  assert.deepEqual(counters, ["3 claims analyzed", "0 significant concerns", "0 observations", "0 contradictions"]);
  assert.match(t, /Key findings No significant concerns detected\. Claims are internally consistent/);
  assert.match(t, /Source transparency ✓ Named author ✓ Publication date ✓ Named sources/);
  assert.match(t, /No notable framing observed/);
  assert.match(t, /Inspect claims \(3\)/);
  assert.deepEqual(t.match(/\d+%/g), ["80%"], "the only percentage is the analysis confidence; no support/truth score");
  assert.doesNotMatch(t, /need(s)? (external )?verification|need review|Article support/i);
  assert.doesNotMatch(t, /5,650/, "token accounting belongs to About");
  assert.equal(el.querySelector(".status .dot").style.background, "rgb(34, 197, 94)");
});

test("Summary for a concerning article: red status, counters, key findings with claim text and note", () => {
  const { el } = mount(concerning());
  const t = text(el);
  assert.match(t, /Status Significant concerns/);
  const counters = [...el.querySelectorAll(".counter")].map((c) => `${c.querySelector(".n").textContent} ${c.querySelector(".l").textContent}`);
  assert.deepEqual(counters, ["3 claims analyzed", "2 significant concerns", "1 observations", "1 contradictions"]);
  const findings = [...el.querySelectorAll(".finding")].map((f) => f.querySelector(".lbl").textContent);
  assert.deepEqual(findings, ["CONTRADICTIONHeadline contradicts body", "SUSPICIOUSSerious allegation presented as fact", "NEEDS REVIEWQuestionable statistic"], "key findings carry the claim's tag");
  assert.match(t, /Possible political framing · Moderate · confidence 60%/);
  assert.match(t, /Framing is reported separately and does not affect the status/);
  assert.equal(el.querySelector(".status .dot").style.background, "rgb(239, 68, 68)");
});

test("Inspect claims opens the Claims tab; ordinary claims are green and expand to metadata, not warnings", () => {
  const { bar, el } = mount(result());
  [...el.querySelectorAll("button")].find((b) => /Inspect claims/.test(b.textContent)).click();
  assert.equal(bar.host.dataset.factitView, "detail:claims");
  const panel = bar.root.querySelector(".panel");
  assert.deepEqual([...panel.querySelectorAll("button.tab")].map((b) => b.textContent), ["Overview", "Claims", "Evidence", "Framing", "About"]);
  const items = [...panel.querySelectorAll(".claim")];
  assert.equal(items.length, 3);
  // All three are ordinary reporting (green); the tag says how the article
  // backs each one: two documents/records, one direct quote.
  assert.deepEqual(items.map((it) => it.querySelector(".tag").textContent), ["DOCUMENTED", "DOCUMENTED", "SOURCED"]);
  for (const it of items) {
    assert.equal(it.querySelector(".mark").style.background, "rgb(34, 197, 94)");
    assert.equal(it.querySelector(".tag").style.color, "rgb(34, 197, 94)");
    assert.match(it.querySelector(".reason").textContent, /Attributed reporting$/);
  }
  items[0].querySelector("button").click();
  const dl = items[0].querySelector("dl");
  assert.equal(dl.hidden, false);
  const okBoxes = items[0].querySelector(".boxes");
  assert.equal(okBoxes.hidden, false, "the comparison opens with the claim");
  assert.deepEqual([...okBoxes.querySelectorAll(".box h5")].map((h) => h.textContent), ["What the article states", "What the article shows for it"]);
  const fields = [...dl.querySelectorAll("dt")].map((d) => d.textContent);
  assert.deepEqual(fields, ["Within the article", "Type", "Attribution", "Article evidence", "Evidence type", "Concerns", "External verification"]);
  const values = [...dl.querySelectorAll("dd")].map((d) => d.textContent);
  assert.equal(values[0], "Attributed reporting");
  assert.equal(values[2], "Clear");
  assert.equal(values[5], "None");
  assert.equal(values[6], "Not performed (metadata; not a concern)");
});

test("Claims tab for a concerning article: concerns first, expanded fields include gap and inference, article-level list", () => {
  const { panel, root } = mount(concerning());
  panel.showDetail("claims");
  const p = root.querySelector(".panel");
  const reasons = [...p.querySelectorAll(".claim .reason")].map((r) => r.textContent);
  assert.deepEqual(reasons, ["CONTRADICTIONHeadline contradicts body", "SUSPICIOUSSerious allegation presented as fact", "NEEDS REVIEWQuestionable statistic"]);
  p.querySelectorAll(".claim button")[1].click();
  const dts = [...p.querySelectorAll(".claim")[1].querySelectorAll("dt")].map((d) => d.textContent);
  assert.deepEqual(dts, ["Within the article", "Type", "Attribution", "Article evidence", "Evidence type", "Concerns", "What is missing", "Possible reader inference", "External verification"]);
  assert.match(text(p), /Article-level concerns \(1\) Headline contradicts body: Headline: 'Study proves X causes Y'\. \(c1\)/);
});

test("Overview tab: status, rationale, summary, concerns vs ordinary reporting", () => {
  const { panel, root } = mount(concerning());
  panel.showDetail("overview");
  const t = text(root.querySelector(".panel"));
  assert.match(t, /Significant concerns/);
  assert.match(t, /The headline claims proof the body withdraws/);
  assert.match(t, /Concerns \(3\)/);
  assert.match(t, /Ordinary reporting, no concern \(0\)/);
  assert.match(t, /not a statement that the claim is true/);
  assert.doesNotMatch(t, /Strengths|Needs review|Supported in article \(/);
  const ok = mount(result());
  ok.panel.showDetail("overview");
  assert.match(text(ok.root.querySelector(".panel")), /Concerns \(0\) No concerns were found in the content\. Ordinary reporting, no concern \(3\)/);
});

test("Evidence tab: side by side lists only claims with concerns, with possible reader inference wording", () => {
  const { panel, root } = mount(concerning());
  panel.showDetail("evidence");
  const p = root.querySelector(".panel");
  const t = text(p);
  assert.match(t, /Side by side: claims with concerns \(3\)/);
  const rows = [...p.querySelectorAll(".sbs .row")];
  // c1 carries a concern but no invited reading: the boxes compare what the
  // article states against what it shows for it.
  assert.deepEqual([...rows[0].querySelectorAll(".box h5")].map((h) => h.textContent), ["What the article states", "What the article shows for it"]);
  assert.equal(rows[0].querySelector(".tag").textContent, "CONTRADICTION");
  // c2 states an inference, so the contrast appears.
  const contrast = rows.find((r) => r.querySelector(".boxes:not(.compare)"));
  assert.deepEqual([...contrast.querySelectorAll(".box h5")].map((h) => h.textContent), ["What it leads you to believe", "What it actually says"]);
  assert.equal(contrast.querySelector(".box.believe p").textContent, "That the minister acted in bad faith.");
  assert.match(t, /That the minister acted in bad faith/);
  assert.doesNotMatch(t, /Leads the reader to/);
  const ok = mount(result());
  ok.panel.showDetail("evidence");
  assert.match(text(ok.root.querySelector(".panel")), /Side by side: claims with concerns \(0\) No claim carries a concern/);
});

test("Framing tab: observations only, topic is not framing, independence stated", () => {
  const { panel, root } = mount(concerning());
  panel.showDetail("framing");
  const t = text(root.querySelector(".panel"));
  assert.match(t, /Possible political framing/);
  assert.match(t, /Moderate · Confidence: 60%/);
  assert.match(t, /Only one party's reaction is quoted/);
  assert.match(t, /says nothing about the author's or the publication's ideology/);
  assert.match(t, /A subject being political, commercial or controversial is not framing/);
});

test("About tab: status, verification metadata, provider, model, prompt, tokens, cost, cache", () => {
  const { panel, root } = mount(result(), { cached: true, cost: { usd: 0.0203, input_usd: 0.0113, output_usd: 0.009 } });
  panel.showDetail("about");
  const p = root.querySelector(".panel");
  const kv = Object.fromEntries([...p.querySelectorAll(".kv dt")].map((dt, i) => [dt.textContent, p.querySelectorAll(".kv dd")[i].textContent]));
  assert.equal(kv.Status, "No significant concerns");
  assert.equal(kv["Verification level"], "AI preliminary");
  assert.match(kv["External verification"], /Not performed \(metadata; never counted as a concern\)/);
  assert.equal(kv.Model, "deepseek-chat");
  assert.equal(kv["Prompt version"], "2.3.0");
  assert.equal(kv["Schema version"], "2.4");
  assert.equal(kv.Tokens, "5,650 input · 900 output");
  assert.equal(kv["Estimated cost"], "$0.020 ($0.011 in + $0.0090 out)");
  assert.equal(kv.Source, "local cache");
});

test("Re-analyze offered only with a handler; navigation never re-analyzes", () => {
  let reran = 0;
  const { panel, root } = mount(result(), { onReanalyze: () => reran++ });
  assert.ok([...root.querySelectorAll(".panel button")].some((b) => /Re-analyze \(uses tokens\)/.test(b.textContent)));
  panel.showDetail("about"); panel.showSummary(); panel.showDetail("claims"); panel.showDetail("about");
  assert.equal(reran, 0);
  [...root.querySelectorAll(".panel button")].find((b) => /Re-analyze/.test(b.textContent)).click();
  assert.equal(reran, 1);
});

test("migrated results carry a note in About", () => {
  const { panel, root } = mount(result({ meta: { ...result().meta, migrated_from: "2.0" } }));
  panel.showDetail("about");
  assert.match(text(root.querySelector(".panel")), /Analyzed with schema 2\.0 under the older, verification-centric prompt/);
});

test("model strings are rendered as text in every view", () => {
  const payload = "<img src=x onerror=alert(1)><script>alert(2)</script><a href=javascript:alert(3)>x</a><b>b</b>";
  const hostile = concerning();
  hostile.assessment.rationale = payload;
  hostile.summary = payload;
  hostile.claims = [claim({ text: payload, evidence: payload, gap: payload, inference: payload, support: "UNSUPPORTED_WITHIN_ARTICLE", concerns: ["AMBIGUOUS_ATTRIBUTION"] })];
  hostile.concerns = [{ type: "MATERIAL_MISSING_CONTEXT", severity: "MODERATE", note: payload, claim_ids: ["c1"] }];
  hostile.framing = { detected: true, type: "OTHER", strength: "HIGH", confidence: 1, observations: [payload] };
  hostile.meta = { provider: payload, model: payload, prompt_version: payload, analyzed_at: payload, usage: { input_tokens: 1, output_tokens: 1 } };
  const { panel, root } = mount(hostile, { article: { author: payload, published_at: payload } });
  for (const view of ["summary", "overview", "claims", "evidence", "framing", "about"]) {
    if (view === "summary") panel.showSummary(); else panel.showDetail(view);
    if (view === "claims") root.querySelector(".claim button").click();
    assert.equal(root.querySelectorAll("img, script, a, iframe, object, embed, svg, b").length, 0, view);
    assert.ok(root.querySelector(".panel").textContent.includes("<script>alert(2)</script>"), `${view}: shown literally`);
  }
});

test("panel API: open/close/toggle and open('claims')", () => {
  const bar = createTopBar();
  const panel = createPanel(bar.root);
  panel.open();
  assert.equal(panel.isOpen(), false);
  panel.setResult(result());
  panel.toggle();
  assert.equal(bar.host.dataset.factitPanel, "open");
  bar.root.querySelector(".panel .close").click();
  assert.equal(panel.isOpen(), false);
  panel.open("claims");
  assert.equal(bar.host.dataset.factitView, "detail:claims");
  bar.root.querySelector(".panel .back").click();
  assert.equal(bar.host.dataset.factitView, "summary");
});

test("the dialog takes focus on open, closes on Escape, and returns focus to the opener", () => {
  const bar = createTopBar();
  const panel = createPanel(bar.root);
  panel.setResult(result());
  const opener = bar.root.querySelector(".bar button:not(.close)");
  opener.focus();
  assert.equal(bar.root.activeElement, opener, "precondition: focus starts on the bar control");

  panel.open();
  assert.equal(panel.isOpen(), true);
  assert.equal(bar.root.activeElement, bar.root.querySelector(".panel .close"), "focus moves into the dialog");

  bar.root.querySelector(".panel .close").dispatchEvent(
    new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  assert.equal(panel.isOpen(), false, "Escape closes the dialog");
  assert.equal(bar.root.activeElement, opener, "focus returns to the control that opened it");
});

test("tabs form a keyboard-operable tablist with a labelled tabpanel", () => {
  const { panel, root } = mount(result());
  panel.showDetail("claims");
  const p = root.querySelector(".panel");
  const tablist = p.querySelector(".tabs");
  assert.equal(tablist.getAttribute("role"), "tablist");
  assert.equal(tablist.getAttribute("aria-label"), "Analysis sections");

  const tabs = [...p.querySelectorAll("button.tab")];
  assert.deepEqual(tabs.map((b) => b.getAttribute("aria-selected")), ["false", "true", "false", "false", "false"]);
  assert.deepEqual(tabs.map((b) => b.tabIndex), [-1, 0, -1, -1, -1], "roving tabindex: only the selected tab is in the page tab order");
  assert.equal(tabs[1].getAttribute("aria-controls"), "factit-tabpanel");
  assert.equal(p.querySelector(".tabbody").getAttribute("role"), "tabpanel");
  assert.equal(p.querySelector(".tabbody").getAttribute("aria-labelledby"), tabs[1].id);

  // ArrowRight selects the next tab and keeps focus on it across the re-render.
  tabs[1].focus();
  tabs[1].dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  let after = [...p.querySelectorAll("button.tab")];
  assert.equal(p.querySelector(".tabbody").dataset.tab, "evidence");
  assert.equal(after[2].getAttribute("aria-selected"), "true");
  assert.equal(root.activeElement, after[2], "focus follows the arrow key");
  assert.equal(p.querySelector(".tabbody").getAttribute("aria-labelledby"), after[2].id);

  // End and Home jump to the last and first tab.
  after[2].dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "End", bubbles: true }));
  after = [...p.querySelectorAll("button.tab")];
  assert.equal(p.querySelector(".tabbody").dataset.tab, "about");
  assert.equal(root.activeElement, after[4]);
  after[4].dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  after = [...p.querySelectorAll("button.tab")];
  assert.equal(p.querySelector(".tabbody").dataset.tab, "overview");
  assert.equal(root.activeElement, after[0]);
});

test("two boxes: the invited takeaway on the left, what the text states and shows on the right", () => {
  const { panel, root } = mount(concerning());
  panel.showDetail("claims");
  const items = [...root.querySelectorAll(".claim")];
  // c2: the unsupported allegation carries an inference, so the left box is
  // the takeaway and the literal statement moves to the right.
  items[1].querySelector("button").click();
  const boxes = items[1].querySelector(".boxes");
  assert.deepEqual([...boxes.querySelectorAll(".box h5")].map((h) => h.textContent), ["What it leads you to believe", "What it actually says"]);
  assert.equal(boxes.querySelector(".box.believe p").textContent, "That the minister acted in bad faith.");
  const right = [...boxes.querySelectorAll(".box.says p")].map((p) => p.textContent);
  assert.deepEqual(right, [
    "StatedThe minister diverted funds to a foundation.",
    "ShownNo evidence shown",
    "Not shownNo document or statement is presented.",
  ]);
  assert.doesNotMatch(boxes.textContent, /intent|motive/i, "no claim about intent");

  // An ordinary claim invites no reading beyond what it states, so the
  // boxes compare rather than contrast: no "leads you to believe" over a
  // claim that leads nowhere (ADR-013).
  const ok = mount(result());
  ok.panel.showDetail("claims");
  const first = ok.root.querySelector(".claim");
  first.querySelector("button").click();
  const okBoxes = first.querySelector(".boxes");
  assert.deepEqual([...okBoxes.querySelectorAll(".box h5")].map((h) => h.textContent), ["What the article states", "What the article shows for it"]);
  assert.equal(okBoxes.querySelector(".box.believe p").textContent, "Microsoft released fixes for CVE-2026-85889.");
  assert.deepEqual([...okBoxes.querySelectorAll(".box.says p")].map((x) => x.textContent), ["ShownMicrosoft advisory, linked"]);
  assert.doesNotMatch(text(first), /What it leads you to believe/);
});

test("an attributed characterization shows the contrast without becoming a concern (ADR-012)", () => {
  const characterization = claim({
    id: "c1",
    text: "Flávio said Lula used 'friends in the judiciary' to censor the debate.",
    type: "ALLEGATION", support: "ALLEGATION_REPORTED", attribution: "CLEAR",
    evidence_type: "DIRECT_QUOTE", evidence: "direct quote from the live stream",
    concerns: [],
    inference: "That the debate was censored.",
    gap: "The ruling described bars a podium bearing a name and questions to an absent candidate.",
  });
  const r = result({
    assessment: { status: "NO_SIGNIFICANT_CONCERNS", confidence: 0.8, rationale: "Accusations are attributed and the ruling is described.", verification_level: "AI_PRELIMINARY", external_verification: "NOT_PERFORMED" },
    claims: [characterization],
    concerns: [],
  });
  const { panel, root } = mount(r);
  const summary = text(root.querySelector(".panel"));
  assert.match(summary, /No significant concerns/, "the status does not move");
  assert.match(summary, /0 significant concerns/, "nothing is counted as a concern");

  panel.showDetail("claims");
  const item = root.querySelector(".claim");
  assert.equal(item.querySelector(".tag").textContent, "ALLEGATION");
  assert.equal(item.querySelector(".mark").style.background, "rgb(34, 197, 94)", "an attributed characterization is not colored as a concern");
  item.querySelector("button").click();
  const boxes = item.querySelector(".boxes");
  assert.equal(boxes.querySelector(".box.believe p").textContent, "That the debate was censored.");
  const right = [...boxes.querySelectorAll(".box.says p")].map((x) => x.textContent);
  assert.deepEqual(right, [
    "StatedFlávio said Lula used 'friends in the judiciary' to censor the debate.",
    "Showndirect quote from the live stream",
    "Not shownThe ruling described bars a podium bearing a name and questions to an absent candidate.",
  ]);
});

test("tags: one per claim, color matches the claim's dot, never asserts truth", () => {
  const { root, panel } = mount(concerning());
  panel.showDetail("claims");
  const items = [...root.querySelectorAll(".claim")];
  const pairs = items.map((it) => [it.querySelector(".tag").textContent, it.querySelector(".tag").style.color, it.querySelector(".mark").style.background]);
  assert.deepEqual(pairs, [
    ["CONTRADICTION", "rgb(239, 68, 68)", "rgb(239, 68, 68)"],
    ["SUSPICIOUS", "rgb(239, 68, 68)", "rgb(239, 68, 68)"],
    ["NEEDS REVIEW", "rgb(245, 158, 11)", "rgb(245, 158, 11)"],
  ], "tag color always agrees with the claim bucket color");
  for (const it of items) assert.equal(it.querySelectorAll(".tag").length, 1, "exactly one tag per claim");
  assert.doesNotMatch(root.querySelector(".panel").textContent, /\bFACT\b|\bTRUE\b|\bVERIFIED\b/, "no tag claims verification");
});

test("interface in Portuguese: chrome translates, the model's text does not", () => {
  try {
    i18n.setLanguage("pt");
    const { bar, panel, root, el } = mount(concerning(), { article: { author: "Jane Roe" }, onReanalyze: () => {} });
    const summary = text(el);
    assert.match(summary, /Situação Preocupações relevantes/);
    assert.match(summary, /IA PRELIMINAR · NENHUMA VERIFICAÇÃO EXTERNA REALIZADA/);
    assert.match(summary, /Principais achados/);
    assert.match(summary, /Transparência das fontes/);
    assert.match(summary, /Inspecionar afirmações \(3\)/);
    assert.match(summary, /Analisar de novo \(consome tokens\)/);
    assert.match(summary, /Enquadramento político possível · Moderada/);
    // The model's own text is left exactly as it came back.
    assert.match(summary, /The headline claims proof the body withdraws/);
    assert.match(summary, /The minister diverted funds to a foundation\./);

    panel.showDetail("claims");
    const p = root.querySelector(".panel");
    assert.deepEqual([...p.querySelectorAll("button.tab")].map((b) => b.textContent), ["Visão geral", "Afirmações", "Evidências", "Enquadramento", "Sobre"]);
    assert.deepEqual([...p.querySelectorAll(".claim .tag")].map((x) => x.textContent), ["CONTRADIÇÃO", "SUSPEITO", "REVISAR"]);
    p.querySelectorAll(".claim button")[1].click();
    assert.deepEqual([...p.querySelectorAll(".claim")[1].querySelectorAll(".box h5")].map((h) => h.textContent), ["O que leva você a acreditar", "O que de fato diz"]);
    assert.deepEqual([...p.querySelectorAll(".claim")[1].querySelectorAll(".box.says .k")].map((k) => k.textContent), ["Afirma", "Mostra", "Não mostra"]);
    assert.equal(p.querySelectorAll(".claim")[1].querySelector("dt").textContent, "Dentro do artigo");

    bar.setResult(concerning(), {});
    assert.match(bar.root.querySelector(".bar").textContent, /Preocupações relevantes/);
  } finally {
    i18n.setLanguage("en");
  }
});

test("summary shows the article profile when present, and nothing for older results (ADR-015)", () => {
  const withProfile = result({ article: { type: "FACT_CHECK", thesis: "It is false that the town had no covid-19 deaths.", thesis_support: "NOT_SUPPORTED", thesis_note: "Only the headline was read; no checking is shown.", other_side: "NOT_APPLICABLE" } });
  const { root } = mount(withProfile);
  const summary = text(root.querySelector(".panel"));
  assert.match(summary, /About the text Type of text Fact-check Main conclusion It is false that the town had no covid-19 deaths\. Not backed by the article Only the headline was read/);
  assert.doesNotMatch(summary, /Other side/, "no accusation, no other-side line");

  const accused = result({ article: { type: "NEWS", thesis: "t", thesis_support: "SUPPORTED", thesis_note: "", other_side: "NOT_SOUGHT" } });
  assert.match(text(mount(accused).root.querySelector(".panel")), /Other side No response from the accused party is reported/);

  assert.doesNotMatch(text(mount(result()).root.querySelector(".panel")), /About the text/, "results from before 2.4 show no profile");

  const hostile = result({ article: { type: "NEWS", thesis: "<img src=x onerror=alert(1)>", thesis_support: "UNCLEAR", thesis_note: "<b>x</b>", other_side: "UNCLEAR" } });
  const h = mount(hostile).root.querySelector(".panel");
  assert.equal(h.querySelector("img"), null, "model text is rendered as text");
  assert.match(text(h), /<img src=x onerror=alert\(1\)>/);
});

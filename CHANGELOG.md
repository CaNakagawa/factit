# Changelog

## Unreleased

- **Bar errors say what to do next**: a failed analysis showed the raw
  error kind (`Analysis failed (rate_limit): ...`) and offered **Retry**
  for almost everything, including `not_found` (wrong model or base URL)
  and `invalid_request`, which retrying cannot fix. The bar now leads
  with a short, translated next step and keeps the provider's message in
  parentheses; the kind slug stays in the console log. **Open settings**
  is offered for `config`, `auth`, `not_found`, `invalid_request` and
  `invalid_response`; **Retry** for transient and model-output errors.
  The clickable pointer cursor is also cleared when the bar leaves the
  result state. Covered by `tests/unit/top-bar.test.js`
- **Model output parsing survives extra code blocks**: `parseModelJson`
  replaced the whole reply with the first fenced block it found, so a
  reasoning model that emits a scratch code block before the JSON
  answer, or adds a note in a fenced block after it, returned no result
  and the analysis failed as `invalid_output`. Every fenced block is now
  tried in order and the raw reply is scanned as a fallback, with the
  existing balanced-object scan preferred for text outside a fence.
  Covered by `tests/unit/analysis.test.js`
- **Selective evidence**: `SELECTIVE_EVIDENCE` (moderate) was in the
  schema from 2.1 but no question asked for it. Question 7 now names it
  — next to `CONCLUSION_CONFLICTS_WITH_EVIDENCE` for a conclusion that
  contradicts or goes beyond the article's own evidence — for the
  article whose own text reports evidence on both sides (a result that
  failed or did not change, an adverse event, a stated limitation) while
  the headline, lead or conclusion presents only the supporting side.
  The qualifying evidence must be in the article itself: a one-sided
  piece that mentions no counter-evidence is not selective evidence, an
  omitted external fact stays `MATERIAL_MISSING_CONTEXT` only on
  question 9's test, a headline contradicting the body stays a question
  5 contradiction, and `gap` names both sides as the article states
  them. Prompt 2.8.0, no schema change
- **The bar's live region stays mounted**: `render()` replaced the whole
  `.main` row (`main.replaceChildren`), which detached the `role="status"`
  element and re-inserted it on every state change — a screen reader may
  then miss the announcement this region exists for. The status sentence
  and the controls now live in two persistent containers inside the bar
  and each state swaps only their children. Covered by
  `tests/unit/top-bar.test.js`
- **Settings update no longer wipes values left undefined**: `update(patch)`
  promised that an undefined field keeps the stored value, but spreading the
  patch let an explicit `undefined` override it, so a patch built with
  optional fields reset the saved API key to `""` and the provider to the
  default. Undefined entries and non-object patches are now ignored; an
  explicit `""` still clears the field, as **Remove key** relies on. Covered
  by `tests/unit/settings.test.js`
- **Citation identity**: `INVALID_CITATION` (significant) was in the
  schema from 2.1 but no question asked for it. Question 3 now checks
  the citation against the link the article gives: when the article's
  own words call a source one thing (year, author, organization, title
  or document type) and the link's visible text or address path plainly
  says another, the claim carries `INVALID_CITATION` with the conflict in
  `gap`. A homepage, summary, secondary report, short link, moved page,
  opaque URL or missing link is not invalid by itself, and never fetching
  or guessing a page's contents is stated; a mismatch between the
  article's description of what a source says and the claim stays
  `SOURCE_CLAIM_MISMATCH`. Prompt 2.7.0, no schema change
- **The bar announces its status, not its buttons**: `role="status"` sat on
  the whole bar, so with its implicit `aria-atomic="true"` every update made
  a screen reader read the buttons and the label as part of the message
  ("…Analyze AI preliminary"), and the announcement could move focus to a
  control. The live region is now the status sentence alone; Analyze, Set up
  API key, Try again, Retry, Open settings, Details and the AI-preliminary
  label are siblings after it, still reachable by Tab and unchanged in
  place. The coloured status dot is marked decorative, because the sentence
  next to it already states the status in words
- **Misleading statistics**: question 6 of the analysis prompt asked only
  whether statistics were "consistent and without misleading comparison",
  so the `MISLEADING_STATISTIC` code was never requested. The prompt now
  names the presentation mechanisms that are visible in the article's own
  numbers — a relative change with no base value, a rate with no
  reference class, a comparison the text itself shows is not comparable
  (or that starts from a value it calls unusual), and significance read
  as size or certainty — and asks for `MISLEADING_STATISTIC` with the
  mechanism in `gap`. The article's own figures contradicting each other
  stays `NUMERICAL_INCONSISTENCY`. Prompt 2.6.0, no schema change
- **Keyboard and screen-reader access to the details panel**: the panel
  is now a labelled dialog that takes focus when it opens, closes with
  **Escape**, and returns focus to the control that opened it
  (WCAG 2.4.3). The detailed-analysis tabs are a proper tablist:
  Left/Right/Home/End move between tabs, each tab controls a labelled
  tabpanel, and the interface-language setting translates the dialog's
  accessible name too.
- **Background worker message surface under test**: who may ask the worker
  for what (a page cannot trigger a provider call or read the cache and
  usage totals; an extension page cannot submit an article; another
  extension is ignored), that the content script receives only the
  interface language and a key-present flag, that a keyless analysis never
  makes a request, and that a full analysis sends the key to the provider's
  own origin only, never into a log or the request body. Covered by
  `tests/unit/background.test.js` with no browser, where before only the
  headless-Chromium smoke test exercised it
- Fixed: posts on Substack (and any site whose article container has a
  class such as `newsletter-post`, `share-…` or `related-…`) were reduced
  to a single reader comment and refused as too short. The noise filter
  matched the article's own container. A node that holds at least half
  of the page's running text (leaf blocks, whether `<p>` or `<div>`) is
  now kept as the article, so CMS layouts that render every paragraph as
  a `<div>` are read too; real sign-up boxes and share widgets are still
  removed.
- Analysis now says what kind of text it read (news, opinion, analysis,
  fact-check, sponsored content, press release) and applies the
  expectations that fit: a fact-check must show how it checked, a
  column may opine without sources but not state facts without them, a
  sponsored piece is the sponsor's claims. Shown in the summary under
  **About the text** (ADR-015)
- **Main conclusion**: what the article as a whole wants the reader to
  conclude, and whether its own body backs it. A conclusion the body
  does not back is a concern (moderate)
- **Other side**: for accusations against an identifiable party, whether
  their response was sought. Information only, never a concern
- The model is told today's date, so it can tell an old article from a
  current one (`analyzed_on`, day precision, in the article data only)
- **Citation fidelity**: when the article describes what a cited source
  says, the analysis now checks that the description supports the claim.
  A description that is narrower, opposite or stretched by the claim is
  `SOURCE_CLAIM_MISMATCH` (significant); a source merely named without
  being described is not a mismatch. Prompt 2.5.0
- Evaluation set: `eval/` measures each prompt version against fixed
  cases with expected outcomes. Four synthetic cases are versioned; real
  articles are captured from pages saved in your own browser and stay
  local. `node eval/run.mjs --dry` estimates the cost; `--yes` runs it
- Schema 2.4, prompt 2.4.0. The system prompt grows about 25% (~3,400
  tokens)
- Anthropic: the default model is now `claude-opus-5-5`, newer and
  cheaper than `claude-opus-5` ($4 / $20 against $5 / $25 per 1M tokens).
  Prices for `claude-opus-5-5` and `claude-sonnet-5-5` are pre-filled.
- Test connection gives the model 256 output tokens instead of 16:
  current Claude models always reason first and could spend 16 tokens
  before writing anything, failing the check.
- Prompt 2.3.1: a statement asserted as fact with nothing shown must say
  what is missing, so its concern no longer appears without an
  explanation.
- Privacy: the content script no longer prints the full analysis result
  (which can quote the article) to the page console; it prints a
  one-line summary. Settings now say that cached analyses can quote
  claims from the article.
- ARCHITECTURE.md describes the provider interface as implemented
  (ADR-004) and points to the current analysis model.
- Smoke test: the check on what the content script receives from
  settings now allows the `hasApiKey` boolean added in the no-key bar
  change, and still rejects anything else.
- Security: `chrome.storage.local`, which holds the API key, is now
  limited to the background worker and extension pages
  (`setAccessLevel` `TRUSTED_CONTEXTS`). Content scripts never used it,
  but by default they could read it (audit finding SEC-SECRETS-001). The
  smoke test checks it from the content script's world.
- Without an API key the bar no longer offers **Analyze** only to fail
  with "Analysis failed (config)": it says to add a key and offers **Set
  up API key**. The background tells the content script only whether a
  key is needed and saved (a yes/no), never the key.
- Bar: the close button is a 24px target with a focus outline; on narrow
  screens the brand gives its room to the message, and a truncated error
  keeps its full text as a tooltip.
- Settings: "Automatic (browser language)" follows the interface
  language instead of always showing Portuguese, and **Remove key** is
  disabled until a key is saved.

## 1.6.1 - 2026-10-20

- Fixed: a page whose body had not rendered yet (or sits behind a gate)
  was analyzed from its menu and headline, and could report **No
  significant concerns** about text that was never read. A read under
  600 characters or 3 paragraphs is now refused: the bar says not enough
  of the article was read, offers **Try again**, and sends nothing to the
  provider (ADR-014)

## 1.6.0 - 2026-10-03

- Fixed: the bar could read **No significant concerns** over a claim
  list the panel had already flagged. A statement the article asserts
  as fact while naming no source and showing nothing now carries
  `UNSUPPORTED_ASSERTION`, and a claim the article contradicts carries
  `INTERNAL_CONTRADICTION`, so the status, counters, key findings and
  claim colour can no longer disagree (ADR-013)
- Analysis is more demanding about unsourced assertion, explicitly in
  opinion, commentary and almanac pieces: the opinion itself is never a
  concern, a factual statement inside one still is
- Restored the side-by-side comparison for every claim. It now has two
  modes: **contrast** where the wording invites a reading the text does
  not establish, **comparison** otherwise - what the article states
  next to what it shows for it
- Unchanged: attributed reporting, reported allegations and plain
  uncertainty still move nothing, and Fact It not having verified
  something is still never a concern (ADR-008)
- Schema 2.3, prompt 2.3.0. Cached results are re-validated on read, so
  the status correction applies without spending tokens

## 1.5.0 - 2026-10-03

- Analysis classifies the kind of statement before judging it: new
  claim types INTERPRETATION, RECOMMENDATION and PREDICTION, with
  neutral tags. Advice such as "enable MFA" is no longer treated as a
  factual claim the article failed to prove (ADR-012)
- A headline that attributes a characterization ("X says Y censored
  Z") is reported, not flagged. When the body describes the act being
  characterized, the claim now carries the contrast - what the wording
  invites you to take away, next to what the article documents -
  while the status, counters and colour stay unchanged (ADR-012)
- The two boxes are drawn only when there is a real contrast. An
  ordinary claim no longer renders "What it leads you to believe"
  repeating itself with a disclaimer
- Every concern candidate must now pass a SPECIFIC + MATERIAL +
  EXPLAINABLE test, and the prompt lists what is never a concern by
  itself, including the model disagreeing with the conclusion
- Analysis also checks that conclusions stay proportional to the
  evidence the article presents (correlation as causation, one case
  generalized, possibility as certainty)
- Schema 2.2, prompt 2.2.0. Cached 2.1 results stay valid and are not
  re-analyzed

## 1.4.0 - 2026-09-30

- Claims: two boxes contrasting **what it leads you to believe** with
  **what it actually says** (the literal statement, what the article
  shows, what it does not), in the expanded claim and in the Evidence
  tab's side-by-side (ADR-010)
- Claims carry one tag: CONTRADICTION, SUSPICIOUS, NEEDS REVIEW,
  UNSOURCED, ALLEGATION, OPINION, UNCLEAR, DOCUMENTED, SOURCED,
  REPORTED. Tags describe the article, never the truth of a claim;
  there is no FACT tag (ADR-009)
- Settings: **Interface language** (Automatic / English / Português).
  Analysis text still follows the language of the article (ADR-011)
- Both features are derived from the existing analysis: no schema or
  prompt change, no extra tokens
- UI: the top bar no longer covers the page; the page is pushed down
  by the bar's height while it is shown and restored on dismiss

## 1.3.0 - 2026-09-18

- Product direction (ADR-008): concern detection replaces verification
  absence as the warning model. "Needs external verification" is gone;
  external verification is metadata shown once. Status is derived from
  concerns only: No significant concerns / Review recommended /
  Significant concerns. No percentage score.
- Schema 2.1 / prompt 2.1.0: within-article support levels incl.
  ALLEGATION_REPORTED, attribution, source transparency, concern codes
  with severity, strict material-missing-context, topic is not
  framing, compact records for ordinary claims (about half the output
  tokens again on an ordinary article)
- UI: banner shows the status; summary shows status, counters (claims,
  significant concerns, observations, contradictions), key findings,
  source transparency, framing; claims are green unless they carry a
  concern
- Cached 2.0 / 1.x results migrate on read; verification codes dropped

## 1.2.0 - 2026-09-18

- Progressive disclosure: thin banner (article support %, N need
  review) -> Summary panel (score, confidence, AI PRELIMINARY notice,
  three counters, key findings, possible framing, actions) -> Detailed
  analysis tabs (Overview, Claims, Evidence, Framing, About)
- Schema 2.0 (claim-centric, ADR-007): within-article support levels,
  evidence types, per-claim issue codes, possible reader inference,
  observable framing characteristics; explicit
  external_verification: NOT_PERFORMED
- Prompt 2.0.0: each fact requested once; roughly half the output
  tokens on the same article
- Terminology: "Supported within article" everywhere; highlights are
  "Supported in article" vs "Needs review" (allegation / weak source /
  missing context / evidence gap / external verification required);
  "possible reader inference" replaces "leads the reader to"
- Cached 1.x results migrate on read and are marked; Re-analyze
  offered
- Token accounting, cost, provider/model/prompt metadata moved to the
  About tab

## 1.1.0 - 2026-09-18

- Panel: one-line rationale under the factual support label ("well
  supported because..."); per-claim explanations now also cover
  supported claims (prompt 1.2.0, schema 1.2)
- Panel: token usage per request and estimated cost when prices are
  set; settings page gets price fields (pre-filled for Anthropic
  models), running usage totals and a reset
- Older cached results keep working (schema 1.0-1.2 accepted)

## 1.0.0 - 2026-09-18 - MVP

First usable release. Chromium extension, Manifest V3, BYOK.

- Local article extraction (Mozilla Readability, vendored) with noise
  removal; deterministic ArticleDocument with content hash (schema 1.0)
- Providers: OpenAI, Anthropic, OpenAI-compatible (DeepSeek, Gemini,
  Ollama, LM Studio, ...) behind one adapter interface; one automatic
  retry on transient errors; no redirects; capped responses
- Analysis engine: versioned prompt (1.1.0), strict AnalysisResult
  validation (schema 1.1), always AI_PRELIMINARY
- Fact It bar: factual support meter (blue -> red), confidence,
  claim/flag counts, preliminary label; inactive until Analyze
- Details panel: conclusion, Highlights (strengths vs concerns),
  side-by-side (what the article says vs what is missing / implied),
  claims, flags, framing, provenance
- Local cache by content hash with explicit Re-analyze
- Settings page: provider, key, model, base URL, test connection,
  cache management
- Security hardening pass with adversarial tests (see SECURITY.md)

Explicitly not included (later phases): Evidence Engine, community,
accounts, reputation, any Fact It backend.

## 0.1 - 0.9 - 2026-09-17

Development milestones V0.1 (extension shell) through V0.9 (security
hardening); see git history and DECISIONS.md (ADR-001 to ADR-006).

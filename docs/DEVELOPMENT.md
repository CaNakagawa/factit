# Fact It - Development

## Requirements

- Chromium or Google Chrome (Manifest V3, Chrome 88+)
- Node.js 20+ (tests and vendoring only; the extension itself has no
  build step)

```bash
npm install
```

installs dev-only dependencies: `@mozilla/readability` (source of the
vendored extraction library) and `jsdom` (extraction tests).

## Load the extension (unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select the `extension/` directory of this repository.

The extension appears as **Fact It** with no errors shown on its card.

After editing files under `extension/`, click the reload icon on the
extension card. Pages that already have the content script need a
reload as well.

## Verify

Service worker:

1. On `chrome://extensions`, click **Service worker** on the Fact It
   card. A DevTools window opens for the worker.
2. With that window still open, click the reload icon on the card.
   The console shows `[Fact It] service worker installed (update)`.

The console is empty if you open it after installation: `onInstalled`
runs once, the worker then goes idle (`service worker (Inactive)`),
and waking it by clicking the link does not run `onInstalled` again.
Messages logged before DevTools attached are not replayed.

Content script:

1. Open any normal `http://` or `https://` page.
2. Open DevTools > Console.
3. The console shows `[Fact It] content script loaded: <url>` followed
   by `[Fact It] service worker responded: {type: "FACTIT_PONG", ...}`.

Content scripts do not run on `chrome://` pages, the Chrome Web Store,
or `file://` URLs.

Article extraction and normalization:

1. Open a news article or blog post.
2. The page console shows `[Fact It] article: {title, author,
   published_at, language, content_chars, truncated, links, images,
   content_hash}`. Only this summary is logged, never the article text.
3. On pages that do not look like an article (search results, home
   pages, dashboards) it shows `no article detected`. That is a valid
   result, not an error.

To inspect the full ArticleDocument (docs/ARTICLE_SCHEMA.md), open the
service worker console and run:

```js
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) =>
  chrome.tabs.sendMessage(tab.id, { type: "FACTIT_EXTRACT" }, console.log));
```

Settings page:

1. On `chrome://extensions`, open **Details** on the Fact It card.
2. Click **Extension options**. The settings page opens in a new tab.

Provider connection:

1. On the settings page choose a provider, paste an API key (or, for an
   OpenAI-compatible server, enter its base URL and model) and click
   **Test connection**. The settings are saved first, then the
   background worker sends a tiny request and reports the model that
   answered, or an error kind (`config`, `auth`, `network`,
   `rate_limit`, ...) with the provider's message.
2. The key is never displayed again after saving. **Remove key** clears
   it.

Provider requests are made only by the background worker; the settings
page and content scripts never call providers directly.

Interface language:

- Settings has **Interface language**: Automatic (browser), English or
  Português. It applies to Fact It's own interface only; the analysis
  text stays in the language of the article.
- Strings live in `extension/ui/i18n.js`, keyed by the English source,
  so a missing translation shows English rather than an identifier.
  Static settings-page text is marked `data-i18n` and translated on
  load and on change.
- The content script asks the background for the language
  (`FACTIT_UI_PREFS`) on load and before each analysis; the rest of the
  settings never leave the privileged context. A page already open when
  the setting changes keeps its language until it is reloaded or the
  next analysis runs.

Cost estimation:

- Settings has optional *price per 1M input / output tokens (USD)*.
  Anthropic models are pre-filled from the list prices in
  `providers/pricing.js`; other providers are typed in by the user.
- Every reply (fresh or cached) carries `cost` computed from the
  request's `usage` and the current prices; the panel shows it.
- The background keeps running totals (`usage_totals` in
  storage.local: requests, tokens, estimated cost) shown on the
  settings page with a reset. Requests made without prices add tokens
  but no cost.

Fact It bar and analysis:

1. Open an article. A thin dark bar appears at the top of the page:
   `Fact It · Not analyzed · [Analyze] · AI preliminary`. It appears
   only where an article was detected; nothing has been sent anywhere
   yet.
2. Click **Analyze** in the bar. This is the only action that calls the
   provider. The **Fact It** toolbar button (pin it via the extensions
   menu if hidden) never analyzes: it shows the bar if it was hidden,
   and once a result exists it opens/closes the details panel. The bar
   shows a spinner, then the result: a support meter, `Factual support: <label>`, confidence
   and claim/flag counts, and the tag `AI preliminary · not externally
   verified`. Labels are descriptive (Well / Partially / Weakly
   supported, Insufficient support), never verdicts.
3. The page console still logs `[Fact It] analysis result:` with the
   full AnalysisResult (docs/ANALYSIS_SCHEMA.md).
5. Errors show in the bar with a plain-language next step and the
   provider's message (`Analysis failed — <next step> (<message>)`); the
   internal error kind stays in the console log. **Retry** for transient
   and model-output errors, **Open settings** for configuration, key,
   model or endpoint errors (`config`, `auth`, `not_found`,
   `invalid_request`, `invalid_response`). ✕ hides the bar for this page load.
6. After a result, click **Details** (or the bar). Level 2, the
   **Summary**, opens first: the status with its meaning and rationale,
   analysis confidence, four counters (claims analyzed, significant
   concerns, observations, contradictions), the AI PRELIMINARY notice
   (one place; metadata, not a concern), key findings (concerns only,
   or the "no significant concerns" line), observable source
   transparency, possible framing, and the actions **Inspect claims**,
   **Detailed analysis**, **Re-analyze (uses tokens)**.
7. **Detailed analysis** (level 3) has tabs: Overview (rationale,
   summary, highlights "Concerns" / "Ordinary reporting, no concern"),
   Claims (each row carries one tag - CONTRADICTION, SUSPICIOUS, NEEDS
   REVIEW, UNSOURCED, ALLEGATION, OPINION, UNCLEAR, DOCUMENTED, SOURCED,
   REPORTED - and is green unless it carries a concern; expanding shows
   the two boxes, "What it leads you to believe" vs "What it actually
   says", then status within the article, type, attribution, article
   evidence, evidence type, concerns, what is missing, possible reader
   inference, external verification as metadata; plus article-level
   concerns), Evidence
   (evidence-type profile and side-by-side rows for claims with
   concerns only: article says / evidence presented / what may be
   missing / possible reader inference), Framing (observed
   characteristics), About (verification level, provider, model,
   prompt and schema versions, time, tokens, estimated cost, cache
   source, migration note). All views derive from the same claim
   records (ui/derive.js). ✕ or Details closes the panel.

Analysis runs only when you click **Analyze** (ADR-006); nothing is
sent to a provider on page load or on toolbar clicks. Once a page has a
result, only **Re-analyze (uses tokens)** in the panel runs it again.

Local cache:

- On load, the content script sends the article's content hash to the
  background, which returns a stored result if there is one. The bar
  then shows the result immediately with `from cache`; the panel's
  provenance line says `shown from local cache`. No provider call.
- Results are stored in `chrome.storage.local` under
  `analysis:<hash>` (result + cached_at) with an `analysis_index` for
  LRU eviction (max 200 entries). Article text is never stored.
- A changed article has a different hash and starts idle. A different
  provider or model does not invalidate a cached result; the panel
  shows which model produced it, and Re-analyze replaces it.
- The settings page shows the entry count and has **Clear analysis
  cache**.

The bar and the panel live in one closed shadow root on
`document.documentElement` (`#factit-bar-host`, `data-factit-state` =
idle | loading | result | error | no-article, `data-factit-panel` =
open | closed, `data-factit-view` = summary | detail:<tab>). Page CSS cannot restyle them and page scripts cannot
read them. All text is set via `textContent`; model output is never
rendered as HTML.

## Tests

Unit tests (no browser required):

```bash
npm test
```

Browser smoke test (loads the unpacked extension in headless Chromium
and checks the service worker, content script and settings page):

```bash
npm run test:smoke
```

Package for distribution (runs the unit tests, then zips
`extension/` into `dist/factit-<version>.zip`):

```bash
npm run package
```

Regenerate the icons from the inline SVG in `scripts/make-icons.mjs`
(needs Chromium, like the smoke test):

```bash
npm run icons
```

The smoke test needs a Chromium build that honours `--load-extension`.
Branded Google Chrome 137 and later ignores that flag, so the test
defaults to the `chromium` binary. Point it elsewhere with
`FACTIT_BROWSER=/path/to/chromium npm run test:smoke`.

## Vendored code

`extension/vendor/` holds a committed copy of Mozilla Readability
(Apache-2.0). Content scripts cannot be ES modules and the project has
no bundler, so the files are shipped as classic scripts. Never edit
them by hand; bump the pinned version in `package.json` and run:

```bash
npm run vendor
```

`tests/unit/vendor.test.js` fails if the copies drift from
`node_modules`.

## Permissions

SECURITY.md requires a documented reason for every permission.

Current state (1.4.0):

| Manifest key         | Value                          | Reason |
|----------------------|--------------------------------|--------|
| `permissions`        | `["storage"]`                  | `chrome.storage.local` holds the provider settings and API key (V0.4) and the analysis cache (V0.8). Not encrypted; stated on the settings page. |
| `action`             | toolbar button                 | Not a permission. Shows the bar / toggles the panel; `chrome.action.onClicked` provides the tab id without the `tabs` permission. |
| `icons`              | `icons/icon-*.png`             | Not a permission. Generated by `npm run icons`. |
| `host_permissions`   | not declared                   | Provider requests from the background worker work without it: Chrome grants host access for the content-script match patterns below, which already cover every http/https origin. Verified in `tests/integration/smoke.mjs` against a non-CORS local server. |
| `content_scripts[].matches` | `http://*/*`, `https://*/*` | Fact It analyses ordinary web pages, so the content script must be able to run on any http/https page. `<all_urls>` is deliberately not used; it would also cover `file://` and other schemes. Chrome shows this as "Read and change all your data on all websites" at install time. |

Any addition must be justified here and reflected in
`tests/unit/manifest.test.js`.

## Layout

```
extension/
  manifest.json
  background/service-worker.js   privileged context; future provider calls
  content/content-script.js      runs on pages; never receives API keys
  content/extractor.js           Readability-based article extraction
  content/normalize.js           extraction -> ArticleDocument (+ hash)
  utils/hash.js                  SHA-256 via WebCrypto
  analysis/schema.js             AnalysisResult enums, limits, output shape
  analysis/prompt.js             PROMPT_VERSION, buildPrompt(article)
  analysis/validator.js          parse + validate model output
  analysis/engine.js             analyzeArticle(article, provider)
  ui/i18n.js                     interface language (en, pt) + t()
  ui/derive.js                   buckets, tags, labels, counters, findings, two boxes (pure)
  ui/top-bar.js                  Fact It bar (closed shadow root)
  ui/panel.js                    summary + detailed tabs (same root)
  providers/provider.js          registry + createProvider (common interface)
  providers/common.js            ProviderError, redaction, HTTP round trip
  providers/openai.js            adapters (also anthropic.js,
                                 openai-compatible.js)
  storage/settings.js            provider settings + key (storage.local)
  storage/cache.js               analysis cache by content hash (LRU)
  vendor/                        committed copy of Mozilla Readability
  options/                       settings page (options_ui, ES module)
  icons/                         generated PNG icons
scripts/vendor-readability.mjs   refreshes extension/vendor/
scripts/make-icons.mjs           regenerates extension/icons/
scripts/package.mjs              builds dist/factit-<version>.zip
tests/
  unit/                          node:test + jsdom, hermetic
  unit/security.test.js          adversarial cases per SECURITY.md table
  unit/background.test.js        worker message access control, vs a fake chrome
  fixtures/                      HTML pages used by tests
  integration/smoke.mjs          headless Chromium smoke test
```

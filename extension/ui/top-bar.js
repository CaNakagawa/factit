// Fact It - top bar (schema 2.1, concern status).
//
// Thin indicator injected at the top of the page. Classic script running
// in the content-script world; exposes FactIt.createTopBar.
//
// The bar does not cover the page: while it is shown, the page is pushed
// down by the bar's height (margin-top on <html>), and restored on dismiss.
//
// The primary indicator is the CONCERN STATUS: the strength of warning
// signals detected in the content. Never a truth verdict, never political
// or ideological neutrality, and never "Fact It did not verify this".
//
// Security: everything lives in a closed shadow root so page CSS and
// scripts cannot restyle or read it. All dynamic text - which comes from
// an untrusted model - is set with textContent, never as HTML.

(function (root) {
  const HOST_ID = "factit-bar-host";
  // Interface language (ui/i18n.js); analysis text is never translated.
  const t = (str, vars) => {
    if (root.FactIt && root.FactIt.i18n) return root.FactIt.i18n.t(str, vars);
    return vars ? String(str).replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m)) : str;
  };
  const PRELIMINARY_LABEL = () => t("AI preliminary · not externally verified");
  const BAR_HEIGHT = 28;

  // What the reader can do about each failure kind (kinds come from
  // providers/common.js ERROR_KINDS and analysis/engine.js AnalysisError).
  // The kind slug stays diagnostic (console log); the bar says what to do
  // next. A kind without a hint shows its message alone; unknown kinds are
  // offered Retry below.
  const ERROR_HINTS = Object.freeze({
    config: "Check the provider settings.",
    network: "Check your connection, then try again.",
    auth: "Check the API key in settings.",
    billing: "Check your provider account's credit or plan, then try again.",
    not_found: "Check the model name and base URL in settings.",
    invalid_request: "Check the model and its limits in settings.",
    rate_limit: "Wait a moment, then try again.",
    server: "Try again in a moment.",
    invalid_response: "Check the base URL in settings.",
    invalid_output: "Try again, or choose another model in settings.",
    truncated_output: "Try again, or choose another model in settings.",
    refused: "Try again, or analyze another article.",
  });
  // Failures that are fixed in the settings page, not by retrying the
  // same request: a wrong key, endpoint, model or request shape.
  const SETTINGS_KINDS = new Set(["config", "auth", "not_found", "invalid_request", "invalid_response"]);

  // Wording, colors and buckets come from ui/derive.js (loaded first).
  const derive = () => root.FactIt.derive;

  const STYLE = `
    :host { all: initial; }
    .bar {
      position: fixed; top: 0; left: 0; right: 0; z-index: 2147483647;
      box-sizing: border-box; height: ${BAR_HEIGHT}px; padding: 0 10px;
      display: flex; align-items: center; gap: 12px;
      background: #1f2933; color: #f5f7fa;
      font: 13px/1 system-ui, -apple-system, "Segoe UI", sans-serif;
      box-shadow: 0 1px 3px rgba(0,0,0,.4);
    }
    .brand { font-weight: 700; letter-spacing: .02em; white-space: nowrap; }
    .main { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; }
    /* The live region (below) wraps only the status sentence. Prefixed so it
       cannot reach the panel's own .status row in the same shadow root. */
    .bar .status, .bar .controls { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .label { flex: none; }
    .muted { color: #9aa5b1; }
    @media (max-width: 700px) { .detail, .tag.long { display: none; } }
    .meter { width: 90px; height: 6px; border-radius: 3px; background: #3e4c59; overflow: hidden; flex: none; }
    .meter > span { display: block; height: 100%; width: 0; background: #7fb3c8; }
    .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
    .tag { font-size: 11px; color: #cbd2d9; border: 1px solid #52606d; border-radius: 3px; padding: 2px 6px; white-space: nowrap; }
    button {
      all: initial; cursor: pointer; font: 12px system-ui, sans-serif; color: #f5f7fa;
      border: 1px solid #7fb3c8; border-radius: 3px; padding: 3px 8px; white-space: nowrap;
    }
    button:hover { background: #3e4c59; }
    /* 24x24: the WCAG 2.2 minimum target, inside the 28px bar. */
    button.close {
      border: none; padding: 0; width: 24px; height: 24px; flex: none;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 14px; color: #9aa5b1;
    }
    button:focus-visible { outline: 2px solid #7fb3c8; outline-offset: 1px; }
    /* On a phone the message needs the room more than the name does. */
    @media (max-width: 480px) { .brand { display: none; } }
    .spinner {
      width: 12px; height: 12px; flex: none; border-radius: 50%;
      border: 2px solid #52606d; border-top-color: #7fb3c8; animation: factit-spin .8s linear infinite;
    }
    @keyframes factit-spin { to { transform: rotate(360deg); } }
  `;

  // Original inline margin-top of <html> while the page is pushed down;
  // null when the page is untouched. Keeps the shift idempotent across
  // bar re-creation.
  let pageShift = null;

  function pushPageDown() {
    const html = document.documentElement;
    if (!html || pageShift) return;
    pageShift = {
      value: html.style.getPropertyValue("margin-top"),
      priority: html.style.getPropertyPriority("margin-top"),
    };
    const current = parseFloat(document.defaultView.getComputedStyle(html).marginTop) || 0;
    html.style.setProperty("margin-top", `${current + BAR_HEIGHT}px`, "important");
  }

  function restorePage() {
    const html = document.documentElement;
    if (!html || !pageShift) return;
    if (pageShift.value) html.style.setProperty("margin-top", pageShift.value, pageShift.priority);
    else html.style.removeProperty("margin-top");
    pageShift = null;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /**
   * @param {{ onAnalyze?: Function, onOpenSettings?: Function, onDetails?: Function }} handlers
   */
  function createTopBar(handlers = {}) {
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    const host = el("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "closed" });

    const style = el("style");
    style.textContent = STYLE;
    shadow.append(style);

    const bar = el("div", "bar");
    // No role on the bar itself: role="status" sits on the statusRegion
    // inside .main, so the controls are not part of the announcement.
    // In the result state the whole bar (except buttons) opens the details.
    bar.addEventListener("click", (event) => {
      if (host.dataset.factitState !== "result" || !handlers.onDetails) return;
      if (event.target && event.target.closest && event.target.closest("button")) return;
      handlers.onDetails();
    });
    const main = el("div", "main");
    // The live region holds the status sentence and nothing else. A
    // role="status" container announces its whole contents on every update
    // (aria-atomic), so a button kept inside it would be read out as part of
    // each message and could take focus from a status change (WAI-ARIA 1.2
    // status role; WCAG technique ARIA22). They sit in the sibling
    // .controls container after it instead.
    const statusRegion = el("span", "status");
    statusRegion.setAttribute("role", "status");
    statusRegion.setAttribute("aria-live", "polite");
    statusRegion.setAttribute("aria-atomic", "true");
    const controls = el("span", "controls");
    // Both containers stay mounted for the life of the bar: replacing the
    // live region node itself (for example with main.replaceChildren)
    // removes and re-inserts it on every state change, and a screen reader
    // may then miss the announcement. render() swaps only their children.
    main.append(statusRegion, controls);
    const close = el("button", "close", "✕");
    close.title = t("Hide Fact It on this page");
    close.setAttribute("aria-label", t("Hide Fact It bar"));
    close.addEventListener("click", () => api.dismiss());
    bar.append(el("span", "brand", t("Fact It")), main, close);
    shadow.append(bar);
    (document.documentElement || document.body).append(host);
    pushPageDown();

    // statusNodes are announced (the live region); controlNodes are rendered
    // after it and stay outside the announcement.
    function render(state, statusNodes, controlNodes = []) {
      statusRegion.replaceChildren(...statusNodes);
      controls.replaceChildren(...controlNodes);
      host.dataset.factitState = state;
      // Only the result state opens the details on a click; loading, error
      // and idle must not keep the pointer cursor from a previous result.
      bar.style.cursor = state === "result" && handlers.onDetails ? "pointer" : "";
    }

    function actionButton(label, handler) {
      const button = el("button", "", label);
      if (handler) button.addEventListener("click", () => handler());
      return button;
    }

    const api = {
      root: shadow,
      host,

      setIdle() {
        render("idle",
          [el("span", "text muted", t("Not analyzed"))],
          [actionButton(t("Analyze"), handlers.onAnalyze), el("span", "tag", t("AI preliminary"))]);
      },

      setLoading() {
        render("loading", [el("span", "spinner"), el("span", "text muted", t("Analyzing…"))]);
      },

      // No API key saved yet: offer the setup instead of an Analyze that
      // can only fail.
      setNeedsKey() {
        render("needs-key",
          [el("span", "text muted", t("Add your API key to analyze this page"))],
          [actionButton(t("Set up API key"), handlers.onOpenSettings)]);
      },

      setNoArticle() {
        render("no-article", [el("span", "text muted", t("No article detected on this page"))]);
      },

      // The page was read but there is not enough article text to analyze
      // (still loading, or behind a gate). No status, no tokens.
      setTooShort() {
        render(
          "too-short",
          [el("span", "text muted", t("Not enough of the article was read to analyze it. Wait for the page to finish loading."))],
          [actionButton(t("Try again"), handlers.onAnalyze)],
        );
      },

      /**
       * @param {object} result validated AnalysisResult
       * @param {{ cached?: boolean }} [options]
       */
      setResult(result, options = {}) {
        const d = derive();
        const st = d.status(result);
        const n = d.counts(result);
        const text = d.bannerText(result);
        const color = n.total === 0 ? "#9aa5b1" : st.color;

        const dot = el("span", "dot");
        dot.style.background = color;
        dot.title = st.meaning;
        // Decorative (WCAG 1.4.1): the label states the status in words, so
        // colour is never the only cue, and an aria-atomic live region would
        // otherwise announce the dot as an extra element of every message.
        dot.setAttribute("aria-hidden", "true");

        const label = n.total === 0 ? t("No verifiable claims found") : text.label;
        let detail = n.total === 0 ? t("{word} confidence", { word: d.confidenceWord(result.assessment.confidence) }) : text.detail;
        if (options.cached) detail = detail ? t("from cache · {detail}", { detail }) : t("from cache");

        const labelNode = el("span", "text label", label);
        labelNode.style.color = n.total === 0 ? "" : color;
        const statusNodes = [dot, labelNode];
        if (detail) statusNodes.push(el("span", "text muted detail", detail));
        // Standing label and the Details control: not part of the update.
        const controlNodes = [el("span", "tag long", PRELIMINARY_LABEL())];
        if (handlers.onDetails) controlNodes.push(actionButton(t("Details"), handlers.onDetails));
        render("result", statusNodes, controlNodes);
      },

      /** @param {{ kind?: string, message?: string }} error */
      setError(error) {
        const kind = (error && error.kind) || "unknown";
        const message = (error && error.message) || t("Unknown error");
        if (kind === "config" && /api key/i.test(message)) {
          // A missing key is setup still to do, not a failed analysis.
          api.setNeedsKey();
          return;
        }
        // Lead with the next step, then the provider's own message. The
        // internal kind slug is not shown here (the console log keeps it).
        const hint = ERROR_HINTS[kind] ? t(ERROR_HINTS[kind]) : "";
        const full = hint
          ? t("Analysis failed — {hint} ({message})", { hint, message })
          : t("Analysis failed — {message}", { message });
        const textNode = el("span", "text", full);
        // The bar truncates long messages; the full text stays reachable.
        textNode.title = full;
        const controlNodes = [];
        if (SETTINGS_KINDS.has(kind)) {
          controlNodes.push(actionButton(t("Open settings"), handlers.onOpenSettings));
        } else if (kind !== "extension_reloaded") {
          controlNodes.push(actionButton(t("Retry"), handlers.onAnalyze));
        }
        render("error", [textNode], controlNodes);
      },

      dismiss() {
        host.remove();
        restorePage();
      },
    };

    api.setIdle();
    return api;
  }

  root.FactIt = Object.assign(root.FactIt || {}, { createTopBar });
})(globalThis);

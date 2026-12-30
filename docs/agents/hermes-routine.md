# Fact It Hermes routine: research, tests, improvements

Owner request (2026-11-29): a recurring Hermes routine that researches, tests and improves Fact It, running on
the opencode-go licence.

## How it runs

- **Cron** `Fact It routine (research/tests/improvement)` (id `61b5cf98826c`) on Hermes (main profile), Tuesday,
  Thursday and Saturday at 06:20 UTC (`20 6 * * 2,4,6`). Each run creates **at most one** card on board `projects`
  and dispatches it.
- **Card**: assignee `pmfactit`, project `delivery-factit` (worktree), `--goal --goal-max-turns 15`,
  `--max-runtime 2h`, `--max-retries 2`, pinned `--provider opencode-go --model deepseek-v4.1-flash`,
  idempotency key `factit-routine-<YYYY-MM-DD>`.
- **Rotation by weekday (UTC):** Tue = **research**, Thu = **tests**, Sat = **improvement**. Any other day = no
  routine card.
- **Back-pressure.** No new card is created while an earlier `Fact It routine` card is still open (not
  `done`/`archived`). The run reports the open card instead.
- **Output.** One Forgejo PR per card through AGit (`refs/for/main`). The owner reviews and merges. Hermes never
  merges, deploys or pushes to GitHub.
- The card body is in the section below. On Hermes the cron reads it from
  `~/.hermes/routines/factit-card.md`, a copy of this section. Keep the two in sync.

## Card body

<!-- BEGIN CARD BODY -->
# Fact It routine: {{MODE}} ({{DATE}})

You are the Fact It PM (`pmfactit`). Fact It is an open-source Chromium extension that gives a preliminary, AI-assisted read of an article with the user's own API key and no Fact It servers. Today's mode is **{{MODE}}**. Deliver **one** small,
reviewable PR that leaves the project better, or an honest "nothing worth changing" comment.

## 0. Start clean

Do not use the project folder's own `main`, and do not touch its uncommitted or untracked files. In your task
worktree:

```bash
git fetch origin
git switch -C routine/{{DATE}}-{{MODE}} origin/main
npm ci 2>/dev/null || true
```

Read `README.md`, any `AGENTS.md`, `CLAUDE.md` or `plan.md`, and `git log --oneline -15 origin/main`. Read the
comments on earlier `Fact It routine` cards (`hermes kanban --board projects list --json`, then `show`), so you do
not repeat work.

## 1. Mode: research

Pick **one**: (a) the misleading-content signals the extension detects (contradictions, unsupported
headlines, allegations as fact, misleading statistics, missing context, attribution). Compare them with published
fact-checking or misinformation research (IFCN principles, peer-reviewed papers) and improve **one** prompt or
heuristic, with before and after examples written by you. (b) Chrome extension platform changes (Manifest V3, Chrome
Web Store policy) that affect the extension. Fix one gap.

Cite every external source (URL and the date you checked it) in the PR. If you cannot source a claim, leave it out.

## 2. Mode: tests

Baseline first: run `npm test` and `npm run test:smoke` (if the smoke test needs a browser that is missing, say so), and record the numbers.

Cover **one** weak spot under `tests/`: the article extraction on a tricky page fixture you write
yourself, result parsing of malformed model output, settings storage, or the API-key handling (the key must never
be logged or sent anywhere except the chosen provider).

If the new test exposes a bug and the fix is small, fix it in the same PR. Otherwise mark the test skipped or
todo and describe the bug in the card comment.

## 3. Mode: improvement

Pick **one**: a UX or accessibility fix in the bar or panel, clearer error messages, a smaller
bundle, or a finding from an earlier routine card.

No new dependencies without a written reason. Keep the diff under about 300 lines.

## 4. Definition of done

- `npm test` and `npm run test:smoke` (if the smoke test needs a browser that is missing, say so) pass. Put the before and after numbers in the PR.
- Open the PR through AGit:

  ```bash
  git push origin HEAD:refs/for/main -o topic=routine-{{DATE}}-{{MODE}} \
    -o title="Fact It routine {{DATE}} ({{MODE}}): <summary>" \
    -o description="<what, why, sources, check results>"
  ```

- Comment on this card with: mode, what changed, the PR URL printed by the push (http://192.168.0.71:3000/naka/.../pulls/N), PR topic, check results, sources, and up to 3 findings for future
  runs.

## 5. Never

- Never use a real API key, and never call a paid AI API. Use mocks in tests.
- Never publish to the Chrome Web Store, and never run `npm run package` for release.
- Never add telemetry, remote code or a Fact It server.
- Never merge, deploy, publish, push to GitHub, or force-push.
- Never read or write `.env*`, keys or tokens, and never print secrets.
- Never change Hermes config, cron jobs or other cards.
- Never invent sources or results. Label anything unverified as NOT VERIFIED.
<!-- END CARD BODY -->

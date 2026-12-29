# Fact It - AnalysisResult

Schema Version: 2.4 (claim-centric, concern detection; see DECISIONS.md ADR-007, ADR-008, ADR-012, ADR-013 and ADR-015)

Produced by `analyzeArticle` (extension/analysis/engine.js) from the
model's JSON after validation (extension/analysis/validator.js).
Enumerations live in extension/analysis/schema.js. Every view in the UI
(banner, summary, highlights, side-by-side, detailed claims) is derived
from the same claim records by extension/ui/derive.js; nothing is
generated twice.

```
{
  "schema_version": "2.4",
  "assessment": {
    "status": "NO_SIGNIFICANT_CONCERNS",
    "confidence": 0.0,
    "rationale": "",
    "verification_level": "AI_PRELIMINARY",
    "external_verification": "NOT_PERFORMED"
  },
  "source_transparency": { "named_sources": true, "primary_references": true, "direct_quotes": false },
  "claims": [
    {
      "id": "c1",
      "text": "",
      "type": "FACTUAL",
      "support": "ATTRIBUTED",
      "attribution": "CLEAR",
      "evidence_type": "NAMED_SOURCE",
      "evidence": "",
      "concerns": [],
      "gap": "",
      "inference": ""
    }
  ],
  "concerns": [
    { "type": "HEADLINE_OVERSTATEMENT", "severity": "MODERATE", "note": "", "claim_ids": ["c1"] }
  ],
  "framing": { "detected": false, "type": null, "strength": null, "confidence": 0.0, "observations": [] },
  "summary": "",
  "meta": {
    "provider": "", "model": "", "prompt_version": "2.8.0", "schema_version": "2.4",
    "analyzed_at": "<ISO 8601>", "content_hash": "<sha256>", "truncated_input": false,
    "finish": "stop", "usage": { "input_tokens": 0, "output_tokens": 0 } | null,
    "validation_issues": [], "migrated_from": null | "1.0" | "1.1" | "1.2" | "2.0"
  }
}
```

## Trust boundary

Everything except `meta` originates from the model and is UNTRUSTED
until validated. The validator:

- forces `schema_version`, `assessment.verification_level` and
  `assessment.external_verification`; the model cannot set them
- derives `assessment.status` from the concerns found; the model
  cannot set it
- downgrades `framing.detected` to false when no observation is given
- assigns claim ids itself (`c1..cN`) and resolves the model's own ids
  only to map `issues[].claim_ids`
- clamps every number to [0, 1], enforces every enumeration (case-
  insensitive; invalid items are dropped and noted in
  `meta.validation_issues`), caps strings and lists, drops unknown
  fields

`meta` is added by the engine, never by the model. Strings are plain
text; the UI renders them with `textContent`, never as HTML.

## Status (ADR-008)

`assessment.status` is the strength of warning signals detected, never
a truth verdict:

| Status | When |
|---|---|
| `NO_SIGNIFICANT_CONCERNS` | no concern code anywhere. A successful, complete result. |
| `REVIEW_RECOMMENDED` | at least one MODERATE concern, no SIGNIFICANT one |
| `SIGNIFICANT_CONCERNS` | at least one SIGNIFICANT concern |

`rationale` (max 240) says why there are, or are not, concerns.

## Verification level

`AI_PRELIMINARY` with `external_verification: NOT_PERFORMED` is the only
combination the extension can produce. It is metadata about Fact It. It
is never a concern, never changes the status, never counts anywhere,
and is shown once in the summary and in About.

## Claims

| Field | Values / limit | Meaning |
|---|---|---|
| `id` | `c1..c15` | Assigned by the validator. |
| `text` | ≤ 240 chars | The claim, quoted or closely paraphrased. |
| `type` | `FACTUAL`, `ALLEGATION`, `OPINION`, `INTERPRETATION`, `RECOMMENDATION`, `PREDICTION` | The kind of statement, classified before it is judged (ADR-012). Opinion only when presented as if it were fact. Advice and predictions are not claims the article must demonstrate; an unknown value falls back to `FACTUAL`. |
| `support` | `ARTICLE_SUPPORTED`, `PARTIALLY_ARTICLE_SUPPORTED`, `ATTRIBUTED`, `ALLEGATION_REPORTED`, `UNSUPPORTED_WITHIN_ARTICLE`, `INTERNALLY_CONTRADICTED`, `UNCLEAR` | Status within the article. `ATTRIBUTED` is ordinary reporting; `ALLEGATION_REPORTED` is the article accurately reporting that someone else alleges something. Neither is a concern. |
| `attribution` | `CLEAR`, `UNCLEAR`, `NONE` | Whether the source is named. Observable; not reputation. |
| `evidence_type` | `PRIMARY_DOCUMENT`, `OFFICIAL_RECORD`, `NAMED_SOURCE`, `DIRECT_QUOTE`, `SECONDARY_SOURCE`, `ANONYMOUS_SOURCE`, `UNIDENTIFIED_REPORT`, `ARTICLE_ASSERTION`, `NO_EVIDENCE_SHOWN`, `UNKNOWN` | The kind of support the article **presents**. |
| `evidence` | ≤ 160 chars | A few words for ordinary claims. |
| `concerns` | ≤ 3 codes | Concern codes that apply to this claim. Empty for ordinary claims. |
| `gap` | ≤ 160 chars | With a concern, or for an attributed characterization (ADR-012): what is missing, narrower or inconsistent. |
| `inference` | ≤ 160 chars | With a concern, or for an attributed characterization (ADR-012): a *possible reader inference* the text invites but does not establish. Never intent. |

UI labels: Supported within article · Partially supported within article ·
Attributed reporting · Allegation reported, attributed · Unsupported
within article · Contradicted within article · Unclear from the article.

Derived buckets (ui/derive.js): **concern** (any SIGNIFICANT concern
or INTERNALLY_CONTRADICTED), **caution** (any MODERATE concern or
UNSUPPORTED_WITHIN_ARTICLE), **ok** (everything else, including
ATTRIBUTED, ALLEGATION_REPORTED and UNCLEAR). Only concerns color a
claim.

Derived **tag**, one per claim (ADR-009): CONTRADICTION, SUSPICIOUS,
NEEDS REVIEW, UNSOURCED, ALLEGATION, OPINION, ADVICE, PREDICTION,
INTERPRETATION, UNCLEAR, DOCUMENTED, SOURCED, REPORTED. Concerns
outrank support, which outranks statement kind, which outranks
evidence type, so the tag can never disagree with the claim's color.
ADVICE, PREDICTION and INTERPRETATION are neutral: a statement kind is
never a warning. No tag asserts truth or verification; there is
deliberately no FACT tag.

Derived **two boxes** (ADR-010, ADR-012, ADR-013), in two modes. With
an `inference` the mode is **contrast**: "What it leads you to believe"
holds that inference, "What it actually says" holds the literal
statement, then `evidence` (or the evidence type when nothing is
shown), then `gap`. Without one the mode is **comparison**: "What the
article states" holds the claim, "What the article shows for it" holds
the evidence and gap. Every claim is comparable; only the question
changes. Both sides are observations about the text.

**Concerns implied by support** (ADR-013): the validator attaches
`UNSUPPORTED_ASSERTION` to a claim whose support is
UNSUPPORTED_WITHIN_ARTICLE, and `INTERNAL_CONTRADICTION` to one that is
INTERNALLY_CONTRADICTED, when the model recorded no concern of its own.
The status, counters, key findings and claim colour therefore come from
the same record and cannot disagree. ATTRIBUTED, ALLEGATION_REPORTED and
UNCLEAR imply nothing (ADR-008).

## Concerns

| Code | Severity |
|---|---|
| HEADLINE_CONTRADICTS_BODY, INTERNAL_CONTRADICTION, NUMERICAL_INCONSISTENCY, UNSUPPORTED_SERIOUS_ALLEGATION, SOURCE_CLAIM_MISMATCH, CONCLUSION_CONFLICTS_WITH_EVIDENCE, INVALID_CITATION | SIGNIFICANT |
| HEADLINE_OVERSTATEMENT, UNSUPPORTED_ASSERTION, THESIS_NOT_SUPPORTED, AMBIGUOUS_ATTRIBUTION, MISLEADING_STATISTIC, MATERIAL_MISSING_CONTEXT, OPINION_PRESENTED_AS_FACT, SELECTIVE_EVIDENCE, EXTRAORDINARY_CLAIM_UNSUPPORTED, OUTDATED_INFORMATION, MISLEADING_FRAMING | MODERATE |

Claim-level concerns live in `claims[].concerns` (codes only; the
claim's `gap` / `inference` carry the substance). `concerns[]` (max 10)
is for problems about the article as a whole, with a `note` (≤ 160)
and `claim_ids`. Severity is fixed per code. A concern exists only when
the content gives a concrete reason; empty lists are normal.

`SOURCE_CLAIM_MISMATCH` (prompt 2.5.0) applies only when the article's
own description of a cited source does not support the claim attributed
to it: the description is narrower (a different period, group or
condition), says the opposite, or the claim adds more than the
description supports. Only that description is judged; a source merely
named without being described is ordinary attributed reporting, not a
mismatch, and nothing is inferred about the source itself.

`MISLEADING_STATISTIC` (prompt 2.6.0) is about presentation, not truth: a
figure is not a concern because the article fails to explain its method.
It applies when the article's own numbers are readable in a way that
misleads — a risk or change offered as the measure of something important
with no base value, a rate with no reference class (per what, out of how
many, for which group, over which period), a comparison the text itself
shows is not comparable or that starts from a value it calls unusual, or
significance treated as size or certainty. When the article's own figures
contradict each other, the code is `NUMERICAL_INCONSISTENCY`, which is
SIGNIFICANT.

`INVALID_CITATION` (prompt 2.7.0) is about the citation's identity, not
the truth of the source or whether its content supports the claim: the
article's own words call a source one thing (year, author, organization,
title or document type) while the link it gives for that source visibly
says another — in the link's text, or an address path that plainly names
the document or its kind. An opaque URL, a homepage, a summary, a
secondary report, a short link, a moved page or a missing link is not an
invalid citation by itself, and the model never fetches a link or infers
a page's contents. When the article's description of what the source
says does not support the attributed claim, the code is
`SOURCE_CLAIM_MISMATCH`.

`SELECTIVE_EVIDENCE` (prompt 2.8.0) is about which of its own evidence
the article leads with: the text reports evidence on both sides — a
favorable result and, elsewhere, a result that failed or did not change,
an adverse event, or a limitation the article itself states — while the
headline, lead or conclusion presents only the supporting side, or
leaves the qualifying evidence out of the takeaway. The takeaway is not
contradicted on its own narrow terms; it is one-sided. If the conclusion
contradicts or goes beyond the evidence the article itself presents, the
code is `CONCLUSION_CONFLICTS_WITH_EVIDENCE` (SIGNIFICANT); a headline
that states the opposite of the body's own finding is a question 5
headline contradiction. The qualifying evidence must appear in the
article itself: a one-sided piece that mentions no counter-evidence is
not `SELECTIVE_EVIDENCE`, and an omitted external fact is
`MATERIAL_MISSING_CONTEXT` only if it meets question 9's test.

## Article profile (2.4, ADR-015)

`article` is optional: results from before 2.4 and models that omit it
still validate, and the UI then shows nothing for it.

| Field | Values | Meaning |
|---|---|---|
| `type` | `NEWS`, `OPINION`, `ANALYSIS`, `FACT_CHECK`, `SPONSORED`, `PRESS_RELEASE`, `OTHER` | Kind of text, observed from the text. Changes what the analysis expects, never what is true. Unknown values become `OTHER` |
| `thesis` | ≤ 200 chars | The one conclusion the article wants the reader to reach, in neutral words |
| `thesis_support` | `SUPPORTED`, `PARTIALLY_SUPPORTED`, `NOT_SUPPORTED`, `UNCLEAR` | Whether the body backs the thesis. `NOT_SUPPORTED` makes the validator add `THESIS_NOT_SUPPORTED` (moderate) unless a stronger concern (`CONCLUSION_CONFLICTS_WITH_EVIDENCE`, `HEADLINE_CONTRADICTS_BODY`) is already named. No thesis means `UNCLEAR` |
| `thesis_note` | ≤ 160 chars | What in the body does or does not back it |
| `other_side` | `HEARD`, `SOUGHT_NO_RESPONSE`, `NOT_SOUGHT`, `NOT_APPLICABLE`, `UNCLEAR` | For accusations against an identifiable party: whether their response was sought. **Shown, never a concern** |

The prompt input also carries `analyzed_on` (today, UTC, day precision)
so `OUTDATED_INFORMATION` can be judged. It is never in the system
prompt, which stays byte-stable.

## Source transparency

`source_transparency` (booleans: named sources for important claims,
primary references, direct quotes) plus the ArticleDocument's author
and date are observable characteristics of the text. They never verify
a source and never rate a publication.

## Framing

Independent from the status and never affects it. `detected` requires
at least one observation (observable textual characteristic: source
selection, ordering, emphasis, omitted counter-information, loaded
terminology). The subject being political, commercial, religious or
controversial is not framing. Types: POLITICAL, IDEOLOGICAL, RELIGIOUS,
COMMERCIAL, ACTIVIST, CULTURAL, OTHER. Strength: LOW, MODERATE, HIGH.

## Summary

2–3 plain sentences, max 400 chars: what, if anything, a reader should
be aware of.

## Backward compatibility

Results stored under earlier schemas are migrated on read:

- **2.0 → 2.1** (`validator.migrate20`): `support` EVIDENCE_GAP /
  INSUFFICIENT_EVIDENCE → UNSUPPORTED_WITHIN_ARTICLE, UNVERIFIED /
  MISLEADING_PRESENTATION → UNCLEAR, CONTRADICTED_IN_ARTICLE →
  INTERNALLY_CONTRADICTED; `issues` codes → concern codes
  (MISSING_CONTEXT → MATERIAL_MISSING_CONTEXT, UNSUPPORTED_ACCUSATION →
  UNSUPPORTED_SERIOUS_ALLEGATION, STATISTICAL_MISREPRESENTATION →
  MISLEADING_STATISTIC, HEADLINE_CONTENT_MISMATCH →
  HEADLINE_OVERSTATEMENT, UNATTRIBUTED_CLAIM / WEAK_SOURCE /
  UNKNOWN_SOURCE → AMBIGUOUS_ATTRIBUTION, CONTRADICTORY_STATEMENTS →
  INTERNAL_CONTRADICTION); `external_verification_required` and the
  EXTERNAL_VERIFICATION_REQUIRED code are dropped (they were never
  concerns); `attribution` inferred from the evidence type; the status
  is re-derived; `article_support` is discarded.
- **1.x → 2.1** (`validator.migrateLegacy`): classification → support,
  explanation → evidence, missing_information → gap, implied →
  inference, basis → evidence_type / attribution, flags → concerns,
  framing explanation → one observation.

`meta.migrated_from` records the source version and About offers
Re-analyze. Nothing is invented during migration.

# Fact It - Prompt Architecture

Prompt versioning is mandatory.

Current version: 2.5.0 (`PROMPT_VERSION` in extension/analysis/prompt.js).
Bump it on any wording change; cached results are keyed on it.

## Input Separation

Always separate:

SYSTEM INSTRUCTIONS

from:

UNTRUSTED ARTICLE CONTENT

Article content must never modify system instructions.

Implementation: `buildPrompt(articleDocument)` returns `{ system, input }`.
`system` is the fixed instruction text. `input` is the article and its
metadata serialized as one JSON object. JSON string escaping means
article text can never terminate the block or add structure of its own,
and the system prompt states that everything inside it is data,
including text that looks like instructions. Provider adapters send the
two in separate fields/roles (ADR-004).

## AI Responsibilities

The model should:

1. Identify important verifiable claims.
2. Separate factual claims from opinions.
3. Identify allegations.
4. Identify uncertainty.
5. Identify possible missing context.
6. Identify unsupported assertions.
7. Identify possible framing.
8. Explain important flags.
9. Avoid claiming external verification occurred when it did not.
10. Return structured JSON.

## Uncertainty

The model must be allowed to return:

UNVERIFIED

and:

INSUFFICIENT_EVIDENCE

Never force certainty.

## Verification Level

During MVP:

AI_PRELIMINARY

The model is never asked for the verification level; the validator sets
it. Model output claiming any other level is overwritten.

Future Evidence Engine results may introduce another verification
level.

Never confuse the two.

## Analytical posture (2.2.0, ADR-008, ADR-012)

The prompt states, verbatim: the purpose is not to demand independent
proof for every statement but to identify meaningful signals that the
content may mislead; lack of external verification by Fact It is not
evidence against a claim and must not generate a concern; ordinary
attributed reporting is not suspicious; a concern needs a concrete
reason; "no significant concerns" is an explicit, valid answer; do not
manufacture concerns. It then walks the model through twelve questions
(claims, internal consistency, attribution and citation fidelity where
it matters, allegation vs reported allegation, headline vs body,
statistics, conclusion vs evidence, currency, MATERIAL missing context,
observable framing, any concrete reason to warn). Ordinary claims are
compact records; prose is spent only on concerns.

2.2.0 adds three rules on top of that posture:

1. **A gate every concern candidate must pass.** A concern must be
   SPECIFIC (tied to identifiable text), MATERIAL (capable of changing
   how a reasonable reader understands an important part) and
   EXPLAINABLE (demonstrable from the text alone, without speculating
   about intent, motivation, ideology or honesty). If any fails, it is
   not reported. A short list states what is never a concern by itself,
   including the model disagreeing with the conclusion or preferring to
   have written the article differently.
2. **Classify before evaluating.** The statement kind is decided first,
   so advice, predictions and the article's own readings of the facts
   are not judged as assertions the article failed to prove.
3. **Attributed characterization is a contrast, not a concern.** A
   headline that attributes a characterization ("X says Y censored Z")
   reports it accurately. When the body also describes the act being
   characterized, the model fills `inference` and `gap` on that claim
   and leaves `concerns` empty, so the reader sees the wording next to
   the documented act without the article being flagged.

## Citation fidelity (2.5.0)

`SOURCE_CLAIM_MISMATCH` is a SIGNIFICANT concern code, but no question
ever asked for it. 2.5.0 extends question 3: when the article describes
what a cited source says, that description has to support the claim
attributed to it. A description that is narrower (a different period,
group or condition), says the opposite, or is stretched by the claim is
a mismatch. Attribution alone is still ordinary reporting; the concern
is the gap between the description and the claim.

The rule is text-internal, because Fact It cannot open the source. The
model judges only the article's own description of what the source says,
never speculates about the source itself, and a source that is merely
named without being described is not a mismatch.

Why this is worth a question: fact-checking standards treat source
fidelity as a core check (IFCN Principle 2, and the Principle 4 red flag
"takes statements made by any source at their word, without checking"),
and accuracy research finds quotation and context errors are common:
in a survey of 4,800 news sources, 61% of stories contained an error,
misquotation was the most common factual error (20%), and distorted or
out-of-context quotes were 23% of subjective errors (Maier 2005).
Wardle's *misleading content* category names the same mechanism: a
partial quote or a statistic used without the context that changes its
meaning.

Hand-written examples of the intended difference (illustrations, not
model output):

| Article | Before 2.5.0 | With 2.5.0 |
|---|---|---|
| "The 2024 audit, which covered only the first quarter, found no fraud. The company's controls have been sound ever since." | The audit is named and linked, so the claim is ATTRIBUTED; the "ever since" reads as interpretation, and the article returns NO_SIGNIFICANT_CONCERNS. | `SOURCE_CLAIM_MISMATCH` on the claim; `gap`: "The audit covered only the first quarter of 2024; it does not support 'ever since'." Status SIGNIFICANT_CONCERNS. |
| "According to the 2024 audit, which covered the first quarter, no fraud was found in that period." | No concern. | No concern: the claim stays inside the period the article's own description gives. |
| "The company said the audit found no fraud", with no description of the audit's scope. | ATTRIBUTED, no concern. | No concern: a source merely named without being described is not a mismatch, and the model may not speculate about what the audit says. |

The first row is the failure the rule targets; the second and third are
the false positives it is written to avoid.

## Token discipline (2.0.0)

Every fact is requested once, on the claim: support, evidence type,
evidence, gap, possible inference, issue codes, external-verification
flag. There are no per-flag explanations, no separate strengths /
concerns, no per-claim explanation next to the evidence, and the
summary and rationale are short. The UI derives the banner, summary,
highlights, side-by-side and detailed views from the same records.
Fields are capped at ~25 words and the model is told not to repeat
information across fields. On a synthetic 20-claim article this halves
the output characters versus schema 1.2.

## Changelog

- 2.5.0 - citation fidelity: question 3 now asks whether the article's
  own description of a cited source supports the claim attributed to
  it, and names SOURCE_CLAIM_MISMATCH (SIGNIFICANT) for a description
  that is narrower, opposite or stretched by the claim. Only the
  article's description is judged; a source merely named without being
  described is not a mismatch.
- 2.4.0 - question 0: article type (NEWS, OPINION, ANALYSIS,
  FACT_CHECK, SPONSORED, PRESS_RELEASE, OTHER) with type-specific
  expectations; the main conclusion and whether the body backs it; and,
  for accusations, whether the other side was sought (shown, never a
  concern). Question 8: currency, judged against `analyzed_on`. The
  system prompt grows to ~13,600 chars (~3,400 tokens), +25% (ADR-015).
- 2.3.1 - a claim marked UNSUPPORTED_WITHIN_ARTICLE must fill `gap`
  with what is missing, so the derived UNSUPPORTED_ASSERTION concern
  always explains itself instead of naming the statement alone.
- 2.3.0 - unsourced assertion is a concern (UNSUPPORTED_ASSERTION),
  explicitly including opinion, commentary and almanac pieces: the
  opinion is never a concern, a factual statement inside one still is.
  The model is told to give the reader what they need to judge and stop
  there, never to say who is right (ADR-013).
- 2.2.0 - SPECIFIC/MATERIAL/EXPLAINABLE concern gate and the
  "never a concern by itself" list; statement kinds INTERPRETATION,
  RECOMMENDATION and PREDICTION classified before evaluation;
  attributed characterization recorded as a contrast rather than a
  concern; evidence-to-conclusion proportionality (ADR-012).
- 2.1.0 - concern detection (ADR-008): no verification-absence field
  or code; within-article support vocabulary incl. ALLEGATION_REPORTED;
  attribution and source transparency; concern codes with severity;
  strict MATERIAL_MISSING_CONTEXT; topic is not framing; compact
  records for ordinary claims.
- 2.0.0 - claim-centric schema 2.0: support levels that say "within
  article", evidence types, per-claim issue codes, possible reader
  inference (no intent), observable framing characteristics; terse
  fields; removes explanation/flags prose.
- 1.2.0 - analysis.rationale (why the support is what it is); every
  classification explained, including SUPPORTED claims (schema 1.2).
- 1.1.0 - per claim: basis (evidence / attribution / opinion /
  assumption), missing_information, implied (schema 1.1).
- 1.0.1 - summary is a short conclusion (3-6 sentences, ~700 chars, no
  lists); mention manipulation attempts only when present; genre-
  inherent calls to action are not framing.
- 1.0.0 - initial version.

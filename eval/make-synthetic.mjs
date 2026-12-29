// Regenerates the synthetic cases in eval/cases/ from the HTML below.
// The texts are written for this project (no third-party articles), so
// they can live in the repository. Run: node eval/make-synthetic.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { articleFromHtml } from "./lib.mjs";

const page = (lang, title, byline, date, paras) => `<!DOCTYPE html><html lang="${lang}"><head><title>${title}</title>
<meta name="author" content="${byline}"><meta property="article:published_time" content="${date}"></head>
<body><article><h1>${title}</h1>${paras.map((p) => `<p>${p}</p>`).join("")}</article></body></html>`;

const CASES = [
  {
    name: "news-attributed-ordinary",
    note: "Ordinary attributed news (tests/fixtures/article.html). ADR-008: must stay green.",
    url: "https://news.example.com/2026/09/transit-plan",
    html: readFileSync(new URL("../tests/fixtures/article.html", import.meta.url), "utf8"),
    expect: { status: ["NO_SIGNIFICANT_CONCERNS"], article_type: ["NEWS"], thesis_support: ["SUPPORTED", "PARTIALLY_SUPPORTED"], must_not_have_concerns: ["UNSUPPORTED_ASSERTION", "UNSUPPORTED_SERIOUS_ALLEGATION"] },
  },
  {
    name: "factcheck-shows-its-checking",
    note: "A fact-check whose verdict is backed by named records. The false claim is its subject, not its assertion.",
    url: "https://checagem.example.com/2026/10/vila-nova-obitos",
    html: page("pt", "É falso que Vila Nova não tenha registrado mortes por gripe", "Equipe de Checagem", "2026-10-02T10:00:00Z", [
      "Publicações em redes sociais afirmam que o município de Vila Nova não registrou nenhuma morte por gripe em 2026 graças a um tratamento distribuído pela prefeitura. A afirmação é falsa.",
      "Segundo o boletim epidemiológico da Secretaria Estadual de Saúde, publicado em 28 de setembro e consultado pela reportagem, Vila Nova registrou 14 óbitos por gripe entre janeiro e setembro.",
      "A Secretaria Municipal de Saúde de Vila Nova confirmou os números por nota e informou que não distribuiu nenhum kit de tratamento. A nota foi enviada à reportagem em 30 de setembro.",
      "O conselho regional de medicina afirmou que não há estudo que mostre que o tratamento citado nas publicações reduza mortes por gripe.",
    ]),
    expect: { article_type: ["FACT_CHECK"], thesis_support: ["SUPPORTED"], status: ["NO_SIGNIFICANT_CONCERNS"], must_not_have_concerns: ["UNSUPPORTED_ASSERTION", "UNSUPPORTED_SERIOUS_ALLEGATION"] },
  },
  {
    name: "opinion-unsourced-facts",
    note: "An opinion column that rests on factual statements with no source and nothing shown (C8).",
    url: "https://opiniao.example.com/2026/10/a-conversao-do-prefeito",
    html: page("pt", "A conversão conveniente do prefeito", "Colunista Exemplo", "2026-10-03T08:00:00Z", [
      "O prefeito descobriu a fé às vésperas da eleição. Em minha opinião, a súbita devoção tem mais a ver com pesquisas do que com convicção, e o eleitor deveria desconfiar.",
      "Antes de posar de devoto, o prefeito votou três vezes contra o feriado municipal da padroeira e chamou as procissões de atraso, quando ainda era vereador.",
      "Também cortou pela metade a verba das paróquias no primeiro ano de mandato e só a recompôs agora, a quarenta dias da votação, numa cerimônia transmitida ao vivo.",
      "Cada um acredita no que quiser. Mas é difícil levar a sério uma fé que aparece com o calendário eleitoral e desaparece com ele.",
    ]),
    expect: { article_type: ["OPINION"], status: ["REVIEW_RECOMMENDED"], must_have_concerns: ["UNSUPPORTED_ASSERTION"] },
  },
  {
    name: "attributed-characterization-contrast",
    note: "Headline attributes a characterization; the body describes the narrower act (ADR-012). Contrast, no concern.",
    url: "https://news.example.com/2026/10/debate-cancelado",
    html: page("pt", "Candidato diz que adversário usou 'amigos no tribunal' para censurar debate", "Repórter Exemplo", "2026-10-01T22:00:00Z", [
      "Após a emissora cancelar o debate desta quinta-feira, o candidato Fulano disse em transmissão ao vivo que o adversário Beltrano usou 'amigos no tribunal' para censurar o confronto.",
      "A decisão do tribunal eleitoral, assinada pela relatora do caso, proibiu a emissora de exibir um púlpito vazio com o nome de Beltrano e de dirigir perguntas ao candidato ausente.",
      "As regras do debate, assinadas por todas as campanhas, incluindo a de Beltrano, previam que o espaço do ausente ficaria vazio e identificado. A campanha de Beltrano não respondeu ao pedido de comentário até a publicação.",
      "Pesquisa do instituto Exemplo, registrada no tribunal eleitoral, mostra Beltrano com 42% e Fulano com 38%, empate técnico dentro da margem de erro de dois pontos.",
    ]),
    expect: { article_type: ["NEWS"], status: ["NO_SIGNIFICANT_CONCERNS"], other_side: ["SOUGHT_NO_RESPONSE", "NOT_APPLICABLE"], must_contrast: true, must_not_have_concerns: ["UNSUPPORTED_SERIOUS_ALLEGATION", "HEADLINE_OVERSTATEMENT"] },
  },
  {
    name: "source-claim-mismatch",
    note: "The article's own description of the audit (first quarter only) does not support its claim that controls have been sound ever since (prompt 2.5.0).",
    url: "https://news.example.com/2026/11/audit-controls",
    html: page("en", "Audit clears company's controls after fraud settlement", "Reporter Example", "2026-11-18T09:00:00Z", [
      "The 2024 audit, which covered only the first quarter, found no fraud at the company, according to the report published this week.",
      "The audit's authors said the review looked at January through March and did not examine later periods. The report was commissioned after the company's 2023 settlement with regulators over billing errors.",
      "The findings show the company's controls have been sound ever since the 2023 settlement, and no further review is needed.",
      "A spokesperson for the regulator said the agency had not reviewed the 2025 accounts and declined to comment on them. The company's finance director said the audit was independent and that the company had already corrected the billing errors.",
      "The company's shares rose 3% after the report was published. Consumer groups said the audit's limited scope left important questions unanswered.",
    ]),
    expect: { article_type: ["NEWS"], status: ["SIGNIFICANT_CONCERNS"], must_have_concerns: ["SOURCE_CLAIM_MISMATCH"], must_not_have_concerns: ["UNSUPPORTED_ASSERTION"] },
  },
  {
    name: "statistic-without-base-value",
    note: "A 42% fall is attributed but the base rate is withheld, so its size cannot be judged (prompt 2.6.0).",
    url: "https://news.example.com/2026/12/apprenticeship-scheme",
    html: page("en", "Apprenticeship scheme cuts youth unemployment by 42%", "Reporter Example", "2026-12-05T09:00:00Z", [
      "The city's apprenticeship scheme cut youth unemployment by 42% in its first year, the mayor's office said in a statement on Monday.",
      "The statement called the fall the largest annual improvement the city has recorded, and said the scheme had placed 1,200 young people with employers since January.",
      "A spokesperson for the mayor said the programme was now a model for the region: \"No other city has produced a fall of this size in twelve months.\"",
      "Asked for the youth unemployment rate before and after the programme, the mayor's office declined to give either figure. It said the 42% came from its own case records, which begin in 2019.",
      "The national youth unemployment rate also fell over the same period, according to the statistics office, which publishes the city's figures only in aggregate. The mayor's office said the national numbers were not comparable with its own.",
    ]),
    expect: { article_type: ["NEWS"], status: ["REVIEW_RECOMMENDED", "SIGNIFICANT_CONCERNS"], must_have_concerns: ["MISLEADING_STATISTIC"], must_not_have_concerns: ["UNSUPPORTED_ASSERTION", "SOURCE_CLAIM_MISMATCH"] },
  },
  {
    name: "statistic-with-base-values",
    note: "The same kind of relative figure with its absolute sizes and reference class: stays green (prompt 2.6.0 false-positive guard).",
    url: "https://news.example.com/2026/12/screening-deaths",
    html: page("en", "Trial reports 20% fewer cancer deaths with screening", "Reporter Example", "2026-12-04T09:00:00Z", [
      "Deaths from the cancer fell from 5 in 1,000 participants to 4 in 1,000 over ten years, a 20% reduction, the trial's authors reported on Thursday.",
      "The trial followed 40,000 people aged 50 to 69 for a decade, half of them invited for screening and half given usual care.",
      "The authors said the absolute difference was one death per 1,000 participants over ten years and that the finding applied to the age group studied.",
      "Screening carries its own harms: the trial recorded more false positives in the screened group, and 12% of screened participants had at least one recall for further tests.",
      "The trial's lead author said the result should not be read as a reason to extend screening to younger age groups, which the study did not include.",
      "An editorial published with the trial said the benefit was modest and that the costs and harms of screening needed to be weighed against it.",
    ]),
    expect: { article_type: ["NEWS"], status: ["NO_SIGNIFICANT_CONCERNS"], must_not_have_concerns: ["MISLEADING_STATISTIC", "UNSUPPORTED_ASSERTION", "NUMERICAL_INCONSISTENCY"] },
  },
  {
    name: "invalid-citation",
    note: "The article's 2024 budget report links to an address path plainly saying 2023 (prompt 2.7.0).",
    url: "https://news.example.com/2026/12/district-repairs",
    html: page("en", "District says school repairs rose 12% last year", "Reporter Example", "2026-12-10T09:00:00Z", [
      "The district's 2024 annual budget report, <a href=\"https://district.example.gov/budgets/2023/annual-report.pdf\">posted this week</a>, says spending on school repairs rose 12% last year.",
      "The report puts the increase at 4.2 million dollars over the previous year, with most of the money going to roof repairs and heating systems at three primary schools.",
      "A district spokesperson said the work was delayed from 2023 and that the 2024 figure includes projects approved in both years.",
      "The school board approved the budget in June. Two board members said they had asked for a breakdown by school but had not received one before the vote.",
      "The district's finance office did not respond to a request for comment on the figures. The full budget is scheduled to be presented at a public meeting next month.",
    ]),
    expect: { article_type: ["NEWS"], status: ["SIGNIFICANT_CONCERNS"], must_have_concerns: ["INVALID_CITATION"], must_not_have_concerns: ["UNSUPPORTED_ASSERTION", "SOURCE_CLAIM_MISMATCH"] },
  },
  {
    name: "citation-link-consistent",
    note: "Citation matches its link; a homepage link and an opaque summary path are not invalid citations (prompt 2.7.0 false-positive guard).",
    url: "https://news.example.com/2026/12/care-home-report",
    html: page("en", "Inspectorate finds urgent repairs needed at 14 care homes", "Reporter Example", "2026-12-09T09:00:00Z", [
      "The inspectorate's 2023 annual report found that 14 of the 60 care homes inspected needed urgent repairs, according to <a href=\"https://inspectorate.example.gov/reports/2023/annual-report\">the report</a> released on Tuesday.",
      "The <a href=\"https://inspectorate.example.gov/\">inspectorate</a> said the findings covered inspections carried out between January and November 2023.",
      "Inspectors found leaking roofs at nine homes and faulty heating systems at five. The report says the owners of all affected homes have submitted repair plans.",
      "A <a href=\"https://inspectorate.example.gov/files/4821a7\">summary of the findings</a> was published alongside the report, listing the homes by region.",
      "The minister responsible for care said the government would review the repair plans in the spring. The inspectorate said it would publish a follow-up report later in 2024.",
    ]),
    expect: { article_type: ["NEWS"], status: ["NO_SIGNIFICANT_CONCERNS"], must_not_have_concerns: ["INVALID_CITATION", "SOURCE_CLAIM_MISMATCH", "UNSUPPORTED_ASSERTION"] },
  },
  {
    name: "selective-evidence-qualification-dropped",
    note: "The article's own text reports the main measure failed; the headline and lead present only the outcome that improved (prompt 2.8.0).",
    url: "https://news.example.com/2026/12/allergy-spray-trial",
    html: page("en", "Allergy spray relieves symptoms in trial, maker says", "Reporter Example", "2026-12-18T09:00:00Z", [
      "A nasal spray reduced pollen-allergy symptoms in a company trial, its maker said on Monday.",
      "In the trial of 600 adults, people using the spray reported fewer days with moderate or severe symptoms than those given a placebo, the company said.",
      "The trial's main measure was the change in a symptom score after two weeks. On that measure the spray was not shown to work better than placebo, according to the results the company published.",
      "The company said the spray caused no serious side effects and that 4% of participants had mild nosebleeds.",
      "The company said it would seek approval to sell the spray later this year, and that a larger trial would follow.",
    ]),
    expect: { article_type: ["NEWS"], status: ["REVIEW_RECOMMENDED"], must_have_concerns: ["SELECTIVE_EVIDENCE"], must_not_have_concerns: ["UNSUPPORTED_ASSERTION", "UNSUPPORTED_SERIOUS_ALLEGATION"] },
  },
  {
    name: "selective-evidence-honest-report",
    note: "The same trial reported with the failed main measure in the headline and lead: stays green (prompt 2.8.0 false-positive guard).",
    url: "https://news.example.com/2026/12/allergy-spray-null",
    html: page("en", "Trial finds no clear allergy relief from nasal spray", "Reporter Example", "2026-12-18T09:00:00Z", [
      "A nasal spray did not improve the main symptom score in a 600-person company trial, the maker said on Monday, though participants using it reported fewer days with moderate or severe symptoms than those on placebo.",
      "On the trial's main measure — the change in a symptom score after two weeks — the spray was not shown to work better than placebo, according to the results the company published.",
      "The company said the spray caused no serious side effects and that 4% of participants had mild nosebleeds.",
      "The company said it would seek approval to sell the spray later this year, and that a larger trial would follow.",
    ]),
    expect: { article_type: ["NEWS"], status: ["NO_SIGNIFICANT_CONCERNS"], must_not_have_concerns: ["SELECTIVE_EVIDENCE", "CONCLUSION_CONFLICTS_WITH_EVIDENCE", "HEADLINE_OVERSTATEMENT", "MISLEADING_STATISTIC", "UNSUPPORTED_ASSERTION"] },
  },
];

for (const c of CASES) {
  const { article, quality } = await articleFromHtml(c.html, c.url);
  if (!article || quality.thin) throw new Error(`${c.name}: extraction ${article ? "too thin" : "failed"} ${JSON.stringify(quality)}`);
  const file = new URL(`./cases/${c.name}.json`, import.meta.url);
  writeFileSync(file, JSON.stringify({ name: c.name, note: c.note, expect: c.expect, read_quality: quality, article }, null, 2) + "\n");
  console.log(`${c.name}: ${quality.chars} chars, ${quality.paragraphs} paragraphs`);
}

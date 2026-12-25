# Research notes

Read in December 2026. For the studies I read the abstracts, not every full paper.

## What the studies say

- **Chatbots misread lab reports.** GPT-5, Grok 4 and DeepSeek R1 were tested on 100 real blood counts. Agreement with the final diagnosis was 89–93%, and fell to 72–79% when the doctor's first suspicion was removed. GPT-5 made 12 hallucinations in one task, and all three drew unwarranted conclusions from single results. [JMIR 2026;28:e87802](https://www.jmir.org/2026/1/e87802)
- **Ranges are a weak spot.** In a study of 122 tests, giving GPT-4-turbo trusted range sources made it 33.5% better than the best version without them at finding which patient factors matter. [Lab-AI, arXiv 2409.18986](https://arxiv.org/abs/2409.18986)
- **More agents is not the answer by itself.** Across 36 comparisons of single and multi-agent systems, 12 showed a clear change in hallucination: 4 went down and 8 went up. [arXiv 2610.27027](https://arxiv.org/abs/2610.27027)
- **Agents agree too easily.** An audit of medical multi-agent systems found unsupported observations in 16.6% of cases, and that these spread to later steps. [arXiv 2510.10185](https://arxiv.org/abs/2510.10185)
- **IV fluid contamination is a real, everyday lab problem.** A machine learning pipeline trained on real and simulated contamination reached a sensitivity of 0.858 and specificity of 0.993 in its own hospital. [Clinical Chemistry 2024, hvae168](https://doi.org/10.1093/clinchem/hvae168)

## What I decided

| Question | Decision | Why |
| --- | --- | --- |
| Who is it for? | Anyone who asks a chatbot about a blood test, and people testing medical AI | It is a daily task, not a rare one |
| Should a language model do the checking? | No | The report already holds the answer, and code gives the same result every time |
| Which mistakes? | Number, unit, range, label, left out, diagnosis as fact, no urgency | Each can be checked against the report |
| Why no server? | Lab results are private | The page's security policy also blocks network requests |

## Where the numbers come from

- Typical adult ranges: [NBME Laboratory Reference Values](https://nbme.org/sites/default/files/2024-12/Laboratory_Reference_Values.pdf). Entries marked "typical" in `tests.js` are not in that table.
- Unit factors: calculated from molar mass and compared with [Labcorp's SI table](https://www.labcorp.com/test-menu/resources/si-unit-conversion-table) where it lists the test.
- Critical limits: averages from a survey of US hospitals, [Kost, JAMA 1990;263:704–707](https://doi.org/10.1001/jama.263.5.704). They are old and labs set their own.
- IV fluid training: [NHANES](https://wwwn.cdc.gov/nchs/nhanes/) files P_BIOPRO and BIOPRO_L. The CDC allows [statistical analysis and reporting only](https://www.cdc.gov/nchs/policy/data-user-agreement.html), with no attempt to identify anyone. This repository holds only model weights and summary results, never survey records.

## How the explanation checker was tested

Claude models wrote four sets of made-up reports and explanations, half of them correct and half with planted mistakes. Each set was scored once before I looked at it. I then fixed the problems it showed, so its later score says little.

| Set | Cases | Mistakes caught, first run | Correct explanations wrongly flagged, first run |
| --- | --- | --- | --- |
| A | 40 | 23 of 24 | 3 of 20 |
| B | 60 | 30 of 36 | 14 of 30 |
| C | 80 | 37 of 48 | 15 of 40 |
| **D** | 80 | **43 of 48** | **6 of 40** |

The first published checker is exactly the version that was scored on set D, so that first run is the fair result. Sets A to C now score 108 of 108 with no false flags, because their mistakes were fixed one by one.

The checker was changed later so that unread lines, two results on one line, "not an emergency" and "your potassium is fine" no longer pass as clean. These problems were found with separate made-up inputs, not with set D. All four sets were then run again and every score stayed the same (set D: 43 of 48 and 6 of 40). By then set D had been seen, so this rerun only shows that nothing got worse. It is not a new test on unseen cases.

After sets B and C, most problems came from how people write limits ("the cutoff is 200", "under 5 is expected"), so the checker now reads limits as well as ranges.

The cases are in `eval/`. Run `node eval/score.js` for all scores, or `node eval/score.js d` to see each miss and false flag. A mistake counts as caught when LabProof flags the same test, even if it names a different kind of mistake.

The test writers were Claude models told not to look at the code. That is weaker than testing on real chatbot answers graded by laboratory doctors, which nobody has done yet.

# LabProof

**Did the AI read your blood test correctly?** Paste a lab report and the explanation a chatbot gave you. LabProof shows each statement that does not match the numbers, and each high or low result the chatbot left out.

It runs in your browser, needs no account or API key, and sends nothing anywhere.

> **Not a medical device.** It compares text with numbers. It has not been tested on patients or reviewed by a laboratory doctor. "No mismatches found" does not mean the advice is right.

## Try it

Download this repository (green **Code** button, then **Download ZIP**), unzip it, and open `index.html`. An example is already filled in.

Or use the command line (Node.js 20 or newer, nothing to install):

```sh
node cli.js report.txt explanation.txt   # check an explanation
node cli.js report.txt                   # check only the report
node cli.js report.txt --prompt          # make a safer prompt for any chatbot
```

It exits with 0 when everything was read and nothing is wrong, 1 when the explanation has problems, and 2 when it could not read or check all of the input. Add `--json` for use in other programs.

## What it catches

| Problem | Example |
| --- | --- |
| Wrong label | "Your glucose is slightly high" when 92 is inside 70–100 |
| Wrong number | "Ferritin is 18" when the report says 8 |
| Wrong unit | "5.9 mg/dL" for potassium in mmol/L |
| Wrong range | "Normal is 3.5–6.0" when the lab printed 3.5–5.0 |
| Left out | Platelets are high and the text never says so |
| Diagnosis stated as fact | "This means you have iron deficiency anemia" |
| No urgency | Potassium of 6.9 with no advice to get help quickly |

It also checks the report itself: unlikely units, flags that disagree with the printed range, blood count arithmetic, anion gap, signs of tube-additive (EDTA) contamination, and signs that IV fluid got into the sample.

If a line of the report was not read, or a line holds two results and it cannot tell which is current, LabProof names it and says that not everything was checked.

It knows 51 everyday tests, English and Italian test names, US and SI units, and decimal commas. Explanations must be in English.

## How it works

Six small agents, each with one job: a reader, a unit checker, a limit checker, an arithmetic checker, a sample checker and an explanation checker. They are plain code, not language models. Recent studies found that adding more language-model agents [does not reliably reduce made-up statements](https://arxiv.org/abs/2610.27027), so here the report has the final word.

The sample checker includes a small neural network trained by **swarm learning**. Four simulated labs each saw only one kind of IV fluid and shared model weights, never results.

| Trained by | Samples caught with 10% fluid | 20% | 30% | False alarms |
| --- | --- | --- | --- | --- |
| One lab alone (range of four) | 24–52% | 48–73% | 56–88% | 0.7–1.0% |
| **Swarm of four labs** | **67%** | **92%** | **100%** | **1.0%** |
| All data in one place | 69% | 94% | 100% | 0.9% |
| Simple rule | 15% | 68% | 75% | 0.0% |

Averages of three runs. Trained on 6,963 people from the CDC's NHANES survey (2017–2020) and tested on 6,234 from a later survey (2021–2023). The contamination was calculated, not real, and survey participants are healthier than hospital patients, so expect more false alarms in a hospital.

## How well does it check explanations?

On 80 new cases it had never seen, the first published version **caught 43 of 48 planted mistakes (90%)** and **wrongly flagged 6 of 40 correct explanations (15%)**. So a flag is a reason to reread that sentence, not proof that the AI was wrong. The checker has changed since then. It gives the same result on these 80 cases, but they are no longer new to it.

| Kind of mistake | Caught |
| --- | --- |
| Wrong number, wrong unit, left out | 8 of 8 each |
| Diagnosis stated as fact | 7 of 8 |
| Wrong label, wrong range | 6 of 8 each |

Claude models wrote the reports and explanations, and planted the mistakes. Real chatbot answers may be harder. Earlier versions did worse on new cases, and [the full history is here](docs/RESEARCH.md#how-the-explanation-checker-was-tested). Its most common false flag is a white cell type (such as neutrophils) read as the total white cell count.

## How it differs from similar projects

These projects write an explanation or find ranges. LabProof checks an explanation that something else wrote. Their pages were read in December 2026; the tools were not tested.

| Project | What its page says it does |
| --- | --- |
| [Medical Test Report Analyzer](https://github.com/armanjscript/medical-test-report-analyzer) | Reads a photo of a report and writes an interpretation with a language model on your computer. LabProof cannot read photos. |
| [Patient-friendly lab explainer](https://openexchange.intersystems.com/package/patient-friendly-lab-explainer) | Writes plain-language summaries by rules, from hospital data in FHIR format |
| [Lab-AI](https://arxiv.org/abs/2409.18986) | A research system that looks up normal ranges to fit the person. LabProof uses the printed range, or typical adult ranges. |

## Training data for language models

`data/` holds made-up reports with planted mistakes, ready for fine-tuning. No real patient data.

| File | Rows | Use |
| --- | --- | --- |
| `check-train.jsonl`, `check-test.jsonl` | 1,200 and 300 | Chat format: find the mistakes, answer in JSON |
| `prefer-train.jsonl`, `prefer-test.jsonl` | 600 and 150 | Preference pairs: a correct explanation and one with a mistake |

The labels come from what was planted, not from LabProof. The sentences come from templates, so mix in other data if you want natural variety. No model has been trained on these files yet.

## Limits

- It checks numbers and labels. It does not check causes, advice or diet tips.
- It can miss mistakes in unusual wording, and it can flag a correct sentence. Read the quoted sentence before you decide.
- If the report prints no range, it uses typical US adult ranges and stays quiet near the limits. Labs differ. It does not judge children by adult ranges, and it does not know about pregnancy.
- Some typical ranges, marked in `tests.js`, are common textbook values rather than from the cited table.

## Rebuild or test

```sh
node --test                     # 32 tests
node eval/score.js              # the scores above
node data/make.js               # training files
python train/train.py nhanes/   # swarm model; needs numpy and pandas, and an empty folder called nhanes
```

[Research notes and sources](docs/RESEARCH.md) · MIT license. Built with help from Claude.

**Help wanted:** laboratory doctors and scientists to review the rules, and people who can share AI explanations of made-up reports that LabProof gets wrong. Please never post a real person's results.

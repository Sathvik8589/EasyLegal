# Running the EasyLegal evaluation

The evaluation uses fictional documents in `docs/`, expected facts and risky clauses in `ground-truth/`, and five questions per document in `qa/`. The same run also uses five documents to measure photo OCR and downstream quality.

## Requirements

- Node.js and the project dependencies installed.
- A valid `GROQ_API_KEY` in `server/.env`.
- An active Groq chat model configured for both `GROQ_MODEL_MAIN` and `GROQ_MODEL_FAST`.
- An active vision-capable model configured as `GROQ_MODEL_VISION`.

The model selected for this evaluation is `openai/gpt-oss-120b`, the largest active chat model returned by the configured Groq account when this harness was prepared. Use the same model for both settings to keep evaluation quality consistent:

```env
GROQ_MODEL_MAIN=openai/gpt-oss-120b
GROQ_MODEL_FAST=openai/gpt-oss-120b
GROQ_MODEL_VISION=qwen/qwen3.8-27b
```

## Run

From the monorepo root:

```powershell
npm.cmd run eval
```

Or from `server/`:

```powershell
npm.cmd run eval
```

The runner processes the ten text documents sequentially, performs the analysis pipeline and all five Q&A cases for each, then renders five selected documents to in-memory PNGs under three conditions (clean, rotated by 2 degrees, and low-contrast/blurred). The 15 generated images are submitted through `POST /api/upload`; image analysis and the same five Q&A cases are compared against the corresponding original-text baseline. No rendered image files are retained. The combined reports contain:

- `results.json` — aggregate and per-document metrics, plus individual Q&A outcomes.
- `results.md` — readable text baseline, image OCR CER/WER, downstream metric drops, per-document results, and Q&A tables.
- `results.csv` — baseline and OCR condition/document rows for charting.

The reports are replaced on each successful run. A failed run exits with an error and does not write partial reports. Live evaluation makes many Groq requests and uses the configured account quota.

The OCR benchmark compares the same five representative source documents and ground-truth questions under each image condition. CER/WER normalize Unicode to NFKC, lowercase and collapse whitespace; synthetic page separators are removed, while punctuation is retained. Classification, risk F1, and answerable-Q&A accuracy drops are absolute percentage-point differences from the text baseline.

## Metrics

- **Classification accuracy:** predicted document type matches the expected type.
- **Risk precision, recall, and F1:** normalized clause matching, allowing punctuation differences and substantial exact subclauses.
- **Hallucination rate:** quoted risk clauses and Q&A supporting quotes not found in the source.
- **Fact extraction accuracy:** expected facts whose declared match terms appear in the generated summary.
- **Answerable Q&A accuracy:** answer contains all expected answer keywords.
- **Correct refusal rate:** unanswerable answer contains “I could not find this in the document.”
- **Average latency and tokens per document:** elapsed analysis plus Q&A time, and total reported model tokens for that document.

These are deterministic checks against this fictional benchmark, not a substitute for expert legal or linguistic review.

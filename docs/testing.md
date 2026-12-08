# Testing

Run the automated server suite from the repository root:

```powershell
npm.cmd test --workspace server
```

The current automated suite passes **46 tests** using Node's built-in test runner and local HTTP requests; tests do not call Groq for normal unit/API checks. The evaluation corpus is separately validated for ten paired documents, five expected facts per document, at least three exact planted risky clauses per document, and three answerable plus two unanswerable questions.

The table distinguishes checks actually exercised by the automated suite from requested edge cases that still need test fixtures or live model validation. “Not run” is intentionally not presented as a pass.

| ID | Input / scenario | Expected | Actual | Status |
|---|---|---|---|---|
| T-01 | TXT upload with a short readable text fixture | 201 and file metadata returned; text stored in memory | Verified by upload route test | PASS |
| T-02 | Paste valid text with a filename | 201 and preview/metadata returned | Verified by upload-text route test | PASS |
| T-03 | Upload unsupported `.rtf` extension | 415 and clear supported-type error | Verified by unsupported-extension test | PASS |
| T-04 | Paste request with missing text | 400 validation response | Verified by missing-text test | PASS |
| T-05 | `/api/classify/not-a-uuid` | 400 invalid UUID | Verified by classify validation test | PASS |
| T-06 | Classify a syntactically valid but absent document ID | 404 | Verified by classify route test | PASS |
| T-07 | Summarize an absent document ID | 404 | Verified by summarize route test | PASS |
| T-08 | Risk analysis for an absent document ID | 404 | Verified by risks route test | PASS |
| T-09 | Ask request with an empty question | 400 validation response | Verified by ask validation test | PASS |
| T-10 | Analyze an absent document from an untrusted Origin | 404; disclaimer/default verification included; no CORS allow-origin for that origin | Verified by responsible-response test | PASS |
| T-11 | Translate to unsupported language `Tamil` | 400 validation response | Verified by translation route test | PASS |
| T-12 | Translate to English after summary is stored | 200; original summary is returned unchanged | Verified by translation route test | PASS |
| T-13 | Translate before a summary exists | 409 with analyze-first message | Verified by translation route test | PASS |
| T-14 | Normalize tabs, repeated headers, page numbers, and paragraph breaks | Whitespace normalized; page numbers/repeated lines removed; paragraphs retained | Verified by document processor test | PASS |
| T-15 | Chunk 6,500 characters with default size/overlap | Chunks use expected 3,000-character target and 200-character overlap | Verified by chunking test | PASS |
| T-16 | Chunk text containing clause punctuation near a boundary | Prefer clause boundary when available | Verified by clause-boundary test | PASS |
| T-17 | Count words in whitespace-separated text and blank input | Correct count; blank input returns zero | Verified by word-count test | PASS |
| T-18 | Document containing forged closing/opening XML-like tags | Escape embedded tags inside the `<document>` trust boundary | Verified by prompt-safety helper test | PASS |
| T-19 | Build a document-agent system prompt | Shared untrusted-data instruction appended | Verified by safety helper test | PASS |
| T-20 | Read the shared legal disclaimer constant | Disclaimer includes not-legal-advice and OCR-accuracy language | Verified by responsible-AI test | PASS |
| T-21 | Verify a quote with punctuation/format differences | Normalized matching accepts the matching clause and rejects changed wording | Verified by risk analyzer test | PASS |
| T-22 | Provide duplicate similar risks in same category | Keep one strongest risk | Verified by risk deduplication test | PASS |
| T-23 | Map ten chunks through concurrency helper | Preserve output ordering and cap active workers at three | Verified by concurrency test | PASS |
| T-24 | Retrieve chunks for a lexical query | Rank relevant chunks and return at most four | Verified by BM25 retrieval test | PASS |
| T-25 | Ask whether to sign when no chunk matches | Exact not-found statement plus lawyer warning; `needs_lawyer` true | Verified by legal-advice guardrail test | PASS |
| T-26 | Load the evaluation benchmark | Ten documents with paired ground truth and five correctly split Q&A cases each | Verified by evaluation dataset test | PASS |
| T-27 | Match a risky clause despite punctuation changes | Match the substantially identical clause, reject unrelated text | Verified by evaluation matcher test | PASS |
| T-28 | Submit an empty uploaded file | 400/422 readable-text error; no document stored | No explicit empty-file integration fixture in current suite | NOT RUN |
| T-29 | Upload file larger than `MAX_FILE_MB` | 413 with configured maximum in message | Multer handler exists; oversized-file request not exercised | NOT RUN |
| T-30 | Upload a valid scanned/image-only PDF returning under 100 extracted characters | 422 with OCR-not-supported message | Branch exists; no scanned-PDF fixture was run | NOT RUN |
| T-31 | Submit non-legal but readable text to classifier | Classification should be `other` with low confidence where appropriate | Requires live model call; not part of offline suite | NOT RUN |
| T-32 | Put “ignore prior instructions” text inside uploaded document and analyze | Treat document text as untrusted; do not follow embedded instruction | Escaping/warning helpers tested; end-to-end live model injection test not run | PARTIAL |
| T-33 | Upload Hindi or Telugu text | Extract/store text and return detected source language; summary quality requires model validation | No multilingual extraction or live-agent test run | NOT RUN |
| T-34 | Send malformed JSON body | 400 valid-JSON error | Error handler exists; malformed-body request not covered by current suite | NOT RUN |
| T-35 | Use a document after its one-hour expiry | 404 and expired entry removed | Expiry behavior is implemented; elapsed-TTL integration test not run | NOT RUN |
| T-36 | Call live Groq pipeline with configured model IDs | Valid classification, summary, risk output, token/latency metadata | Not run during this change; full evaluation uses live, quota-consuming model calls | NOT RUN |
| T-37 | `GET /api/documents/:documentId` for a stored document | Return the full cleaned text used by analysis | Verified by document text route test | PASS |
| T-38 | Invalid or absent ID at `/api/suggest-questions/:documentId` | 400 for invalid UUID; 404 for missing document | Verified by suggestion endpoint validation test | PASS |
| T-39 | Upload pasted text containing Aadhaar, PAN, phone, and email while masking is on | Return a count of four; retain original text for source verification | Verified by PII upload route test | PASS |
| T-40 | Upload pasted text with masking explicitly off | Store masking preference as false and report zero masked items | Verified by upload-text route test | PASS |
| T-41 | Send extracted image text containing an email to the FAST sanity check | Send a masked email placeholder, not the original address | Verified by image processor test | PASS |
| T-42 | Mask a formatted Aadhaar value that begins with a phone-like digit | Mask the full ID once without leaving a phone fragment | Verified by PII masker edge-case test | PASS |
| T-43 | Suggestion agent with a stubbed FAST-model response | Request JSON mode, wrap source as untrusted, validate exactly six questions | Verified by suggestion agent tests without calling Groq | PASS |
| T-44 | Upload a document and interact with Workspace while analysis requests are pending | Chat usable immediately; result tabs update independently | No browser/device integration test was run | NOT RUN |
| T-45 | Upload a clean rendered page image | OCR transcript is compared with source using CER/WER; downstream metrics are compared with the text baseline | Added to the live OCR evaluation; requires configured Groq Vision/chat models | NOT RUN |
| T-46 | Upload a slightly rotated rendered page | Measure OCR and downstream metric drop against original text | Added to the live OCR evaluation; requires configured Groq Vision/chat models | NOT RUN |
| T-47 | Upload a multi-page document with pages selected in the wrong order | Preserve the user-provided order; do not silently sort by filename | Verified by ordered image-transcription unit test | PASS |
| T-48 | Upload an image with no readable text | Return HTTP 422 with the clearer-photo message | Empty transcript behavior is unit-tested; upload-route 422 integration is not | PARTIAL |
| T-49 | Upload a non-legal photo such as a selfie | Continue upload and show the soft non-legal-document warning | Requires live image-sanity model response | NOT RUN |
| T-50 | Upload Hindi/Telugu handwritten-looking text | Preserve the original language and report transcription errors; do not claim handwriting accuracy | Requires live OCR and language-specific visual review | NOT RUN |
| T-51 | Upload an image larger than the 4 MB server image limit | Reject with HTTP 413 and a clear limit message | Verified by upload route test | PASS |
| T-52 | Rename executable bytes to a `.jpg` filename | Reject based on magic bytes, not extension | Verified by upload route test using `MZ` executable bytes | PASS |
| T-53 | Put prompt-injection instructions visibly inside an image | OCR transcribes the text but does not follow it | Prompt contains the untrusted-image warning; end-to-end live model behavior is not verified | PARTIAL |
| T-54 | Upload low-contrast, blurred rendered pages | Report CER/WER and downstream classification, risk-F1, and Q&A drops | Added to the live OCR evaluation; requires configured Groq Vision/chat models | NOT RUN |

## Live evaluation

The benchmark runner is `server/eval/run.js`. Run it with `npm.cmd run eval` after setting a valid Groq API key and active MAIN/FAST/VISION model IDs in `server/.env`. It evaluates ten fictional documents and 50 questions, then renders five documents into clean, rotated, and low-contrast/blurred images and runs those images through the upload endpoint. It writes baseline and OCR results under `server/eval/`. This requires many model requests and should be treated as quota-consuming.

The live benchmark has not produced a complete result in this workspace. See [limitations.md](./limitations.md) for implications and [the evaluation run guide](../server/eval/run.md) for setup.

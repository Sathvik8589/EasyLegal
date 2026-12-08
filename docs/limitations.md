# Limitations

EasyLegal is an explanatory aid, not a legal service. It can omit, misread, or incorrectly simplify important terms. Do not rely on it as the sole basis for signing, payment, litigation, employment, housing, or other legal decisions.

## Hallucination and incomplete extraction

- Language models may omit facts, infer a relationship incorrectly, misclassify a document, or produce a plausible but unsupported explanation.
- Risk clauses and Q&A supporting quotes are checked against source text. This reduces fabricated quotations, but does not prove that the interpretation or severity is correct.
- Q&A uses BM25 lexical retrieval over at most four chunks. It can miss relevant passages when terminology differs from the question or an answer depends on distant clauses.
- Fact extraction and answer accuracy depend on the evaluation match terms and selected examples. A complete live evaluation has not been run successfully in this workspace; observed benchmark metrics are unavailable.
- Model output and translations are not legal or linguistic review. Verify important statements against the original document.

## OCR gap and file extraction

- PDF, DOCX, TXT, and JPG/JPEG/PNG/WEBP page photos are supported. Scanned/image-only PDFs are not OCR'd; upload their pages as photos instead. PDFs with fewer than 100 extracted characters are rejected with an OCR-not-supported message.
- Corrupt files, unusual fonts, embedded images, complex tables, footnotes, handwriting, or layout-dependent clauses may extract poorly or lose context. Handwriting recognition is especially unreliable and is not separately optimized or certified.
- Rotated, blurred, low-contrast, shadowed, skewed, or low-resolution photos can increase OCR errors or omit words. Retake the photo in good light, keep the page flat, and verify the extracted text against the original before relying on it.
- Hindi, Telugu, and other non-English printed text may be transcribed inconsistently; handwritten-looking text in these languages is especially likely to be wrong.
- DOCX extraction is raw text; visual formatting and table structure may not be preserved.
- Documents are limited by `MAX_FILE_MB` (10 MB by default). Each image page must be 4 MB or smaller after client-side compression.

## Indian-law coverage

- The classifier recognizes a fixed set of broad document categories. Unknown or unfamiliar documents should be classified as `other`.
- The application does not validate clauses against current central or state statutes, rules, case law, local practice, or recent legal changes.
- Risk labels and suggestions are model-generated issue-spotting, not a determination that a clause is unlawful or enforceable.
- The system cannot determine jurisdiction, procedural deadlines, individual legal strategy, or the user's full circumstances reliably.
- Indian languages and mixed-language legal documents may be detected or explained inconsistently. Only the summary translation selector explicitly offers English, Hindi, and Telugu; that does not imply full multilingual legal coverage.

## Privacy and security

- Source documents are stored in a process-local in-memory Map and expire after one hour. A server restart loses them; multiple server instances do not share the Map.
- Image bytes are sent to the configured Groq Vision model as uploaded for OCR; PII masking cannot remove details from the image itself. The UI asks users to hide details they do not want processed.
- With masking enabled, detected Aadhaar numbers, PAN, Indian phone numbers, and email addresses are masked in text sent to document-model calls. The original extracted text remains available in the Workspace, and regex masking may miss unusual formatting or incorrectly match other number strings.
- The source text is sent to Groq to perform analysis, Q&A, and translations. Review the provider's current data-handling terms before uploading sensitive or confidential records.
- The app does not intentionally persist uploaded documents to disk. The LLM JSONL log records call metadata such as model, tokens, latency, attempt, and error status, not prompts or document text.
- A developer may still need to protect server memory, logs, network transport, API credentials, backups, and hosting access. Do not use production sensitive records without an appropriate privacy and security review.
- Prompt-injection defenses mark document text as untrusted and escape its tags; prompt-based controls cannot guarantee that every model will ignore adversarial content.
- API rate limiting is per process/IP configuration and is not a substitute for authentication, tenant isolation, or production abuse monitoring.

## Bias and risk scoring

- Models can reflect cultural, language, or training-data biases and may interpret the same clause differently depending on document wording.
- The weaker-party framing of risk analysis is a deliberate viewpoint and may over-emphasize some risks or under-emphasize risks to other parties.
- The overall risk score uses fixed severity weights and a 100-point cap; it is a UI heuristic, not a probability of loss or legal-risk measurement.
- Do not assume a “Low” score means a document is safe or a “High” score means a clause is illegal.

## Availability and evaluation

- Model names, access, rate limits, output quality, latency, and price depend on the Groq account and may change. Configure currently supported model IDs.
- Live model failures can prevent analysis or translation; do not treat an interrupted or incomplete evaluation as a passing result.
- The included synthetic evaluation set is small and fictional. Its automated keyword and quote checks do not establish real-world legal accuracy, fairness, or coverage.

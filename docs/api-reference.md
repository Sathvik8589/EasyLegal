# API reference

Base URL in development: `http://localhost:5000`. The Vite client proxies `/api/*` to that server.

Every JSON response includes:

- `disclaimer`: the standard information-only / not-legal-advice message.
- `verification`: `{ "totalQuotedClauses": number, "verifiedQuotedClauses": number }`; endpoints without quotes receive zero counts.

The API uses Helmet, permits the configured `CLIENT_ORIGIN`, and rate-limits `/api` requests to 30 per IP per 15 minutes. Request validation errors generally return HTTP 400; expired or unknown document IDs return 404. Upload size is configured by `MAX_FILE_MB` (default 10 MB).

| Method and path | Request | Success response (additional fields) | Notes |
|---|---|---|---|
| `GET /api/health` | None | `{ "status": "ok" }` | Health check; also subject to `/api` rate limiting. |
| `POST /api/upload` | `multipart/form-data`, field `file` for one PDF/DOCX/TXT or repeated `files` fields for JPG/JPEG/PNG/WEBP pages; optional `maskPersonalDetails` (`true`/`false`, default `true`) | `201`: `documentId`, `filename`, `charCount`, `wordCount`, `chunkCount`, `preview`, `sourceType`, `pageCount`, `warnings`, `ocrWarnings`, `maskPersonalDetails`, `maskedItemCount` | Image pages are OCR-processed in memory, up to `MAX_IMAGES`, and must be 4 MB or smaller each; image bytes go to OCR as uploaded, then extracted text is masked before analysis. PDF text under 100 characters is treated as scanned and rejected because OCR is unavailable. |
| `POST /api/upload-text` | JSON `{ "text": string, "filename"?: string, "maskPersonalDetails"?: boolean }` | `201`: same metadata as file upload | Empty text and unknown fields are rejected. Masking defaults to on. |
| `GET /api/documents/:documentId` | None | `documentId`, `filename`, full cleaned `text` | Returns the original cleaned text so the Workspace can show the extracted/OCR source; model inputs are masked when enabled. Expires with the in-memory document. |
| `POST /api/classify/:documentId` | None | `type`, `confidence`, `language`, `parties`, `one_line_description` | Classifies the first ~4,000 extracted characters. |
| `POST /api/summarize/:documentId` | None | `tldr`, `key_points`, `parties`, `important_dates`, `money_involved`, `your_obligations`, `your_rights`, `jargon_explained` | Map-reduce; FAST model extracts chunk facts, MAIN model reduces them into a summary. |
| `POST /api/risks/:documentId` | None | `risks`, `overall_risk_score`, `overall_risk_label`, `verification` | Quotes are checked against source text; unverified quotes are dropped. |
| `POST /api/suggest-questions/:documentId` | None | `questions`: six short, document-specific questions | Uses the FAST model and cached document classification; source text is treated as untrusted. |
| `POST /api/ask/:documentId` | JSON `{ "question": string, "history"?: [{ "role": "user" \| "assistant", "content": string }] }` | `answer`, `supporting_quotes`, `confidence`, `needs_lawyer`, `verification` | Question max 4,000 chars; accepts up to 50 history entries but sends the last 12 messages (six turns). BM25 selects up to four chunks. |
| `POST /api/analyze/:documentId` | None | `classification`, `summary`, `risks`, `overallRisk`, `meta` | Runs classifier first, then summarizer and risk analyzer in parallel. `meta` includes token count, elapsed time, and models used. |
| `POST /api/translate/:documentId` | JSON `{ "language": "English" \| "Hindi" \| "Telugu" }` | `{ "summary": summaryObject, "language": string }` | Requires an analyzed/cached summary; translations are cached in memory per document. English returns the existing summary. |

## Example requests

Upload a file:

```powershell
curl.exe -F "file=@C:\path\to\agreement.pdf" http://localhost:5000/api/upload
```

Paste text:

```powershell
curl.exe -H "Content-Type: application/json" `
  -d '{\"text\":\"The agreement text...\",\"filename\":\"agreement.txt\"}' `
  http://localhost:5000/api/upload-text
```

Analyze a returned ID:

```powershell
curl.exe -X POST http://localhost:5000/api/analyze/<documentId>
```

Ask a question:

```powershell
curl.exe -X POST http://localhost:5000/api/ask/<documentId> `
  -H "Content-Type: application/json" `
  -d '{\"question\":\"When is rent due?\",\"history\":[]}'
```

Translate a summary:

```powershell
curl.exe -X POST http://localhost:5000/api/translate/<documentId> `
  -H "Content-Type: application/json" `
  -d '{\"language\":\"Hindi\"}'
```

## Errors

Common statuses include `400` invalid request/UUID, `404` missing or expired document, `409` translation requested before analysis, `413` body/file too large, `415` unsupported upload type, `422` text extraction failure or scanned PDF, and `429` rate limit exceeded. Model/configuration failures may return a 5xx status with a JSON `error`.

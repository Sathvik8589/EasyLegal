# EasyLegal

EasyLegal turns uploaded or pasted legal documents into plain-language explanations. It classifies a document, summarizes key facts, highlights potentially risky clauses, answers questions using document excerpts, and can translate a summary into Hindi or Telugu.

> **Important:** This tool provides simplified explanations for information only and is not legal advice. OCR may contain errors; compare with the original. Consult a qualified lawyer before making decisions.

## Features

- Upload PDF, DOCX, and TXT files, multi-page JPG/PNG/WEBP photos, or paste document text.
- Read photos in memory with Vision OCR and review the extracted text beside the original images.
- Classify Indian legal documents, summarize them, and analyze potentially risky clauses.
- Ask questions with BM25 excerpt retrieval and verified source quotes.
- Start asking questions in the Workspace while classification, summary, and risk review continue.
- Translate the summary into English, Hindi, or Telugu.
- Read the summary aloud with browser speech synthesis.
- Print or save a report as PDF using the browser's print dialog.
- Store document text in memory locally or temporarily in Netlify Blobs, with a one-hour maximum retention.

## Requirements

- Node.js (ES modules supported) and npm.
- A Groq API key and Groq chat models enabled for the key.
- PowerShell users may need `npm.cmd` instead of `npm` if script execution is restricted.

## Setup

From the repository root:

```powershell
npm.cmd install
Copy-Item server\.env.example server\.env
```

Edit `server\.env` locally. Set `GROQ_API_KEY`, `GROQ_MODEL_MAIN`, `GROQ_MODEL_FAST`, and `GROQ_MODEL_VISION` to credentials and model IDs that are currently available to your Groq account. Do not commit `.env` or paste the API key into source files.

The server also reads `PORT`, `CLIENT_ORIGIN`, and `MAX_FILE_MB`. The defaults used by the app are port `5000`, client origin `http://localhost:5173`, and a 10 MB upload limit.

## Deploy as one Netlify site

The root `netlify.toml` builds the Vite client and routes `/api/*` to the Express API wrapped as a Netlify Function. Netlify Blobs stores document state between function invocations; expired documents are cleaned up by a scheduled function.

Connect the repository to Netlify with the repository root as the base directory, then add these variables under the site's environment variables:

- `GROQ_API_KEY` — your secret Groq key.
- `GROQ_MODEL_MAIN` and `GROQ_MODEL_FAST` — model IDs available to your Groq account.
- `GROQ_MODEL_VISION` — required for image OCR if configured by the server.

Do not put the API key in source code or commit it. The Netlify build limits document uploads to 3 MB and compressed images to 0.55 MB each (up to five images) to stay within the function request-size limit. The site privacy notice explains that uploaded text is temporarily stored and deleted within one hour.

## Run locally

Open two terminals at the repository root:

```powershell
npm.cmd run dev:server
```

```powershell
npm.cmd run dev:client
```

Open <http://localhost:5173>. Vite proxies `/api` requests to the Express server at <http://localhost:5000>. Check the backend with `GET http://localhost:5000/api/health`.

To run tests:

```powershell
npm.cmd test --workspace server
```

See [testing.md](./testing.md) for what is and is not covered. The live LLM evaluation harness is run with:

```powershell
npm.cmd run eval
```

It makes many paid/quota-consuming Groq requests; configure valid model IDs first. See [run.md](../server/eval/run.md).

## Architecture overview

- **Client:** React, Vite, Tailwind CSS, Axios, React Dropzone, browser-image-compression, React Markdown, and Lucide.
- **API:** Express ES modules with Helmet, CORS restricted to `CLIENT_ORIGIN`, Zod validation, Multer memory uploads, and a 30-request/15-minute per-IP rate limit.
- **Document processing:** PDF text extraction with `pdf-parse`, DOCX extraction with Mammoth, TXT decoding, in-memory Vision OCR for photos, text cleanup, and overlapping chunks.
- **Agent pipeline:** the Workspace opens after upload; chat is immediately usable while classification, map-reduce summarization, and risk analysis finish independently. Q&A uses BM25 to select up to four excerpts.
- **LLM integration:** Groq SDK wrapper with retry/backoff for 429/5xx, JSON parsing retries, usage/latency metadata, and JSONL call logs.
- **Data handling:** locally, documents and cached analysis live in a process-local Map and expire after one hour. On Netlify, they live in Netlify Blobs and are deleted within one hour. Personal-detail masking is on by default for text sent to document models; image bytes are sent to Vision as uploaded for OCR. No original document is intentionally persisted to a local file.

See [architecture.md](./architecture.md), [api-reference.md](./api-reference.md), and [prompt-engineering-log.md](./prompt-engineering-log.md).

## Screenshots

Screenshots are placeholders; replace these paths with captured application images when available.

### Upload and paste screen

![Upload screen placeholder](./screenshots/upload-placeholder.png)

### Workspace

![Results screen placeholder](./screenshots/results-placeholder.png)

The Workspace places document chat beside Summary, Risky Clauses, Key Details, and Original Text panels.

### Suggested questions and chat

![Q&A screen placeholder](./screenshots/qa-placeholder.png)

## Use cases and endpoints

- User-facing workflows: [use-cases.md](./use-cases.md)
- Full route table, request examples, and shared response behavior: [api-reference.md](./api-reference.md)

## Limitations

Read [limitations.md](./limitations.md) before relying on an analysis, especially for scanned documents, legal interpretation, privacy, or fairness.

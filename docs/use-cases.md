# Use cases

| ID | Actor | Use case | Outcome |
|---|---|---|---|
| UC-01 | Document reader | Upload a PDF, DOCX, or TXT | The server validates the type and size, extracts readable text, and returns a temporary document ID and preview. |
| UC-02 | Document reader | Paste document text | The server validates and stores the text in memory and returns document metadata. |
| UC-03 | Document reader | Upload one or more page photos | Vision OCR reads the pages in their selected order, and the extracted text is shown for verification. |
| UC-04 | Document reader | Classify a document | The system returns one supported category, confidence, detected language, parties, and a short description. |
| UC-05 | Document reader | Get a plain-language summary | The system returns a TL;DR, key points, parties, dates, money, rights, obligations, and jargon explanations. |
| UC-06 | Tenant, employee, borrower, or citizen | Review potentially risky clauses | The system shows verified quotes, plain-language explanations, possible clarification requests, severity, and an overall score. |
| UC-07 | Document reader | Ask a question about the document | The system retrieves up to four relevant excerpts, answers from those excerpts, and returns verified supporting quotes. |
| UC-08 | Document reader | Ask about a dispute or whether to sign | The answer includes a not-legal-advice warning and recommends a qualified lawyer when the guardrail detects advice-seeking. |
| UC-09 | Multilingual reader | Translate the summary | The summary is translated to English, Hindi, or Telugu while preserving the JSON key structure. |
| UC-10 | Reader with accessibility needs | Listen to the summary | Browser speech synthesis reads the TL;DR and key points using the selected language locale. |
| UC-11 | Document reader | Export a report | The browser print dialog can print or save a summary and risk report as PDF. |
| UC-12 | Document reader | Start a new analysis | The current result view is cleared and the user may select another document. |
| UC-13 | API operator | Check API health | The health endpoint returns an `ok` status. |
| UC-14 | API operator | Run server tests or live evaluation | Node's test runner checks local behavior; the evaluation harness calls Groq and writes aggregate and per-document reports. |

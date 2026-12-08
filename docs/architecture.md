# Architecture

## System architecture

```mermaid
flowchart LR
  person[User]
  subgraph browser[Browser]
    ui[React + Vite UI]
    workspace[Workspace: chat and progressive result tabs]
    state[Upload, analysis and chat state]
  end
  subgraph api[Express API]
    middleware[Helmet, CORS, rate limit, Zod]
    upload[Upload and validation]
    sourceKind{Page images?}
    ocr[Vision OCR in uploaded order]
    extract[Text extraction, cleanup and chunking]
    store[(In-memory document Map<br/>1 hour TTL)]
    pipeline[Analysis pipeline]
    qa[BM25 retrieval and Q&A]
    translate[Summary translation]
    groq[Groq SDK wrapper]
  end
  subgraph agents[Document agents]
    classifier[Classifier]
    summary[Map-reduce summarizer]
    risks[Risk analyzer]
  end
  groqCloud[Groq API]
  logs[(JSONL usage log)]

  person --> ui
  ui <--> state
  state <--> workspace
  state -->|HTTP /api, Vite proxy in dev| middleware
  middleware --> upload
  upload --> sourceKind
  sourceKind -->|Yes| ocr
  sourceKind -->|No| extract
  ocr --> extract
  extract --> store
  middleware --> pipeline
  pipeline --> store
  pipeline --> workspace
  pipeline --> classifier
  pipeline --> summary
  pipeline --> risks
  middleware --> qa
  qa --> store
  middleware --> translate
  translate --> store
  ocr --> groq
  groq --> ocr
  classifier --> groq
  summary --> groq
  risks --> groq
  qa --> groq
  translate --> groq
  groq --> groqCloud
  groq --> logs
```

## Multi-agent pipeline

```mermaid
flowchart TD
  intake[POST /api/upload or /api/upload-text] --> kind{Page images?}
  kind -->|Yes| vision[Vision OCR each image in upload order]
  kind -->|No| extract[Extract or accept text]
  vision --> merge[Merge transcripts, clean text and chunk]
  extract --> merge
  merge --> store[(Store document and chunks in memory)]
  store --> workspace[Open Workspace and enable chat immediately]
  workspace --> start[POST /api/analyze/:documentId or Workspace analysis requests]
  start --> lookup[Validate UUID and load unexpired in-memory document]
  lookup --> classifier[Classifier: first 4000 chars, FAST model, JSON]
  classifier --> parallel{Run in parallel}
  parallel --> chunk[Split stored text into chunks]
  chunk --> map[MAP: extract facts per chunk using FAST model, concurrency 3]
  map --> reduce[REDUCE: combine facts into plain-language JSON using MAIN model]
  parallel --> riskChunks[Analyze each chunk for risk clauses using MAIN model]
  riskChunks --> verify[Verify quoted clauses against source; drop unverified; deduplicate]
  verify --> score[Sort severity and calculate overall risk score]
  reduce --> combine[Combine results and responsible-AI metadata]
  score --> combine
  combine --> response[Return classification, summary, risks, risk score, verification and usage metadata]
  workspace --> ask[POST /api/ask/:documentId while analysis runs]
  ask --> retrieve[BM25 selects up to four excerpts]
  retrieve --> qa[MAIN model answers with verified source quotes]
  qa --> workspace
  response --> workspace
```

## Upload → analyze → ask sequence

```mermaid
sequenceDiagram
  actor User
  participant UI as React client
  participant API as Express API
  participant Vision as Groq Vision model
  participant Extract as Extractor and chunker
  participant Store as In-memory Map
  participant Pipeline as Analysis pipeline
  participant Groq as Groq API

  User->>UI: Select PDF/DOCX/TXT, page images, or paste text
  UI->>API: POST /api/upload or /api/upload-text
  alt Page images
    API->>Vision: Transcribe each image in uploaded order
    Vision-->>API: Per-page transcripts
    API->>Extract: Merge transcripts, clean and chunk text
  else PDF, DOCX, TXT, or pasted text
    API->>Extract: Validate, extract/accept, clean and chunk text
  end
  Extract->>Store: Store document, chunks and expiry
  API-->>UI: documentId and file metadata
  UI-->>User: Open Workspace with chat immediately; show analysis progress
  par Classification
    UI->>API: POST /api/classify/:documentId
    API->>Groq: Classify document
    Groq-->>UI: Classification JSON
  and Summary
    UI->>API: POST /api/summarize/:documentId
    API->>Groq: Extract chunk facts and reduce summary
    Groq-->>UI: Summary JSON
  and Risk review
    UI->>API: POST /api/risks/:documentId
    API->>Groq: Analyze risks per chunk
    Groq-->>UI: Risk JSON and quote verification
  and Suggested questions and source
    UI->>API: POST /api/suggest-questions/:documentId
    API->>Groq: Reuse classification and generate questions
    Groq-->>UI: Six question chips
    UI->>API: GET /api/documents/:documentId
    API-->>UI: Full extracted/OCR text
  end
  Note over UI,User: Summary, Risky Clauses, and Key Details fill in as each task finishes; chat stays usable.
  User->>UI: Ask a question while analysis continues
  UI->>API: POST /api/ask/:documentId with question and recent history
  API->>Store: Retrieve chunks
  API->>API: BM25 selects up to four excerpts
  API->>Groq: Answer only from selected excerpts
  Groq-->>API: Answer JSON and source quotes
  API->>API: Verify quotes and apply legal-advice guardrail
  API-->>UI: Answer, quote verification and disclaimer
```

## Data flow diagram — Level 0

```mermaid
flowchart LR
  user[User] -->|Document/photo, question, language choice| app((EasyLegal))
  app -->|Workspace chat, progressive results, disclaimer| user
  app -->|Image bytes for OCR; masked text and selected excerpts| groq[(Groq Vision and chat models)]
  groq -->|Generated classifications, facts and responses| app
```

## Data flow diagram — Level 1

```mermaid
flowchart LR
  user[User]
  upload((1. Upload and validate))
  ocr((2. Vision OCR image pages))
  extract((3. Extract, clean and chunk))
  store[(D1: Process-local document Map)]
  classify((4. Classify))
  summarize((5. Map-reduce summarize))
  analyze((6. Analyze risks and verify quotes))
  retrieve((7. BM25 retrieve excerpts))
  answer((8. Answer question))
  translate((9. Translate summary))
  workspace[Workspace: immediate chat and progressive result tabs]
  groq[(Groq API)]
  ui[Client results and chat]
  usage[(LLM JSONL metadata log)]

  user -->|File, page photos, or pasted text| upload
  upload -->|Images| ocr
  upload -->|PDF DOCX TXT or text| extract
  ocr -->|Ordered transcripts| extract
  extract --> store
  store --> classify
  store --> summarize
  store --> analyze
  store --> retrieve
  retrieve --> answer
  summarize --> translate
  classify --> groq
  summarize --> groq
  analyze --> groq
  answer --> groq
  translate --> groq
  groq --> classify
  groq --> summarize
  groq --> analyze
  groq --> answer
  groq --> translate
  classify --> workspace
  summarize --> workspace
  analyze --> workspace
  answer --> workspace
  translate --> workspace
  workspace --> ui
  ui --> user
  ocr --> groq
  classify -. model, token and latency metadata .-> usage
  summarize -. model, token and latency metadata .-> usage
  analyze -. model, token and latency metadata .-> usage
  answer -. model, token and latency metadata .-> usage
  translate -. model, token and latency metadata .-> usage
```

## Storage and trust boundaries

- Uploaded data is held in memory; the server does not intentionally write source documents to disk. A process restart discards stored documents.
- Each stored document has a one-hour expiry. The Map is local to one server process, so multiple server instances do not share documents.
- The Groq wrapper writes call metadata (model, returned usage, latency, attempt, and error status) as JSON Lines under `server/logs/llm.log`; prompts and document text are not included in that log.
- Personal-detail masking defaults on and redacts Aadhaar, PAN, Indian phone numbers, and email addresses from text sent to document-model calls. The original cleaned text remains available in memory and in the Original Text tab. Image bytes must be sent to Vision unmasked for OCR; the upload notice asks users to hide details they do not want processed.
- Agent prompts append the untrusted-document warning. User-derived document content is escaped and passed inside `<document>` tags.
- All API JSON responses are decorated with the standard disclaimer and default quote-verification counters.

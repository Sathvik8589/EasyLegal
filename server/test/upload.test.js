import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { after, before } from 'node:test';
import app from '../src/app.js';
import { maxImageBytes, maxUploadImages } from '../src/config/uploads.js';
import { documentStore, storeDocument } from '../src/services/documentStore.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await once(server, 'close');
});

test('POST /api/upload stores extracted TXT and returns document metadata', async () => {
  const form = new FormData();
  form.append(
    'file',
    new Blob(['A plain text document for upload testing.'], { type: 'text/plain' }),
    'sample.txt',
  );
  form.append('maskPersonalDetails', 'false');

  const response = await fetch(`${baseUrl}/api/upload`, { method: 'POST', body: form });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.filename, 'sample.txt');
  assert.equal(result.charCount, 'A plain text document for upload testing.'.length);
  assert.equal(result.wordCount, 7);
  assert.equal(result.chunkCount, 1);
  assert.equal(result.sourceType, 'txt');
  assert.equal(result.pageCount, null);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.maskPersonalDetails, false);
  assert.equal(result.maskedItemCount, 0);
  assert.equal(documentStore.get(result.documentId).text, result.preview);
  assert.match(result.disclaimer, /not legal advice/);
  assert.deepEqual(result.verification, {
    totalQuotedClauses: 0,
    verifiedQuotedClauses: 0,
  });
});

test('POST /api/upload-text validates and stores pasted text', async () => {
  const response = await fetch(`${baseUrl}/api/upload-text`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'A pasted legal paragraph.', filename: 'contract.txt' }),
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.filename, 'contract.txt');
  assert.equal(result.preview, 'A pasted legal paragraph.');
  assert.equal(result.sourceType, 'text');
  assert.equal(result.pageCount, null);
  assert.deepEqual(result.warnings, []);
});

test('POST /api/upload-text reports masked item count and stores the original text', async () => {
  const text =
    'Aadhaar 1234 5678 9012; PAN ABCDE1234F; phone +91 98765 43210; email citizen@example.in.';
  const response = await fetch(`${baseUrl}/api/upload-text`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, maskPersonalDetails: true }),
  });
  const result = await response.json();
  const storedDocument = documentStore.get(result.documentId);

  assert.equal(response.status, 201);
  assert.equal(result.maskPersonalDetails, true);
  assert.equal(result.maskedItemCount, 4);
  assert.equal(storedDocument.maskPersonalDetails, true);
  assert.equal(storedDocument.maskedItemCount, 4);
  assert.equal(storedDocument.text, text);
});

test('POST /api/upload-text allows the user to turn masking off', async () => {
  const text = 'Contact +91 98765 43210 for details.';
  const response = await fetch(`${baseUrl}/api/upload-text`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, maskPersonalDetails: false }),
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.maskPersonalDetails, false);
  assert.equal(result.maskedItemCount, 0);
  assert.equal(documentStore.get(result.documentId).maskPersonalDetails, false);
});

test('GET /api/documents/:documentId returns the full cleaned text', async () => {
  const documentId = storeDocument({
    filename: 'contract.txt',
    text: 'Full extracted document text.',
    chunks: ['Full extracted document text.'],
  });

  const response = await fetch(`${baseUrl}/api/documents/${documentId}`);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.documentId, documentId);
  assert.equal(result.filename, 'contract.txt');
  assert.equal(result.text, 'Full extracted document text.');
});

test('POST /api/suggest-questions validates IDs and reports missing documents', async () => {
  const invalidIdResponse = await fetch(`${baseUrl}/api/suggest-questions/not-a-uuid`, {
    method: 'POST',
  });
  assert.equal(invalidIdResponse.status, 400);

  const missingDocumentResponse = await fetch(
    `${baseUrl}/api/suggest-questions/00000000-0000-4000-8000-000000000000`,
    { method: 'POST' },
  );
  assert.equal(missingDocumentResponse.status, 404);
});

test('POST /api/upload rejects unsupported file extensions', async () => {
  const form = new FormData();
  form.append('file', new Blob(['unsupported']), 'sample.rtf');

  const response = await fetch(`${baseUrl}/api/upload`, { method: 'POST', body: form });
  const result = await response.json();

  assert.equal(response.status, 415);
  assert.match(result.error, /Only PDF, DOCX, and TXT/);
});

test('POST /api/upload rejects an executable renamed with a JPG extension', async () => {
  const form = new FormData();
  form.append(
    'files',
    new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], { type: 'image/jpeg' }),
    'payload.jpg',
  );

  const response = await fetch(`${baseUrl}/api/upload`, { method: 'POST', body: form });
  const result = await response.json();

  assert.equal(response.status, 415);
  assert.match(result.error, /contents do not match/);
});

test('POST /api/upload rejects compressed images larger than four megabytes', async () => {
  const bytes = new Uint8Array(maxImageBytes + 1);
  bytes.set([0xff, 0xd8, 0xff]);
  const form = new FormData();
  form.append('files', new Blob([bytes], { type: 'image/jpeg' }), 'large.jpg');

  const response = await fetch(`${baseUrl}/api/upload`, { method: 'POST', body: form });
  const result = await response.json();

  assert.equal(response.status, 413);
  assert.match(result.error, /4 MB or smaller after compression/);
});

test('POST /api/upload enforces MAX_IMAGES for image page uploads', async () => {
  const form = new FormData();
  for (let index = 0; index <= maxUploadImages; index += 1) {
    form.append(
      'files',
      new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }),
      `page-${index + 1}.jpg`,
    );
  }

  const response = await fetch(`${baseUrl}/api/upload`, { method: 'POST', body: form });
  const result = await response.json();

  assert.equal(response.status, 400);
  assert.match(result.error, new RegExp(`no more than ${maxUploadImages} image pages`));
});

test('POST /api/upload-text rejects missing text', async () => {
  const response = await fetch(`${baseUrl}/api/upload-text`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });

  assert.equal(response.status, 400);
});

test('POST /api/classify/:documentId validates IDs and reports expired documents', async () => {
  const invalidIdResponse = await fetch(`${baseUrl}/api/classify/not-a-uuid`, {
    method: 'POST',
  });
  assert.equal(invalidIdResponse.status, 400);

  const missingDocumentResponse = await fetch(
    `${baseUrl}/api/classify/00000000-0000-4000-8000-000000000000`,
    { method: 'POST' },
  );
  assert.equal(missingDocumentResponse.status, 404);
});

test('POST /api/summarize/:documentId reports missing documents', async () => {
  const response = await fetch(
    `${baseUrl}/api/summarize/00000000-0000-4000-8000-000000000000`,
    { method: 'POST' },
  );

  assert.equal(response.status, 404);
});

test('POST /api/risks/:documentId reports missing documents', async () => {
  const response = await fetch(
    `${baseUrl}/api/risks/00000000-0000-4000-8000-000000000000`,
    { method: 'POST' },
  );

  assert.equal(response.status, 404);
});

test('POST /api/ask/:documentId validates the request before document lookup', async () => {
  const response = await fetch(
    `${baseUrl}/api/ask/00000000-0000-4000-8000-000000000000`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '' }),
    },
  );

  assert.equal(response.status, 400);
});

test('POST /api/analyze/:documentId returns responsible-AI fields for errors', async () => {
  const response = await fetch(
    `${baseUrl}/api/analyze/00000000-0000-4000-8000-000000000000`,
    {
      method: 'POST',
      headers: { origin: 'https://untrusted.example' },
    },
  );
  const result = await response.json();

  assert.equal(response.status, 404);
  assert.match(result.disclaimer, /not legal advice/);
  assert.deepEqual(result.verification, {
    totalQuotedClauses: 0,
    verifiedQuotedClauses: 0,
  });
  assert.notEqual(
    response.headers.get('access-control-allow-origin'),
    'https://untrusted.example',
  );
});

test('POST /api/translate/:documentId validates language and returns the cached English summary', async () => {
  const documentId = storeDocument({
    filename: 'translation-test.txt',
    text: 'Example document.',
    chunks: ['Example document.'],
  });
  const summary = {
    tldr: 'A short summary.',
    key_points: ['One', 'Two', 'Three', 'Four', 'Five'],
    parties: [],
    important_dates: [],
    money_involved: [],
    your_obligations: [],
    your_rights: [],
    jargon_explained: [],
  };
  documentStore.get(documentId).summary = summary;

  try {
    const invalidResponse = await fetch(`${baseUrl}/api/translate/${documentId}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ language: 'Tamil' }),
    });
    assert.equal(invalidResponse.status, 400);

    const response = await fetch(`${baseUrl}/api/translate/${documentId}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ language: 'English' }),
    });
    const result = await response.json();

    assert.equal(response.status, 200);
    assert.equal(result.language, 'English');
    assert.deepEqual(result.summary, summary);
  } finally {
    documentStore.delete(documentId);
  }
});

test('POST /api/translate/:documentId requires an analyzed summary', async () => {
  const documentId = storeDocument({
    filename: 'translation-test.txt',
    text: 'Example document.',
    chunks: ['Example document.'],
  });

  try {
    const response = await fetch(`${baseUrl}/api/translate/${documentId}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ language: 'Hindi' }),
    });
    const result = await response.json();

    assert.equal(response.status, 409);
    assert.match(result.error, /Analyze the document/);
  } finally {
    documentStore.delete(documentId);
  }
});

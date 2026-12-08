import { randomUUID } from 'node:crypto';
import { getStore } from '@netlify/blobs';

export const documentStore = new Map();
const documentTtlMs = 60 * 60 * 1000;
const netlifyDocumentTtlMs = documentTtlMs - 60 * 1000;
const blobStoreName = 'easylegal-documents';

function usesNetlifyBlobs() {
  return process.env.NETLIFY === 'true';
}

function getBlobStore() {
  return getStore({ name: blobStoreName, consistency: 'strong' });
}

function serializableDocument(document) {
  return Object.fromEntries(
    Object.entries(document)
      .filter(([key]) => !key.endsWith('Promise'))
      .map(([key, value]) => [
        key,
        value instanceof Map ? Object.fromEntries(value) : value,
      ]),
  );
}

export function storeDocument({
  filename,
  text,
  chunks,
  maskPersonalDetails = true,
  maskedItemCount = 0,
}) {
  const documentId = randomUUID();
  const createdAt = Date.now();
  const expiresAt =
    createdAt + (usesNetlifyBlobs() ? netlifyDocumentTtlMs : documentTtlMs);
  const document = {
    documentId,
    filename,
    text,
    chunks,
    maskPersonalDetails,
    maskedItemCount,
    createdAt,
    expiresAt,
  };

  if (usesNetlifyBlobs()) {
    return getBlobStore()
      .setJSON(documentId, document, { metadata: { expiresAt } })
      .then(() => documentId);
  }

  documentStore.set(documentId, document);

  const expiryTimer = setTimeout(() => documentStore.delete(documentId), documentTtlMs);
  expiryTimer.unref();
  return documentId;
}

export async function getStoredDocument(documentId) {
  if (!usesNetlifyBlobs()) return documentStore.get(documentId);

  const store = getBlobStore();
  const document = await store.get(documentId, { type: 'json' });
  if (!document) return undefined;
  if (document.expiresAt <= Date.now()) {
    await store.delete(documentId);
    return undefined;
  }
  return document;
}

export async function saveStoredDocument(documentId, document) {
  if (!usesNetlifyBlobs()) {
    documentStore.set(documentId, document);
    return;
  }
  await getBlobStore().setJSON(
    documentId,
    serializableDocument(document),
    { metadata: { expiresAt: document.expiresAt } },
  );
}

export async function deleteStoredDocument(documentId) {
  if (!usesNetlifyBlobs()) {
    documentStore.delete(documentId);
    return;
  }
  await getBlobStore().delete(documentId);
}

export async function deleteExpiredDocuments() {
  if (!usesNetlifyBlobs()) return 0;

  const store = getBlobStore();
  let deleted = 0;
  const { blobs } = await store.list();
  for (const blob of blobs) {
    const entry = await store.getMetadata(blob.key);
    if (entry?.metadata.expiresAt <= Date.now()) {
      await store.delete(blob.key);
      deleted += 1;
    }
  }
  return deleted;
}

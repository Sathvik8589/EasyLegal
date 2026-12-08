import { randomUUID } from 'node:crypto';

export const documentStore = new Map();
const documentTtlMs = 60 * 60 * 1000;

export function storeDocument({
  filename,
  text,
  chunks,
  maskPersonalDetails = true,
  maskedItemCount = 0,
}) {
  const documentId = randomUUID();
  const createdAt = Date.now();

  documentStore.set(documentId, {
    filename,
    text,
    chunks,
    maskPersonalDetails,
    maskedItemCount,
    createdAt,
    expiresAt: createdAt + documentTtlMs,
  });

  const expiryTimer = setTimeout(() => documentStore.delete(documentId), documentTtlMs);
  expiryTimer.unref();
  return documentId;
}

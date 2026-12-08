import { Router } from 'express';
import { z } from 'zod';
import { summarizeDocument } from '../agents/summarizer.js';
import {
  deleteStoredDocument,
  getStoredDocument,
  saveStoredDocument,
} from '../services/documentStore.js';

const router = Router();
const documentIdSchema = z.string().uuid();

async function getCachedSummary(document) {
  if (document.summary) return document.summary;
  if (!document.summaryPromise) {
    document.summaryPromise = summarizeDocument(document.chunks, {
      maskPersonalDetails: document.maskPersonalDetails,
      text: document.text,
    });
  }

  const summaryPromise = document.summaryPromise;
  try {
    const summary = await summaryPromise;
    document.summary = summary;
    await saveStoredDocument(document.documentId, document);
    return summary;
  } finally {
    if (document.summaryPromise === summaryPromise) {
      delete document.summaryPromise;
    }
  }
}

router.post('/summarize/:documentId', async (request, response, next) => {
  try {
    const idValidation = documentIdSchema.safeParse(request.params.documentId);
    if (!idValidation.success) {
      response.status(400).json({ error: 'documentId must be a valid UUID.' });
      return;
    }

    const document = await getStoredDocument(idValidation.data);
    if (!document || document.expiresAt <= Date.now()) {
      await deleteStoredDocument(idValidation.data);
      response.status(404).json({ error: 'Document was not found or has expired.' });
      return;
    }

    response.json(await getCachedSummary(document));
  } catch (error) {
    next(error);
  }
});

export default router;

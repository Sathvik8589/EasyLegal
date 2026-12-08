import { Router } from 'express';
import { z } from 'zod';
import { translateSummary } from '../agents/translator.js';
import {
  deleteStoredDocument,
  getStoredDocument,
  saveStoredDocument,
} from '../services/documentStore.js';

const router = Router();
const documentIdSchema = z.string().uuid();
const requestSchema = z
  .object({ language: z.enum(['English', 'Hindi', 'Telugu']) })
  .strict();
const translationPromises = new Map();

async function getTranslation(document, language) {
  if (language === 'English') return document.summary;

  document.translations ??= {};
  const cached = document.translations[language];
  if (cached) return cached;

  const cacheKey = `${document.documentId}:${language}`;
  let translationPromise = translationPromises.get(cacheKey);
  if (!translationPromise) {
    translationPromise = translateSummary(document.summary, language, {
      maskPersonalDetails: document.maskPersonalDetails,
    });
    translationPromises.set(cacheKey, translationPromise);
  }

  try {
    const translation = await translationPromise;
    document.translations[language] = translation;
    await saveStoredDocument(document.documentId, document);
    return translation;
  } finally {
    if (translationPromises.get(cacheKey) === translationPromise) {
      translationPromises.delete(cacheKey);
    }
  }
}

router.post('/translate/:documentId', async (request, response, next) => {
  try {
    const idValidation = documentIdSchema.safeParse(request.params.documentId);
    if (!idValidation.success) {
      response.status(400).json({ error: 'documentId must be a valid UUID.' });
      return;
    }

    const bodyValidation = requestSchema.safeParse(request.body);
    if (!bodyValidation.success) throw bodyValidation.error;

    const document = await getStoredDocument(idValidation.data);
    if (!document || document.expiresAt <= Date.now()) {
      await deleteStoredDocument(idValidation.data);
      response.status(404).json({ error: 'Document was not found or has expired.' });
      return;
    }
    if (!document.summary) {
      response.status(409).json({ error: 'Analyze the document before requesting a translation.' });
      return;
    }

    try {
      const summary = await getTranslation(document, bodyValidation.data.language);
      response.json({ summary, language: bodyValidation.data.language });
    } catch (error) {
      console.error('[translate] translation failed:', error.message);
      response.status(500).json({ error: 'Translation failed, please try again' });
    }
  } catch (error) {
    next(error);
  }
});

export default router;

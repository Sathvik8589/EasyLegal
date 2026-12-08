import { Router } from 'express';
import { z } from 'zod';
import { translateSummary } from '../agents/translator.js';
import { documentStore } from '../services/documentStore.js';

const router = Router();
const documentIdSchema = z.string().uuid();
const requestSchema = z
  .object({ language: z.enum(['English', 'Hindi', 'Telugu']) })
  .strict();

async function getTranslation(document, language) {
  if (language === 'English') return document.summary;

  document.translations ??= new Map();
  const cached = document.translations.get(language);
  if (cached) return cached;

  const translationPromise = translateSummary(document.summary, language, {
    maskPersonalDetails: document.maskPersonalDetails,
  });
  document.translations.set(language, translationPromise);
  try {
    const translation = await translationPromise;
    document.translations.set(language, translation);
    return translation;
  } catch (error) {
    if (document.translations.get(language) === translationPromise) {
      document.translations.delete(language);
    }
    throw error;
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

    const document = documentStore.get(idValidation.data);
    if (!document || document.expiresAt <= Date.now()) {
      documentStore.delete(idValidation.data);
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

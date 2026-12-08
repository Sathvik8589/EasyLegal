import { Router } from 'express';
import { z } from 'zod';
import { suggestDocumentQuestions } from '../agents/questionSuggester.js';
import { documentStore } from '../services/documentStore.js';
import { getDocumentClassification } from '../services/documentAnalysis.js';

const router = Router();
const documentIdSchema = z.string().uuid();

router.post('/suggest-questions/:documentId', async (request, response, next) => {
  try {
    const idValidation = documentIdSchema.safeParse(request.params.documentId);
    if (!idValidation.success) {
      response.status(400).json({ error: 'documentId must be a valid UUID.' });
      return;
    }

    const document = documentStore.get(idValidation.data);
    if (!document || document.expiresAt <= Date.now()) {
      documentStore.delete(idValidation.data);
      response.status(404).json({ error: 'Document was not found or has expired.' });
      return;
    }

    const classification = await getDocumentClassification(document);
    const questions = await suggestDocumentQuestions({
      documentType: classification.type,
      text: document.text,
      maskPersonalDetails: document.maskPersonalDetails,
    });
    response.json({ questions });
  } catch (error) {
    next(error);
  }
});

export default router;

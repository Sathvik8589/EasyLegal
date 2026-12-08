import { Router } from 'express';
import { z } from 'zod';
import { documentStore } from '../services/documentStore.js';
import { getDocumentClassification } from '../services/documentAnalysis.js';

const router = Router();
const documentIdSchema = z.string().uuid();

router.post('/classify/:documentId', async (request, response, next) => {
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

    response.json(await getDocumentClassification(document));
  } catch (error) {
    next(error);
  }
});

export default router;

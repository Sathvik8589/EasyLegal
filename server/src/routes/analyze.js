import { Router } from 'express';
import { z } from 'zod';
import { analyzeDocument } from '../pipeline.js';

const router = Router();
const documentIdSchema = z.string().uuid();

router.post('/analyze/:documentId', async (request, response, next) => {
  try {
    const validation = documentIdSchema.safeParse(request.params.documentId);
    if (!validation.success) {
      response.status(400).json({ error: 'documentId must be a valid UUID.' });
      return;
    }

    response.json(await analyzeDocument(validation.data));
  } catch (error) {
    next(error);
  }
});

export default router;

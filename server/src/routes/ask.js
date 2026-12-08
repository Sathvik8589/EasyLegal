import { Router } from 'express';
import { z } from 'zod';
import { answerDocumentQuestion, selectRelevantChunks } from '../agents/qa.js';
import {
  deleteStoredDocument,
  getStoredDocument,
} from '../services/documentStore.js';

const router = Router();
const documentIdSchema = z.string().uuid();
const requestSchema = z
  .object({
    question: z.string().trim().min(1).max(4000),
    history: z
      .array(
        z
          .object({
            role: z.enum(['user', 'assistant']),
            content: z.string().trim().min(1).max(4000),
          })
          .strict(),
      )
      .max(50)
      .optional()
      .default([]),
  })
  .strict();

router.post('/ask/:documentId', async (request, response, next) => {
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

    const history = bodyValidation.data.history.slice(-12);
    const question = bodyValidation.data.question;
    const retrievalQuestion = [
      ...history
        .filter((message) => message.role === 'user')
        .map((message) => message.content),
      question,
    ].join(' ');
    const chunksRetrieved = selectRelevantChunks(
      retrievalQuestion,
      document.chunks,
    ).length;
    console.log(
      '[ask]',
      JSON.stringify({
        documentId: idValidation.data,
        question,
        chunksRetrieved,
        model: process.env.GROQ_MODEL_MAIN,
      }),
    );

    response.json(
      await answerDocumentQuestion({
        question,
        history,
        chunks: document.chunks,
        maskPersonalDetails: document.maskPersonalDetails,
        onLLMCall: (result) =>
          console.log('[ask] raw model reply:', result.text.slice(0, 300)),
      }),
    );
  } catch (error) {
    console.error('[ask] error:', error.message);
    next(error);
  }
});

export default router;

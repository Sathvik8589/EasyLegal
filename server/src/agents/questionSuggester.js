import { z } from 'zod';
import { callLLM } from '../services/groq.js';
import { maskPII } from '../services/piiMasker.js';
import { withDocumentSafety, wrapDocument } from '../services/responsibleAI.js';

const systemPrompt = withDocumentSafety(
  'Generate 6 questions an ordinary person with no legal background would likely want to ask about this specific document. Questions must be answerable from the text, short, and in simple English. Respond ONLY with JSON {"questions": [string]}.',
);

const questionSchema = z
  .object({
    questions: z.array(z.string().trim().min(1).max(160)).length(6),
  })
  .strict();

export async function suggestDocumentQuestions({
  documentType,
  text,
  maskPersonalDetails = true,
  invokeLLM = callLLM,
}) {
  if (typeof text !== 'string' || !text.trim() || typeof documentType !== 'string') {
    throw new TypeError('A document type and non-empty document text are required.');
  }

  const model = process.env.GROQ_MODEL_FAST;
  if (!model) {
    const error = new Error('GROQ_MODEL_FAST must be configured to suggest questions.');
    error.statusCode = 503;
    throw error;
  }

  const result = await invokeLLM({
    system: systemPrompt,
    user: JSON.stringify({
      document_type: documentType,
      excerpt: wrapDocument(
        (maskPersonalDetails ? maskPII(text).text : text).slice(0, 8000),
      ),
    }),
    model,
    json: true,
  });
  const validation = questionSchema.safeParse(result.data);
  if (!validation.success) {
    const error = new Error('Groq returned invalid suggested questions.');
    error.statusCode = 502;
    throw error;
  }
  return validation.data.questions;
}

import { z } from 'zod';
import { callLLM } from '../services/groq.js';
import { maskPII } from '../services/piiMasker.js';
import { withDocumentSafety, wrapDocument } from '../services/responsibleAI.js';

const systemPrompt = withDocumentSafety(
  'You are a legal document classification agent for Indian legal documents. Classify the document into exactly one type: rental_agreement, employment_contract, loan_agreement, sale_deed, fir, court_notice, legal_notice, terms_and_conditions, affidavit, other. Also detect the main language of the document. Respond ONLY with JSON: {"type": string, "confidence": number between 0 and 1, "language": string, "parties": [string], "one_line_description": string}. If you are unsure, use type \'other\' and a low confidence. Never invent information not present in the text.',
);

const classificationSchema = z
  .object({
    type: z.enum([
      'rental_agreement',
      'employment_contract',
      'loan_agreement',
      'sale_deed',
      'fir',
      'court_notice',
      'legal_notice',
      'terms_and_conditions',
      'affidavit',
      'other',
    ]),
    confidence: z.number().min(0).max(1),
    language: z.string().trim().min(1),
    parties: z.array(z.string().trim().min(1)),
    one_line_description: z.string().trim().min(1),
  })
  .strict();

export async function classifyDocument(
  documentText,
  { onLLMCall, maskPersonalDetails = true } = {},
) {
  if (typeof documentText !== 'string' || !documentText.trim()) {
    throw new TypeError('Document text must be a non-empty string.');
  }

  const model = process.env.GROQ_MODEL_FAST;
  if (!model) {
    const error = new Error('GROQ_MODEL_FAST must be configured to classify documents.');
    error.statusCode = 503;
    throw error;
  }

  const result = await callLLM({
    system: systemPrompt,
    user: wrapDocument(
      (maskPersonalDetails ? maskPII(documentText).text : documentText).slice(0, 4000),
    ),
    model,
    json: true,
  });
  onLLMCall?.(result);

  const validation = classificationSchema.safeParse(result.data);
  if (!validation.success) {
    const error = new Error('Groq returned an invalid document classification.');
    error.statusCode = 502;
    throw error;
  }

  return validation.data;
}

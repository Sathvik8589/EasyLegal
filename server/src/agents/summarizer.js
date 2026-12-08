import { z } from 'zod';
import { callLLM } from '../services/groq.js';
import { mapWithConcurrency } from '../services/mapWithConcurrency.js';
import { chunkText } from '../services/documentProcessor.js';
import { maskPII } from '../services/piiMasker.js';
import { withDocumentSafety, wrapDocument } from '../services/responsibleAI.js';

const mapSystemPrompt = withDocumentSafety(
  'You extract key facts from Indian legal documents. Use only facts stated in the provided chunk. Return ONLY a JSON object with exactly these keys: parties, dates, amounts, obligations, rights, deadlines, penalties. Each value must be an array of concise strings. Use an empty array when the chunk does not mention that kind of fact. Do not infer or invent information.',
);

const reduceSystemPrompt = withDocumentSafety(`You are a legal document simplification agent helping ordinary Indian citizens with no legal background. Using ONLY the extracted facts provided, produce JSON with:
{
 "tldr": "2-3 sentence summary in very simple English",
 "key_points": ["5-8 bullet points in plain language"],
 "parties": [{"name": "", "role": ""}],
 "important_dates": [{"label": "", "date": ""}],
 "money_involved": [{"label": "", "amount": ""}],
 "your_obligations": ["what the reader must do"],
 "your_rights": ["what the reader is entitled to"],
 "jargon_explained": [{"term": "", "meaning": ""}]
}
Rules: Use words a Class 8 student understands. Do not add facts not present in the source. If something is missing or unclear, write 'Not mentioned in the document'. Never give legal advice, only explain.`);

const factsSchema = z
  .object({
    parties: z.array(z.string().trim().min(1)),
    dates: z.array(z.string().trim().min(1)),
    amounts: z.array(z.string().trim().min(1)),
    obligations: z.array(z.string().trim().min(1)),
    rights: z.array(z.string().trim().min(1)),
    deadlines: z.array(z.string().trim().min(1)),
    penalties: z.array(z.string().trim().min(1)),
  })
  .strict();

export const summarySchema = z
  .object({
    tldr: z.string().trim().min(1),
    key_points: z.array(z.string().trim().min(1)).min(5).max(8),
    parties: z.array(
      z.object({ name: z.string(), role: z.string() }).strict(),
    ),
    important_dates: z.array(
      z.object({ label: z.string(), date: z.string() }).strict(),
    ),
    money_involved: z.array(
      z.object({ label: z.string(), amount: z.string() }).strict(),
    ),
    your_obligations: z.array(z.string().trim().min(1)),
    your_rights: z.array(z.string().trim().min(1)),
    jargon_explained: z.array(
      z.object({ term: z.string(), meaning: z.string() }).strict(),
    ),
  })
  .strict();

function invalidModelResponse(message) {
  const error = new Error(message);
  error.statusCode = 502;
  return error;
}

export async function summarizeDocument(
  chunks,
  { onLLMCall, maskPersonalDetails = true, text } = {},
) {
  if (
    !Array.isArray(chunks) ||
    chunks.length === 0 ||
    chunks.some((chunk) => typeof chunk !== 'string' || !chunk.trim())
  ) {
    throw new TypeError('At least one non-empty document chunk is required.');
  }

  const fastModel = process.env.GROQ_MODEL_FAST;
  const mainModel = process.env.GROQ_MODEL_MAIN;
  if (!fastModel || !mainModel) {
    const error = new Error('GROQ_MODEL_FAST and GROQ_MODEL_MAIN must be configured.');
    error.statusCode = 503;
    throw error;
  }

  const chunksForModel = maskPersonalDetails
    ? typeof text === 'string'
      ? chunkText(maskPII(text).text)
      : chunks.map((chunk) => maskPII(chunk).text)
    : chunks;
  const chunkFacts = await mapWithConcurrency(chunksForModel, async (chunk) => {
    const result = await callLLM({
      system: mapSystemPrompt,
      user: wrapDocument(chunk),
      model: fastModel,
      json: true,
    });
    onLLMCall?.(result);
    const validation = factsSchema.safeParse(result.data);
    if (!validation.success) {
      throw invalidModelResponse('Groq returned invalid extracted facts.');
    }
    return validation.data;
  });

  const result = await callLLM({
    system: reduceSystemPrompt,
    user: wrapDocument(JSON.stringify(chunkFacts)),
    model: mainModel,
    json: true,
  });
  onLLMCall?.(result);
  const validation = summarySchema.safeParse(result.data);
  if (!validation.success) {
    throw invalidModelResponse('Groq returned an invalid document summary.');
  }

  return validation.data;
}

import { z } from 'zod';
import { callLLM } from '../services/groq.js';
import { withDocumentSafety, wrapDocument } from '../services/responsibleAI.js';
import { maskPII } from '../services/piiMasker.js';

const systemPrompt = withDocumentSafety(
  'You are a legal document question-answering assistant. Answer the user\'s question ONLY using the provided document excerpts. Answer from the excerpts even if the wording differs from the question. Only refuse if the topic is truly absent; if so, say exactly: \'I could not find this in the document.\' Do not use outside knowledge to fill gaps. Answer in simple language. Respond in JSON: {"answer": string, "supporting_quotes": [short exact quotes from the excerpts], "confidence": "high|medium|low", "needs_lawyer": boolean}.',
);

const qaResultSchema = z
  .object({
    answer: z.string().trim().min(1),
    supporting_quotes: z.array(z.string().trim().min(1).max(300)),
    confidence: z.enum(['high', 'medium', 'low']),
    needs_lawyer: z.boolean(),
  })
  .strict();

const legalAdviceNote =
  'This is not legal advice. Please consult a qualified lawyer before deciding what to do.';

function tokenize(text) {
  return text.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function selectRelevantChunks(question, chunks, limit = 4) {
  if (!Array.isArray(chunks) || !Number.isInteger(limit) || limit < 1) {
    throw new TypeError('Chunks must be an array and the result limit must be positive.');
  }
  if (chunks.length === 0) return [];

  const queryTerms = new Set(tokenize(question));
  const documents = chunks.map((chunk) => {
    const terms = tokenize(chunk);
    const frequencies = new Map();
    for (const term of terms) {
      frequencies.set(term, (frequencies.get(term) ?? 0) + 1);
    }
    return { terms, frequencies };
  });
  const documentFrequency = new Map();
  for (const document of documents) {
    for (const term of document.frequencies.keys()) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
  }

  const averageLength =
    documents.reduce((total, document) => total + document.terms.length, 0) /
    documents.length;
  const k1 = 1.5;
  const b = 0.75;

  const rankedChunks = documents
    .map((document, index) => {
      let score = 0;
      for (const term of queryTerms) {
        const frequency = document.frequencies.get(term) ?? 0;
        if (!frequency) continue;

        const docFrequency = documentFrequency.get(term);
        const inverseDocumentFrequency = Math.log(
          1 + (documents.length - docFrequency + 0.5) / (docFrequency + 0.5),
        );
        const lengthNormalization =
          k1 * (1 - b + b * (document.terms.length / averageLength));
        score +=
          inverseDocumentFrequency *
          ((frequency * (k1 + 1)) / (frequency + lengthNormalization));
      }
      return { chunk: chunks[index], index, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, limit)
    .map(({ chunk }) => chunk);
  if (rankedChunks.length > 0) return rankedChunks;

  const documentLength = chunks.reduce((total, chunk) => total + chunk.length, 0);
  return documentLength <= 12000 ? chunks : chunks.slice(0, limit);
}

export function isLegalAdviceQuestion(question) {
  const normalized = question.toLocaleLowerCase();
  const asksAboutSigning =
    /\b(sign|signing|signature|execute|accept)\b/.test(normalized) &&
    /\b(should|shouldn't|must|need to|can i|may i|is it safe|is it okay|is it ok|is it wise|is it advisable|good idea|worth|recommend|advise)\b/.test(
      normalized,
    );
  if (asksAboutSigning) return true;

  const disputeContext =
    /\b(dispute|conflict|claim|lawsuit|sue|suing|suit|court case|case|eviction|evicted|termination|breach|landlord|tenant|employer|employee|borrower|lender|legal notice|police)\b/.test(
      normalized,
    );
  const actionAdvice =
    /\b(what should|what can|what do|how should|how do|how to|should i|should we|can i|may i|what steps|next step|what action|respond|reply|challenge|file|complain|settle|take action|options|recommend|advise|advice)\b/.test(
      normalized,
    );
  return disputeContext && actionAdvice;
}

function normalizeQuote(text) {
  return text
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function quoteAppearsInExcerpts(quote, excerpts) {
  const normalizedQuote = normalizeQuote(quote);
  return (
    normalizedQuote.length > 0 &&
    excerpts.some((excerpt) => normalizeQuote(excerpt).includes(normalizedQuote))
  );
}

function parseModelReply(rawReply) {
  const unfenced = rawReply
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  const jsonBlock = unfenced.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonBlock) return null;

  try {
    return JSON.parse(jsonBlock);
  } catch {
    return null;
  }
}

export async function answerDocumentQuestion({
  question,
  history = [],
  chunks,
  onLLMCall,
  maskPersonalDetails = true,
}) {
  if (
    typeof question !== 'string' ||
    !question.trim() ||
    !Array.isArray(chunks) ||
    chunks.length === 0 ||
    !Array.isArray(history)
  ) {
    throw new TypeError('A question and document chunks are required.');
  }

  const chunksForModel = maskPersonalDetails
    ? chunks.map((chunk) => maskPII(chunk).text)
    : chunks;
  const recentHistory = history.slice(-12).map((message) => ({
    ...message,
    content: maskPersonalDetails ? maskPII(message.content).text : message.content,
  }));
  const questionForModel = maskPersonalDetails ? maskPII(question).text : question;
  const retrievalQuestion = [
    ...recentHistory
      .filter((message) => message.role === 'user')
      .map((message) => message.content),
    question,
  ].join(' ');
  const selectedChunks = selectRelevantChunks(retrievalQuestion, chunksForModel);
  const adviceQuestion = isLegalAdviceQuestion(question);
  if (selectedChunks.length === 0) {
    return {
      answer: adviceQuestion
        ? `I could not find this in the document.\n\n${legalAdviceNote}`
        : 'I could not find this in the document.',
      supporting_quotes: [],
      confidence: 'low',
      needs_lawyer: adviceQuestion,
      verification: { totalQuotedClauses: 0, verifiedQuotedClauses: 0 },
    };
  }

  const model = process.env.GROQ_MODEL_MAIN;
  if (!model) {
    const error = new Error('GROQ_MODEL_MAIN must be configured to answer questions.');
    error.statusCode = 503;
    throw error;
  }

  const result = await callLLM({
    system: systemPrompt,
    history: recentHistory,
    user: JSON.stringify({
      question: questionForModel,
      excerpts: selectedChunks.map(wrapDocument),
    }),
    model,
    json: false,
  });
  const rawReply =
    typeof result.text === 'string'
      ? result.text
      : JSON.stringify(result.data ?? '');
  onLLMCall?.({ ...result, text: rawReply });
  const validation = qaResultSchema.safeParse(parseModelReply(rawReply));

  const modelOutput = validation.success
    ? validation.data
    : {
        answer: rawReply.trim() || 'I could not find this in the document.',
        supporting_quotes: [],
        confidence: 'low',
        needs_lawyer: false,
      };
  const answer = modelOutput.answer;
  const verifiedQuotes = modelOutput.supporting_quotes.filter((quote) =>
    quoteAppearsInExcerpts(quote, selectedChunks),
  );
  const response = {
    ...modelOutput,
    supporting_quotes: verifiedQuotes,
    verification: {
      totalQuotedClauses: validation.data.supporting_quotes.length,
      verifiedQuotedClauses: verifiedQuotes.length,
    },
  };
  if (adviceQuestion) {
    if (
      !answer.toLocaleLowerCase().includes('not legal advice') ||
      !answer.toLocaleLowerCase().includes('qualified lawyer')
    ) {
      response.answer = `${answer}\n\n${legalAdviceNote}`;
    }
    response.needs_lawyer = true;
  }

  return response;
}

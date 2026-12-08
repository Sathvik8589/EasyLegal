import { z } from 'zod';
import { callLLM } from '../services/groq.js';
import { mapWithConcurrency } from '../services/mapWithConcurrency.js';
import { chunkText } from '../services/documentProcessor.js';
import { maskPII } from '../services/piiMasker.js';
import { withDocumentSafety, wrapDocument } from '../services/responsibleAI.js';

const systemPrompt = withDocumentSafety(`You are a risk analysis agent reviewing a legal document on behalf of the weaker party (tenant, employee, borrower, or citizen). Identify clauses that are unfair, one-sided, ambiguous, unusually harsh, or legally risky. Respond ONLY with JSON:
{"risks": [{
 "clause_text": "exact short quote from the document, max 300 chars",
 "category": "one of: financial, termination, penalty, liability, privacy, jurisdiction, renewal, ambiguity, rights_waiver, other",
 "severity": "low | medium | high",
 "why_risky": "plain-language explanation in 1-2 sentences",
 "suggestion": "what the person could ask to change or clarify"
}]}
Rules: Quote clauses exactly from the text. If no risks exist in this chunk return {"risks": []}. Do not invent clauses. Do not state that anything is illegal; say 'may be unfair' or 'may need legal review'.`);

const riskSchema = z
  .object({
    clause_text: z.string().trim().min(1).max(300),
    category: z.enum([
      'financial',
      'termination',
      'penalty',
      'liability',
      'privacy',
      'jurisdiction',
      'renewal',
      'ambiguity',
      'rights_waiver',
      'other',
    ]),
    severity: z.enum(['low', 'medium', 'high']),
    why_risky: z.string().trim().min(1),
    suggestion: z.string().trim().min(1),
  })
  .strict();

const risksSchema = z.object({ risks: z.array(riskSchema) }).strict();
const severityWeight = { low: 10, medium: 30, high: 60 };

function normalizeQuote(text) {
  return text
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function getTokens(text) {
  const normalized = normalizeQuote(text);
  return normalized ? normalized.split(' ') : [];
}

function countNgrams(tokens, ngramSize = 2) {
  const counts = new Map();
  for (let index = 0; index <= tokens.length - ngramSize; index += 1) {
    const ngram = tokens.slice(index, index + ngramSize).join(' ');
    counts.set(ngram, (counts.get(ngram) ?? 0) + 1);
  }
  return counts;
}

function verifyNormalizedQuote(quote, normalizedSource, normalizedChunk) {
  const normalizedQuote = normalizeQuote(quote);
  if (!normalizedQuote) return false;
  return (
    normalizedChunk.includes(normalizedQuote) ||
    normalizedSource.includes(normalizedQuote)
  );
}

export function verifyClauseText(clauseText, sourceText, sourceChunk = sourceText) {
  return verifyNormalizedQuote(
    clauseText,
    normalizeQuote(sourceText),
    normalizeQuote(sourceChunk),
  );
}

function bigramDiceSimilarity(leftText, rightText) {
  const leftTokens = getTokens(leftText);
  const rightTokens = getTokens(rightText);
  if (leftTokens.join(' ') === rightTokens.join(' ')) return 1;
  if (leftTokens.length < 4 || rightTokens.length < 4) return 0;

  const leftNgrams = countNgrams(leftTokens);
  const rightNgrams = countNgrams(rightTokens);
  let shared = 0;
  for (const [ngram, count] of leftNgrams) {
    shared += Math.min(count, rightNgrams.get(ngram) ?? 0);
  }
  return (2 * shared) / (leftTokens.length + rightTokens.length - 2);
}

export function deduplicateRisks(risks) {
  const uniqueRisks = [];

  for (const risk of risks) {
    const duplicateIndex = uniqueRisks.findIndex(
      (existing) =>
        existing.category === risk.category &&
        bigramDiceSimilarity(existing.clause_text, risk.clause_text) >= 0.85,
    );

    if (duplicateIndex === -1) {
      uniqueRisks.push(risk);
    } else if (
      severityWeight[risk.severity] >
      severityWeight[uniqueRisks[duplicateIndex].severity]
    ) {
      uniqueRisks[duplicateIndex] = risk;
    }
  }

  return uniqueRisks;
}

function invalidModelResponse(message) {
  const error = new Error(message);
  error.statusCode = 502;
  return error;
}

export async function analyzeDocumentRisks({
  text,
  chunks,
  onLLMCall,
  maskPersonalDetails = true,
}) {
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    !Array.isArray(chunks) ||
    chunks.length === 0 ||
    chunks.some((chunk) => typeof chunk !== 'string' || !chunk.trim())
  ) {
    throw new TypeError('Document text and non-empty chunks are required.');
  }

  const model = process.env.GROQ_MODEL_MAIN;
  if (!model) {
    const error = new Error('GROQ_MODEL_MAIN must be configured to analyze risks.');
    error.statusCode = 503;
    throw error;
  }

  const sourceForModel = maskPersonalDetails ? maskPII(text).text : text;
  const chunksForModel = maskPersonalDetails
    ? chunkText(sourceForModel)
    : chunks;
  const chunkRisks = await mapWithConcurrency(chunksForModel, async (chunk) => {
    const result = await callLLM({
      system: systemPrompt,
      user: wrapDocument(chunk),
      model,
      json: true,
    });
    onLLMCall?.(result);
    const validation = risksSchema.safeParse(result.data);
    if (!validation.success) {
      throw invalidModelResponse('Groq returned invalid risk analysis JSON.');
    }
    return validation.data.risks.map((risk) => ({
      risk,
      normalizedChunk: normalizeQuote(chunk),
    }));
  });

  const normalizedSource = normalizeQuote(sourceForModel);
  const candidateRisks = chunkRisks.flat();
  const verifiedCandidates = candidateRisks
    .filter(({ risk, normalizedChunk }) =>
      verifyNormalizedQuote(risk.clause_text, normalizedSource, normalizedChunk),
    )
    .map(({ risk }) => risk);
  const risks = deduplicateRisks(verifiedCandidates).sort(
    (left, right) => severityWeight[right.severity] - severityWeight[left.severity],
  );
  const overallRiskScore = Math.min(
    100,
    risks.reduce((score, risk) => score + severityWeight[risk.severity], 0),
  );
  const overallRiskLabel =
    overallRiskScore >= 60 ? 'High' : overallRiskScore >= 30 ? 'Moderate' : 'Low';

  return {
    risks,
    overall_risk_score: overallRiskScore,
    overall_risk_label: overallRiskLabel,
    verification: {
      totalQuotedClauses: candidateRisks.length,
      verifiedQuotedClauses: verifiedCandidates.length,
    },
  };
}

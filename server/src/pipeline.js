import { z } from 'zod';
import { classifyDocument } from './agents/classifier.js';
import { analyzeDocumentRisks } from './agents/riskAnalyzer.js';
import { summarizeDocument } from './agents/summarizer.js';
import {
  deleteStoredDocument,
  getStoredDocument,
  saveStoredDocument,
} from './services/documentStore.js';
import { DISCLAIMER } from './services/responsibleAI.js';

const documentIdSchema = z.string().uuid();

export async function analyzeDocument(documentId) {
  const idValidation = documentIdSchema.safeParse(documentId);
  if (!idValidation.success) {
    const error = new Error('documentId must be a valid UUID.');
    error.statusCode = 400;
    throw error;
  }

  const document = await getStoredDocument(idValidation.data);
  if (!document || document.expiresAt <= Date.now()) {
    await deleteStoredDocument(idValidation.data);
    const error = new Error('Document was not found or has expired.');
    error.statusCode = 404;
    throw error;
  }

  const startedAt = Date.now();
  const modelsUsed = new Set();
  let totalTokens = 0;
  const onLLMCall = ({ usage, model }) => {
    totalTokens +=
      usage?.total_tokens ??
      (usage?.prompt_tokens ?? 0) + (usage?.completion_tokens ?? 0);
    if (model) modelsUsed.add(model);
  };

  const classification = await classifyDocument(document.text, {
    onLLMCall,
    maskPersonalDetails: document.maskPersonalDetails,
  });
  const results = await Promise.allSettled([
    summarizeDocument(document.chunks, {
      onLLMCall,
      maskPersonalDetails: document.maskPersonalDetails,
      text: document.text,
    }),
    analyzeDocumentRisks({
      text: document.text,
      chunks: document.chunks,
      onLLMCall,
      maskPersonalDetails: document.maskPersonalDetails,
    }),
  ]);
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;

  const [summaryResult, riskResult] = results;
  document.summary = summaryResult.value;
  document.translations = {};
  await saveStoredDocument(idValidation.data, document);
  return {
    classification,
    summary: document.summary,
    risks: riskResult.value.risks,
    overallRisk: {
      score: riskResult.value.overall_risk_score,
      label: riskResult.value.overall_risk_label,
    },
    disclaimer: DISCLAIMER,
    verification: riskResult.value.verification,
    meta: {
      totalTokens,
      totalLatencyMs: Date.now() - startedAt,
      modelsUsed: [...modelsUsed],
    },
  };
}

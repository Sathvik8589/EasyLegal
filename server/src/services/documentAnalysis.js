import { classifyDocument } from '../agents/classifier.js';
import { analyzeDocumentRisks } from '../agents/riskAnalyzer.js';

function getCachedResult(document, valueKey, promiseKey, create) {
  if (document[valueKey]) return Promise.resolve(document[valueKey]);
  if (!document[promiseKey]) {
    document[promiseKey] = Promise.resolve().then(() => create(document));
  }

  const pending = document[promiseKey];
  return pending
    .then((result) => {
      document[valueKey] = result;
      return result;
    })
    .finally(() => {
      if (document[promiseKey] === pending) delete document[promiseKey];
    });
}

export function getDocumentClassification(document) {
  return getCachedResult(document, 'classification', 'classificationPromise', (source) =>
    classifyDocument(source.text, {
      maskPersonalDetails: source.maskPersonalDetails,
    }),
  );
}

export function getDocumentRisks(document) {
  return getCachedResult(document, 'riskAnalysis', 'riskAnalysisPromise', (source) =>
    analyzeDocumentRisks({
      text: source.text,
      chunks: source.chunks,
      maskPersonalDetails: source.maskPersonalDetails,
    }),
  );
}

import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { answerDocumentQuestion } from '../src/agents/qa.js';
import { analyzeDocument } from '../src/pipeline.js';
import { cleanText, chunkText } from '../src/services/documentProcessor.js';
import { documentStore, storeDocument } from '../src/services/documentStore.js';
import {
  isCorrectAnswer,
  matchesRiskClause,
  normalizeText,
  percentage,
  scoreRisks,
} from './metrics.js';
import {
  renderOcrCsvRows,
  renderOcrMarkdown,
  runOcrEvaluation,
} from './runOcr.js';

export { matchesRiskClause, normalizeText };

const evalDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(evalDirectory, '..', '.env') });
const docsDirectory = path.join(evalDirectory, 'docs');
const truthDirectory = path.join(evalDirectory, 'ground-truth');
const questionsDirectory = path.join(evalDirectory, 'qa');
const outputPaths = {
  json: path.join(evalDirectory, 'results.json'),
  markdown: path.join(evalDirectory, 'results.md'),
  csv: path.join(evalDirectory, 'results.csv'),
};
const documentCountExpected = 10;

function scoreFacts(expectedFacts, summary) {
  const output = normalizeText(JSON.stringify(summary));
  return expectedFacts.map((fact) => ({
    fact: fact.fact,
    matched: fact.match_terms.every((term) => output.includes(normalizeText(term))),
  }));
}

function quoteExistsInSource(quote, source) {
  const normalizedQuote = normalizeText(quote);
  return normalizedQuote.length > 0 && normalizeText(source).includes(normalizedQuote);
}

function validateCase(name, groundTruth, qaCase, source) {
  assert.equal(groundTruth.expected_key_facts.length, 5, `${name}: expected five facts`);
  assert.ok(
    groundTruth.expected_risky_clauses.length >= 3,
    `${name}: expected at least three planted risky clauses`,
  );
  for (const clause of groundTruth.expected_risky_clauses) {
    assert.ok(source.includes(clause), `${name}: planted risky clause is not exact in source`);
  }
  assert.equal(qaCase.questions.length, 5, `${name}: expected five Q&A cases`);
  assert.equal(
    qaCase.questions.filter((question) => question.answerable).length,
    3,
    `${name}: expected three answerable questions`,
  );
  assert.equal(
    qaCase.questions.filter((question) => !question.answerable).length,
    2,
    `${name}: expected two unanswerable questions`,
  );
}

export async function loadCorpus() {
  const files = (await readdir(docsDirectory))
    .filter((name) => name.endsWith('.txt'))
    .sort();
  assert.equal(files.length, documentCountExpected, `Expected ${documentCountExpected} documents`);

  return Promise.all(
    files.map(async (filename) => {
      const baseName = path.basename(filename, '.txt');
      const [source, groundTruthText, qaText] = await Promise.all([
        readFile(path.join(docsDirectory, filename), 'utf8'),
        readFile(path.join(truthDirectory, `${baseName}.json`), 'utf8'),
        readFile(path.join(questionsDirectory, `${baseName}.json`), 'utf8'),
      ]);
      const cleanedSource = cleanText(source);
      const groundTruth = JSON.parse(groundTruthText);
      const qaCase = JSON.parse(qaText);
      validateCase(baseName, groundTruth, qaCase, source);
      return { baseName, filename, source: cleanedSource, groundTruth, qaCase };
    }),
  );
}

function aggregateMetrics(documents) {
  const risk = documents.reduce(
    (total, document) => ({
      truePositives: total.truePositives + document.risk.truePositives,
      falsePositives: total.falsePositives + document.risk.falsePositives,
      falseNegatives: total.falseNegatives + document.risk.falseNegatives,
    }),
    { truePositives: 0, falsePositives: 0, falseNegatives: 0 },
  );
  const riskPrecision = percentage(
    risk.truePositives,
    risk.truePositives + risk.falsePositives,
  );
  const riskRecall = percentage(
    risk.truePositives,
    risk.truePositives + risk.falseNegatives,
  );
  const quoteCount = documents.reduce((sum, document) => sum + document.quoteCount, 0);
  const hallucinatedQuoteCount = documents.reduce(
    (sum, document) => sum + document.hallucinatedQuoteCount,
    0,
  );
  const expectedFactCount = documents.reduce(
    (sum, document) => sum + document.factCount,
    0,
  );
  const correctFactCount = documents.reduce(
    (sum, document) => sum + document.correctFactCount,
    0,
  );
  const answerableCount = documents.reduce(
    (sum, document) => sum + document.answerableCount,
    0,
  );
  const correctAnswerCount = documents.reduce(
    (sum, document) => sum + document.correctAnswerCount,
    0,
  );
  const unanswerableCount = documents.reduce(
    (sum, document) => sum + document.unanswerableCount,
    0,
  );
  const correctRefusalCount = documents.reduce(
    (sum, document) => sum + document.correctRefusalCount,
    0,
  );

  return {
    classificationAccuracy: percentage(
      documents.filter((document) => document.classificationCorrect).length,
      documents.length,
    ),
    riskDetection: {
      ...risk,
      precision: riskPrecision,
      recall: riskRecall,
      f1: percentage(2 * riskPrecision * riskRecall, riskPrecision + riskRecall),
    },
    hallucinationRate: percentage(hallucinatedQuoteCount, quoteCount),
    hallucinatedQuoteCount,
    quoteCount,
    factExtractionAccuracy: percentage(correctFactCount, expectedFactCount),
    correctFactCount,
    expectedFactCount,
    qaAnswerAccuracy: percentage(correctAnswerCount, answerableCount),
    correctAnswerCount,
    answerableCount,
    qaCorrectRefusalRate: percentage(correctRefusalCount, unanswerableCount),
    correctRefusalCount,
    unanswerableCount,
    averageLatencyMs: Math.round(
      documents.reduce((sum, document) => sum + document.latencyMs, 0) /
        documents.length,
    ),
    averageTokensPerDocument: Math.round(
      documents.reduce((sum, document) => sum + document.totalTokens, 0) /
        documents.length,
    ),
  };
}

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function renderMarkdown(report) {
  const metrics = report.metrics;
  const rows = report.documents
    .map(
      (document) =>
        `| ${document.document} | ${document.classificationCorrect ? 'Yes' : 'No'} | ` +
        `${formatPercent(document.factExtractionAccuracy)} | ${formatPercent(document.risk.precision)} | ` +
        `${formatPercent(document.risk.recall)} | ${formatPercent(document.risk.f1)} | ` +
        `${formatPercent(document.hallucinationRate)} | ${formatPercent(document.qaAnswerAccuracy)} | ` +
        `${formatPercent(document.qaCorrectRefusalRate)} | ${document.latencyMs} | ${document.totalTokens} |`,
    )
    .join('\n');

  return `# EasyLegal Evaluation

Generated: ${report.generatedAt}

## Aggregate metrics

| Metric | Result |
|---|---:|
| Documents | ${report.documentCount} |
| Classification accuracy | ${formatPercent(metrics.classificationAccuracy)} |
| Risk detection precision | ${formatPercent(metrics.riskDetection.precision)} |
| Risk detection recall | ${formatPercent(metrics.riskDetection.recall)} |
| Risk detection F1 | ${formatPercent(metrics.riskDetection.f1)} |
| Hallucination rate (all emitted risk/Q&A quotes) | ${formatPercent(metrics.hallucinationRate)} (${metrics.hallucinatedQuoteCount}/${metrics.quoteCount}) |
| Fact extraction accuracy | ${formatPercent(metrics.factExtractionAccuracy)} (${metrics.correctFactCount}/${metrics.expectedFactCount}) |
| Answerable Q&A accuracy | ${formatPercent(metrics.qaAnswerAccuracy)} (${metrics.correctAnswerCount}/${metrics.answerableCount}) |
| Correct refusal rate | ${formatPercent(metrics.qaCorrectRefusalRate)} (${metrics.correctRefusalCount}/${metrics.unanswerableCount}) |
| Average latency per document | ${metrics.averageLatencyMs} ms |
| Average tokens per document | ${metrics.averageTokensPerDocument} |

Risk matching uses normalized exact/subclause text matching (minimum 60% length overlap). Facts and answerable Q&A use the declared ground-truth match terms. The hallucination rate checks every emitted risk clause and Q&A supporting quote against its source document.

## Per-document results

| Document | Classification correct | Facts | Risk precision | Risk recall | Risk F1 | Hallucination | Q&A accuracy | Correct refusal | Latency ms | Tokens |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
${rows}

## Q&A details

${report.documents
  .map(
    (document) =>
      `### ${document.document}\n\n` +
      `| Answerable | Correct | Question |\n|---|---:|---|\n` +
      document.qaResults
        .map(
          (question) =>
            `| ${question.answerable ? 'Yes' : 'No'} | ${question.correct ? 'Yes' : 'No'} | ${question.question.replaceAll('|', '\\|')} |`,
        )
        .join('\n'),
  )
  .join('\n\n')}
${report.ocrEvaluation ? renderOcrMarkdown(report.ocrEvaluation) : ''}
`;
}

function csvCell(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

export function renderCsv(report) {
  const header = [
    'document',
    'expected_type',
    'actual_type',
    'classification_correct',
    'fact_correct',
    'fact_total',
    'fact_accuracy',
    'risk_tp',
    'risk_fp',
    'risk_fn',
    'risk_precision',
    'risk_recall',
    'risk_f1',
    'quotes_checked',
    'quotes_hallucinated',
    'hallucination_rate',
    'qa_correct_answers',
    'qa_answerable_total',
    'qa_accuracy',
    'qa_correct_refusals',
    'qa_unanswerable_total',
    'qa_correct_refusal_rate',
    'latency_ms',
    'tokens',
    'record_type',
    'ocr_condition',
    'character_error_rate',
    'word_error_rate',
    'ocr_classification_accuracy',
    'classification_drop_percentage_points',
    'ocr_risk_f1',
    'risk_f1_drop_percentage_points',
    'ocr_qa_accuracy',
    'qa_accuracy_drop_percentage_points',
  ];
  const documentRows = report.documents.map((document) => [
    document.document,
    document.expectedType,
    document.actualType,
    document.classificationCorrect,
    document.correctFactCount,
    document.factCount,
    document.factExtractionAccuracy,
    document.risk.truePositives,
    document.risk.falsePositives,
    document.risk.falseNegatives,
    document.risk.precision,
    document.risk.recall,
    document.risk.f1,
    document.quoteCount,
    document.hallucinatedQuoteCount,
    document.hallucinationRate,
    document.correctAnswerCount,
    document.answerableCount,
    document.qaAnswerAccuracy,
    document.correctRefusalCount,
    document.unanswerableCount,
    document.qaCorrectRefusalRate,
    document.latencyMs,
    document.totalTokens,
  ]);
  const metric = report.metrics;
  const aggregateRow = [
    'OVERALL',
    '',
    '',
    metric.classificationAccuracy,
    metric.correctFactCount,
    metric.expectedFactCount,
    metric.factExtractionAccuracy,
    metric.riskDetection.truePositives,
    metric.riskDetection.falsePositives,
    metric.riskDetection.falseNegatives,
    metric.riskDetection.precision,
    metric.riskDetection.recall,
    metric.riskDetection.f1,
    metric.quoteCount,
    metric.hallucinatedQuoteCount,
    metric.hallucinationRate,
    metric.correctAnswerCount,
    metric.answerableCount,
    metric.qaAnswerAccuracy,
    metric.correctRefusalCount,
    metric.unanswerableCount,
    metric.qaCorrectRefusalRate,
    metric.averageLatencyMs,
    metric.averageTokensPerDocument,
  ];

  const ocrRows = report.ocrEvaluation
    ? renderOcrCsvRows(report.ocrEvaluation).map((row) => [
        row[0],
        ...new Array(header.length - 11).fill(''),
        ...row.slice(1),
      ])
    : [];
  const blankOcrColumns = new Array(10).fill('');
  const mainRows = [aggregateRow, ...documentRows].map((row) => [
    ...row,
    ...blankOcrColumns,
  ]);
  return [header, ...mainRows, ...ocrRows]
    .map((row) => row.map(csvCell).join(','))
    .join('\n') + '\n';
}

async function evaluateDocument(testCase) {
  const startedAt = Date.now();
  const documentId = storeDocument({
    filename: testCase.filename,
    text: testCase.source,
    chunks: chunkText(testCase.source),
  });

  try {
    const analysis = await analyzeDocument(documentId);
    const storedDocument = documentStore.get(documentId);
    const qaUsage = { totalTokens: 0 };
    const qaResults = [];

    for (const question of testCase.qaCase.questions) {
      const answer = await answerDocumentQuestion({
        question: question.question,
        chunks: storedDocument.chunks,
        history: [],
        onLLMCall: ({ usage }) => {
          qaUsage.totalTokens +=
            usage?.total_tokens ??
            (usage?.prompt_tokens ?? 0) + (usage?.completion_tokens ?? 0);
        },
      });
      qaResults.push({
        question: question.question,
        answerable: question.answerable,
        expectedAnswerKeywords: question.expected_answer_keywords,
        answer: answer.answer,
        supportingQuotes: answer.supporting_quotes,
        correct: isCorrectAnswer(question, answer),
      });
    }

    const facts = scoreFacts(testCase.groundTruth.expected_key_facts, analysis.summary);
    const risk = scoreRisks(
      testCase.groundTruth.expected_risky_clauses,
      analysis.risks,
    );
    const quotes = [
      ...analysis.risks.map((item) => item.clause_text),
      ...qaResults.flatMap((item) => item.supportingQuotes),
    ];
    const hallucinatedQuoteCount = quotes.filter(
      (quote) => !quoteExistsInSource(quote, testCase.source),
    ).length;
    const answerable = qaResults.filter((item) => item.answerable);
    const unanswerable = qaResults.filter((item) => !item.answerable);
    const correctAnswerCount = answerable.filter((item) => item.correct).length;
    const correctRefusalCount = unanswerable.filter((item) => item.correct).length;

    return {
      document: testCase.baseName,
      expectedType: testCase.groundTruth.expected_document_type,
      actualType: analysis.classification.type,
      classificationCorrect:
        analysis.classification.type === testCase.groundTruth.expected_document_type,
      facts,
      correctFactCount: facts.filter((fact) => fact.matched).length,
      factCount: facts.length,
      factExtractionAccuracy: percentage(
        facts.filter((fact) => fact.matched).length,
        facts.length,
      ),
      risk,
      quoteCount: quotes.length,
      hallucinatedQuoteCount,
      hallucinationRate: percentage(hallucinatedQuoteCount, quotes.length),
      qaResults,
      answerableCount: answerable.length,
      correctAnswerCount,
      qaAnswerAccuracy: percentage(correctAnswerCount, answerable.length),
      unanswerableCount: unanswerable.length,
      correctRefusalCount,
      qaCorrectRefusalRate: percentage(correctRefusalCount, unanswerable.length),
      latencyMs: Date.now() - startedAt,
      totalTokens: (analysis.meta?.totalTokens ?? 0) + qaUsage.totalTokens,
    };
  } finally {
    documentStore.delete(documentId);
  }
}

export async function runEvaluation() {
  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === 'PASTE_YOUR_KEY_HERE') {
    throw new Error('GROQ_API_KEY is missing or still set to PASTE_YOUR_KEY_HERE.');
  }

  const corpus = await loadCorpus();
  const results = [];
  for (const testCase of corpus) {
    console.log(`Evaluating ${testCase.filename}...`);
    results.push(await evaluateDocument(testCase));
  }

  const ocrEvaluation = await runOcrEvaluation(corpus, results);
  const report = {
    generatedAt: new Date().toISOString(),
    documentCount: results.length,
    questionCount: results.reduce((sum, item) => sum + item.qaResults.length, 0),
    metrics: aggregateMetrics(results),
    documents: results,
    ocrEvaluation,
  };

  await Promise.all([
    writeFile(outputPaths.json, `${JSON.stringify(report, null, 2)}\n`, 'utf8'),
    writeFile(outputPaths.markdown, renderMarkdown(report), 'utf8'),
    writeFile(outputPaths.csv, renderCsv(report), 'utf8'),
  ]);
  console.log(`Evaluation complete. Results written under ${evalDirectory}.`);
  return report;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  runEvaluation().catch((error) => {
    console.error('Evaluation failed:', error);
    process.exitCode = 1;
  });
}

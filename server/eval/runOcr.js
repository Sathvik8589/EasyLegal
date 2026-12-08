import { once } from 'node:events';
import sharp from 'sharp';
import app from '../src/app.js';
import { answerDocumentQuestion } from '../src/agents/qa.js';
import { analyzeDocument } from '../src/pipeline.js';
import { maxImageBytes } from '../src/config/uploads.js';
import { documentStore } from '../src/services/documentStore.js';
import {
  isCorrectAnswer,
  percentage,
  scoreRisks,
} from './metrics.js';

const evaluationDocumentNames = [
  'rental-01',
  'employment-01',
  'loan-01',
  'fir-01',
  'court-notice-01',
];

const conditions = [
  { id: 'clean', label: 'Clean' },
  { id: 'slightly_rotated', label: 'Slightly rotated' },
  { id: 'low_contrast_blurred', label: 'Low contrast / blurred' },
];

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function wrapDocumentLines(text, maximumCharacters = 96) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }

    let line = '';
    for (const word of words) {
      if (line && `${line} ${word}`.length > maximumCharacters) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function renderDocumentVariants(text) {
  const lines = wrapDocumentLines(text);
  const width = 1700;
  const top = 100;
  const lineHeight = 34;
  const height = Math.max(1000, top + lines.length * lineHeight + 80);
  const svgLines = lines
    .map(
      (line, index) =>
        `<text x="80" y="${top + index * lineHeight}" font-family="Arial, sans-serif" font-size="25" fill="#111111">${escapeXml(line)}</text>`,
    )
    .join('');
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#ffffff"/>${svgLines}</svg>`,
  );
  const clean = await sharp(svg).png().toBuffer();
  const rotated = await sharp(clean)
    .rotate(2, { background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .png()
    .toBuffer();
  const lowContrastBlurred = await sharp(clean)
    .greyscale()
    .linear(0.42, 130)
    .blur(0.8)
    .png()
    .toBuffer();

  return {
    clean,
    slightly_rotated: rotated,
    low_contrast_blurred: lowContrastBlurred,
  };
}

function normalizeForErrorRate(text) {
  return text
    .replace(/---\s*Page\s+\d+\s*---/gi, ' ')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/\s+/gu, ' ')
    .trim();
}

function editDistance(reference, hypothesis) {
  const left = [...reference];
  const right = [...hypothesis];
  let previous = Uint32Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = new Uint32Array(right.length + 1);
    current[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        current[rightIndex - 1] + 1,
        previous[rightIndex - 1] +
          (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length];
}

export function calculateErrorRates(referenceText, recognizedText) {
  const reference = normalizeForErrorRate(referenceText);
  const recognized = normalizeForErrorRate(recognizedText);
  const characterErrors = editDistance(reference, recognized);
  const referenceCharacters = [...reference].length;
  const referenceWords = reference ? reference.split(' ') : [];
  const recognizedWords = recognized ? recognized.split(' ') : [];
  const wordErrors = editDistance(referenceWords, recognizedWords);

  return {
    characterErrors,
    referenceCharacters,
    cer: percentage(characterErrors, referenceCharacters),
    wordErrors,
    referenceWords: referenceWords.length,
    wer: percentage(wordErrors, referenceWords.length),
  };
}

function aggregateScores(rows) {
  const riskCounts = rows.reduce(
    (total, row) => ({
      truePositives: total.truePositives + row.risk.truePositives,
      falsePositives: total.falsePositives + row.risk.falsePositives,
      falseNegatives: total.falseNegatives + row.risk.falseNegatives,
    }),
    { truePositives: 0, falsePositives: 0, falseNegatives: 0 },
  );
  const precision = percentage(
    riskCounts.truePositives,
    riskCounts.truePositives + riskCounts.falsePositives,
  );
  const recall = percentage(
    riskCounts.truePositives,
    riskCounts.truePositives + riskCounts.falseNegatives,
  );
  const answerableCount = rows.reduce((sum, row) => sum + row.answerableCount, 0);
  const correctAnswerCount = rows.reduce(
    (sum, row) => sum + row.correctAnswerCount,
    0,
  );

  return {
    classificationAccuracy: percentage(
      rows.filter((row) => row.classificationCorrect).length,
      rows.length,
    ),
    riskF1: percentage(2 * precision * recall, precision + recall),
    qaAccuracy: percentage(correctAnswerCount, answerableCount),
    correctAnswerCount,
    answerableCount,
    riskCounts,
  };
}

function createConditionSummary(condition, rows, baseline) {
  const errorTotals = rows.reduce(
    (total, row) => ({
      characterErrors: total.characterErrors + row.characterErrors,
      referenceCharacters: total.referenceCharacters + row.referenceCharacters,
      wordErrors: total.wordErrors + row.wordErrors,
      referenceWords: total.referenceWords + row.referenceWords,
    }),
    { characterErrors: 0, referenceCharacters: 0, wordErrors: 0, referenceWords: 0 },
  );
  const performance = aggregateScores(rows);
  return {
    condition: condition.id,
    label: condition.label,
    cer: percentage(errorTotals.characterErrors, errorTotals.referenceCharacters),
    wer: percentage(errorTotals.wordErrors, errorTotals.referenceWords),
    classificationAccuracy: performance.classificationAccuracy,
    classificationDrop: baseline.classificationAccuracy - performance.classificationAccuracy,
    riskF1: performance.riskF1,
    riskF1Drop: baseline.riskF1 - performance.riskF1,
    qaAccuracy: performance.qaAccuracy,
    qaAccuracyDrop: baseline.qaAccuracy - performance.qaAccuracy,
    ...errorTotals,
    ...performance,
  };
}

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatDrop(value) {
  return `${(value * 100).toFixed(1)} pp`;
}

export function renderOcrMarkdown(ocrEvaluation) {
  const conditionRows = ocrEvaluation.conditions
    .map(
      (item) =>
        `| ${item.label} | ${formatPercent(item.cer)} | ${formatPercent(item.wer)} | ` +
        `${formatPercent(item.classificationAccuracy)} | ${formatDrop(item.classificationDrop)} | ` +
        `${formatPercent(item.riskF1)} | ${formatDrop(item.riskF1Drop)} | ` +
        `${formatPercent(item.qaAccuracy)} | ${formatDrop(item.qaAccuracyDrop)} |`,
    )
    .join('\n');
  const documentRows = ocrEvaluation.documentsByCondition
    .map(
      (item) =>
        `| ${item.document} | ${item.conditionLabel} | ${formatPercent(item.cer)} | ` +
        `${formatPercent(item.wer)} | ${item.classificationCorrect ? 'Yes' : 'No'} | ` +
        `${formatPercent(item.risk.f1)} | ${formatPercent(item.qaAccuracy)} |`,
    )
    .join('\n');
  const baseline = ocrEvaluation.textBaseline;

  return `\n\n## Image OCR evaluation\n\n` +
    `Five evaluation documents were rendered in memory with Sharp and uploaded through \`POST /api/upload\` under three image conditions. ` +
    `Drops are absolute percentage-point differences from the original-text baseline.\n\n` +
    `| Input condition | Character Error Rate | Word Error Rate | Classification accuracy | Class. drop vs text | Risk F1 | Risk F1 drop | Q&A accuracy | Q&A drop |\n` +
    `|---|---:|---:|---:|---:|---:|---:|---:|---:|\n` +
    `| Original text baseline | — | — | ${formatPercent(baseline.classificationAccuracy)} | 0.0 pp | ${formatPercent(baseline.riskF1)} | 0.0 pp | ${formatPercent(baseline.qaAccuracy)} | 0.0 pp |\n` +
    `${conditionRows}\n\n` +
    `### Per-document OCR results\n\n` +
    `| Document | Condition | CER | WER | Classification correct | Risk F1 | Q&A accuracy |\n` +
    `|---|---|---:|---:|---:|---:|---:|\n` +
    `${documentRows}\n\n` +
    `CER and WER are case-insensitive Unicode edit rates after NFKC normalization, whitespace collapsing, and removal of the upload pipeline's synthetic page labels. Punctuation is retained. The downstream baseline and image paths use the same ground-truth facts, risk clauses, questions, model settings, and default PII masking.\n`;
}

export function renderOcrCsvRows(ocrEvaluation) {
  const conditionRows = ocrEvaluation.conditions.map((item) => [
    '',
    'OCR_CONDITION',
    item.condition,
    item.cer,
    item.wer,
    item.classificationAccuracy,
    item.classificationDrop * 100,
    item.riskF1,
    item.riskF1Drop * 100,
    item.qaAccuracy,
    item.qaAccuracyDrop * 100,
  ]);
  const documentRows = ocrEvaluation.documentsByCondition.map((item) => [
    item.document,
    'OCR_DOCUMENT',
    item.condition,
    item.cer,
    item.wer,
    item.classificationCorrect ? 1 : 0,
    item.classificationDrop * 100,
    item.risk.f1,
    item.riskF1Drop * 100,
    item.qaAccuracy,
    item.qaAccuracyDrop * 100,
  ]);
  return [...conditionRows, ...documentRows];
}

async function evaluateImageUpload(baseUrl, testCase, condition, image) {
  if (image.length > maxImageBytes) {
    throw new Error(
      `${testCase.baseName}/${condition.id} generated ${image.length} bytes, above the 4 MB image limit.`,
    );
  }

  const formData = new FormData();
  formData.append(
    'files',
    new Blob([image], { type: 'image/png' }),
    `${testCase.baseName}-${condition.id}.png`,
  );
  formData.append('maskPersonalDetails', 'true');
  const uploadResponse = await fetch(`${baseUrl}/api/upload`, {
    method: 'POST',
    body: formData,
  });
  const uploadResult = await uploadResponse.json();
  if (!uploadResponse.ok) {
    throw new Error(
      `Upload failed for ${testCase.baseName}/${condition.id}: ${uploadResult.error ?? uploadResponse.statusText}`,
    );
  }

  const documentId = uploadResult.documentId;
  const storedDocument = documentStore.get(documentId);
  if (!storedDocument) throw new Error(`Uploaded document ${documentId} was not stored.`);

  try {
    const analysis = await analyzeDocument(documentId);
    const qaResults = [];
    for (const question of testCase.qaCase.questions) {
      const answer = await answerDocumentQuestion({
        question: question.question,
        chunks: storedDocument.chunks,
        history: [],
        maskPersonalDetails: storedDocument.maskPersonalDetails,
      });
      qaResults.push({
        correct: isCorrectAnswer(question, answer),
        answerable: question.answerable,
      });
    }

    const risk = scoreRisks(
      testCase.groundTruth.expected_risky_clauses,
      analysis.risks,
    );
    const errorRates = calculateErrorRates(testCase.source, storedDocument.text);
    const answerableResults = qaResults.filter((item) => item.answerable);

    return {
      document: testCase.baseName,
      condition: condition.id,
      conditionLabel: condition.label,
      ...errorRates,
      classificationCorrect:
        analysis.classification.type ===
        testCase.groundTruth.expected_document_type,
      actualType: analysis.classification.type,
      risk,
      correctAnswerCount: answerableResults.filter((item) => item.correct).length,
      answerableCount: answerableResults.length,
      qaAccuracy: percentage(
        answerableResults.filter((item) => item.correct).length,
        answerableResults.length,
      ),
    };
  } finally {
    documentStore.delete(documentId);
  }
}

export async function runOcrEvaluation(corpus, baselineResults) {
  const corpusByName = new Map(corpus.map((item) => [item.baseName, item]));
  const selectedCases = evaluationDocumentNames.map((name) => {
    const testCase = corpusByName.get(name);
    if (!testCase) throw new Error(`OCR benchmark document is missing: ${name}`);
    return testCase;
  });
  const baselineByName = new Map(
    baselineResults.map((item) => [item.document, item]),
  );
  const baselineRows = selectedCases.map((testCase) => {
    const result = baselineByName.get(testCase.baseName);
    if (!result) throw new Error(`Text baseline is missing: ${testCase.baseName}`);
    return result;
  });
  const baselineMetrics = aggregateScores(baselineRows);
  const rows = [];
  const variantsByName = new Map();
  for (const testCase of selectedCases) {
    variantsByName.set(
      testCase.baseName,
      await renderDocumentVariants(testCase.source),
    );
  }
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    for (const condition of conditions) {
      for (const testCase of selectedCases) {
        console.log(`OCR evaluation: ${testCase.filename} (${condition.label})...`);
        rows.push(
          await evaluateImageUpload(
            baseUrl,
            testCase,
            condition,
            variantsByName.get(testCase.baseName)[condition.id],
          ),
        );
      }
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  const conditionSummaries = conditions.map((condition) =>
    createConditionSummary(
      condition,
      rows.filter((row) => row.condition === condition.id),
      baselineMetrics,
    ),
  );
  for (const row of rows) {
    const baseline = baselineByName.get(row.document);
    row.classificationDrop = Number(baseline.classificationCorrect) -
      Number(row.classificationCorrect);
    row.riskF1Drop = baseline.risk.f1 - row.risk.f1;
    row.qaAccuracyDrop = baseline.qaAnswerAccuracy - row.qaAccuracy;
  }

  return {
    documents: evaluationDocumentNames,
    questionCount: rows.length * selectedCases[0].qaCase.questions.length,
    conditions: conditionSummaries,
    textBaseline: baselineMetrics,
    documentsByCondition: rows,
  };
}

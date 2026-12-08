import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {
  calculateErrorRates,
  renderDocumentVariants,
} from '../eval/runOcr.js';
import { renderCsv } from '../eval/run.js';

test('OCR error rates count character and word edits after text normalization', () => {
  assert.deepEqual(calculateErrorRates('Rental terms', 'RENTAL   TERMS'), {
    characterErrors: 0,
    referenceCharacters: 12,
    cer: 0,
    wordErrors: 0,
    referenceWords: 2,
    wer: 0,
  });

  const rates = calculateErrorRates('cat dog', 'cat dig');
  assert.equal(rates.characterErrors, 1);
  assert.equal(rates.cer, 1 / 7);
  assert.equal(rates.wordErrors, 1);
  assert.equal(rates.wer, 1 / 2);
});

test('renderDocumentVariants creates clean, rotated, and low-contrast PNG images', async () => {
  const variants = await renderDocumentVariants(
    'FICTIONAL RENTAL AGREEMENT\n\nThe tenant pays rent by the fifth day.',
  );

  assert.deepEqual(Object.keys(variants), [
    'clean',
    'slightly_rotated',
    'low_contrast_blurred',
  ]);
  for (const image of Object.values(variants)) {
    const metadata = await sharp(image).metadata();
    assert.equal(metadata.format, 'png');
    assert.ok(metadata.width > 0);
    assert.ok(metadata.height > 0);
  }
});

test('combined evaluation CSV keeps baseline and OCR rows at a consistent width', () => {
  const metrics = {
    classificationAccuracy: 1,
    correctFactCount: 1,
    expectedFactCount: 1,
    factExtractionAccuracy: 1,
    riskDetection: {
      truePositives: 1,
      falsePositives: 0,
      falseNegatives: 0,
      precision: 1,
      recall: 1,
      f1: 1,
    },
    quoteCount: 1,
    hallucinatedQuoteCount: 0,
    hallucinationRate: 0,
    correctAnswerCount: 1,
    answerableCount: 1,
    qaAnswerAccuracy: 1,
    correctRefusalCount: 1,
    unanswerableCount: 1,
    qaCorrectRefusalRate: 1,
    averageLatencyMs: 1,
    averageTokensPerDocument: 1,
  };
  const report = {
    metrics,
    documents: [],
    ocrEvaluation: {
      conditions: [
        {
          condition: 'clean',
          cer: 0,
          wer: 0,
          classificationAccuracy: 1,
          classificationDrop: 0,
          riskF1: 1,
          riskF1Drop: 0,
          qaAccuracy: 1,
          qaAccuracyDrop: 0,
        },
      ],
      documentsByCondition: [
        {
          document: 'rental-01',
          condition: 'clean',
          cer: 0,
          wer: 0,
          classificationCorrect: true,
          classificationDrop: 0,
          risk: { f1: 1 },
          riskF1Drop: 0,
          qaAccuracy: 1,
          qaAccuracyDrop: 0,
        },
      ],
    },
  };
  const rows = renderCsv(report)
    .trim()
    .split('\n')
    .map((row) => row.split(',').length);

  assert.ok(rows.every((width) => width === rows[0]));
});

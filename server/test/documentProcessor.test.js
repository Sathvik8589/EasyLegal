import assert from 'node:assert/strict';
import test from 'node:test';
import { chunkText, cleanText, countWords } from '../src/services/documentProcessor.js';

test('cleanText removes page numbers and repeated headers but preserves paragraphs', () => {
  const cleaned = cleanText(
    'Confidential\tTitle\nPage 1 of 2\nFirst paragraph.\n\nConfidential Title\n2\nSecond paragraph.',
  );

  assert.equal(
    cleaned,
    'Confidential Title\nFirst paragraph.\n\nSecond paragraph.',
  );
});

test('chunkText makes approximately 3000 character chunks with 200 character overlap', () => {
  const chunks = chunkText('x'.repeat(6500));

  assert.deepEqual(chunks.map((chunk) => chunk.length), [3000, 3000, 900]);
  assert.equal(chunks[0].slice(-200), chunks[1].slice(0, 200));
});

test('chunkText prefers clause boundaries', () => {
  const chunks = chunkText(`${'a'.repeat(2500)}. ${'b'.repeat(3500)}`);

  assert.ok(chunks[0].endsWith('.'));
});

test('countWords handles empty and whitespace-separated text', () => {
  assert.equal(countWords('  one\t two\nthree  '), 3);
  assert.equal(countWords(' \n '), 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  answerDocumentQuestion,
  isLegalAdviceQuestion,
  selectRelevantChunks,
} from '../src/agents/qa.js';

test('selectRelevantChunks ranks lexical matches and returns at most four chunks', () => {
  const chunks = [
    'The tenant pays rent every month to the landlord.',
    'The rent amount is due monthly.',
    'Monthly rent is listed in this clause.',
    'Rent can increase after renewal.',
    'The employee receives a monthly salary.',
  ];

  const selected = selectRelevantChunks('rent', chunks);

  assert.equal(selected.length, 4);
  assert.ok(selected.every((chunk) => /\brent\b/i.test(chunk)));
});

test('legal-advice questions about signing receive the required guardrail', async () => {
  const result = await answerDocumentQuestion({
    question: 'Should I sign this agreement?',
    chunks: ['The tenant must pay rent monthly.'],
  });

  assert.equal(isLegalAdviceQuestion('What should I do about my landlord dispute?'), true);
  assert.equal(result.answer.startsWith('I could not find this in the document.'), true);
  assert.match(result.answer, /This is not legal advice/);
  assert.match(result.answer, /consult a qualified lawyer/);
  assert.equal(result.needs_lawyer, true);
});

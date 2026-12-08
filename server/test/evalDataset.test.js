import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCorpus, matchesRiskClause } from '../eval/run.js';

test('evaluation corpus has ten paired documents, ground truths, and five Q&A cases each', async () => {
  const corpus = await loadCorpus();
  const typeCounts = new Map();

  for (const testCase of corpus) {
    const type = testCase.groundTruth.expected_document_type;
    typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
    assert.equal(testCase.groundTruth.expected_key_facts.length, 5);
    assert.ok(testCase.groundTruth.expected_risky_clauses.length >= 3);
    assert.equal(testCase.qaCase.questions.length, 5);
    assert.equal(
      testCase.qaCase.questions.filter((question) => question.answerable).length,
      3,
    );
    assert.equal(
      testCase.qaCase.questions.filter((question) => !question.answerable).length,
      2,
    );
  }

  assert.deepEqual(Object.fromEntries(typeCounts), {
    rental_agreement: 3,
    employment_contract: 2,
    loan_agreement: 2,
    fir: 1,
    court_notice: 1,
    terms_and_conditions: 1,
  });
});

test('risk matching tolerates punctuation while rejecting unrelated quotes', () => {
  assert.equal(
    matchesRiskClause(
      'The Tenant must pay Rs. 5,000 for each day of delay.',
      'The Tenant must pay Rs 5,000, for each day of delay',
    ),
    true,
  );
  assert.equal(matchesRiskClause('Tenant pays rent monthly.', 'Landlord paints the door.'), false);
});

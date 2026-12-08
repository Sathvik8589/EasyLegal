import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deduplicateRisks,
  verifyClauseText,
} from '../src/agents/riskAnalyzer.js';

test('verifyClauseText tolerates formatting differences but rejects changed words', () => {
  const source =
    'THE TENANT SHALL PAY RENT on or before the fifth day of each calendar month.';

  assert.equal(
    verifyClauseText(
      'The tenant shall pay rent on or before the fifth day of each calendar month',
      source,
    ),
    true,
  );
  assert.equal(
    verifyClauseText(
      'The tenant shall pay rent on or before the fifth day of each calendar month',
      source,
    ),
    true,
  );
  assert.equal(
    verifyClauseText(
      'The tenant shall pay rent on or before the sixth day of each calendar month.',
      source,
    ),
    false,
  );
  assert.equal(verifyClauseText('The borrower waives all legal rights.', source), false);
});

test('deduplicateRisks keeps the strongest similar risk in the same category', () => {
  const risks = deduplicateRisks([
    {
      clause_text: 'The tenant shall pay rent on or before the fifth day of each month.',
      category: 'financial',
      severity: 'medium',
    },
    {
      clause_text:
        'The tenant shall pay rent on or before the fifth day of each calendar month.',
      category: 'financial',
      severity: 'high',
    },
  ]);

  assert.equal(risks.length, 1);
  assert.equal(risks[0].severity, 'high');
});

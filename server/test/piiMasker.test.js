import assert from 'node:assert/strict';
import test from 'node:test';
import { maskPII } from '../src/services/piiMasker.js';

test('maskPII masks Aadhaar, PAN, Indian phone numbers, and email without changing other text', () => {
  const result = maskPII(
    'Aadhaar 1234 5678 9012; PAN ABCDE1234F; phone +91 98765 43210; email citizen@example.in.',
  );

  assert.equal(result.count, 4);
  assert.equal(
    result.text,
    'Aadhaar [MASKED AADHAAR]; PAN [MASKED PAN]; phone [MASKED PHONE]; email [MASKED EMAIL].',
  );
});

test('maskPII does not mask a ten-digit phone fragment inside a longer Aadhaar number', () => {
  const result = maskPII('ID 123456789012; UID 6789 5678 9012');

  assert.equal(result.count, 2);
  assert.equal(result.text, 'ID [MASKED AADHAAR]; UID [MASKED AADHAAR]');
});

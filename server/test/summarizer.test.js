import assert from 'node:assert/strict';
import test from 'node:test';
import { mapWithConcurrency } from '../src/services/mapWithConcurrency.js';

test('mapChunksWithConcurrency preserves order and caps active workers', async () => {
  let activeWorkers = 0;
  let peakWorkers = 0;

  const results = await mapWithConcurrency(
    Array.from({ length: 10 }, (_, index) => index),
    async (chunk) => {
      activeWorkers += 1;
      peakWorkers = Math.max(peakWorkers, activeWorkers);
      await new Promise((resolve) => setTimeout(resolve, 2));
      activeWorkers -= 1;
      return chunk * 2;
    },
  );

  assert.deepEqual(results, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
  assert.equal(peakWorkers, 3);
});

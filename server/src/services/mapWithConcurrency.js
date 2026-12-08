export async function mapWithConcurrency(items, worker, concurrency = 3) {
  if (!Array.isArray(items) || typeof worker !== 'function') {
    throw new TypeError('An array and worker function are required.');
  }
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError('Concurrency must be a positive integer.');
  }

  const results = new Array(items.length);
  let nextIndex = 0;
  let failed = false;
  let failure;

  async function runWorker() {
    while (!failed) {
      const index = nextIndex++;
      if (index >= items.length) return;

      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        if (!failed) {
          failed = true;
          failure = error;
        }
      }
    }
  }

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  if (failed) throw failure;
  return results;
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { handler } from '../../netlify/functions/api.mjs';

test('Netlify function forwards the rewritten API health route', async () => {
  const response = await handler({
    httpMethod: 'GET',
    path: '/.netlify/functions/api/api/health',
    headers: { host: 'easylegal.netlify.app' },
    requestContext: { identity: { sourceIp: '127.0.0.1' } },
    queryStringParameters: null,
    body: null,
    isBase64Encoded: false,
  });

  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).status, 'ok');
});

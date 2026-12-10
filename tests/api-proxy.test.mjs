import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import handler from '../api/sfl.js';

test('cada consulta usa a chave recebida e não permite cache compartilhado', async () => {
  const calls = [];
  mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify({ farm: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  try {
    const response = () => ({
      headers: {},
      status(code) { this.code = code; return this; },
      setHeader(key, value) { this.headers[key] = value; },
      json(body) { this.body = body; return this; },
      send(body) { this.body = body; return this; },
    });
    const url = 'https://api.sunflower-land.com/community/farms/123456';
    let res = response();
    await handler({ method: 'GET', query: { url }, headers: {} }, res);
    assert.equal(res.code, 401);
    assert.equal(calls.length, 0);
    res = response();
    await handler({ method: 'GET', query: { url }, headers: { 'x-api-key': 'sfl.personal-test' } }, res);
    assert.equal(calls[0].options.headers['x-api-key'], 'sfl.personal-test');
    assert.equal(res.headers['Cache-Control'], 'private, no-store');
    res = response();
    await handler({ method: 'GET', query: { url: 'https://sfl.world/api/v1/prices' }, headers: { 'x-api-key': 'sfl.personal-test' } }, res);
    assert.equal(calls[1].options.headers['x-api-key'], undefined);
  } finally {
    mock.restoreAll();
  }
});

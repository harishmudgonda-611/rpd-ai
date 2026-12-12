import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueueAgentCandidates, getAgentQueueState, validateAgentCandidateUrls } from './agent-queue.js';

test('agent queue accepts unique HTTPS URLs and removes duplicates', () => {
  assert.deepEqual(validateAgentCandidateUrls([
    'https://shop.example/item/1', 'https://shop.example/item/1', 'https://shop.example/item/2',
  ]), ['https://shop.example/item/1', 'https://shop.example/item/2']);
});
test('agent queue rejects HTTP, malformed URLs and oversized batches', () => {
  assert.throws(() => validateAgentCandidateUrls(['http://shop.example/item']), /HTTPS/);
  assert.throws(() => validateAgentCandidateUrls(['not-a-url']), /Invalid candidate URL/);
  assert.throws(() => validateAgentCandidateUrls([
    'https://a.example/1','https://a.example/2','https://a.example/3',
    'https://a.example/4','https://a.example/5','https://a.example/6',
  ]), /between one and five/);
});

test('agent queue persists and reloads state through Supabase when configured', async () => {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const oldFetch = globalThis.fetch;
  let stored: { id: string; state: unknown; updated_at: string } | null = null;
  process.env.SUPABASE_URL = 'https://rpd-test.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') {
      stored = JSON.parse(String(init.body));
      return new Response(JSON.stringify([stored]), { status: 201 });
    }
    return new Response(JSON.stringify(stored ? [stored] : []), { status: 200 });
  }) as typeof fetch;
  try {
    const url = 'https://shop.example/persisted-product';
    const queued = await enqueueAgentCandidates([url]);
    assert.equal(queued.queued, 1);
    const reloaded = await getAgentQueueState();
    assert.equal(reloaded.items[0]?.url, url);
    assert.equal(reloaded.items[0]?.status, 'pending');
    assert.equal((stored as { id: string } | null)?.id, 'primary');
  } finally {
    globalThis.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
  }
});

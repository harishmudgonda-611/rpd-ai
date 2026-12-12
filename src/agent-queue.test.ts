import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAgentCandidateUrls } from './agent-queue.js';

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

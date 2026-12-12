import test from 'node:test';
import assert from 'node:assert/strict';
import { getCloudAIConfigStatus, reviewCampaignWithCloudAI } from './cloud-ai.js';

test('cloud AI stays disabled by default in zero-cost mode', async () => {
  for (const key of ['RPD_CLOUD_AI_CHAT_COMPLETIONS_URL','RPD_CLOUD_AI_MODEL','RPD_CLOUD_AI_API_KEY','RPD_CLOUD_AI_FREE_TIER_CONFIRMED']) delete process.env[key];
  assert.equal(getCloudAIConfigStatus().enabled, false);
  const result = await reviewCampaignWithCloudAI({ title: 'Kurti', price: 799, mrp: 1299, platform: 'myntra', extractionConfidence: .9, qualificationScore: 80, warnings: [] });
  assert.equal(result.status, 'disabled');
  assert.equal(result.mode, 'zero_cost');
});

test('cloud AI refuses non-HTTPS and local endpoints', () => {
  process.env.RPD_CLOUD_AI_CHAT_COMPLETIONS_URL = 'http://localhost:8080/v1/chat/completions';
  process.env.RPD_CLOUD_AI_MODEL = 'test-model';
  process.env.RPD_CLOUD_AI_API_KEY = 'test-key';
  process.env.RPD_CLOUD_AI_FREE_TIER_CONFIRMED = 'true';
  assert.equal(getCloudAIConfigStatus().enabled, false);
  process.env.RPD_CLOUD_AI_CHAT_COMPLETIONS_URL = 'https://127.0.0.1/v1/chat/completions';
  assert.equal(getCloudAIConfigStatus().enabled, false);
  process.env.RPD_CLOUD_AI_CHAT_COMPLETIONS_URL = 'https://[::1]/v1/chat/completions';
  assert.equal(getCloudAIConfigStatus().enabled, false);
  process.env.RPD_CLOUD_AI_CHAT_COMPLETIONS_URL = 'https://api.example.com/v1/chat/completions';
  assert.equal(getCloudAIConfigStatus().enabled, true);
  for (const key of ['RPD_CLOUD_AI_CHAT_COMPLETIONS_URL','RPD_CLOUD_AI_MODEL','RPD_CLOUD_AI_API_KEY','RPD_CLOUD_AI_FREE_TIER_CONFIRMED']) delete process.env[key];
});

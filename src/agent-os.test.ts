import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCandidate } from '../modules/agent-os/decision-engine.js';
test('strong candidate is prepared for human review but never auto-published', () => {
  const result = evaluateCandidate({ title: 'Women printed cotton kurti', price: 799, mrp: 1499, imageCount: 3,
    platform: 'Myntra', extractionConfidence: 0.92, qualificationScore: 85, warningCount: 0 });
  assert.equal(result.status, 'ready_for_human_review');
  assert.equal(result.score, 100);
  assert.equal(result.autoPublishAllowed, false);
  assert.ok(result.requiredApprovals.length >= 3);
});
test('missing title or product imagery blocks a candidate', () => {
  const result = evaluateCandidate({ title: null, price: 799, mrp: 1499, imageCount: 0,
    platform: 'Myntra', extractionConfidence: 0.9, qualificationScore: 80, warningCount: 0 });
  assert.equal(result.status, 'reject');
  assert.equal(result.autoPublishAllowed, false);
  assert.ok(result.nextActions.length > 0);
});
test('weak evidence is held rather than presented as a verified deal', () => {
  const result = evaluateCandidate({ title: 'Printed kurti', price: null, mrp: null, imageCount: 1,
    platform: 'unknown', extractionConfidence: 0.3, qualificationScore: 25, warningCount: 4 });
  assert.equal(result.status, 'needs_more_evidence');
  assert.ok(result.score < 65);
  assert.equal(result.autoPublishAllowed, false);
});

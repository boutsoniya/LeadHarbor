const { test } = require('node:test');
const assert = require('node:assert/strict');
const scoreLead = require('../services/leadScoring');

const now = new Date('2026-12-18T12:00:00.000Z');

test('lead scoring explains the signals used for a qualified recent lead', () => {
  const result = scoreLead({
    name: 'Alex Morgan',
    email: 'alex@example.com',
    source: 'Referral',
    notes: 'Interested in a product demo and pricing details.',
    status: 'new',
    createdAt: '2026-12-16T12:00:00.000Z',
  }, now);

  assert.equal(result.score, 85);
  assert.equal(result.tier, 'high');
  assert.equal(result.reasons.length, 5);
});

test('converted leads are marked closed and are not prioritized for follow-up', () => {
  const result = scoreLead({
    name: 'Sam Lee',
    email: 'sam@example.com',
    source: 'Referral',
    notes: 'Please contact me.',
    status: 'converted',
    createdAt: '2026-12-17T12:00:00.000Z',
  }, now);

  assert.equal(result.score, 0);
  assert.equal(result.tier, 'closed');
  assert.match(result.reasons[0], /Already converted/);
});

test('unknown sources and stale leads do not receive those scoring signals', () => {
  const result = scoreLead({
    name: 'Jamie',
    email: 'jamie@example.com',
    source: 'Unknown',
    notes: '',
    status: 'new',
    createdAt: '2026-10-01T12:00:00.000Z',
  }, now);

  assert.equal(result.score, 35);
  assert.equal(result.tier, 'low');
  assert.ok(result.reasons.every((reason) => !reason.includes('Acquisition source')));
  assert.ok(result.reasons.every((reason) => !reason.includes('recent')));
});

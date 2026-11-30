import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysBetween,
  buildStaleJql,
  normalizeIssue,
  stalenessScore,
  stalenessBand,
  suggestAction,
  buildDigest,
} from '../src/triage.js';

const NOW = new Date('2026-11-30T12:00:00.000Z');
const daysAgo = (n) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

function rawIssue(overrides = {}) {
  return {
    key: 'PROJ-1',
    fields: {
      summary: 'Fix the flaky login test',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate', name: 'In Progress' } },
      priority: { name: 'Medium' },
      assignee: { accountId: 'a1', displayName: 'Ada' },
      reporter: { accountId: 'r1', displayName: 'Bob' },
      created: daysAgo(120),
      updated: daysAgo(45),
      labels: [],
      comment: { total: 2, comments: [{ author: { displayName: 'Ada' }, created: daysAgo(45) }] },
      ...overrides,
    },
  };
}

test('daysBetween counts whole days', () => {
  assert.equal(daysBetween(daysAgo(45), NOW), 45);
  assert.equal(daysBetween(daysAgo(0), NOW), 0);
  assert.equal(daysBetween('not-a-date', NOW), null);
});

test('buildStaleJql filters Done and orders by oldest update', () => {
  assert.equal(
    buildStaleJql('proj', 30),
    'project = PROJ AND updated < -30d AND statusCategory != Done ORDER BY updated ASC',
  );
  assert.equal(
    buildStaleJql('x', 0),
    'project = X AND updated < -30d AND statusCategory != Done ORDER BY updated ASC',
  );
  assert.match(buildStaleJql('x', -5), /-1d/);
});

test('normalizeIssue extracts the fields the rules need', () => {
  const issue = normalizeIssue(rawIssue(), NOW);
  assert.equal(issue.key, 'PROJ-1');
  assert.equal(issue.daysStale, 45);
  assert.equal(issue.assignee.displayName, 'Ada');
  assert.equal(issue.statusCategory, 'indeterminate');
  assert.equal(issue.lastComment.author, 'Ada');
  assert.equal(issue.lastComment.daysAgo, 45);
});

test('stalenessScore rises with quiet days and ownerlessness', () => {
  const base = stalenessScore(normalizeIssue(rawIssue(), NOW));
  const older = stalenessScore(
    normalizeIssue(rawIssue({ updated: daysAgo(120) }), NOW),
  );
  assert.ok(older > base, `120d (${older}) should outscore 45d (${base})`);
  const noOwner = stalenessScore(
    normalizeIssue(rawIssue({ assignee: null }), NOW),
  );
  assert.ok(noOwner > base, 'ownerless should score higher');
  assert.equal(stalenessScore(normalizeIssue(rawIssue({ updated: daysAgo(0) }), NOW)), 0);
  assert.ok(stalenessScore(normalizeIssue(rawIssue({ updated: daysAgo(400) }), NOW)) <= 100);
});

test('stalenessBand thresholds', () => {
  assert.equal(stalenessBand(95), 'critical');
  assert.equal(stalenessBand(75), 'high');
  assert.equal(stalenessBand(50), 'medium');
  assert.equal(stalenessBand(10), 'low');
});

test('suggestAction: 90+ days, low priority, no owner -> close', () => {
  const issue = normalizeIssue(
    rawIssue({ updated: daysAgo(100), priority: { name: 'Low' }, assignee: null }),
    NOW,
  );
  assert.equal(suggestAction(issue).action, 'close');
});

test('suggestAction: 90+ days with owner -> escalate', () => {
  const issue = normalizeIssue(rawIssue({ updated: daysAgo(100) }), NOW);
  assert.equal(suggestAction(issue).action, 'escalate');
});

test('suggestAction: no owner -> reassign', () => {
  const issue = normalizeIssue(rawIssue({ updated: daysAgo(45), assignee: null }), NOW);
  assert.equal(suggestAction(issue).action, 'reassign');
});

test('suggestAction: in progress and quiet -> escalate', () => {
  const issue = normalizeIssue(rawIssue({ updated: daysAgo(45) }), NOW);
  assert.equal(suggestAction(issue).action, 'escalate');
});

test('suggestAction: todo with owner -> nudge', () => {
  const issue = normalizeIssue(
    rawIssue({
      updated: daysAgo(45),
      status: { name: 'To Do', statusCategory: { key: 'new', name: 'To Do' } },
    }),
    NOW,
  );
  assert.equal(suggestAction(issue).action, 'nudge');
});

test('suggestAction: recently quiet -> keep', () => {
  const issue = normalizeIssue(rawIssue({ updated: daysAgo(10) }), NOW);
  assert.equal(suggestAction(issue).action, 'keep');
});

test('buildDigest rolls up counts and finds the oldest', () => {
  const issues = [
    normalizeIssue(rawIssue({ updated: daysAgo(45) }), NOW),
    normalizeIssue(
      rawIssue({ updated: daysAgo(120), assignee: null }),
      NOW,
    ),
  ];
  issues[1].key = 'PROJ-2';
  const digest = buildDigest(issues, NOW);
  assert.equal(digest.totalStale, 2);
  assert.equal(digest.noOwner, 1);
  assert.equal(digest.oldest.key, 'PROJ-2');
  assert.equal(digest.topAssignees[0].name, 'Ada');
});

// --- Edge cases (polish pass) ---------------------------------------------

test('normalizeIssue tolerates missing fields', () => {
  const issue = normalizeIssue({ key: 'X-1', fields: {} }, NOW);
  assert.equal(issue.key, 'X-1');
  assert.equal(issue.summary, '');
  assert.equal(issue.status, 'Unknown');
  assert.equal(issue.assignee, null);
  assert.equal(issue.daysStale, null);
  assert.equal(issue.commentCount, 0);
  assert.equal(issue.lastComment, null);
});

test('normalizeIssue tolerates a bare issue with no fields key', () => {
  const issue = normalizeIssue({ key: 'X-2' }, NOW);
  assert.equal(issue.daysStale, null);
  assert.equal(issue.labels.length, 0);
});

test('buildDigest handles an empty list', () => {
  const digest = buildDigest([], NOW);
  assert.equal(digest.totalStale, 0);
  assert.equal(digest.noOwner, 0);
  assert.equal(digest.oldest, null);
  assert.deepEqual(digest.byStatus, {});
  assert.deepEqual(digest.topAssignees, []);
});

test('suggestAction boundary: 29 days stays keep, 30 days nudges', () => {
  const todo = {
    status: { name: 'To Do', statusCategory: { key: 'new', name: 'To Do' } },
  };
  assert.equal(
    suggestAction(normalizeIssue(rawIssue({ updated: daysAgo(29), ...todo }), NOW)).action,
    'keep',
  );
  assert.equal(
    suggestAction(normalizeIssue(rawIssue({ updated: daysAgo(30), ...todo }), NOW)).action,
    'nudge',
  );
});

test('suggestAction boundary: 89 days escalates, 90 days with owner escalates too', () => {
  assert.equal(
    suggestAction(normalizeIssue(rawIssue({ updated: daysAgo(89) }), NOW)).action,
    'escalate',
  );
  assert.equal(
    suggestAction(normalizeIssue(rawIssue({ updated: daysAgo(90) }), NOW)).action,
    'escalate',
  );
});

test('stalenessScore caps at 100 for worst-case issues', () => {
  const issue = normalizeIssue(
    rawIssue({
      updated: daysAgo(400),
      assignee: null,
      priority: { name: 'Highest' },
    }),
    NOW,
  );
  assert.equal(stalenessScore(issue), 100);
});

test('daysBetween never goes negative for future dates', () => {
  assert.equal(daysBetween(daysAgo(-5), NOW), 0);
});

test('buildStaleJql uppercases keys and coerces bad days input', () => {
  assert.match(buildStaleJql('myproj', 45), /project = MYPROJ/);
  assert.match(buildStaleJql('P', 'not-a-number'), /-30d/);
});

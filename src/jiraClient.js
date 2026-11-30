/**
 * Jira REST API helpers. All calls go through api.asUser() so every action
 * runs with the invoking user's own permissions.
 */
import api from '@forge/api';
import { buildStaleJql, normalizeIssue } from './triage.js';

const ISSUE_FIELDS = [
  'summary',
  'status',
  'priority',
  'assignee',
  'reporter',
  'created',
  'updated',
  'labels',
  'comment',
];

async function requestJira(path, options = {}) {
  const response = await api.asUser().requestJira(path, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    ...options,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const error = new Error(`Jira API ${response.status} on ${path}: ${text.slice(0, 300)}`);
    error.status = response.status;
    throw error;
  }
  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

/** Search stale issues in a project. Returns normalised issues. */
export async function searchStaleIssues(projectKey, daysStale = 30, maxResults = 25) {
  const jql = buildStaleJql(projectKey, daysStale);
  const data = await requestJira('/rest/api/3/search/jql', {
    method: 'POST',
    body: JSON.stringify({
      jql,
      maxResults: Math.max(1, Math.min(50, Math.floor(maxResults) || 25)),
      fields: ISSUE_FIELDS,
    }),
  });
  const now = new Date();
  return (data.issues || []).map((raw) => normalizeIssue(raw, now));
}

/** Fetch one issue with full context. */
export async function getIssue(issueKey) {
  const data = await requestJira(
    `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=${ISSUE_FIELDS.join(',')}`,
  );
  return normalizeIssue(data, new Date());
}

/** Fetch the most recent comment on an issue (newest first, max 1). */
export async function getLatestComment(issueKey) {
  const data = await requestJira(
    `/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment?maxResults=1&orderBy=-created`,
  );
  const comments = data.comments || [];
  if (comments.length === 0) return null;
  const c = comments[0];
  return {
    author: c.author ? c.author.displayName || 'Unknown' : 'Unknown',
    created: c.created || null,
    bodyText: extractText(c.body),
  };
}

function extractText(adf) {
  if (!adf || !Array.isArray(adf.content)) return '';
  const parts = [];
  const walk = (node) => {
    if (node.type === 'text' && typeof node.text === 'string') parts.push(node.text);
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  adf.content.forEach(walk);
  return parts.join(' ').slice(0, 500);
}

function adfParagraph(text) {
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function adfNudge(assignee, message) {
  const content = [];
  if (assignee && assignee.accountId) {
    content.push({
      type: 'mention',
      attrs: { id: assignee.accountId, text: `@${assignee.displayName}`, userType: 'DEFAULT' },
    });
    content.push({ type: 'text', text: ` ${message}` });
  } else {
    content.push({ type: 'text', text: message });
  }
  return { type: 'doc', version: 1, content: [{ type: 'paragraph', content }] };
}

/** Post a comment on an issue. Returns the created comment id. */
export async function addComment(issueKey, text, mentionAssignee = null) {
  const body = mentionAssignee
    ? adfNudge(mentionAssignee, text)
    : adfParagraph(text);
  const data = await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
  return data.id || null;
}

/** List available transitions for an issue. */
export async function getTransitions(issueKey) {
  const data = await requestJira(
    `/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`,
  );
  return (data.transitions || []).map((t) => ({
    id: t.id,
    name: t.name,
    toStatus: t.to ? t.to.name : null,
    toStatusCategory: t.to && t.to.statusCategory ? t.to.statusCategory.key : null,
  }));
}

/** Move an issue to a Done status, if a transition exists. */
export async function transitionToDone(issueKey) {
  const transitions = await getTransitions(issueKey);
  const done = transitions.find((t) => t.toStatusCategory === 'done');
  if (!done) {
    throw new Error(
      `No transition to a Done status is available for ${issueKey}. Available: ${transitions.map((t) => t.name).join(', ') || 'none'}.`,
    );
  }
  await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions`, {
    method: 'POST',
    body: JSON.stringify({ transition: { id: done.id } }),
  });
  return { transitionName: done.name, toStatus: done.toStatus };
}

/** Add labels to an issue (keeps existing ones). */
export async function addLabels(issueKey, labelsToAdd) {
  const issue = await getIssue(issueKey);
  const labels = Array.from(new Set([...(issue.labels || []), ...labelsToAdd]));
  await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
    method: 'PUT',
    body: JSON.stringify({ fields: { labels } }),
  });
  return labels;
}

/** Resolve a person by email or display name to an Atlassian accountId. */
export async function resolveUser(query) {
  const data = await requestJira(
    `/rest/api/3/user/search?query=${encodeURIComponent(query)}&maxResults=5`,
  );
  if (!Array.isArray(data) || data.length === 0) return null;
  const exact = data.find(
    (u) =>
      (u.emailAddress && u.emailAddress.toLowerCase() === String(query).toLowerCase()) ||
      (u.displayName && u.displayName.toLowerCase() === String(query).toLowerCase()),
  );
  const picked = exact || data[0];
  return { accountId: picked.accountId, displayName: picked.displayName };
}

/** Assign an issue to a user by accountId. */
export async function assignIssue(issueKey, accountId) {
  await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
    method: 'PUT',
    body: JSON.stringify({ fields: { assignee: { accountId } } }),
  });
}

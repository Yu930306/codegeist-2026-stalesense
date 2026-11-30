/**
 * Rovo action handlers. Each function is invoked by Forge with the action's
 * inputs as its payload, and must return a JSON-serialisable result.
 * The same handlers back the rovo:agent, the rovo:mcp tools, and the UI.
 */
import {
  searchStaleIssues,
  getIssue,
  getLatestComment,
  addComment,
  transitionToDone,
  addLabels,
  resolveUser,
  assignIssue,
} from './jiraClient.js';
import { stalenessScore, suggestAction, buildDigest } from './triage.js';

function requireField(payload, name) {
  const value = payload ? payload[name] : undefined;
  if (value === undefined || value === null || value === '') {
    throw new Error(`Missing required input: ${name}`);
  }
  return value;
}

function withScore(issue) {
  const score = stalenessScore(issue);
  const suggestion = suggestAction(issue);
  return { ...issue, stalenessScore: score, suggestion };
}

export async function listStaleIssues(payload) {
  const projectKey = requireField(payload, 'projectKey');
  const daysStale = payload.daysStale ? Number(payload.daysStale) : 30;
  const maxResults = payload.maxResults ? Number(payload.maxResults) : 25;
  const issues = await searchStaleIssues(projectKey, daysStale, maxResults);
  const scored = issues.map(withScore).sort((a, b) => b.stalenessScore - a.stalenessScore);
  return {
    projectKey: String(projectKey).toUpperCase(),
    daysStale,
    count: scored.length,
    issues: scored.map((i) => ({
      key: i.key,
      summary: i.summary,
      status: i.status,
      priority: i.priority,
      assignee: i.assignee ? i.assignee.displayName : null,
      daysStale: i.daysStale,
      stalenessScore: i.stalenessScore,
      suggestedAction: i.suggestion.action,
      suggestedLabel: i.suggestion.label,
      reason: i.suggestion.reason,
    })),
  };
}

export async function getIssueContext(payload) {
  const issueKey = requireField(payload, 'issueKey');
  const issue = await getIssue(issueKey);
  const latest = await getLatestComment(issueKey).catch(() => null);
  const scored = withScore(issue);
  return {
    ...scored,
    latestComment: latest,
  };
}

export async function suggestTriageAction(payload) {
  const issueKey = requireField(payload, 'issueKey');
  const issue = await getIssue(issueKey);
  const suggestion = suggestAction(issue);
  return {
    issueKey,
    summary: issue.summary,
    status: issue.status,
    assignee: issue.assignee ? issue.assignee.displayName : null,
    daysStale: issue.daysStale,
    stalenessScore: suggestion.score,
    action: suggestion.action,
    label: suggestion.label,
    reason: suggestion.reason,
    confidence: suggestion.confidence,
  };
}

export async function getTriageDigest(payload) {
  const projectKey = requireField(payload, 'projectKey');
  const daysStale = payload.daysStale ? Number(payload.daysStale) : 30;
  const issues = await searchStaleIssues(projectKey, daysStale, 50);
  const scored = issues.map(withScore);
  const digest = buildDigest(scored);
  return {
    projectKey: String(projectKey).toUpperCase(),
    daysStale,
    ...digest,
    byScoreBand: {
      critical: scored.filter((i) => i.stalenessScore >= 90).length,
      high: scored.filter((i) => i.stalenessScore >= 70 && i.stalenessScore < 90).length,
      medium: scored.filter((i) => i.stalenessScore >= 40 && i.stalenessScore < 70).length,
      low: scored.filter((i) => i.stalenessScore < 40).length,
    },
  };
}

export async function nudgeAssignee(payload) {
  const issueKey = requireField(payload, 'issueKey');
  const issue = await getIssue(issueKey);
  const message =
    payload.message ||
    `Hi — this issue has been quiet for ${issue.daysStale ?? '?'} days. Is it still needed, or can we close it? (Posted by StaleSense triage.)`;
  const commentId = await addComment(issueKey, message, issue.assignee);
  return {
    issueKey,
    commentId,
    nudged: issue.assignee ? issue.assignee.displayName : null,
    message,
    done: true,
  };
}

export async function applyTriageDecision(payload) {
  const issueKey = requireField(payload, 'issueKey');
  const decision = String(requireField(payload, 'decision')).toLowerCase().trim();
  const note = payload.note || '';
  const allowed = ['close', 'escalate', 'keep', 'reassign'];
  if (!allowed.includes(decision)) {
    throw new Error(`Unknown decision "${decision}". Use one of: ${allowed.join(', ')}.`);
  }

  const issue = await getIssue(issueKey);
  const result = { issueKey, decision, done: true };

  if (decision === 'close') {
    const moved = await transitionToDone(issueKey);
    result.detail = `Moved to ${moved.toStatus} via "${moved.transitionName}".`;
  } else if (decision === 'escalate') {
    await addLabels(issueKey, ['needs-escalation']);
    result.detail = 'Added the needs-escalation label.';
  } else if (decision === 'keep') {
    await addLabels(issueKey, ['triage-reviewed']);
    result.detail = 'Marked triage-reviewed. It will be skipped until it goes quiet again.';
  } else if (decision === 'reassign') {
    const who = requireField(payload, 'assignee');
    const user = await resolveUser(who);
    if (!user) throw new Error(`Could not find a Jira user matching "${who}".`);
    await assignIssue(issueKey, user.accountId);
    result.detail = `Reassigned to ${user.displayName}.`;
    result.newAssignee = user.displayName;
  }

  if (note) {
    const commentId = await addComment(
      issueKey,
      `StaleSense triage — ${decision}: ${note}`,
      null,
    );
    result.noteCommentId = commentId;
  } else if (decision !== 'keep') {
    await addComment(issueKey, `StaleSense triage — ${decision}.`, null);
  }

  result.previousStatus = issue.status;
  return result;
}

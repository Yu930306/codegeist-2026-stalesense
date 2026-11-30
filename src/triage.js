/**
 * StaleSense triage logic — pure functions, no Forge dependencies.
 * Every rule here is deterministic and explainable: the same issue always
 * gets the same score and the same recommendation.
 */

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

export function daysBetween(isoDate, now = new Date()) {
  const then = new Date(isoDate);
  if (Number.isNaN(then.getTime())) return null;
  const ms = now.getTime() - then.getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

// ---------------------------------------------------------------------------
// JQL
// ---------------------------------------------------------------------------

export function buildStaleJql(projectKey, daysStale) {
  const key = String(projectKey || '').trim().toUpperCase();
  const days = Math.max(1, Math.floor(Number(daysStale) || 30));
  return `project = ${key} AND updated < -${days}d AND statusCategory != Done ORDER BY updated ASC`;
}

// ---------------------------------------------------------------------------
// Normalisation — turn a raw Jira issue into the shape the rules consume.
// ---------------------------------------------------------------------------

export function normalizeIssue(raw, now = new Date()) {
  const fields = raw.fields || {};
  const status = fields.status || {};
  const statusCategory = status.statusCategory || {};
  const priority = fields.priority || {};
  const assignee = fields.assignee || null;
  const reporter = fields.reporter || null;
  const comment = fields.comment || {};
  const comments = Array.isArray(comment.comments) ? comment.comments : [];
  const lastComment = comments.length > 0 ? comments[comments.length - 1] : null;

  const updated = fields.updated || null;
  const daysStale = updated ? daysBetween(updated, now) : null;

  return {
    key: raw.key,
    summary: fields.summary || '',
    status: status.name || 'Unknown',
    statusCategory: statusCategory.key || 'undefined',
    statusCategoryName: statusCategory.name || 'Unknown',
    priority: priority.name || null,
    assignee: assignee
      ? { accountId: assignee.accountId, displayName: assignee.displayName || 'Unnamed' }
      : null,
    reporter: reporter
      ? { accountId: reporter.accountId, displayName: reporter.displayName || 'Unnamed' }
      : null,
    created: fields.created || null,
    updated,
    daysStale,
    labels: Array.isArray(fields.labels) ? fields.labels : [],
    commentCount: typeof comment.total === 'number' ? comment.total : comments.length,
    lastComment: lastComment
      ? {
          author: lastComment.author ? lastComment.author.displayName || 'Unknown' : 'Unknown',
          created: lastComment.created || null,
          daysAgo: lastComment.created ? daysBetween(lastComment.created, now) : null,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Staleness score: 0-100. Higher = more urgent to triage.
// ---------------------------------------------------------------------------

export function stalenessScore(issue) {
  const days = typeof issue.daysStale === 'number' ? issue.daysStale : 0;
  if (days < 1) return 0;

  // Base curve: 30d -> ~38, 60d -> ~60, 90d -> ~83, 120d+ -> 85 (capped).
  let score = Math.min(85, 15 + days * 0.75);

  if (!issue.assignee) score += 10; // nobody owns it
  if (issue.statusCategory === 'indeterminate') score += 8; // stuck mid-work
  if (issue.priority === 'Highest' || issue.priority === 'High') score += 5;
  if (issue.priority === 'Lowest' || issue.priority === 'Low') score -= 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function stalenessBand(score) {
  if (score >= 90) return 'critical';
  if (score >= 70) return 'high';
  if (score >= 40) return 'medium';
  return 'low';
}

// ---------------------------------------------------------------------------
// Recommendation — deterministic rules, in priority order.
// ---------------------------------------------------------------------------

export function suggestAction(issue) {
  const days = typeof issue.daysStale === 'number' ? issue.daysStale : 0;
  const lowPriority =
    !issue.priority || issue.priority === 'Low' || issue.priority === 'Lowest';
  const score = stalenessScore(issue);

  if (days >= 90 && lowPriority && !issue.assignee) {
    return {
      action: 'close',
      label: 'Close as stale',
      reason: `No owner, ${lowPriority ? 'low priority' : 'low priority'}, untouched for ${days} days. Nothing and nobody is waiting on it.`,
      confidence: 'high',
      score,
    };
  }
  if (days >= 90) {
    return {
      action: 'escalate',
      label: 'Escalate for a decision',
      reason: `Untouched for ${days} days. Someone needs to decide: close it or give it an owner.`,
      confidence: 'high',
      score,
    };
  }
  if (!issue.assignee) {
    return {
      action: 'reassign',
      label: 'Assign an owner',
      reason: `No owner for ${days} days. Work without an owner does not move.`,
      confidence: 'high',
      score,
    };
  }
  if (issue.statusCategory === 'indeterminate' && days >= 30) {
    return {
      action: 'escalate',
      label: 'Escalate — stuck in progress',
      reason: `Marked in progress but untouched for ${days} days. Likely blocked or forgotten.`,
      confidence: 'medium',
      score,
    };
  }
  if (issue.assignee && days >= 30) {
    return {
      action: 'nudge',
      label: 'Nudge the assignee',
      reason: `${issue.assignee.displayName} has not touched this for ${days} days. A short status check is enough.`,
      confidence: 'high',
      score,
    };
  }
  return {
    action: 'keep',
    label: 'Keep watching',
    reason: `Only ${days} days quiet. Not stale enough to act on yet.`,
    confidence: 'medium',
    score,
  };
}

// ---------------------------------------------------------------------------
// Digest — roll a list of normalised issues into summary numbers.
// ---------------------------------------------------------------------------

export function buildDigest(issues, now = new Date()) {
  const byStatus = {};
  const byAssignee = {};
  let noOwner = 0;
  let oldest = null;

  for (const issue of issues) {
    byStatus[issue.status] = (byStatus[issue.status] || 0) + 1;
    if (issue.assignee) {
      const name = issue.assignee.displayName;
      byAssignee[name] = (byAssignee[name] || 0) + 1;
    } else {
      noOwner += 1;
    }
    if (
      typeof issue.daysStale === 'number' &&
      (!oldest || issue.daysStale > oldest.daysStale)
    ) {
      oldest = issue;
    }
  }

  const topAssignees = Object.entries(byAssignee)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    totalStale: issues.length,
    noOwner,
    byStatus,
    topAssignees,
    oldest: oldest
      ? {
          key: oldest.key,
          summary: oldest.summary,
          daysStale: oldest.daysStale,
          assignee: oldest.assignee ? oldest.assignee.displayName : null,
        }
      : null,
    generatedAt: now.toISOString(),
  };
}

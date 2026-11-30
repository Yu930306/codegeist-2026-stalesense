/**
 * UI resolver — backs the dashboard (jira:projectPage) and the issue panel
 * (jira:issuePanel). The frontend calls these with invoke('key', payload).
 */
import Resolver from '@forge/resolver';
import { storage } from '@forge/api';
import {
  listStaleIssues,
  getIssueContext,
  suggestTriageAction,
  getTriageDigest,
  nudgeAssignee,
  applyTriageDecision,
} from './actions.js';

const DEFAULT_SETTINGS = { daysStale: 30, maxResults: 25 };

function projectKeyFrom(req) {
  const fromPayload = req.payload && req.payload.projectKey;
  if (fromPayload) return String(fromPayload).toUpperCase();
  const fromContext =
    req.context && req.context.extension && req.context.extension.project
      ? req.context.extension.project.key
      : null;
  if (fromContext) return String(fromContext).toUpperCase();
  throw new Error('Could not determine the project key.');
}

function issueKeyFrom(req) {
  const fromPayload = req.payload && req.payload.issueKey;
  if (fromPayload) return String(fromPayload).toUpperCase();
  const fromContext =
    req.context && req.context.extension && req.context.extension.issue
      ? req.context.extension.issue.key
      : null;
  if (fromContext) return String(fromContext).toUpperCase();
  throw new Error('Could not determine the issue key.');
}

async function loadSettings(projectKey) {
  const saved = await storage.get(`settings:${projectKey}`).catch(() => null);
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

const resolver = new Resolver();

resolver.define('getDashboardData', async (req) => {
  const projectKey = projectKeyFrom(req);
  const settings = await loadSettings(projectKey);
  const [digest, stale] = await Promise.all([
    getTriageDigest({ projectKey, daysStale: settings.daysStale }),
    listStaleIssues({
      projectKey,
      daysStale: settings.daysStale,
      maxResults: settings.maxResults,
    }),
  ]);
  return { projectKey, settings, digest, issues: stale.issues };
});

resolver.define('getIssuePanelData', async (req) => {
  const issueKey = issueKeyFrom(req);
  const [context, suggestion] = await Promise.all([
    getIssueContext({ issueKey }),
    suggestTriageAction({ issueKey }),
  ]);
  return { issueKey, context, suggestion };
});

resolver.define('nudgeIssue', async (req) => {
  const issueKey = req.payload && req.payload.issueKey;
  if (!issueKey) throw new Error('Missing issueKey.');
  return nudgeAssignee({ issueKey, message: req.payload.message });
});

resolver.define('applyDecision', async (req) => {
  const { issueKey, decision, note, assignee } = req.payload || {};
  if (!issueKey || !decision) throw new Error('Missing issueKey or decision.');
  return applyTriageDecision({ issueKey, decision, note, assignee });
});

resolver.define('getSettings', async (req) => {
  const projectKey = projectKeyFrom(req);
  return { projectKey, ...(await loadSettings(projectKey)) };
});

resolver.define('saveSettings', async (req) => {
  const projectKey = projectKeyFrom(req);
  const daysStale = Math.max(7, Math.min(365, Number((req.payload || {}).daysStale) || 30));
  const maxResults = Math.max(5, Math.min(50, Number((req.payload || {}).maxResults) || 25));
  const settings = { daysStale, maxResults };
  await storage.set(`settings:${projectKey}`, settings);
  return { projectKey, ...settings };
});

export const handler = resolver.getDefinitions();

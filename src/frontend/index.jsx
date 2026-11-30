import React, { useState, useEffect, useCallback } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function bandAppearance(score) {
  if (score >= 90) return 'removed';
  if (score >= 70) return 'new';
  if (score >= 40) return 'inprogress';
  return 'default';
}

function actionLabel(suggestedAction) {
  switch (suggestedAction) {
    case 'close':
      return 'Close as stale';
    case 'escalate':
      return 'Escalate';
    case 'nudge':
      return 'Nudge';
    case 'reassign':
      return 'Assign owner';
    case 'keep':
      return 'Mark reviewed';
    default:
      return 'Apply';
  }
}

function decisionFor(suggestedAction) {
  switch (suggestedAction) {
    case 'close':
      return 'close';
    case 'escalate':
      return 'escalate';
    case 'keep':
      return 'keep';
    default:
      return null;
  }
}

const App = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [daysInput, setDaysInput] = useState('30');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getDashboardData', {});
      setData(result);
      setDaysInput(String(result.settings.daysStale));
    } catch (e) {
      setError(e.message || 'Failed to load triage data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runNudge = async (issueKey) => {
    setBusyKey(issueKey);
    setNotice(null);
    try {
      const result = await invoke('nudgeIssue', { issueKey });
      setNotice(
        `Nudged ${result.nudged || 'the assignee'} on ${issueKey}.`,
      );
      await load();
    } catch (e) {
      setError(e.message || 'Nudge failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const runDecision = async (issueKey, decision) => {
    setBusyKey(issueKey);
    setNotice(null);
    try {
      const result = await invoke('applyDecision', { issueKey, decision });
      setNotice(`${issueKey}: ${result.detail || 'Done.'}`);
      await load();
    } catch (e) {
      setError(e.message || 'Action failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const saveSettings = async () => {
    const days = parseInt(daysInput, 10);
    if (!days || days < 7 || days > 365) {
      setError('Days stale must be between 7 and 365.');
      return;
    }
    try {
      await invoke('saveSettings', { daysStale: days });
      setNotice(`Stale threshold saved: ${days} days.`);
      await load();
    } catch (e) {
      setError(e.message || 'Could not save settings.');
    }
  };

  if (loading && !data) {
    return (
      <Stack space="space.200" alignBlock="center">
        <Spinner size="large" />
        <Text>Loading stale work…</Text>
      </Stack>
    );
  }

  const issues = (data && data.issues) || [];
  const digest = (data && data.digest) || {};
  const settings = (data && data.settings) || { daysStale: 30 };

  const head = {
    cells: [
      { key: 'key', content: 'Issue' },
      { key: 'summary', content: 'Summary' },
      { key: 'status', content: 'Status' },
      { key: 'assignee', content: 'Assignee' },
      { key: 'days', content: 'Quiet for' },
      { key: 'score', content: 'Score' },
      { key: 'suggestion', content: 'Suggested next step' },
      { key: 'actions', content: '' },
    ],
  };

  const rows = issues.map((issue) => {
    const decision = decisionFor(issue.suggestedAction);
    return {
      key: issue.key,
      cells: [
        { key: 'key', content: <Text>{issue.key}</Text> },
        { key: 'summary', content: <Text>{issue.summary}</Text> },
        { key: 'status', content: <Text>{issue.status}</Text> },
        { key: 'assignee', content: <Text>{issue.assignee || 'Unassigned'}</Text> },
        {
          key: 'days',
          content: <Text>{`${issue.daysStale} days`}</Text>,
        },
        {
          key: 'score',
          content: (
            <Lozenge appearance={bandAppearance(issue.stalenessScore)}>
              {String(issue.stalenessScore)}
            </Lozenge>
          ),
        },
        {
          key: 'suggestion',
          content: (
            <Stack space="space.050">
              <Text>{issue.suggestedLabel}</Text>
              <Text size="small">{issue.reason}</Text>
            </Stack>
          ),
        },
        {
          key: 'actions',
          content: (
            <Inline space="space.100">
              <Button
                appearance="default"
                isDisabled={busyKey === issue.key}
                onClick={() => runNudge(issue.key)}
              >
                Nudge
              </Button>
              {decision ? (
                <Button
                  appearance="primary"
                  isDisabled={busyKey === issue.key}
                  onClick={() => runDecision(issue.key, decision)}
                >
                  {actionLabel(issue.suggestedAction)}
                </Button>
              ) : (
                <Text size="small">Use Rovo Chat to assign</Text>
              )}
            </Inline>
          ),
        },
      ],
    };
  });

  return (
    <Stack space="space.300">
      <Heading size="large">StaleSense Triage</Heading>
      <Text>
        Work that has gone quiet in {data ? data.projectKey : 'this project'}. Score 90+
        means decide now; 70+ means escalate; 40+ means nudge the owner.
      </Text>

      {notice ? (
        <SectionMessage appearance="confirmation" title="Done">
          <Text>{notice}</Text>
        </SectionMessage>
      ) : null}
      {error ? (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}

      <Box backgroundColor="color.background.neutral" padding="space.200">
        <Inline space="space.200" alignBlock="center">
          <Stack space="space.100">
            <Text>Stale issues</Text>
            <Heading size="medium">{String(digest.totalStale ?? 0)}</Heading>
          </Stack>
          <Stack space="space.100">
            <Text>No owner</Text>
            <Heading size="medium">{String(digest.noOwner ?? 0)}</Heading>
          </Stack>
          <Stack space="space.100">
            <Text>Critical (90+)</Text>
            <Heading size="medium">
              {String((digest.byScoreBand && digest.byScoreBand.critical) || 0)}
            </Heading>
          </Stack>
          <Stack space="space.100">
            <Text>Oldest</Text>
            <Heading size="medium">
              {digest.oldest
                ? `${digest.oldest.key} · ${digest.oldest.daysStale}d`
                : '—'}
            </Heading>
          </Stack>
        </Inline>
      </Box>

      <Inline space="space.100" alignBlock="end">
        <Textfield
          label="Quiet for at least (days)"
          value={daysInput}
          onChange={(e) => setDaysInput(e.target.value)}
        />
        <Button appearance="default" onClick={saveSettings}>
          Save threshold
        </Button>
        <Button appearance="subtle" onClick={load}>
          Refresh
        </Button>
      </Inline>

      {issues.length === 0 ? (
        <SectionMessage appearance="confirmation" title="Nothing stale">
          <Text>
            No issues quieter than {settings.daysStale} days. Your backlog is healthy.
          </Text>
        </SectionMessage>
      ) : (
        <DynamicTable head={head} rows={rows} />
      )}

      <Text size="small">
        Tip: open Rovo Chat and ask the StaleSense Triage Agent to “triage the oldest
        issues” — it can nudge, close, escalate, and reassign in plain language. The
        same tools are exposed over MCP for Claude Desktop, Cursor, and other agents.
      </Text>
    </Stack>
  );
};

ForgeReconciler.render(<App />);

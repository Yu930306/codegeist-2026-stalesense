import React, { useState, useEffect, useCallback } from 'react';
import ForgeReconciler, {
  Button,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function bandAppearance(score) {
  if (score >= 90) return 'removed';
  if (score >= 70) return 'new';
  if (score >= 40) return 'inprogress';
  return 'default';
}

const App = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getIssuePanelData', {});
      setData(result);
    } catch (e) {
      setError(e.message || 'Failed to load staleness data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runNudge = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const result = await invoke('nudgeIssue', { issueKey: data.issueKey });
      setNotice(`Nudged ${result.nudged || 'the assignee'}.`);
      await load();
    } catch (e) {
      setError(e.message || 'Nudge failed.');
    } finally {
      setBusy(false);
    }
  };

  const runSuggestion = async () => {
    if (!data) return;
    const decisionMap = { close: 'close', escalate: 'escalate', keep: 'keep' };
    const decision = decisionMap[data.suggestion.action];
    if (!decision) {
      setNotice('This one needs an owner — ask the StaleSense agent in Rovo Chat to assign it.');
      return;
    }
    setBusy(true);
    try {
      const result = await invoke('applyDecision', {
        issueKey: data.issueKey,
        decision,
      });
      setNotice(result.detail || 'Done.');
      await load();
    } catch (e) {
      setError(e.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <Stack space="space.200" alignBlock="center">
        <Spinner size="medium" />
        <Text>Checking staleness…</Text>
      </Stack>
    );
  }

  if (error && !data) {
    return (
      <SectionMessage appearance="error" title="Could not load">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const { context, suggestion } = data;
  const score = suggestion.stalenessScore;

  return (
    <Stack space="space.200">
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

      <Inline space="space.100" alignBlock="center">
        <Text>Staleness score</Text>
        <Lozenge appearance={bandAppearance(score)}>{String(score)}</Lozenge>
        <Text>
          {context.daysStale === null
            ? 'Updated recently'
            : `Quiet for ${context.daysStale} days`}
        </Text>
      </Inline>

      <Stack space="space.050">
        <Text>
          <Strong>Suggested next step:</Strong> {suggestion.label}
        </Text>
        <Text size="small">{suggestion.reason}</Text>
      </Stack>

      {context.latestComment ? (
        <Text size="small">
          Last comment {context.latestComment.daysAgo} days ago by{' '}
          {context.latestComment.author}.
        </Text>
      ) : (
        <Text size="small">No comments yet on this issue.</Text>
      )}

      <Inline space="space.100">
        <Button appearance="default" isDisabled={busy} onClick={runNudge}>
          Nudge assignee
        </Button>
        <Button appearance="primary" isDisabled={busy} onClick={runSuggestion}>
          {suggestion.label}
        </Button>
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(<App />);

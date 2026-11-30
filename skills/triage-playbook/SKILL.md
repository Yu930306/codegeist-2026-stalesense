---
name: triage-playbook
description: Decide the next step for a stale Jira issue and carry out backlog triage using StaleSense tools.
allowed-tools: list-stale-issues, get-issue-context, suggest-triage-action, get-triage-digest
---

# Backlog triage playbook

Use this skill whenever the user asks about stale, stuck, forgotten, or quiet
work in Jira, or asks to triage, clean up, or review a backlog.

## The staleness score (0-100)

- Base curve: 30 quiet days scores ~38, 60 days ~60, 90 days ~83.
- +10 if nobody owns the issue. +8 if it is marked in progress but untouched.
  +5 for High/Highest priority. -10 for Low/Lowest priority.
- Bands: 90+ critical (decide now), 70+ high (escalate), 40+ medium (nudge),
  below 40 low (watch).

## Decision rules (in order)

1. Quiet 90+ days, low priority, no owner → close it. Nothing is waiting on it.
2. Quiet 90+ days otherwise → escalate for a human decision.
3. No owner → assign one. Work without an owner does not move.
4. In progress but quiet 30+ days → escalate; it is likely blocked or forgotten.
5. Has an owner and is quiet 30+ days → nudge the owner for a status check.
6. Anything else → keep watching.

## Procedure

1. Call `get-triage-digest` for the project to get totals and the worst offenders.
2. Call `list-stale-issues` (default 30 days, max 25) for the ranked list.
3. For any issue where the recommendation is unclear, call `get-issue-context`
   and then `suggest-triage-action` for its rule-based reason.
4. Summarise worst-first: critical, then ownerless, then in-progress-but-quiet.
5. Propose the actions as a short list and wait for the user's yes before
   acting. One yes can cover the whole list.
6. After acting, report per issue what happened.

## What not to do

- Do not close anything without explicit approval.
- Do not reassign to a person the user did not name.
- Do not invent blockers, owners, or reasons — only report what the tools returned.

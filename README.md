# StaleSense — Jira stale-work triage agent

> **Find stuck work, explain why it is stuck, and clear it — in Jira, in Rovo Chat, or from any MCP client.**

Built for **Atlassian Codegeist 2026** (Devpost: Codegeist 2026, $120,000 prize pool).
Category: **Apps for Software Teams**. Bonus prizes entered: **Best Agents (Rovo)** and **Best app with Atlassian MCP**.

## The problem

Every Jira backlog quietly rots. Issues sit untouched for 30, 90, 180 days: no owner,
no update, no decision. Nobody triages them because triage is boring, manual, and
easy to skip — until the backlog is so stale nobody trusts it anymore.

## What StaleSense does

- **Triage dashboard** (`jira:projectPage`) — every stale issue in the project, ranked
  by a 0–100 staleness score, each with a one-sentence reason and a one-click fix:
  nudge the owner, close it, escalate it, or mark it reviewed.
- **Staleness panel** (`jira:issuePanel`) — on every issue: how long it has been quiet,
  its score, the suggested next step, and the same one-click actions.
- **Rovo agent** (`rovo:agent` + `rovo:skill`) — chat with the StaleSense Triage Agent:
  "What stale work do we have?", "Triage the oldest issues", "Who is overloaded?"
  It proposes, confirms, then acts. It never closes or reassigns without a clear yes.
- **MCP server** (`rovo:mcp`) — the same six tools exposed over MCP at
  `https://mcp.atlassian.com/forge/<appId>`, usable from Claude Desktop, Cursor,
  Rovo Dev CLI, and any MCP-compatible client (enable per-site in Atlassian
  Administration → Connected apps).

## How the score works (deterministic, no guessing)

Base curve: 30 quiet days ≈ 38, 60 days ≈ 60, 90 days ≈ 83. Then:
+10 nobody owns it · +8 stuck in progress · +5 High/Highest priority · −10 Low/Lowest.
Bands: 90+ critical, 70+ high, 40+ medium, below 40 low.

Decision rules, in order: 90+ days + low priority + no owner → close; 90+ days →
escalate; no owner → assign; in progress + quiet 30+ days → escalate; has owner →
nudge; otherwise keep watching. Same rules drive the dashboard, the agent, and MCP,
so every surface agrees.

## Architecture

```
manifest.yml            Forge modules: project page, issue panel, rovo:agent,
                        rovo:skill, rovo:mcp, 6 actions, 7 functions
src/triage.js           Pure scoring / suggestion / digest logic (unit-tested)
src/jiraClient.js       Jira REST API via api.asUser() (search, comments,
                        transitions, labels, assign, user lookup)
src/actions.js          The 6 Rovo action handlers (also the MCP tools)
src/resolvers.js        UI invoke resolver (dashboard + issue panel)
src/frontend/index.jsx  Triage dashboard (Forge React / UI Kit)
src/frontend/issue-panel.jsx
src/prompts/prompt.md   Rovo agent system prompt (resource)
skills/triage-playbook/SKILL.md   Reusable triage skill
tests/triage.test.mjs   20 unit tests (node --test)
scripts/validate-manifest.py      Offline manifest cross-reference check
```

All Jira calls run as the invoking user (`api.asUser()`), so the app can only see
and change what that user is allowed to. No external egress, no third-party APIs,
no Forge LLM usage — the agent's reasoning comes from Rovo, the rules are code.

## Develop

```bash
npm install
npm test                                  # 20 unit tests
python3 scripts/validate-manifest.py      # manifest cross-reference check
npx esbuild src/frontend/index.jsx --bundle --platform=browser --format=esm --outfile=/dev/null
npx esbuild src/frontend/issue-panel.jsx --bundle --platform=browser --format=esm --outfile=/dev/null
```

Deploy and install (needs an Atlassian account + API token, or `forge login`):

```bash
export FORGE_EMAIL=<your Atlassian email>
export FORGE_API_TOKEN=<your Atlassian API token>
npx forge deploy
npx forge install --site <your-dev-site>.atlassian.net
```

Then create an installation link for the judges:
`forge install --site ...` prints it, or follow
https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app

## Demo video

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for the shot-by-shot script (< 5 min).
Seed the demo project at least 7 days before recording (issues must be genuinely
quiet for the 7-day threshold to catch them).

## Submission

Devpost draft: [SUBMISSION.md](SUBMISSION.md). Deadline: **22 December 2026,
12:00 PM PT (23 December 04:00 Beijing)**. Winners announced ~15 February 2027.
Prizes are paid by bank wire (or mailed) after a winner affidavit + W-8BEN
(for non-US winners), within 60 days.

## License

MIT

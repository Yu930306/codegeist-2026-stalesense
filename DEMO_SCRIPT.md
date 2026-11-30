# StaleSense demo video — shot-by-shot script (< 5 minutes)

Target length: ~4 minutes. Public YouTube, no copyrighted music, no third-party
trademarks in frame. Record on a real Jira Cloud dev site with the app installed.

## Seeding (do this at least 7 days before recording)

1. Create a Jira project, e.g. `DEMO` ("Website relaunch").
2. Create 6 issues and then do not touch them for 7 days:
   - `DEMO-1` "Fix flaky login test" — In Progress, assignee Ada, High priority
   - `DEMO-2` "Update onboarding email copy" — To Do, assignee Ben, Medium
   - `DEMO-3` "Retire old pricing page" — To Do, no assignee, Low
   - `DEMO-4` "Migrate analytics to new provider" — In Progress, assignee Cara, Highest
   - `DEMO-5` "Add dark mode toggle" — To Do, assignee Dan, Medium
   - `DEMO-6` "Archive 2024 campaign assets" — To Do, no assignee, Lowest
3. On recording day, set the dashboard threshold to **7 days** so all six show up.
   (Their real quiet time will be 7+ days; scores will be in the 40–60 band.)
4. For the "close" shot, `DEMO-6` (Lowest, ownerless) is the natural candidate;
   its suggestion will read "Close as stale" once it passes 90 days — for the
   recording, use the agent flow on it and confirm the close in chat instead of
   relying on the 90-day rule.

## Shots

| # | Time | What to show | What to say |
|---|------|--------------|-------------|
| 1 | 0:00–0:25 | Jira project, open the **StaleSense Triage** tab | "Every backlog rots quietly. StaleSense finds the work nobody is watching." |
| 2 | 0:25–1:15 | Dashboard: 6 stale issues, scores, reasons | "Ranked by a 0–100 score with a plain reason each. No guessing — the rules are in the repo." |
| 3 | 1:15–1:50 | Click **Nudge** on DEMO-2; comment appears on the issue | "One click asks the owner for a status check. The comment is posted as you." |
| 4 | 1:50–2:20 | Open DEMO-3, show the **Staleness** issue panel | "Every issue carries its own staleness context, right where you work." |
| 5 | 2:20–3:20 | Rovo Chat: "What stale work do we have in DEMO?" → agent lists + proposes; "Nudge the oldest two" → confirm → done | "Or just ask. The agent proposes, you approve, it acts. It never closes or reassigns without a yes." |
| 6 | 3:20–3:50 | Claude Desktop / Cursor connected to the MCP endpoint; ask "list stale issues in DEMO" → tool result | "Same six tools over MCP — any agent can triage, not just Rovo." |
| 7 | 3:50–4:10 | Close on the dashboard + repo README | "StaleSense: find stuck work, explain why, clear it. Links in the description." |

## Checklist before upload

- [ ] Every shot shows the real app on the real site (no mockups)
- [ ] Agent + MCP shots show real tool calls, not typed text
- [ ] Under 5 minutes, public on YouTube
- [ ] Title mentions StaleSense + Codegeist 2026

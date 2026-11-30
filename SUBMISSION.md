# Codegeist 2026 — Devpost submission draft (DO NOT SUBMIT YET)

Status: **draft — app built and locally verified; real-Jira deploy + demo video
still pending (needs Atlassian login via browser).**
Deadline: **22 December 2026, 12:00 PM PT (23 December 04:00 Beijing)**.
Devpost page: https://codegeist2026.devpost.com
Submitter Devpost account: jesusyhy (already registered, joined Kiroween 2026).

## Fields

- **Title:** StaleSense — Jira stale-work triage agent
- **Tagline:** Find stuck work, explain why it is stuck, and clear it — in Jira,
  in Rovo Chat, or from any MCP client.
- **Category:** Apps for Software Teams
- **Bonus prizes entered:** Best Agents — Rovo/Assignable agents; Best app with
  Atlassian MCP
- **Built with:** Atlassian Forge (nodejs24.x), Jira REST API, Rovo Agent, Rovo
  Skill, Rovo MCP, UI Kit (Forge React)
- **GitHub repo:** https://github.com/Yu930306/codegeist-2026-stalesense
  (pushed 2026-11-30, commit a79aeb525ddc7188026079005a68074456e58be3,
  17 files on main; About description/topics still to set via browser)
- **Installation link:** TODO — generate after `forge deploy` + `forge install`
  (share link for judges)
- **Demo video:** TODO — public YouTube < 5 min, per DEMO_SCRIPT.md
- **Long description:** (use README "problem + what it does + how the score
  works" sections; keep under Devpost limits; mention deterministic rules,
  asUser permissions, zero external egress)

## Pre-submit checklist (from bounty_submission_verification)

- [x] Devpost rules read; China NOT in the exclusion list (Brazil, Quebec,
      Russia, Belarus, Crimea, Cuba, Iran, North Korea, Syria, Sudan, Myanmar,
      OFAC only)
- [x] Prize payout verified: bank wire / mailed, after winner affidavit +
      W-8BEN (non-US), within 60 days; winners ~15 Feb 2027
- [x] App code complete: manifest, 6 actions, Rovo agent + skill, MCP,
      dashboard, issue panel
- [x] Unit tests 20/20 pass (local, synthetic Jira fixtures)
- [x] Manifest cross-reference check 0 errors
- [x] Frontend JSX bundles cleanly (esbuild)
- [x] Action input validation verified by direct import test (8/8 cases)
- [ ] **BLOCKED — real-Jira verification:** deploy to a dev Jira site, install,
      run dashboard + agent + MCP against real issues. Requires Atlassian
      account login (browser or FORGE_EMAIL + FORGE_API_TOKEN).
- [ ] **BLOCKED — demo video:** record per DEMO_SCRIPT.md after seeding
      (seed ≥7 days before recording), upload public to YouTube.
- [x] **GitHub repo:** created + pushed (17 files, main @ a79aeb52);
      About description/topics still pending (needs browser — no
      repo-settings tool in the GitHub connector).
- [ ] **BLOCKED — installation link:** generate share link for judges.
- [ ] Submit on Devpost only after all boxes above are checked, then record
      the Devpost confirmation here.

## Competition note (honest)

6,357 registered; early entries already public include enterprise-grade
Rovo+MCP+Teamwork Graph builds (e.g. BlastRadius, Northstar Ops). StaleSense
competes on focus: one real problem, done end-to-end (dashboard + agent +
MCP), deterministic rules, clean demo. Realistic targets: a $1,500 bonus
(6 winners each in Best Agents / Best MCP) is the most winnable; a category
place ($5,000–$15,000) needs the demo and polish to land.

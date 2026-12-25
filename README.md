# Slack Meeting Agent

Automatic meeting → tasks → Slack pipeline built on Google Workspace (Meet + Gemini notes + Workspace Studio + Sheets + Apps Script) and a Slack bot.

```
Google Meet (Gemini notes ON)
   └─► Workspace Studio "Daily Roll Up" flow
         ├─► Google Doc: Daily Rollup tab (minutes with date/time header)
         ├─► Gemini Notebook (ask questions across all meetings)
         └─► Google Sheet "Daily Updates": one row per person
               (date, meeting, name, email, progress, tasks & deadlines, status, notes link)
                  ├─► "Team Tracker" / "Weekly Roll Up" / "Monthly Roll Up" tabs (script-built, full history)
                  └─► Apps Script (every 5 min) ─► Slack DM to each person with their tasks
Weekly flow (Fri 7 PM) / Monthly flow (1st, 7 PM) ─► Doc: Weekly / Monthly Rollup tabs
```

## What's in this repo
| Path | What |
|---|---|
| `apps-script/Code.gs` | Sheet-bound Apps Script: Slack DMs (with Gemini-notes fallback), Team Tracker / Weekly / Monthly tabs, name colour-coding |
| `SETUP-FOR-MANAGER.md` | Step-by-step: run the whole thing from another person's Google account |
| `apps-script/slack-app-manifest.json` | Slack app manifest (scopes `chat:write`, `users:read`, `users:read.email`) |
| `studio-flows/FLOWS.md` | Exact step-by-step setup of the Daily, Weekly and Monthly Studio flows and prompts |
| `sheet/FORMULAS.md` | Tracker sheet layout and all Team Tracker formulas |
| `HANDOFF.md` | Build log, decisions, gotchas |

## Setup
1. **Sheet**: create a Google Sheet with tabs `Team Tracker` and `Daily Updates` as in `sheet/FORMULAS.md` (time zone India).
2. **Doc**: create a Google Doc with tabs `Daily Rollup`, `Weekly Rollup`, `Monthly Rollup`.
3. **Studio flows**: build the three flows in `studio-flows/FLOWS.md`, pointing at that sheet and doc.
4. **Slack app**: api.slack.com/apps → Create New App → From a manifest → paste `slack-app-manifest.json` → pick the workspace → Install. Copy the Bot User OAuth Token.
5. **Apps Script**: in the sheet, Extensions → Apps Script → paste `Code.gs` → save. Reload the sheet.
6. **Tracker**: sheet menu **Tracker → Turn on auto-refresh** (allow the Google permissions). This builds Team Tracker, Weekly Roll Up and Monthly Roll Up.
7. **Connect**: sheet menu **Slack → 1. Connect Slack**, paste the token (stored in Script Properties, never in code). Then **Slack → 2. Send ME a test message**.

## How it behaves
- Each meeting only **adds** rows. Team Tracker keeps one column per meeting date forever; multiple meetings per day are labelled by meeting name.
- If the AI wrote no tasks for someone, the script reads the Gemini notes' "Suggested next steps" itself. Nobody gets a "no tasks" DM.
- Rows that existed before Slack was connected are never messaged; each row is messaged once.
- People must be **on the calendar invite** (their invite email must match their Slack email) to receive a DM.
- **Slack → Show Slack status** lists what was sent and why anything wasn't (`users_not_found`, `no email`).

## Security
Never commit the Slack token. If a token is exposed, revoke it in the Slack app (OAuth & Permissions → Revoke / Reinstall) and reconnect.

# Handoff: RemoteStar meeting automation (Google Workspace Studio)

_Last updated: 13 Dec 2026_

## Goal

After every meeting Lakshita joins on <work Google account>:

1. Gemini notes are turned into a roll-up in a Google Doc. The doc has Daily, Weekly and Monthly tabs, and each roll-up has its date and time at the top.
2. The AI writes **one row per person** into a tracker sheet: their progress, the tasks they were given with deadlines, blockers and status. Nobody types into the sheet by hand.
3. The manager tracks everyone from the **Team Tracker** tab, which has one row per person.
4. Each person gets a **Slack DM** with their tasks, deadlines and the tracker link.

Everything is TEST only. No production data is touched.

## Files and links (work account, Chrome profile `/u/7`)

| What | Where |
|---|---|
| Studio flow "RemoteStar Daily Roll Up – TEST" (ON, starter = Notes by Gemini, **All meetings**) | https://studio.workspace.google.com/u/7/workflow/a2d1e3371dfaf6b9eabb89950e3242fae |
| Roll-up doc (tabs: Daily Rollup / Weekly Rollup / Monthly Rollup) | https://docs.google.com/document/d/1PFK7pBBzHaSr7qFhmrJRjaxhDIoHRXvgUUAEr0bznII/edit |
| Tracker sheet "RemoteStar Team Delivery Tracker – TEST" (timezone IST) | https://docs.google.com/spreadsheets/d/1zj_mGCcbIElU1eksrluL8F--PAfELFmCBfh0mkDdKR0/edit |
| Apps Script "Tracker Slack Notifier" (bound to the tracker sheet) | Sheet → Extensions → Apps Script |
| Local copy of the Slack script | `/private/tmp/claude-501/s/659778684547/scratchpad/tracker/slack.gs` (scratch folder, may be cleared) |
| Old sheet "RemoteStar Meeting Tracker – TEST" (no longer written to, left untouched) | 1UTkXnECLIRqyJE4slisMDebF7kbnCKhjWU4C3ACYQeg |
| Gemini Notebook "RemoteStar Meetings – TEST" | notebook.google.com/notebook/4b83e447-d35f-4179-b766-7f948df8bca9 |

## What's done

### Tracker sheet
- **Daily Updates** tab. The flow writes here. Columns A–J:
  `Date | Meeting | Team Member | Email | Progress Update | Tasks Assigned & Deadlines | Blockers | Status | Meeting Notes Link | Slack Sent`
- **Team Tracker** tab, the manager's view:
  - Rows 5–8 are Lakshita, Shivansh, Tanmay and Yash.
  - A9 adds anyone else who appears in a meeting.
  - The columns are:
    - Current Tasks & Deadlines (from the person's latest meeting)
    - Mon–Fri progress for the current week (B1 = Monday)
    - Latest Status
    - Open Blockers
    - Last Update
  - All of it is formulas, so nobody types anything.
  - "This Week's Deliverables" was removed as requested.
  - All formulas were checked and show no errors. With no data yet they show "No tasks assigned yet", "No update yet" or "—".

### Roll-up doc
- Tab 1 was renamed to **Daily Rollup** and still holds the Dec 10 Daily Product Call entry.
- The **Weekly Rollup** and **Monthly Rollup** tabs were created, each with a heading and an intro line.
- The intro text was updated to point at the new tracker.

### Studio flow (SAVED and live)
1. When meeting outputs are ready (Notes by Gemini, all meetings).
2. Summarize (minutes format).
3. Add to a doc (Daily Rollup tab; the entry starts with 📅 meeting date and time).
4. Add a source to Gemini Notebook.
5. **Extract**. The content is the meeting start time, the notes link and all guest emails. It pulls out two things:
   - *Team Member Updates*: one line per person in the form `Name || Email || Progress || Tasks (each with a real-date deadline) || Blockers || Status`
   - *Meeting Date* in YYYY-MM-DD format
6. **Repeat for each** item of Step 5 Team Member Updates.
7. **Extract** (inside the loop) splits each line into Team Member, Email, Progress Update, Tasks and Deadlines, Blockers and Status.

- **Removed and saved:** the "Notify me by email" step, the old Meeting Log / Action Items / Decisions steps, and the guest-email steps. The work flow now sends **no emails**.

### Slack
- Studio's own Slack connector is **locked by the RemoteStar Workspace admin**. Even when unlocked it can only post to channels, not DM people.
- Instead, an **Apps Script is installed and saved** in the tracker sheet. It adds a **Slack** menu with:
  - "Connect Slack (paste bot token)". This checks the token, saves it, marks every existing row as *Skipped* so old meetings are never messaged, and creates a trigger that runs every 5 minutes.
  - "Send pending Slack messages now".
- Each new Daily Updates row gets one DM. The script looks the person up by email and sends their tasks and deadlines, any blockers, the tracker link and the notes link. It then writes "Sent <time>" or "Not sent: <reason>" in column J.

## Key decisions
- **Doc gets the tabs; the sheet is the tracker.** The user calls the Doc "doc" and the Sheet "excel/spreadsheet".
- **Apps Script + Slack bot token** instead of a Studio Slack step, because the connector is admin-locked and can't DM.
- **Old test rows are never messaged.** `connectSlack()` marks existing rows as Skipped.
- **Deadlines are stored as real dates.** The AI is told to turn "tomorrow" or "Friday" into actual dates using the meeting date.
- Each person is matched by **first name**. Slack uses the **email** taken from the calendar guest list.
- **Lambda variable naming:** in Sheets, `LAMBDA(p, …)` gives a parse error. Use `person`.
- Old sheet and old personal-account flows are **left in place, not deleted**.

## UPDATE 14 Dec 2026 — status now (supersedes below)
- Sheet: Blockers and Slack Sent columns removed. Daily Updates = A Date | B Meeting | C Team Member | D Email | E Progress Update | F Tasks Assigned & Deadlines | G Status | H Meeting Notes Link. Header row + columns A–C frozen. Team Tracker: Open Blockers removed; Last Update shows "dd mmm yyyy".
- Daily flow Step 8 mapping verified after the column changes (still correct). Step 7 still extracts Blockers, but nothing uses it (harmless).
- Slack script v2 saved. It no longer needs a sent column: it remembers the last row in Script Properties (LAST_ROW). Menu: 1. Connect Slack / 2. Send ME a test message / Send new rows now / Show Slack status.
- Slack app "RemoteStar Task Bot" (A0CS4ST5BU3) created in the Remotestar workspace (scopes chat:write, users:read, users:read.email) and INSTALLED. Only the user's token paste is left.
- Weekly flow "RemoteStar Weekly Roll Up – TEST" (f98c51c6f642227bf6204a1ed10d79d79) is ON: Fridays 7 PM IST from 18 Dec. The test run wrote to the Weekly Rollup tab.
- Monthly flow "RemoteStar Monthly Roll Up – TEST" (xfb156321238b78eef222cb467ca1e8bb) is ON: the 1st of each month at 7 PM IST from 1 Jan 2027. The test run wrote 1–14 Dec to the Monthly Rollup tab.

## UPDATE 13 Dec 2026 (evening)

**Done and verified:**
- Step 8 "Add a row" is fully mapped and SAVED. All 9 columns are mapped; Slack Sent is left empty.
- **Test run on the Fri 11 Dec Daily Product Call completed: 7 people processed, 0 errors.**
  - Daily Updates got 7 rows with correct remotestar emails, tasks with deadlines and statuses.
  - Team Tracker filled in automatically: Lakshita and Tanmay show tasks with deadlines, everyone shows Friday progress, and the extra attendees Naresh, Rudraksha and Govind were added automatically.
  - Daily Rollup doc tab updated and Notebook source added.
- After the test, Step 5 was changed so deadlines are written as dates with no weekday name. The AI had written "Thu 11 Dec", but 11 Dec 2026 is a Friday. This change is saved.
- The personal-account flow "Daily Roll Up – TEST" is TURNED OFF ("Your flow is turned off"), so no guest emails can go out from it.

**Weekly flow, partly built (UNSAVED draft, still "Untitled flow", OFF):** https://studio.workspace.google.com/u/7/workflow/f98c51c6f642227bf6204a1ed10d79d79
- Step 1: On a schedule, start 12/18/2026 at 7:00pm, repeats Weekly, time zone India ✅
- Step 2: Get sheet contents of the tracker's Daily Updates tab ✅. The panel showed "Check this step for issues", so recheck it.
- Step 3: Ask Gemini with skills. The prompt is fully written ✅. It includes the Step 1 Start time chip and the Step 2 "Full list - Matching values" chips for Date, Team Member, Progress Update, Tasks Assigned & Deadlines, Blockers and Status. It also asks for the "📅 WEEKLY ROLL UP — generated <date, time>" header, the 7-day window, per-person blocks, OVERDUE and TEAM SUMMARY.
- Still to do:
  1. Add Step 4 "Add to a doc": doc RemoteStar Daily Roll Up – TEST, tab **Weekly Rollup**, After existing content, content = Step 3 Gemini response.
  2. Rename the flow to "RemoteStar Weekly Roll Up – TEST".
  3. Turn it on.
  4. Test-run it. The window would be 7–13 Dec, so it should pick up the Dec 11 rows.

**Monthly flow:** not started. Copy the weekly flow:
- Repeat Monthly, starting 1 Jan 2027 at 7:00pm.
- Prompt window: the previous calendar month if the run date is the 1st, otherwise the 1st of the current month up to the run date.
- Write to the **Monthly Rollup** tab.

**Slack:** the script is installed and shows as a "Slack" menu in the sheet. It still needs the user's bot token. Connecting Slack marks the 7 test rows as Skipped, so nobody gets a message about the test run.

## In progress when stopped earlier (now DONE, kept for reference)
**Step 8: Add a row** inside the loop is set to the tracker sheet's **Daily Updates** tab, "After last data row". Column mapping so far:
- Date = Step 5 Meeting Date ✅
- Meeting = Step 1 Meeting title ✅
- Team Member = Step 7 Team Member ✅
- Email: "@Email" may have been typed into the field when the user stopped the run. **Check it and fix it.**
- Still to map:
  - Progress Update = S7 Progress Update
  - Tasks Assigned & Deadlines = S7 Tasks and Deadlines
  - Blockers = S7 Blockers
  - Status = S7 Status
  - Meeting Notes Link = S1 Link to meeting output
- **Slack Sent must stay EMPTY.**

Then click **Save changes**. Until it's saved, the live flow runs Steps 1–7 but writes no rows.

## What is left to do
1. **Finish Step 8** as described above and **Save changes**. Reload and check that Steps 1–8 are present and that there is no email step.
2. **Test-run the Daily flow** on a past meeting (for example the Dec 10 Daily Product Call). Then check that:
   - one row per attendee appears in Daily Updates;
   - the Team Tracker fills in;
   - a new entry is added to the Daily Rollup tab.

   This is safe as long as Slack is not yet connected. Once Slack is connected, any new row gets a DM.
3. **Slack app (the user must do this; it needs their Slack admin and token):**
   1. Go to api.slack.com/apps, choose Create New App → From scratch, and pick the RemoteStar workspace.
   2. Under OAuth & Permissions → Bot Token Scopes, add `chat:write`, `users:read` and `users:read.email`.
   3. Install the app to the workspace (an admin approval may be needed) and copy the **Bot User OAuth Token** (`xoxb-…`).
   4. Reload the tracker sheet, open **Slack → Connect Slack**, paste the token, and allow the Google authorization prompt.
4. **Weekly and Monthly roll-up flows** (not built yet). Build two Studio flows in the work account:
   - Starter: On a schedule (weekly on Friday evening; monthly).
   - Get sheet contents of Daily Updates.
   - Ask Gemini with skills to write a per-person roll-up with a "📅 generated <date and time>" header.
   - Add to a doc in the Weekly Rollup / Monthly Rollup tab.
   - Test-run both.
5. **Turn OFF the personal-account flow** "Daily Roll Up – TEST" (<personal Google account>, workflow `eb2fdd23794006d1923754b773f812063`). Its live version still has steps that email guests for meetings organized in that account. Its draft is also broken; leave the draft alone and just turn the flow off.
6. **Test meeting script for the user**, which the user asked for. Draft below.
7. **End-to-end test:** the user holds the scripted meeting with Gemini notes on. Then check that rows appear in the tracker within a few minutes of the notes, that Slack DMs arrive within about 5 more minutes, and that column J says "Sent …".
8. Update the memory file `meeting-automation-demo.md` with the final state.

## Draft test-meeting script (about 5 minutes; turn on "Take notes with Gemini")
Invite the people who should get Slack DMs (their calendar emails must match their Slack emails).

> **Lakshita:** Quick stand-up. Shivansh, what did you finish?
> **Shivansh:** I finished the login page UI. Next I'm doing the signup API.
> **Lakshita:** Shivansh, please deliver the signup API by Wednesday, 16 December.
> **Lakshita:** Tanmay?
> **Tanmay:** I fixed the payment bug. I'm blocked on staging access.
> **Lakshita:** Tanmay, write the payment test cases by Friday, 18 December. I'll sort out staging access today.
> **Lakshita:** Yash?
> **Yash:** I finished the dashboard charts.
> **Lakshita:** Yash, share the analytics report by tomorrow, 15 December.
> **Lakshita:** I'll review all of this and update the roadmap by Thursday, 17 December. Thanks, everyone.

Expected result:
- One tracker row each for Shivansh, Tanmay, Yash and Lakshita, with those tasks and dates.
- Tanmay's blocker is "staging access".
- Each person gets a Slack DM listing their task and deadline, with the tracker link.

## Gotchas (Studio UI automation)
- Fields are contenteditable. Focus them via JS, then type. Typing "@name" and pressing Return inserts a variable chip. When the filter shows several matches (for example "Team Member"), click the exact option.
- Extract "Add" rows appear late. Add all rows first, then fill them.
- Typing with nothing focused triggers page shortcuts.
- Edits only go live after **Save changes** ("Your flow is on and ready to work!").
- The Chrome extension disconnected twice during this work. Check `tabs_context_mcp` before continuing.

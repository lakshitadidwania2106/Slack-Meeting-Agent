# Google Workspace Studio flows

All flows run in the Google Workspace account that attends the meetings.
Gemini notes ("Take notes with Gemini") must be ON in each meeting.

## 1. Daily Roll Up (per meeting)
Starter: **When meeting outputs are ready** → Notes by Gemini → All meetings.

| Step | Action | Setup |
|---|---|---|
| 2 | Summarize | Meeting notes = Step 1 Link to meeting output. Prompt: minutes with headings 👥 ATTENDEES, 📌 SUMMARY, 🗣️ KEY DISCUSSION POINTS, ✅ CONFIRMED DECISIONS, 💡 PROPOSALS, 🎯 NEXT STEPS (Owner — task — Deadline), ❓ OPEN QUESTIONS. Never invent; use "Not specified". |
| 3 | Add to a doc | Roll-up doc, tab **Daily Rollup**, After existing content. Header: 📅 Meeting start time, 🗓️ Meeting title, 👥 Invited guests, 🔗 Meet link, 📝 Notes link, then Step 2 summary. |
| 4 | Add a source to Gemini Notebook | Copied text: title, start time, notes link, summary. |
| 5 | Extract | Content: `Meeting start time: [S1 start] \| Meeting notes: [S1 notes link] \| Next steps summary: [S2 Summary] \| Invited guest emails: [S1 all guest emails]` (the S2 summary gives the AI the 🎯 NEXT STEPS list as text, so it doesn't depend only on opening the link). Custom fields: **Team Member Updates** (see prompt below) and **Meeting Date** (YYYY-MM-DD). |
| 6 | Repeat for each | List = Step 5 Team Member Updates. |
| 7 | Extract (in loop) | Content = Step 6 item. Fields: Team Member, Email, Progress Update, Tasks and Deadlines, Blockers, Status (each "the text after 'X:' exactly as written"). |
| 8 | Add a row (in loop) | Tracker sheet, tab **Daily Updates**, After last data row. Date=S5 Meeting Date, Meeting=S1 title, Team Member/Email/Progress/Tasks/Status = S7 fields, Meeting Notes Link = S1 link. |

Team Member Updates description (Step 5):
> One item per person who attended or was discussed in this meeting (include everyone). Each item is ONE line in exactly this format: Name: <first name only, capitalised> || Email: <their email from the invited guest emails list, matched by name, else Not specified> || Progress: <what they reported doing or finishing, else Not specified> || Tasks: <every task or deliverable assigned to them, each followed by its deadline as a date with NO weekday name, e.g. Finish login page (due 18 Dec 2026); Share API doc (due 15 Dec 2026). Convert words like today, tomorrow, Monday or next week into the real date counting from the meeting date. If no deadline was said write (no deadline given). If nothing was assigned write No tasks assigned> || Blockers: <blockers mentioned, else None> || Status: <On track, At risk, Blocked, Done or Not specified>. Every item in the notes' "Suggested next steps" / action items section, and every Owner line in the NEXT STEPS summary, MUST appear under exactly one person's Tasks (if two people share it, list it under both). Use only what is in the meeting notes. Never invent tasks, deadlines, emails or names.

No email steps: the flow sends no emails.

Safety net: if a row still ends up with no tasks, the Apps Script opens the Gemini notes doc itself, reads "Suggested next steps" for that person, writes the tasks into the row and DMs them. People with no tasks at all get no Slack message.

## 2. Weekly Roll Up
Starter: On a schedule, Weekly, Friday 7:00 PM, India time.
1. Get sheet contents → tracker, Daily Updates.
2. Ask Gemini with skills → prompt includes Step 1 Start time and the Step 2 "Full list – Matching values" for Date, Team Member, Progress Update, Tasks Assigned & Deadlines, Status. Asks for:
   `📅 WEEKLY ROLL UP — generated <date, time>`, `Week covered: <7-day window>`, one block per person (✅ Done this week, 🎯 Open tasks & deadlines, 📊 Latest status), ⚠️ OVERDUE, 🧭 TEAM SUMMARY. Facts only.
3. Add to a doc → tab **Weekly Rollup**, After existing content, content = Step 2 response.

## 3. Monthly Roll Up
Copy of Weekly: repeats Monthly on the 1st at 7:00 PM. Window = previous calendar month if run on the 1st, otherwise 1st of the current month to the run date. Writes to tab **Monthly Rollup**.

# Tracker sheet: "RemoteStar Team Delivery Tracker"

Spreadsheet settings: Locale United States, Time zone (GMT+05:30) India.

## Tab "Daily Updates" (written by the Studio flow, one row per person per meeting)
Row 1 headers (A–H). Freeze row 1 and columns A–C.

| A | B | C | D | E | F | G | H |
|---|---|---|---|---|---|---|---|
| Date | Meeting | Team Member | Email | Progress Update | Tasks Assigned & Deadlines | Status | Meeting Notes Link |

New meetings only ever ADD rows at the bottom; nothing is overwritten.

## Manager tabs (built by the Apps Script, not formulas)
`Team Tracker`, `Weekly Roll Up` and `Monthly Roll Up` are rebuilt from **all** rows of `Daily Updates` every 5 minutes (and from the menu **Tracker → Refresh now**). Nothing is ever dropped: when a new week or month starts, older columns stay.

The old week-only formulas (`B1 = TODAY()-WEEKDAY(...)`, Mon–Fri columns, "last 7 days") were the reason older data vanished every week. They are replaced by the script.

All three tabs share one layout: A1 title, B1 range, A2/B2 Last refreshed, row 4 headers, rows 5+ one row per person.

| Tab | Fixed columns | Then one column per… (newest first) | Each cell |
|---|---|---|---|
| Team Tracker | Team Member · Tasks & Deadlines (last 7 days) · Latest Status · Last Update | meeting **date** | every meeting that day: meeting name (bold), status, progress, numbered tasks |
| Weekly Roll Up | Team Member · Latest Status | **week** (Mon–Sun) | PROGRESS by date, numbered TASKS & DEADLINES, STATUS at end (bold section headings, no emojis) |
| Monthly Roll Up | Team Member · Latest Status | **month** | same as weekly, for the whole month |

- People order: whatever names are already in column A of Team Tracker (type your team there in the order you want), then anyone new from meetings.
- Names are colour-coded on all four tabs by `colorNames()` (conditional formatting).
- Don't delete rows from `Daily Updates`; it is the permanent log the tabs are built from.

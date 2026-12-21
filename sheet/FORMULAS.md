# Tracker sheet: "RemoteStar Team Delivery Tracker"

Spreadsheet settings: Locale United States, Time zone (GMT+05:30) India.

## Tab "Daily Updates" (written by the Studio flow, one row per person per meeting)
Row 1 headers (A–H). Freeze row 1 and columns A–C.

| A | B | C | D | E | F | G | H |
|---|---|---|---|---|---|---|---|
| Date | Meeting | Team Member | Email | Progress Update | Tasks Assigned & Deadlines | Status | Meeting Notes Link |

New meetings only ever ADD rows at the bottom; nothing is overwritten.

## Tab "Team Tracker" (manager view, all formulas)
- A1: `TEAM DELIVERY TRACKER — week starting (Mon)`
- B1: `=TODAY()-WEEKDAY(TODAY(),3)` (format `ddd, dd mmm yyyy`)
- A2: `Last refreshed`, B2: `=NOW()`
- Row 4 headers: Team Member | Tasks & Deadlines (last 7 days) | Mon … Fri (`="Mon "&TEXT($B$1+0,"dd mmm")` etc.) | Latest Status | Last Update
- A5:A8: fixed names (Lakshita, Shivansh, Tanmay, Yash)
- A9 (adds anyone else who appears in a meeting):
```
=IFERROR(UNIQUE(FILTER(ARRAYFORMULA(PROPER(TRIM('Daily Updates'!C2:C))),'Daily Updates'!C2:C<>"",ISNA(MATCH(ARRAYFORMULA(PROPER(TRIM('Daily Updates'!C2:C))),A5:A8,0)))),"")
```
- B5 (tasks from all meetings in the last 7 days):
```
=ARRAYFORMULA(BYROW($A$5:$A$20,LAMBDA(person,IF(person="","",IFERROR(TEXTJOIN(CHAR(10),TRUE,FILTER("• "&TEXT(IFERROR(DATEVALUE(TO_TEXT('Daily Updates'!$A$2:$A)),0),"dd mmm")&" · "&'Daily Updates'!$B$2:$B&": "&'Daily Updates'!$F$2:$F,ISNUMBER(SEARCH(person,'Daily Updates'!$C$2:$C)),IFERROR(DATEVALUE(TO_TEXT('Daily Updates'!$A$2:$A)),0)>=TODAY()-6,'Daily Updates'!$F$2:$F<>"No tasks assigned")),"No tasks in the last 7 days")))))
```
- C5…G5 (Mon…Fri; use `$B$1+0` … `$B$1+4`), lists every meeting that day:
```
=ARRAYFORMULA(BYROW($A$5:$A$20,LAMBDA(person,IF(person="","",IFERROR(TEXTJOIN(CHAR(10),TRUE,FILTER("["&'Daily Updates'!$B$2:$B&"] "&'Daily Updates'!$E$2:$E,ISNUMBER(SEARCH(person,'Daily Updates'!$C$2:$C)),IFERROR(DATEVALUE(TO_TEXT('Daily Updates'!$A$2:$A)),0)=$B$1+0)),"—")))))
```
- H5 Latest Status:
```
=ARRAYFORMULA(BYROW($A$5:$A$20,LAMBDA(person,IF(person="","",IFERROR(INDEX(SORT(FILTER({ROW('Daily Updates'!$C$2:$C),'Daily Updates'!$G$2:$G},ISNUMBER(SEARCH(person,'Daily Updates'!$C$2:$C))),1,FALSE),1,2),"No update yet")))))
```
- I5 Last Update:
```
=ARRAYFORMULA(BYROW($A$5:$A$20,LAMBDA(person,IF(person="","",IFERROR(TEXT(INDEX(SORT(FILTER({ROW('Daily Updates'!$C$2:$C),'Daily Updates'!$A$2:$A},ISNUMBER(SEARCH(person,'Daily Updates'!$C$2:$C))),1,FALSE),1,2),"dd mmm yyyy"),"—")))))
```

Gotcha: a LAMBDA parameter named `p` causes "Formula parse error" in Sheets; use `person`.

Name colours are applied by `colorNames()` in the Apps Script (conditional formatting).

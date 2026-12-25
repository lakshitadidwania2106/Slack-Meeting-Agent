/**
 * RemoteStar Team Delivery Tracker -> history tabs + Slack
 *
 * After every meeting the Studio flow ADDS new rows at the bottom of "Daily Updates" (one per person).
 * Every 5 minutes this script:
 *   1. DMs each person on Slack with their tasks + deadlines + tracker link (each row once).
 *      If the AI left the tasks empty / "No tasks assigned", it reads the Gemini notes doc itself
 *      ("Suggested next steps") and uses the tasks it finds there (and writes them back to the sheet).
 *      If there really are no tasks, nobody gets a "no tasks" message.
 *   2. Rebuilds 3 manager tabs from ALL rows of "Daily Updates" (nothing is ever dropped):
 *        Team Tracker    – one column per meeting date (newest first), every date kept forever
 *        Weekly Roll Up  – one column per week (Mon–Sun)
 *        Monthly Roll Up – one column per month
 *   3. Colour-codes every person's name on all tabs.
 *
 * Menus:  Tracker > Refresh now / Turn on auto-refresh
 *         Slack   > 1. Connect Slack   2. Send ME a test message
 * The Slack bot token is stored in Script Properties (never in this file).
 *
 * "Daily Updates" is the permanent log. Don't delete rows from it: the other tabs are built from it.
 */

const TAB = 'Daily Updates';
const TRACKER_TAB = 'Team Tracker';
const WEEKLY_TAB = 'Weekly Roll Up';
const MONTHLY_TAB = 'Monthly Roll Up';
const COL = { date: 1, meeting: 2, name: 3, email: 4, progress: 5, tasks: 6, status: 7, notes: 8 };
const SEND_WHEN_NO_TASKS = false;  // true = still DM people who got no tasks
const LAYOUT_VERSION = 'v4';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EMPTY_RE = /^\s*(no tasks?( assigned)?( yet)?|no tasks or deadlines|not specified|none|n\/a|nil|-+|—)?\s*\.?\s*$/i;
const PROPS = PropertiesService.getScriptProperties();

/* ───────────────────────────── menus ───────────────────────────── */

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('Tracker')
    .addItem('Refresh Team Tracker + Weekly + Monthly now', 'refreshTracker')
    .addItem('Turn on auto-refresh (every 5 min)', 'setupTracker')
    .addToUi();
  ui.createMenu('Slack')
    .addItem('1. Connect Slack (paste bot token)', 'connectSlack')
    .addItem('2. Send ME a test message', 'sendTestToMe')
    .addItem('Send new rows now (instead of waiting 5 min)', 'sendPending')
    .addItem('Show Slack status', 'showStatus')
    .addToUi();
}

/** First-time setup (also asks for Google permissions): builds the tabs and turns on the 5-minute trigger. */
function setupTracker() {
  ensureTrigger_();
  refreshTracker();
  orderTabs_();
  try { SpreadsheetApp.getUi().alert('Tracker is set up.\n\nTeam Tracker, Weekly Roll Up and Monthly Roll Up now refresh by themselves every 5 minutes, and every date is kept.'); } catch (e) {}
}

function ensureTrigger_() {
  const has = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sendPending');
  if (!has) ScriptApp.newTrigger('sendPending').timeBased().everyMinutes(5).create();
}

/* ───────────────────────────── Slack ───────────────────────────── */

function connectSlack() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Connect Slack', 'Paste the Slack Bot User OAuth Token (starts with xoxb-):', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const token = res.getResponseText().trim();
  const check = slack_('auth.test', {}, token);
  if (!check.ok) { ui.alert('Slack rejected the token: ' + check.error); return; }
  PROPS.setProperty('SLACK_BOT_TOKEN', token);
  // Rows that already exist are never messaged; only meetings from now on.
  PROPS.setProperty('LAST_ROW', String(sheet_().getLastRow()));
  ensureTrigger_();
  ui.alert('Slack connected to "' + check.team + '".\n\nFrom now on, after every meeting each person gets a Slack DM with their tasks (checked every 5 minutes).\n\nNext: Slack > 2. Send ME a test message.');
}

function sendTestToMe() {
  const ui = SpreadsheetApp.getUi();
  const token = PROPS.getProperty('SLACK_BOT_TOKEN');
  if (!token) { ui.alert('Connect Slack first (Slack > 1. Connect Slack).'); return; }
  const me = Session.getActiveUser().getEmail();
  const sh = sheet_();
  const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues() : [];
  let row = null;
  for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][COL.email - 1]).trim().toLowerCase() === me.toLowerCase()) { row = rows[i]; break; }
  if (!row) row = [new Date(), 'Test message', me.split('@')[0], me, '', 'This is a test. Your real tasks will appear here after a meeting.', '', ''];
  const result = dm_(row, token, '[TEST] ');
  ui.alert(result === 'sent' ? 'Test message sent to your Slack (' + me + '). Check your Slack DMs from the app.' : 'Not sent: ' + result);
}

/** Runs every 5 minutes (trigger). Name kept as "sendPending" so the existing trigger keeps working. */
function sendPending() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const token = PROPS.getProperty('SLACK_BOT_TOKEN');
    if (token) { try { sendNewRows_(token); } catch (e) { console.log('slack: ' + e); } }
    try { refreshTrackerIfChanged_(); } catch (e) { console.log('refresh: ' + e); }
    try { colorNames(); } catch (e) { console.log('colorNames: ' + e); }
  } finally {
    lock.releaseLock();
  }
}

function sendNewRows_(token) {
  const sh = sheet_();
  const last = sh.getLastRow();
  let done = Number(PROPS.getProperty('LAST_ROW') || last);
  if (done > last) done = last;            // rows were deleted
  if (last <= done) return;
  const rows = sh.getRange(done + 1, 1, last - done, 8).getValues();
  const seen = {};
  if (done > 1) sh.getRange(2, 1, done - 1, 3).getValues().forEach(r => seen[rowKey_(r)] = 1);
  const notesCache = {};
  const log = [];
  rows.forEach((r, i) => {
    const name = String(r[COL.name - 1] || '').trim();
    if (!name) return;
    const key = rowKey_(r);
    if (seen[key]) { log.push(name + ': duplicate of an earlier row, not messaged'); return; }
    let tasks = cleanTasks_(r[COL.tasks - 1]);
    let fromNotes = false;
    if (!tasks.length && r[COL.notes - 1]) {
      tasks = tasksFromNotes_(r[COL.notes - 1], name, r[COL.date - 1], notesCache);
      if (tasks.length) {
        fromNotes = true;
        r[COL.tasks - 1] = tasks.join('; ');
        sh.getRange(done + 1 + i, COL.tasks).setValue(r[COL.tasks - 1]);  // fix the sheet too
      }
    }
    if (!tasks.length && !SEND_WHEN_NO_TASKS) { log.push(name + ': no tasks in notes, not messaged'); return; }
    seen[key] = 1;
    log.push(name + ': ' + dm_(r, token, '') + (fromNotes ? ' (tasks read from Gemini notes)' : ''));
  });
  PROPS.setProperty('LAST_ROW', String(last));
  const old = PROPS.getProperty('LOG') || '';
  PROPS.setProperty('LOG', (new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' | ' + log.join(', ') + '\n' + old).slice(0, 4000));
}

function showStatus() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('Slack connected: ' + (PROPS.getProperty('SLACK_BOT_TOKEN') ? 'YES' : 'NO') +
    '\nLast row handled: ' + (PROPS.getProperty('LAST_ROW') || '-') +
    '\n\nRecent sends:\n' + (PROPS.getProperty('LOG') || 'none yet'));
}

function dm_(r, token, prefix) {
  const email = String(r[COL.email - 1]).trim();
  if (!/@/.test(email)) return 'no email';
  const user = slack_('users.lookupByEmail', { email: email }, token);
  if (!user.ok) return user.error;
  const ss = SpreadsheetApp.getActive();
  const d = toDate_(r[COL.date - 1]);
  const date = d ? fmtDate_(d) : String(r[COL.date - 1]);
  const list = cleanTasks_(r[COL.tasks - 1]);
  const tasks = (list.length ? list : ['No tasks assigned']).map(t => '• ' + t).join('\n');
  const text = prefix + 'Hi ' + r[COL.name - 1] + ' :wave:  Your tasks from *' + r[COL.meeting - 1] + '* (' + date + '):\n\n' +
    '*Tasks & deadlines*\n' + tasks + '\n\n' +
    'Team tracker: <' + ss.getUrl() + '|' + ss.getName() + '>' +
    (r[COL.notes - 1] ? '  |  <' + r[COL.notes - 1] + '|Meeting notes>' : '');
  const post = slack_('chat.postMessage', { channel: user.user.id, text: text }, token);
  return post.ok ? 'sent' : post.error;
}

/** Same date + same meeting + same person = same update (two flows may log one meeting). */
function rowKey_(r) {
  const d = toDate_(r[COL.date - 1]);
  return [d ? dayKey_(d) : String(r[COL.date - 1]), String(r[COL.meeting - 1] || '').trim().toLowerCase(), firstName_(r[COL.name - 1]).toLowerCase()].join('|');
}

function sheet_() { return SpreadsheetApp.getActive().getSheetByName(TAB); }

function slack_(method, params, token) {
  const get = method === 'users.lookupByEmail' || method === 'auth.test';
  const opts = { method: get ? 'get' : 'post', headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
  let url = 'https://slack.com/api/' + method;
  if (get) url += '?' + Object.keys(params).map(k => k + '=' + encodeURIComponent(params[k])).join('&');
  else { opts.contentType = 'application/json; charset=utf-8'; opts.payload = JSON.stringify(params); }
  return JSON.parse(UrlFetchApp.fetch(url, opts).getContentText());
}

/* ─────────────── reading tasks straight from the Gemini notes doc ─────────────── */

function tasksFromNotes_(url, name, meetingDate, cache) {
  const id = (String(url).match(/[-\w]{25,}/) || [])[0];
  if (!id) return [];
  if (!(id in cache)) {
    try { cache[id] = notesText_(id); } catch (e) { console.log('notes ' + id + ': ' + e); cache[id] = ''; }
  }
  return nextStepsFor_(cache[id], firstName_(name), toDate_(meetingDate));
}

function notesText_(id) {
  const doc = DocumentApp.openById(id);
  if (typeof doc.getTabs !== 'function') return doc.getBody().getText();
  const all = [], notes = [];
  const walk = tabs => tabs.forEach(t => {
    let txt = '';
    try { txt = t.asDocumentTab().getBody().getText(); } catch (e) {}
    all.push(txt);
    if (/notes/i.test(t.getTitle())) notes.push(txt);
    walk(t.getChildTabs());
  });
  walk(doc.getTabs());
  return (notes.length ? notes : all).join('\n');
}

/**
 * Pure: pulls the items owned by `first` out of the "Suggested next steps" / "Action items" section.
 * Handles "[Tanmay Sharma] Payment tests: Tanmay will write the payment test cases by Friday."
 * and "Tanmay will write the payment test cases by Friday." Relative deadlines become real dates.
 */
function nextStepsFor_(text, first, meetingDate) {
  if (!text || !first) return [];
  const lines = String(text).split(/\r?\n/).map(s => s.trim());
  const startRe = /^(suggested next steps|next steps|action items|action points|🎯\s*next steps)\b/i;
  const endRe = /^(summary|details|transcript|attendees|decisions|notes|key discussion|open questions|you should review|please provide feedback|get tips|this editable transcript|meeting records|📌|🗣️|✅|💡|❓|👥)/i;
  const nameRe = new RegExp('(^|[^\\p{L}])' + escapeRe_(first) + '($|[^\\p{L}])', 'iu');
  const out = [];
  let inSection = false, n = 0;
  for (const raw of lines) {
    if (startRe.test(raw)) { inSection = true; n = 0; continue; }
    if (!inSection || !raw) continue;
    if (endRe.test(raw) || ++n > 80) { inSection = false; continue; }
    const line = raw.replace(/^[-•*◦▪☐□✓✔·\d.)\s]+(?=\S)/, '');
    let owner, task;
    const br = line.match(/^\[([^\]]+)\]\s*(.*)$/);
    if (br) { owner = br[1]; task = br[2] || br[1]; }
    else {
      const m = line.match(/^(.{1,80}?)\s+(will|to|should|must|needs to|is going to)\s+/i) || line.match(/^([^:]{1,60}):\s*/);
      if (!m) continue;
      owner = m[1]; task = line;
    }
    if (!nameRe.test(owner)) continue;
    task = task.replace(/\s+/g, ' ').trim().replace(/\.$/, '');
    if (task && out.indexOf(task) < 0) out.push(addDue_(task, meetingDate));
  }
  return out;
}

/** Pure: appends "(due 18 Dec 2026)" for today / tomorrow / weekday / end of week, if no date is written. */
function addDue_(task, meetingDate) {
  if (!meetingDate || /\(due /i.test(task)) return task;
  if (/\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}/i.test(task)) return task;
  const base = new Date(meetingDate.getFullYear(), meetingDate.getMonth(), meetingDate.getDate());
  const plus = k => new Date(base.getFullYear(), base.getMonth(), base.getDate() + k);
  let due = null;
  if (/\btoday\b|\bEOD\b|end of (the )?day/i.test(task)) due = base;
  else if (/\btomorrow\b/i.test(task)) due = plus(1);
  else if (/end of (the |this )?week|\bthis week\b/i.test(task)) due = plus((5 - base.getDay() + 7) % 7);
  else if (/\bnext week\b/i.test(task)) due = plus(((1 - base.getDay() + 7) % 7) || 7);
  else {
    const w = task.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
    if (w) {
      const target = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(w[1].toLowerCase());
      due = plus(((target - base.getDay() + 7) % 7) || 7);
    }
  }
  return due ? task + ' (due ' + fmtDate_(due) + ')' : task;
}

/* ─────────────── Team Tracker / Weekly / Monthly (built from ALL rows) ─────────────── */

/** Menu: rebuild all three tabs now. */
function refreshTracker() {
  const ss = SpreadsheetApp.getActive();
  const du = ss.getSheetByName(TAB);
  const rows = du.getLastRow() > 1 ? du.getRange(2, 1, du.getLastRow() - 1, 8).getValues() : [];
  const tt = ss.getSheetByName(TRACKER_TAB) || ss.insertSheet(TRACKER_TAB);
  const existing = tt.getLastRow() >= 5 ? tt.getRange(5, 1, tt.getLastRow() - 4, 1).getValues().map(r => r[0]) : [];
  const today = new Date();
  const views = buildViews_(rows, existing, today);
  const stamp = Utilities.formatDate(today, ss.getSpreadsheetTimeZone(), 'dd MMM yyyy, h:mm a');

  writeGrid_(tt, views.tracker, stamp, 4, [130, 320, 110, 110], 300, null);
  const wk = ss.getSheetByName(WEEKLY_TAB) || newTabLike_(ss, WEEKLY_TAB, tt);
  writeGrid_(wk, views.weekly, stamp, 2, [130, 110], 380, tt);
  const mo = ss.getSheetByName(MONTHLY_TAB) || newTabLike_(ss, MONTHLY_TAB, tt);
  writeGrid_(mo, views.monthly, stamp, 2, [130, 110], 440, tt);
  PROPS.setProperty('TRACKER_SIG', signature_(rows, views.roster, today));
  PROPS.deleteProperty('COLOR_KEY');
  colorNames();
}

function refreshTrackerIfChanged_() {
  const ss = SpreadsheetApp.getActive();
  const du = ss.getSheetByName(TAB);
  const rows = du.getLastRow() > 1 ? du.getRange(2, 1, du.getLastRow() - 1, 8).getValues() : [];
  const tt = ss.getSheetByName(TRACKER_TAB);
  const existing = tt && tt.getLastRow() >= 5 ? tt.getRange(5, 1, tt.getLastRow() - 4, 1).getValues().map(r => r[0]) : [];
  const roster = buildViews_(rows, existing, new Date()).roster;
  if (!tt || !ss.getSheetByName(WEEKLY_TAB) || !ss.getSheetByName(MONTHLY_TAB) ||
      PROPS.getProperty('TRACKER_SIG') !== signature_(rows, roster, new Date())) refreshTracker();
}

function signature_(rows, roster, today) {
  const raw = JSON.stringify([LAYOUT_VERSION, dayKey_(today), roster, rows.map(r => r.map(v => v instanceof Date ? v.getTime() : v))]);
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, raw));
}

/** Tab order: Team Tracker, Weekly Roll Up, Monthly Roll Up, then everything else. */
function orderTabs_() {
  const ss = SpreadsheetApp.getActive();
  [TRACKER_TAB, WEEKLY_TAB, MONTHLY_TAB].forEach((n, i) => {
    const sh = ss.getSheetByName(n);
    if (sh && ss.getSheets().indexOf(sh) !== i) { ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1); }
  });
  const tt = ss.getSheetByName(TRACKER_TAB);
  if (tt) ss.setActiveSheet(tt);
}

function newTabLike_(ss, name, tt) {
  const sh = ss.insertSheet(name, ss.getSheets().length);
  tt.getRange(1, 1, 5, 4).copyTo(sh.getRange(1, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  return sh;
}

/**
 * Writes a view: A1 title, B1 subtitle, A2/B2 "Last refreshed", row 4 headers, rows 5+ one per person.
 * Only values (plus wrap/width/freeze on the date columns) are touched, so the existing colours stay.
 */
function writeGrid_(sh, view, stamp, fixedCols, fixedWidths, periodWidth, styleFrom) {
  const header = view.header, body = view.body;
  const nCols = Math.max(header.length, fixedCols), nRows = Math.max(body.length, 1);
  if (sh.getMaxColumns() < nCols) sh.insertColumnsAfter(sh.getMaxColumns(), nCols - sh.getMaxColumns());
  if (sh.getMaxRows() < 4 + nRows) sh.insertRowsAfter(sh.getMaxRows(), 4 + nRows - sh.getMaxRows());
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearContent();
  // plain text, so Sheets doesn't turn "December 2026" / "Fri, 11 Dec 2026" into date numbers
  sh.getRange(1, 1, 2, 2).setNumberFormat('@').setValues([[view.title, view.subtitle], ['Last refreshed', stamp]]);
  sh.getRange(4, 1, 1, header.length).setNumberFormat('@').setValues([header]);
  if (body.length) {
    const rng = sh.getRange(5, 1, body.length, header.length);
    rng.setNumberFormat('@');
    rng.setRichTextValues(body.map(r => r.map(richCell_)));
  }
  // header style: same look as the existing header cell A4 (or the Team Tracker's)
  const src = (styleFrom || sh).getRange('A4');
  src.copyFormatToRange(sh, 1, header.length, 4, 4);
  sh.getRange(4, 1, 1, header.length).setNumberFormat('@');
  if (styleFrom) {
    styleFrom.getRange('A1:B2').copyFormatToRange(sh, 1, 2, 1, 2);
    fixedWidths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
  }
  sh.getRange(5, 2, nRows, Math.max(header.length - 1, 1)).setWrap(true).setVerticalAlignment('top');
  if (header.length > fixedCols) sh.setColumnWidths(fixedCols + 1, header.length - fixedCols, periodWidth);
  sh.setFrozenRows(4);
  sh.setFrozenColumns(fixedCols);
}

/**
 * Pure: turns all Daily Updates rows into the three manager views.
 * Returns { roster, tracker, weekly, monthly } where each view is { title, subtitle, header[], body[][] }.
 */
function buildViews_(rows, existingNames, today) {
  const recs = [];
  rows.forEach((r, i) => {
    const name = String(r[COL.name - 1] || '').trim();
    const d = toDate_(r[COL.date - 1]);
    if (!name || !d) return;
    recs.push({
      i, d, day: dayKey_(d), name, key: firstName_(name).toLowerCase(),
      meeting: String(r[COL.meeting - 1] || 'Meeting').trim(),
      progress: clean_(r[COL.progress - 1]),
      tasks: cleanTasks_(r[COL.tasks - 1]),
      status: clean_(r[COL.status - 1]),
    });
  });

  // drop duplicates (same day + meeting + person), keeping the row with the most detail
  const best = {};
  recs.forEach(r => {
    const k = r.day + '|' + r.meeting.toLowerCase() + '|' + r.key;
    const score = x => x.tasks.length * 10 + (x.progress ? 2 : 0) + (x.status ? 1 : 0);
    if (!best[k] || score(r) >= score(best[k])) best[k] = r;
  });
  const kept = new Set(Object.keys(best).map(k => best[k]));
  for (let j = recs.length - 1; j >= 0; j--) if (!kept.has(recs[j])) recs.splice(j, 1);

  // roster: names already in column A (manager's order), then anyone new, in order of first appearance
  const roster = [], seen = {};
  const addName = (n, display) => {
    const k = firstName_(n).toLowerCase();
    if (!k || seen[k]) return;
    seen[k] = 1; roster.push({ key: k, label: display || proper_(String(n).trim()) });
  };
  (existingNames || []).forEach(n => { if (String(n || '').trim()) addName(n, String(n).trim()); });
  recs.forEach(r => addName(r.name));

  const byPerson = {};
  roster.forEach(p => byPerson[p.key] = []);
  recs.forEach(r => byPerson[r.key].push(r));
  const sortRecs = a => a.slice().sort((x, y) => x.d - y.d || x.i - y.i);

  const latest = list => {
    const s = sortRecs(list);
    return s.length ? s[s.length - 1] : null;
  };
  const latestStatus = list => {
    const s = sortRecs(list).filter(r => r.status);
    return s.length ? s[s.length - 1].status : (list.length ? 'Not specified' : 'No update yet');
  };

  // ---- Team Tracker: one column per meeting date, newest first, every date kept ----
  const days = uniq_(recs.map(r => r.day)).sort().reverse();
  const todayKey = dayKey_(today), weekAgo = dayKey_(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6));
  const trackerBody = roster.map(p => {
    const list = byPerson[p.key];
    const recent = sortRecs(list).filter(r => r.day >= weekAgo && r.day <= todayKey && r.tasks.length)
      .map(r => r.tasks.map(t => '• ' + fmtTask_(t) + '  ' + note_('(' + shortDate_(r.d) + ', ' + r.meeting + ')')).join('\n'));
    const last = latest(list);
    const row = [p.label, recent.length ? recent.join('\n') : (list.length ? 'No tasks in the last 7 days' : 'No tasks assigned yet'),
      latestStatus(list), last ? fmtDate_(last.d) : '—'];
    days.forEach(day => row.push(dayCell_(sortRecs(list.filter(r => r.day === day)))));
    return row;
  });
  const first = days.length ? days[days.length - 1] : '', lastDay = days.length ? days[0] : '';
  const tracker = {
    title: 'TEAM DELIVERY TRACKER — every meeting date (newest first)',
    subtitle: days.length ? fmtDate_(keyToDate_(first)) + ' → ' + fmtDate_(keyToDate_(lastDay)) + '  ·  ' + days.length + ' meeting days' : 'No meetings yet',
    header: ['Team Member', 'Tasks & Deadlines (last 7 days)', 'Latest Status', 'Last Update'].concat(days.map(k => longDate_(keyToDate_(k)))),
    body: trackerBody,
  };

  // ---- Weekly (Mon–Sun) and Monthly ----
  const period = (keyFn, labelFn, title) => {
    const keys = uniq_(recs.map(r => keyFn(r.d))).sort().reverse();
    return {
      title: title,
      subtitle: keys.length ? keys.length + ' ' + (title.indexOf('WEEK') >= 0 ? 'week' : 'month') + (keys.length === 1 ? '' : 's') + ' on record' : 'No meetings yet',
      header: ['Team Member', 'Latest Status'].concat(keys.map(labelFn)),
      body: roster.map(p => {
        const list = byPerson[p.key];
        return [p.label, latestStatus(list)].concat(keys.map(k => periodCell_(sortRecs(list.filter(r => keyFn(r.d) === k)))));
      }),
    };
  };
  const weekly = period(d => dayKey_(monday_(d)), k => {
    const m = keyToDate_(k), s = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 6);
    return 'Week: Mon ' + shortDate_(m) + ' – Sun ' + fmtDate_(s);
  }, 'WEEKLY ROLL UP — one column per week (newest first)');
  const monthly = period(d => d.getFullYear() + '-' + pad_(d.getMonth() + 1), k => MONTHS_LONG[Number(k.slice(5, 7)) - 1] + ' ' + k.slice(0, 4),
    'MONTHLY ROLL UP — one column per month (newest first)');

  return { roster: roster.map(p => p.label), tracker, weekly, monthly };
}

// Formatting markers used inside cell text; writeGrid_ turns them into bold / grey italic and removes them.
const B0 = '\u0001', B1 = '\u0002', I0 = '\u0003', I1 = '\u0004';
const bold_ = t => B0 + t + B1;
const note_ = t => I0 + t + I1;

/** "Do X (due 18 Dec 2026)" -> "Do X — due 18 Dec 2026";  "(no deadline given)" -> "— no deadline". */
function fmtTask_(t) {
  return String(t).replace(/\s*\((due [^)]+)\)\s*$/i, ' — $1').replace(/\s*\(no deadline( given)?\)\s*$/i, ' — no deadline');
}

/** One person, one day: every meeting that day with progress, tasks and status. */
function dayCell_(list) {
  if (!list.length) return '—';
  return list.map(r => {
    const out = [bold_(r.meeting) + (r.status ? '   ' + note_('Status: ' + r.status) : '')];
    if (r.progress) out.push(bold_('Progress: ') + r.progress);
    if (r.tasks.length) {
      out.push(bold_('Tasks:'));
      r.tasks.forEach((t, i) => out.push((i + 1) + '. ' + fmtTask_(t)));
    }
    return out.join('\n');
  }).join('\n\n');
}

/** One person, one week or month. */
function periodCell_(list) {
  if (!list.length) return '—';
  const days = uniq_(list.map(r => r.day));
  const meetings = uniq_(list.map(r => r.meeting));
  const many = meetings.length > 1;
  const out = [note_(days.length + (days.length === 1 ? ' meeting day' : ' meeting days') + ', ' +
    meetings.length + (meetings.length === 1 ? ' meeting' : ' meetings') + (many ? '' : ' (' + meetings[0] + ')'))];

  out.push('', bold_('PROGRESS'));
  const prog = list.filter(r => r.progress);
  if (prog.length) prog.forEach(r => out.push(shortDate_(r.d) + (many ? ', ' + r.meeting : '') + '  –  ' + r.progress));
  else out.push('No progress recorded');

  out.push('', bold_('TASKS & DEADLINES'));
  const tasks = [], seen = {};
  list.forEach(r => r.tasks.forEach(t => {
    const k = t.toLowerCase();
    if (!seen[k]) { seen[k] = 1; tasks.push(fmtTask_(t) + '  ' + note_('(given ' + shortDate_(r.d) + ')')); }
  }));
  if (tasks.length) tasks.forEach((t, i) => out.push((i + 1) + '. ' + t)); else out.push('No tasks assigned');

  const st = list.filter(r => r.status);
  if (st.length) out.push('', bold_('STATUS: ') + st[st.length - 1].status + '  ' + note_('(as of ' + shortDate_(st[st.length - 1].d) + ')'));
  return out.join('\n');
}

/** Cell text with markers -> RichTextValue (bold sections, grey italic notes). */
function richCell_(v) {
  const raw = String(v == null ? '' : v);
  let text = '', open = null; const spans = [];
  for (const ch of raw) {
    if (ch === B0 || ch === I0) { open = { kind: ch, start: text.length }; continue; }
    if (ch === B1 || ch === I1) { if (open) spans.push({ kind: open.kind, start: open.start, end: text.length }); open = null; continue; }
    text += ch;
  }
  const b = SpreadsheetApp.newRichTextValue().setText(text);
  const boldStyle = SpreadsheetApp.newTextStyle().setBold(true).build();
  const noteStyle = SpreadsheetApp.newTextStyle().setItalic(true).setForegroundColor('#666666').build();
  spans.forEach(s => { if (s.end > s.start) b.setTextStyle(s.start, s.end, s.kind === B0 ? boldStyle : noteStyle); });
  return b.build();
}

/* ───────────────────────────── helpers (pure) ───────────────────────────── */

function cleanTasks_(v) {
  return String(v == null ? '' : v).split(/;\s*|\n+/).map(t => t.replace(/^[•\-*]\s*/, '').trim()).filter(t => t && !EMPTY_RE.test(t));
}
function clean_(v) { const s = String(v == null ? '' : v).trim(); return EMPTY_RE.test(s) ? '' : s; }
function firstName_(n) { return String(n || '').trim().replace(/^\[|\]$/g, '').split(/\s+/)[0] || ''; }
function proper_(s) { return s.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()); }
function escapeRe_(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function uniq_(a) { return a.filter((x, i) => a.indexOf(x) === i); }
function pad_(n) { return (n < 10 ? '0' : '') + n; }
function dayKey_(d) { return d.getFullYear() + '-' + pad_(d.getMonth() + 1) + '-' + pad_(d.getDate()); }
function keyToDate_(k) { return new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10))); }
function monday_(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); }
function fmtDate_(d) { return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
function shortDate_(d) { return pad_(d.getDate()) + ' ' + MONTHS[d.getMonth()]; }
function longDate_(d) { return DAYS[d.getDay()] + ', ' + pad_(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }

/** Date cell, "2026-12-11", "11 Dec 2026", "Dec 11, 2026" or "11/12/2026" (day first) -> Date at midnight. */
function toDate_(v) {
  if (v instanceof Date && !isNaN(v)) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/);
  if (m && MONTHS.indexOf(proper_(m[2])) >= 0) return new Date(+m[3], MONTHS.indexOf(proper_(m[2])), +m[1]);
  m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m && MONTHS.indexOf(proper_(m[1])) >= 0) return new Date(+m[3], MONTHS.indexOf(proper_(m[1])), +m[2]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  return null;
}

/* ───────────────────────────── diagnostics ───────────────────────────── */

/** Run from the editor and read the Execution log. */
function debugSlack() {
  const token = PROPS.getProperty('SLACK_BOT_TOKEN');
  console.log('token saved: ' + !!token);
  if (!token) return;
  const a = slack_('auth.test', {}, token); console.log('auth.test: ' + JSON.stringify({ ok: a.ok, error: a.error, team: a.team, url: a.url }));
  const me = Session.getActiveUser().getEmail(); console.log('google email: ' + me);
  const u = slack_('users.lookupByEmail', { email: me }, token); console.log('lookupByEmail: ' + JSON.stringify({ ok: u.ok, error: u.error }));
  console.log('LAST_ROW: ' + PROPS.getProperty('LAST_ROW'));
  console.log('LOG:\n' + (PROPS.getProperty('LOG') || 'none'));
}

/** Run from the editor: shows which tasks the script would read from the newest row's Gemini notes. */
function debugNotes() {
  const sh = sheet_();
  const r = sh.getRange(sh.getLastRow(), 1, 1, 8).getValues()[0];
  console.log('row: ' + JSON.stringify(r));
  console.log('tasks from notes: ' + JSON.stringify(tasksFromNotes_(r[COL.notes - 1], r[COL.name - 1], r[COL.date - 1], {})));
}

/* ───────────────────────────── colours ───────────────────────────── */

/** Gives every person their own colour on Daily Updates, Team Tracker, Weekly Roll Up and Monthly Roll Up. New people get a colour automatically. */
function colorNames() {
  const ss = SpreadsheetApp.getActive();
  const du = ss.getSheetByName(TAB), tt = ss.getSheetByName(TRACKER_TAB);
  const seen = {}, names = [];
  const add = n => { n = String(n || '').trim().split(/\s+/)[0].toLowerCase(); if (n && !seen[n]) { seen[n] = 1; names.push(n); } };
  if (tt) tt.getRange('A5:A300').getValues().forEach(r => add(r[0]));
  if (du.getLastRow() > 1) du.getRange(2, COL.name, du.getLastRow() - 1, 1).getValues().forEach(r => add(r[0]));
  const others = [WEEKLY_TAB, MONTHLY_TAB].map(n => ss.getSheetByName(n)).filter(Boolean);
  const key = LAYOUT_VERSION + '|' + others.length + '|' + names.join(',');
  if (PROPS.getProperty('COLOR_KEY') === key) return;
  const palette = [['#F4CCCC','#990000'],['#D9EAD3','#274E13'],['#CFE2F3','#073763'],['#FFF2CC','#7F6000'],['#EAD1DC','#4C1130'],['#D9D2E9','#20124D'],['#FCE5CD','#783F04'],['#D0E0E3','#0C343D'],['#E6B8AF','#5B0F00'],['#B6D7A8','#274E13'],['#9FC5E8','#073763'],['#FFE599','#7F6000'],['#D5A6BD','#4C1130'],['#B4A7D6','#20124D'],['#F9CB9C','#783F04'],['#A2C4C9','#0C343D']];
  const build = (sh, a1, col) => names.map((n, i) => SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=REGEXMATCH(LOWER(TRIM($' + col + a1.match(/\d+/)[0] + ')),"^' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)")')
    .setBackground(palette[i % palette.length][0]).setFontColor(palette[i % palette.length][1]).setBold(true)
    .setRanges([sh.getRange(a1)]).build());
  du.setConditionalFormatRules(build(du, 'C2:C5000', 'C'));
  if (tt) tt.setConditionalFormatRules(build(tt, 'A5:A300', 'A'));
  others.forEach(sh => sh.setConditionalFormatRules(build(sh, 'A5:A300', 'A')));
  PROPS.setProperty('COLOR_KEY', key);
  console.log('Coloured ' + names.length + ' people: ' + names.join(', '));
}

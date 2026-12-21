/**
 * RemoteStar Team Delivery Tracker -> Slack
 * After every meeting the Studio flow ADDS new rows at the bottom of "Daily Updates" (one per person).
 * Every 5 minutes this script DMs each person on Slack: their tasks + deadlines + tracker link.
 * It remembers the last row it handled, so nobody gets the same message twice.
 *
 * Setup (sheet menu "Slack"):  1) Connect Slack   2) Send ME a test message
 * The bot token is stored in Script Properties (never in this file).
 */

const TAB = 'Daily Updates';
const COL = { date: 1, meeting: 2, name: 3, email: 4, progress: 5, tasks: 6, status: 7, notes: 8 };
const PROPS = PropertiesService.getScriptProperties();

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Slack')
    .addItem('1. Connect Slack (paste bot token)', 'connectSlack')
    .addItem('2. Send ME a test message', 'sendTestToMe')
    .addItem('Send new rows now (instead of waiting 5 min)', 'sendPending')
    .addItem('Show Slack status', 'showStatus')
    .addToUi();
}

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
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'sendPending') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendPending').timeBased().everyMinutes(5).create();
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

function sendPending() {
  try { colorNames(); } catch (e) { console.log('colorNames: ' + e); }
  const token = PROPS.getProperty('SLACK_BOT_TOKEN');
  if (!token) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const sh = sheet_();
    const last = sh.getLastRow();
    let done = Number(PROPS.getProperty('LAST_ROW') || last);
    if (last <= done) return;
    const rows = sh.getRange(done + 1, 1, last - done, 8).getValues();
    const log = [];
    rows.forEach(r => { if (r[COL.name - 1]) log.push(r[COL.name - 1] + ': ' + dm_(r, token, '')); });
    PROPS.setProperty('LAST_ROW', String(last));
    const old = PROPS.getProperty('LOG') || '';
    PROPS.setProperty('LOG', (new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' | ' + log.join(', ') + '\n' + old).slice(0, 4000));
  } finally {
    lock.releaseLock();
  }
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
  const d = r[COL.date - 1];
  const date = d instanceof Date ? Utilities.formatDate(d, ss.getSpreadsheetTimeZone(), 'dd MMM yyyy') : d;
  const tasks = String(r[COL.tasks - 1] || 'No tasks assigned').split(/;\s*/).map(t => '• ' + t.trim()).join('\n');
  const text = prefix + 'Hi ' + r[COL.name - 1] + ' :wave:  Your tasks from *' + r[COL.meeting - 1] + '* (' + date + '):\n\n' +
    '*Tasks & deadlines*\n' + tasks + '\n\n' +
    'Team tracker: <' + ss.getUrl() + '|RemoteStar Team Delivery Tracker>' +
    (r[COL.notes - 1] ? '  |  <' + r[COL.notes - 1] + '|Meeting notes>' : '');
  const post = slack_('chat.postMessage', { channel: user.user.id, text: text }, token);
  return post.ok ? 'sent' : post.error;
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

/** Diagnostics: run from the editor and read the Execution log. */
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

/** Gives every person their own colour in Daily Updates (Team Member column) and Team Tracker (names). New people get a colour automatically. */
function colorNames() {
  const ss = SpreadsheetApp.getActive();
  const du = ss.getSheetByName(TAB), tt = ss.getSheetByName('Team Tracker');
  const seen = {}, names = [];
  const add = n => { n = String(n || '').trim().split(/\s+/)[0].toLowerCase(); if (n && !seen[n]) { seen[n] = 1; names.push(n); } };
  tt.getRange('A5:A30').getValues().forEach(r => add(r[0]));
  if (du.getLastRow() > 1) du.getRange(2, COL.name, du.getLastRow() - 1, 1).getValues().forEach(r => add(r[0]));
  const key = names.join(',');
  if (PROPS.getProperty('COLOR_KEY') === key) return;
  const palette = [['#F4CCCC','#990000'],['#D9EAD3','#274E13'],['#CFE2F3','#073763'],['#FFF2CC','#7F6000'],['#EAD1DC','#4C1130'],['#D9D2E9','#20124D'],['#FCE5CD','#783F04'],['#D0E0E3','#0C343D'],['#E6B8AF','#5B0F00'],['#B6D7A8','#274E13'],['#9FC5E8','#073763'],['#FFE599','#7F6000'],['#D5A6BD','#4C1130'],['#B4A7D6','#20124D'],['#F9CB9C','#783F04'],['#A2C4C9','#0C343D']];
  const build = (sh, a1, col) => names.map((n, i) => SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=REGEXMATCH(LOWER(TRIM($' + col + a1.match(/\d+/)[0] + ')),"^' + n + '(\\s|$)")')
    .setBackground(palette[i % palette.length][0]).setFontColor(palette[i % palette.length][1]).setBold(true)
    .setRanges([sh.getRange(a1)]).build());
  du.setConditionalFormatRules(build(du, 'C2:C2000', 'C'));
  tt.setConditionalFormatRules(build(tt, 'A5:A30', 'A'));
  PROPS.setProperty('COLOR_KEY', key);
  console.log('Coloured ' + names.length + ' people: ' + names.join(', '));
}

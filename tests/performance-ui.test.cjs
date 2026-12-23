const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gas = path.join(__dirname, '..', 'gas');
const read = name => fs.readFileSync(path.join(gas, name), 'utf8');

test('tab data reads use a short-lived cache and deduplicate concurrent requests', () => {
  const ui = read('Index.html');
  assert.match(ui, /const READ_CACHE_TTL_MS=12000/);
  assert.match(ui, /state\.inflight\[cacheKey\]/);
  assert.match(ui, /state\.cache\[cacheKey\]/);
  assert.match(ui, /else state\.cache=\{\}/);
});

test('tab navigation records render durations for acceptance reporting', () => {
  const ui = read('Index.html');
  assert.match(ui, /performance\.now\(\)/);
  assert.match(ui, /state\.navMetrics\.push\(\{page:page,ms:elapsed/);
  assert.match(ui, /Connected · '\+elapsed\+' ms/);
});

test('responsive layouts cover desktop, laptop, tablet and compact mobile widths', () => {
  const ui = read('Index.html');
  for (const width of [1500, 1200, 900, 760, 420]) {
    assert.match(ui, new RegExp('@media\\(max-width:' + width + 'px\\)|@media\\(min-width:' + width + 'px'));
  }
  assert.match(ui, /prefers-reduced-motion:reduce/);
  assert.match(ui, /:focus-visible/);
});

test('employee settings navigation uses a safe multi-element selector', () => {
  const ui = read('Index.html');
  assert.match(ui, /if\(!state\.bootstrap\.user\.isAdmin\)\$\$\('\[data-page="settings"\]'\)/);
  assert.match(ui, /\$\$\('\#primaryNav button'\)\.forEach/);
  assert.doesNotMatch(ui, /if\(!state\.bootstrap\.user\.isAdmin\)\$\('\[data-page="settings"\]'\)\.forEach/);
});

test('spreadsheet and sheet handles are reused only within an RPC request', () => {
  const db = read('Database.gs'), code = read('Code.js');
  assert.match(db, /if \(BTOS_REQUEST_DB_\) return BTOS_REQUEST_DB_/);
  assert.match(db, /if \(BTOS_REQUEST_SHEETS_\[name\]\) return BTOS_REQUEST_SHEETS_\[name\]/);
  assert.match(code, /BTOS_REQUEST_DB_=null;BTOS_REQUEST_SHEETS_=\{\};/);
  assert.match(code, /finally\{BTOS_REQUEST_CONTEXT_=previous\|\|null;BTOS_REQUEST_DB_=null;BTOS_REQUEST_SHEETS_=\{\};\}/);
});

test('OTP controls restore their state after verification and resend failures', () => {
  const ui = read('Index.html');
  assert.match(ui, /finally\{button\.disabled=false;button\.textContent='Verify and continue';\}/);
  assert.match(ui, /finally\{resend\.disabled=false;resend\.textContent='Send a new code';if\(verify\)verify\.disabled=false;\}/);
});

test('attendance dates are normalized and dashboard reports an open session boolean', () => {
  const modules = read('Modules.gs');
  assert.match(modules, /function btosAttendanceDate_\(value\)/);
  assert.match(modules, /attendance:canViewAttendance\?attendance\.some\(function\(r\)\{return !r\.CHECK_OUT;\}\):null/);
});

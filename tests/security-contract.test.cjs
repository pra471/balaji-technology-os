const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gas = path.join(__dirname, '..', 'gas');
const read = name => fs.readFileSync(path.join(gas,name),'utf8');
test('identity derives from active user, never effective user', () => {
  const source=read('Security.gs');
  assert.match(source,/Session\.getActiveUser\(\)\.getEmail\(\)/);
  assert.doesNotMatch(source,/Session\.getEffectiveUser\(\)\.getEmail\(\)/);
});
test('identity failure is closed', () => {
  const source=read('Security.gs');
  assert.match(source,/if \(!email\) throw new Error/);
});
test('admin and module permission guards exist', () => {
  const source=read('Security.gs');
  assert.match(source,/function btosRequireAdmin_/);
  assert.match(source,/function btosRequire_\(moduleName, action\)/);
});
test('private rooms check membership before message reads and writes', () => {
  const source=read('Modules.gs');
  assert.match(source,/function getRoomMessages\(roomId\)[\s\S]*?btosCanAccessRoom_\(employee,roomId\)/);
  assert.match(source,/function postRoomMessage\(roomId,message\)[\s\S]*?btosCanAccessRoom_\(employee,roomId\)/);
});
test('employee web app runs as owner but accepts Google-account visitors behind app authentication', () => {
  const manifest=JSON.parse(read('appsscript.json'));
  assert.equal(manifest.webapp.executeAs,'USER_DEPLOYING');
  assert.equal(manifest.webapp.access,'ANYONE');
  assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/script.external_request'));
});
test('authenticated RPC gateway validates sessions and uses a method allowlist', () => {
  const auth=read('Auth.gs');
  assert.match(auth,/function btosApi\(sessionToken, methodName, args\)/);
  assert.match(auth,/btosReadAuthSession_\(sessionToken\)/);
  assert.match(auth,/Object\.prototype\.hasOwnProperty\.call\(methods, operation\)/);
  assert.match(auth,/if \(typeof method !== 'function'\) throw new Error/);
  assert.match(auth,/args\.length > 10/);
  assert.match(auth,/BTOS_REQUEST_ACTOR_EMAIL_ = session.email/);
  assert.match(auth,/finally\s*\{\s*BTOS_REQUEST_ACTOR_EMAIL_ = previousActor;/);
});
test('Google credentials are exchanged through Firebase; tokeninfo is not used for production authentication', () => {
  const auth=read('Auth.gs');
  assert.match(auth,/accounts:signInWithIdp/);
  assert.match(auth,/providerId=google\.com/);
  assert.doesNotMatch(auth,/tokeninfo/);
  assert.match(auth,/BTOS_LOGIN_NONCE_/);
  assert.match(auth,/BTOS_GOOGLE_CLIENT_ID/);
  assert.match(auth,/BTOS_FIREBASE_API_KEY/);
});
test('Apps Script connection file is excluded from source control', () => {
  const ignore=fs.readFileSync(path.join(gas,'../.gitignore'),'utf8');
  assert.match(ignore,/\.clasp\.json/);
});
test('no live database or Script ID is committed in manifest', () => {
  const manifest=read('appsscript.json');
  assert.doesNotMatch(manifest,/1AD6RInTnhDS0foyoYE2jvCAglIz7UYoorDg8rACA8GCH_XrKKQhm6937/);
});


test('initial administrator bootstrap is editor-only and has no hard-coded email', () => {
  const security=read('Security.gs');
  const code=read('Code.js');
  assert.match(security,/function initializeBtosFoundation_\(\)/);
  assert.match(code,/function initializeBtosSystem_\(\)/);
  assert.doesNotMatch(security,/DEFAULT_ADMIN_EMAIL/);
  assert.doesNotMatch(code,/function setupDatabase\(\)/);
});

test('dashboard and employee self-service endpoints check module permissions', () => {
  const modules=read('Modules.gs');
  assert.match(modules,/function getMyAttendance\(\)[\s\S]*?btosRequire_\('ATTENDANCE','VIEW'\)/);
  assert.match(modules,/function checkIn\(\)[\s\S]*?btosRequire_\('ATTENDANCE','CREATE'\)/);
  assert.match(modules,/function submitDailyReport\(payload\)[\s\S]*?btosRequire_\('DAILY_REPORTS','CREATE'\)/);
  assert.match(modules,/function requestLeave\(payload\)[\s\S]*?btosRequire_\('LEAVE','CREATE'\)/);
  assert.match(modules,/function getAnnouncements\(\)[\s\S]*?btosRequire_\('ANNOUNCEMENTS','VIEW'\)/);
});


test('administrator-only modules are hard-denied by role permission evaluation', () => {
  const source=read('Security.gs');
  assert.match(source,/var adminOnly = \['EMPLOYEES','ANALYTICS','SETTINGS'\]/);
  assert.match(source,/adminOnly\.indexOf\(String\(moduleName \|\| ''\)\.toUpperCase\(\)\) >= 0\) return false/);
});


test('all frontend RPC calls are present in the authenticated server allowlist',()=>{
  const html=read('Index.html');
  const auth=read('Auth.gs');
  const uiCalls=Array.from(html.matchAll(/\bload\(\s*['"]([A-Za-z_$][\w$]*)['"]/g),match=>match[1]);
  const allowlist=auth.match(/var methods = \{([\s\S]*?)\n  \};/);
  assert.ok(allowlist,'Authenticated RPC allowlist must exist.');
  const allowed=new Set(Array.from(allowlist[1].matchAll(/^\s*([A-Za-z_$][\w$]*)\s*:/gm),match=>match[1]));
  const missing=[...new Set(uiCalls)].filter(name=>!allowed.has(name));
  assert.deepEqual(missing,[]);
});
test('browser business-method RPC helper routes through authenticated btosApi',()=>{
  const html=read('Index.html');
  const match=html.match(/function call\(name,\.\.\.args\)\{([\s\S]*?)\}\nasync function load/);
  assert.ok(match,'Browser call helper must exist.');
  assert.match(match[1],/\.btosApi\(state\.sessionToken,name,args\)/);
  assert.doesNotMatch(match[1],/\[name\]\(/);
});
test('Google Identity Services is initialized once and retries get a fresh page nonce',()=>{
  const html=read('Index.html');
  assert.equal((html.match(/google\.accounts\.id\.initialize\(/g)||[]).length,1);
  assert.match(html,/async function expireWorkspaceSession\(\)[\s\S]*?window\.location\.reload\(\)/);
  assert.match(html,/window\.location\.reload\(\)/);
});
test('non-admin workspace boot hides settings using the multi-element selector',()=>{
  const html=read('Index.html');
  assert.match(html,/if\(!state\.bootstrap\.user\.isAdmin\)\$\$\('\[data-page="settings"\]'\)\.forEach/);
});
test('direct browser RPC calls are limited to authentication endpoints',()=>{
  const html=read('Index.html');
  const directCalls=Array.from(html.matchAll(/directCall\(\s*['"]([A-Za-z_$][\w$]*)['"]/g),match=>match[1]);
  const allowed=new Set(['getBtosLoginConfig','btosSignInWithGoogle','btosSignOut']);
  assert.ok(directCalls.length>0);
  assert.deepEqual([...new Set(directCalls)].filter(name=>!allowed.has(name)),[]);
});


test('public login configuration never returns Firebase API credentials',()=>{
  const auth=read('Auth.gs');
  const start=auth.indexOf('function getBtosLoginConfig');
  const end=auth.indexOf('\nfunction btosReadGoogleCredentialClaims_',start);
  const body=auth.slice(start,end);
  assert.match(body,/return \{ configured: true, clientId: clientId, nonce: nonce \}/);
  assert.doesNotMatch(body,/apiKey:/);
  assert.doesNotMatch(body,/BTOS_FIREBASE_API_KEY:/);
});


test('Firebase exchange uses the Apps Script authorized domain and binds federated subject',()=>{
  const auth=read('Auth.gs');
  assert.match(auth,/requestUri: 'https:\/\/script\.google\.com'/);
  assert.match(auth,/expectedFederatedId = 'https:\/\/accounts\.google\.com\/' \+ String\(claims\.sub\)/);
});
test('failed Google sign-in hides the consumed credential button and offers a fresh-page retry',()=>{
  const html=read('Index.html');
  assert.match(html,/function showAuthRetry\(\)[\s\S]*?googleButton\.style\.display='none'/);
  assert.match(html,/window\.location\.reload\(\)/);
});

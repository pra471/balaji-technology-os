const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gas = path.join(__dirname, '..', 'gas');
const read = name => fs.readFileSync(path.join(gas,name),'utf8');
test('business identity derives only from the verified OTP request context', () => {
  const source=read('Security.gs');
  const active=source.match(/function btosActiveEmail_\(\) \{([\s\S]*?)\n\}/);
  assert.ok(active);
  assert.match(active[1],/context\.authType === 'EMAIL_OTP'/);
  assert.doesNotMatch(active[1],/Session\.getActiveUser/);
  assert.doesNotMatch(active[1],/Session\.getEffectiveUser/);
});
test('editor bootstrap identity is isolated from public business identity', () => {
  const source=read('Security.gs'), code=read('Code.js');
  assert.match(source,/function btosEditorActiveEmail_\(\)/);
  assert.match(source,/context\.authType === 'EMAIL_OTP' \|\| context\.authType === 'EDITOR_BOOTSTRAP'/);
  assert.match(code,/function initializeBtosSystem_\(\)[\s\S]*?authType:'EDITOR_BOOTSTRAP'[\s\S]*?BTOS_REQUEST_CONTEXT_=previous\|\|null/);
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
test('web app requires signed-in Google accounts and executes as owner', () => {
  const manifest=JSON.parse(read('appsscript.json'));
  assert.equal(manifest.webapp.executeAs,'USER_DEPLOYING');
  assert.equal(manifest.webapp.access,'ANYONE');
  assert.notEqual(manifest.webapp.access,'ANYONE_ANONYMOUS');
  assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/script.send_mail'));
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

test('browser business calls use the server-issued email-code RPC session',()=>{const ui=read('Index.html'),code=read('Code.js'),auth=read('Auth.gs');assert.match(ui,/\.btosRpc\(state\.authToken,name,args\)/);assert.match(code,/function btosRpc\(/);assert.match(auth,/function verifyBtosLoginCode\(/);});
test('OTP limits and logout controls are defined',()=>{const auth=read('Auth.gs');assert.match(auth,/OTP_TTL_SECONDS:\s*300/);assert.match(auth,/MAX_OTP_ATTEMPTS:\s*5/);assert.match(auth,/EMAIL_REQUEST_LIMIT:\s*3/);assert.match(auth,/GLOBAL_REQUEST_LIMIT:\s*20/);assert.match(auth,/UNKNOWN_GLOBAL_REQUEST_LIMIT:\s*60/);assert.match(auth,/function logoutBtosSession\(/);assert.doesNotMatch(auth,/oauth2\.googleapis\.com\/tokeninfo/);});
test('RPC identity context is scoped to OTP and restored after each call',()=>{const s=read('Security.gs'),c=read('Code.js');assert.match(s,/context && \(context\.authType === 'EMAIL_OTP' \|\| context\.authType === 'EDITOR_BOOTSTRAP'\)/);assert.ok(c.includes("authType:'EMAIL_OTP'"));assert.ok(c.includes('BTOS_REQUEST_CONTEXT_=previous||null'));assert.doesNotMatch(s,/Session\.getEffectiveUser\(\)\.getEmail\(\)/);});

test('admin UI operations use the authenticated RPC allowlist', () => {
  const code=read('Code.js');
  assert.match(code,/'getAuditLogs':getAuditLogs/);
  assert.match(code,/'setDepartmentStatus':setDepartmentStatus/);
  assert.match(code,/'setRoleStatus':setRoleStatus/);
});

test('database-changing workflows serialize concurrent writes with the script lock',()=>{
  const files=['Modules.gs','AdvancedFeatures.gs','WorkflowExtras.gs','CrmExtras.gs','DeliveryExtras.gs'];
  const required=['setEmployeeStatus','saveEmployee','seedBtosRoleDefaults','uploadCallRecording','uploadRoomAttachment','saveDepartment','saveRole','setRolePermission','saveRoom','addRoomMember','postRoomMessage','createRoomMeeting','saveLead','logCall','reviewRecording','saveProject','saveTask','updateTaskStatus','submitDailyReport','saveInvoice','saveExpense','publishAnnouncement','markNotificationRead','setDepartmentStatus','setRoleStatus','removeRoomMember','saveMeetingNotes','updateProjectStatus','addTaskComment','updateLeadStatus','updateLead','updateProject','updateTask'];
  const source=files.map(read).join('\n');
  required.forEach(name=>{
    const start=source.indexOf('function '+name+'(');
    assert.notEqual(start,-1,'missing workflow '+name);
    const next=source.indexOf('\nfunction ',start+10);
    const body=source.slice(start,next<0?source.length:next);
    assert.ok(body.includes('btosWithLock_('),name+' must serialize its database writes');
  });
});

test('Drive entitlement revocation happens before employee deactivation is committed',()=>{
  const modules=read('Modules.gs');
  const body=modules.split('function setEmployeeStatus(')[1].split('\nfunction ')[0];
  assert.ok(body);
  assert.ok(body.indexOf('revokeBtosEmployeeDriveAccess_')<body.indexOf("btosUpdateStatus_('EMPLOYEES'"));
});

test('Drive root setup restricts general access and editor resharing',()=>{
  const source=read('AdvancedFeatures.gs');
  const setup=source.split('function initializeBtosDriveFolders(')[1].split('\\nfunction ')[0];
  assert.ok(setup.includes('DriveApp.Access.PRIVATE'));
  assert.ok(setup.includes('DriveApp.Permission.NONE'));
  assert.ok(setup.includes('setShareableByEditors(false)'));
  assert.ok(setup.includes('getSharingAccess()'));
});

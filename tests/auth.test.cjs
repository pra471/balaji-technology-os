const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const gas=path.join(__dirname,'..','gas'),rpcMethods=["btosSeedSystem","addRoomMember","addTaskComment","approveExpense","checkIn","checkOut","createRoomMeeting","getAccountsData","getAnalyticsData","getAnnouncements","getBtosBootstrap","getBtosDriveFolderStatus","getDashboardData","getEmployeeManagementData","getLeads","getMyAttendance","getMyDailyReports","getMyNotificationsWithCount","getRolePermissionData","getAuditLogs","setDepartmentStatus","setRoleStatus","getRoomMembers","getRoomMessagesDetailed","getRooms","initializeBtosDriveFolders","listCallLogs","listDepartmentEmployeesForTaskAssignment","listEmployeesForAssignment","listLeaveRequests","listMeetingNotes","listProjects","listRecordings","listRoomMeetings","listTaskComments","listTasks","logCall","markNotificationRead","postRoomMessage","publishAnnouncement","recordPayment","removeRoomMember","requestLeave","reviewLeave","reviewRecording","runBtosDiagnostics","saveDepartment","saveEmployee","saveExpense","saveInvoice","saveLead","saveMeetingNotes","saveProject","saveRole","saveRoom","saveTask","seedBtosRoleDefaults","setEmployeeStatus","setRolePermission","submitDailyReport","updateLead","updateLeadStatus","updateProject","updateProjectStatus","updateTask","updateTaskStatus","uploadCallRecording","uploadRoomAttachment"];
function fixture(){
 const vals=new Map(),sent=[],employees=[{EMAIL:'employee@example.com',STATUS:'ACTIVE'}],props=new Map([['BTOS_ADMIN_EMAIL','admin@balajitechnologies.in']]);let seq=0,mailFailure=false;
 const cache={get:k=>vals.has(k)?vals.get(k):null,put:(k,v)=>vals.set(k,String(v)),remove:k=>vals.delete(k)},c={};vm.createContext(c);
 vm.runInContext(fs.readFileSync(path.join(gas,'Config.gs'),'utf8'),c);vm.runInContext(fs.readFileSync(path.join(gas,'Domain.gs'),'utf8'),c);
 c.PropertiesService={getScriptProperties:()=>({getProperty:k=>props.get(k)||null})};c.CacheService={getScriptCache:()=>cache};c.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
 c.Utilities={DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},getUuid:()=>{seq++;return seq.toString(16).padStart(8,'0')+'-0000-4000-8000-'+seq.toString(16).padStart(12,'0');},computeDigest:(a,v)=>Array.from(crypto.createHash('sha256').update(String(v),'utf8').digest()).map(b=>b>127?b-256:b)};
 c.MailApp={getRemainingDailyQuota:()=>100,sendEmail:m=>{if(mailFailure)throw new Error('Mail delivery blocked');sent.push(m);}};c.Logger={log(){}};c.btosRows_=n=>n==='EMPLOYEES'?employees:[];c.Session={getActiveUser:()=>({getEmail:()=> 'admin@balajitechnologies.in'})};
 vm.runInContext(fs.readFileSync(path.join(gas,'Security.gs'),'utf8'),c);vm.runInContext(fs.readFileSync(path.join(gas,'Auth.gs'),'utf8'),c);
 rpcMethods.forEach(n=>{c[n]=function(){return {authenticatedEmail:c.btosActiveEmail_()};};});vm.runInContext(fs.readFileSync(path.join(gas,'Code.js'),'utf8'),c);
 return {c,sent,employees,cache,setMailFailure(value){mailFailure=!!value;}};
}
function getCode(f){const m=f.sent[f.sent.length-1].body.match(/code is: (\d{6})/);assert.ok(m);return m[1];}
test('email delivery failure removes the challenge without exposing account eligibility',()=>{
 const f=fixture();f.setMailFailure(true);
 const eligible=f.c.requestBtosLoginCode('employee@example.com');
 const unknown=f.c.requestBtosLoginCode('unknown@example.com');
 assert.equal(eligible.message,unknown.message);
 assert.equal(f.sent.length,0);
 assert.equal(f.cache.get('BTOS_OTP_CHALLENGE_'+eligible.challengeId),null);
});
test('resending invalidates the previous OTP and the latest code works',()=>{
 const f=fixture(),first=f.c.requestBtosLoginCode('employee@example.com'),oldCode=getCode(f);
 const second=f.c.requestBtosLoginCode('employee@example.com'),newCode=getCode(f);
 assert.notEqual(first.challengeId,second.challengeId);
 assert.throws(()=>f.c.verifyBtosLoginCode(first.challengeId,'employee@example.com',oldCode),/invalid or expired/i);
 const session=f.c.verifyBtosLoginCode(second.challengeId,'employee@example.com',newCode);
 assert.equal(f.c.btosResolveSessionEmail_(session.token),'employee@example.com');
});
test('active employee receives code and obtains session',()=>{const f=fixture(),ch=f.c.requestBtosLoginCode('EMPLOYEE@example.com');assert.equal(f.sent.length,1);const s=f.c.verifyBtosLoginCode(ch.challengeId,'employee@example.com',getCode(f));assert.equal(f.c.btosResolveSessionEmail_(s.token),'employee@example.com');});
test('code cannot be reused',()=>{const f=fixture(),ch=f.c.requestBtosLoginCode('employee@example.com'),v=getCode(f);f.c.verifyBtosLoginCode(ch.challengeId,'employee@example.com',v);assert.throws(()=>f.c.verifyBtosLoginCode(ch.challengeId,'employee@example.com',v),/invalid or expired/i);});
test('unknown email gets generic response and no code',()=>{const f=fixture(),a=f.c.requestBtosLoginCode('employee@example.com'),b=f.c.requestBtosLoginCode('unknown@example.com');assert.equal(a.message,b.message);assert.equal(f.sent.length,1);assert.throws(()=>f.c.verifyBtosLoginCode(b.challengeId,'unknown@example.com','123456'),/invalid or expired/i);});
test('five wrong codes invalidate challenge',()=>{const f=fixture(),ch=f.c.requestBtosLoginCode('employee@example.com');for(let i=0;i<5;i++)assert.throws(()=>f.c.verifyBtosLoginCode(ch.challengeId,'employee@example.com','999999'),/invalid or expired/i);assert.equal(f.cache.get('BTOS_OTP_CHALLENGE_'+ch.challengeId),null);});
test('per-email throttle caps delivery at three',()=>{const f=fixture();for(let i=0;i<4;i++)f.c.requestBtosLoginCode('employee@example.com');assert.equal(f.sent.length,3);});
test('deactivated employee cannot verify an issued code',()=>{const f=fixture(),ch=f.c.requestBtosLoginCode('employee@example.com'),v=getCode(f);f.employees[0].STATUS='INACTIVE';assert.throws(()=>f.c.verifyBtosLoginCode(ch.challengeId,'employee@example.com',v),/invalid or expired/i);});
test('RPC requires session, scopes identity to call and blocks unlisted methods',()=>{const f=fixture(),ch=f.c.requestBtosLoginCode('employee@example.com'),s=f.c.verifyBtosLoginCode(ch.challengeId,'employee@example.com',getCode(f));assert.equal(f.c.btosRpc(s.token,'getBtosBootstrap',[]).authenticatedEmail,'employee@example.com');assert.throws(()=>f.c.btosActiveEmail_(),/OTP session is required/i);assert.throws(()=>f.c.btosRpc(s.token,'requestBtosLoginCode',['employee@example.com']),/operation is not available/i);assert.throws(()=>f.c.btosRpc('bad','getBtosBootstrap',[]),/session is invalid or expired/i);});
test('direct business calls cannot fall back to the active Google identity',()=>{const f=fixture();f.c.BTOS_REQUEST_CONTEXT_=null;assert.throws(()=>f.c.getBtosBootstrap(),/OTP session is required/i);assert.throws(()=>f.c.btosActiveEmail_(),/OTP session is required/i);});
test('logout revokes session',()=>{const f=fixture(),ch=f.c.requestBtosLoginCode('employee@example.com'),s=f.c.verifyBtosLoginCode(ch.challengeId,'employee@example.com',getCode(f));f.c.logoutBtosSession(s.token);assert.throws(()=>f.c.btosResolveSessionEmail_(s.token),/invalid or expired/i);});

test('global throttle caps eligible account deliveries at twenty in a window',()=>{
 const f=fixture();
 f.c.btosAuthEmailIsEligible_=()=>true;
 for(let i=0;i<25;i++) f.c.requestBtosLoginCode('staff'+i+'@example.com');
 assert.equal(f.sent.length,20);
});
test('unknown email attempts do not consume the legitimate delivery allowance',()=>{
 const f=fixture();
 for(let i=0;i<25;i++) f.c.requestBtosLoginCode('unknown'+i+'@example.com');
 assert.equal(f.sent.length,0);
 const challenge=f.c.requestBtosLoginCode('employee@example.com');
 assert.equal(f.sent.length,1);
 assert.ok(challenge.challengeId);
});
test('unknown email abuse has a separate global throttle',()=>{
 const f=fixture();
 for(let i=0;i<65;i++) f.c.requestBtosLoginCode('unknown'+i+'@example.com');
 assert.equal(f.sent.length,0);
 assert.equal(f.c.btosAuthUnknownRateAllowed_(),false);
 const challenge=f.c.requestBtosLoginCode('employee@example.com');
 assert.equal(f.sent.length,1);
 assert.ok(challenge.challengeId);
});
test('expired challenge cannot be exchanged for a session',()=>{
 const f=fixture(),challenge=f.c.requestBtosLoginCode('employee@example.com');
 const key='BTOS_OTP_CHALLENGE_'+challenge.challengeId;
 const record=JSON.parse(f.cache.get(key));record.expiresAt=Date.now()-1;f.cache.put(key,JSON.stringify(record));
 assert.throws(()=>f.c.verifyBtosLoginCode(challenge.challengeId,'employee@example.com','123456'),/invalid or expired/i);
});
test('expired session cannot resolve to an identity',()=>{
 const f=fixture(),challenge=f.c.requestBtosLoginCode('employee@example.com');
 const session=f.c.verifyBtosLoginCode(challenge.challengeId,'employee@example.com',getCode(f));
 const key='BTOS_SESSION_'+f.c.btosAuthHash_(session.token);
 f.cache.put(key,JSON.stringify({email:'employee@example.com',expiresAt:Date.now()-1}));
 assert.throws(()=>f.c.btosResolveSessionEmail_(session.token),/invalid or expired/i);
});

/** Public server-side services. Never trust client-supplied identity or role data. */

function btosSeedSystem() {
  var actor = btosRequireAdmin_();
  return btosWithLock_(function() {
    var departmentSeeds = [
      ['Client Data Collection','Client research, enrichment and data collection'],
      ['Sales & Calling','Outbound calling, qualification and follow-up'],
      ['Development','Product engineering and delivery'],
      ['Accounts','Invoices, payments and expenses'],
      ['Administration','Company operations and administration']
    ];
    var roleSeeds = [
      ['Super Administrator','Full company-wide access',true],
      ['Department Manager','Manage assigned department',true],
      ['Employee','Standard employee access',true]
    ];
    departmentSeeds.forEach(function(seed) {
      var exists = btosRows_('DEPARTMENTS').some(function(r) { return String(r.DEPARTMENT_NAME).toLowerCase() === seed[0].toLowerCase(); });
      if (!exists) btosAppend_('DEPARTMENTS',{DEPARTMENT_ID:btosId_('DEPT'),DEPARTMENT_NAME:seed[0],DESCRIPTION:seed[1],STATUS:'ACTIVE',CREATED_AT:new Date()});
    });
    roleSeeds.forEach(function(seed) {
      var exists = btosRows_('ROLES').some(function(r) { return String(r.ROLE_NAME).toLowerCase() === seed[0].toLowerCase(); });
      if (!exists) btosAppend_('ROLES',{ROLE_ID:btosId_('ROLE'),ROLE_NAME:seed[0],DESCRIPTION:seed[1],IS_SYSTEM_ROLE:seed[2],STATUS:'ACTIVE',CREATED_AT:new Date()});
    });
    var permissionRows = btosRows_('PERMISSIONS');
    BTOS.MODULES.filter(function(m) { return m !== 'DASHBOARD'; }).forEach(function(moduleName) {
      BTOS.ACTIONS.forEach(function(action) {
        var exists = permissionRows.some(function(p) { return String(p.MODULE).toUpperCase() === moduleName && String(p.ACTION).toUpperCase() === action; });
        if (!exists) btosAppend_('PERMISSIONS',{PERMISSION_ID:btosId_('PERM'),MODULE:moduleName,ACTION:action,DESCRIPTION:action + ' ' + moduleName.toLowerCase()});
      });
    });
    var role = btosRows_('ROLES').filter(function(r) { return String(r.ROLE_NAME).toLowerCase() === 'super administrator'; })[0];
    var permissions = btosRows_('PERMISSIONS');
    var links = btosRows_('ROLE_PERMISSIONS');
    permissions.forEach(function(p) {
      if (!links.some(function(link) { return String(link.ROLE_ID) === String(role.ROLE_ID) && String(link.PERMISSION_ID) === String(p.PERMISSION_ID); })) {
        btosAppend_('ROLE_PERMISSIONS',{ROLE_PERMISSION_ID:btosId_('RP'),ROLE_ID:role.ROLE_ID,PERMISSION_ID:p.PERMISSION_ID,GRANTED:true});
      }
    });
    btosEnsureEmployeePhotoColumn_();
    btosAudit_(actor,'SEED','SETTINGS','DEFAULTS','Checked default departments, roles and permissions.');
    return {success:true,departments:btosRows_('DEPARTMENTS').length,roles:btosRows_('ROLES').length,permissions:btosRows_('PERMISSIONS').length};
  });
}

function btosSafeRecord_(row) {
  var out = {};
  Object.keys(row || {}).forEach(function(key) {
    var value = row[key];
    out[key] = value instanceof Date ? Utilities.formatDate(value,BTOS.TIME_ZONE,'yyyy-MM-dd') : value;
  });
  return out;
}
function btosPageRows_(name, page, pageSize, filterFn) {
  var p = Math.max(1,Number(page) || 1);
  var size = Math.min(100,Math.max(1,Number(pageSize) || 50));
  var rows = btosRows_(name);
  if (filterFn) rows = rows.filter(filterFn);
  return {items:rows.slice((p-1)*size,p*size).map(btosSafeRecord_),total:rows.length,page:p,pageSize:size};
}
function btosFindById_(name, idColumn, id) {
  return btosRows_(name).filter(function(row) { return String(row[idColumn]) === String(id); })[0] || null;
}
function btosUpdateStatus_(sheetName,idColumn,id,statusColumn,statusValue) {
  var sheet = getBtosSheet_(sheetName), headers = btosHeaders_(sheet);
  var idIndex = headers.indexOf(idColumn), statusIndex = headers.indexOf(statusColumn);
  if (idIndex < 0 || statusIndex < 0) throw new Error('Invalid sheet schema.');
  var last = sheet.getLastRow();
  if (last < 2) throw new Error('Record not found.');
  var ids = sheet.getRange(2,idIndex+1,last-1,1).getDisplayValues().flat();
  var offset = ids.indexOf(String(id));
  if (offset < 0) throw new Error('Record not found.');
  sheet.getRange(offset+2,statusIndex+1).setValue(statusValue);
}

function getBtosBootstrap() {
  var employee = btosCurrentEmployee_();
  var db = btosValidateDatabase_();
  var user = {email:employee.EMAIL || employee.EMAIL, name:employee.FULL_NAME || 'Administrator', employeeId:employee.EMPLOYEE_ID, isAdmin:!!employee.IS_ADMIN, departmentId:employee.DEPARTMENT_ID || ''};
  var modules = BTOS.MODULES.map(function(name) {
    var adminOnly = ['EMPLOYEES','ANALYTICS','SETTINGS'].indexOf(name) >= 0;
    var canView = employee.IS_ADMIN || (!adminOnly && btosHasPermission_(employee,name,'VIEW')) || (name === 'DASHBOARD');
    return {id:name.toLowerCase(),name:name,canView:canView,canCreate:employee.IS_ADMIN||(!adminOnly&&btosHasPermission_(employee,name,'CREATE')),canEdit:employee.IS_ADMIN||(!adminOnly&&btosHasPermission_(employee,name,'EDIT')),canManage:employee.IS_ADMIN||(!adminOnly&&btosHasPermission_(employee,name,'MANAGE')),canAssign:employee.IS_ADMIN||(!adminOnly&&btosHasPermission_(employee,name,'ASSIGN'))};
  });
  return {success:true,app:BTOS.APP_NAME,version:BTOS.VERSION,user:user,database:db.name,modules:modules,theme:'dark'};
}

/* EMPLOYEES, DEPARTMENTS, ROLES AND PERMISSIONS */
function getEmployeeManagementData() {
  var actor = btosRequireAdmin_();
  btosEnsureEmployeePhotoColumn_();
  return {
    success:true,actor:actor,
    employees:btosRows_('EMPLOYEES').map(btosSafeRecord_),
    departments:btosRows_('DEPARTMENTS').map(btosSafeRecord_),
    roles:btosRows_('ROLES').map(btosSafeRecord_),
    permissions:btosRows_('PERMISSIONS').map(btosSafeRecord_),
    rolePermissions:btosRows_('ROLE_PERMISSIONS').map(btosSafeRecord_)
  };
}
function saveEmployee(payload) {
  var actor = btosRequireAdmin_();
  var input = btosValidateEmployeeInput_(payload);
  var departments = btosRows_('DEPARTMENTS'), roles = btosRows_('ROLES');
  if (!departments.some(function(d) { return String(d.DEPARTMENT_ID) === input.departmentId && String(d.STATUS).toUpperCase() === 'ACTIVE'; })) throw new Error('Select an active department.');
  var selectedRole=roles.filter(function(r) { return String(r.ROLE_ID) === input.roleId && String(r.STATUS).toUpperCase() === 'ACTIVE'; })[0];
  if (!selectedRole) throw new Error('Select an active role.');
  if (String(selectedRole.ROLE_NAME).toLowerCase()==='super administrator') throw new Error('The Super Administrator role is reserved for the configured company administrator.');
  return btosWithLock_(function() {
    btosEnsureEmployeePhotoColumn_();
    var all = btosRows_('EMPLOYEES');
    var id = btosText_(payload.employeeId,80);
    var duplicate = all.some(function(row) { return String(row.EMAIL).toLowerCase() === input.email && String(row.EMPLOYEE_ID) !== id; });
    if (duplicate) throw new Error('An employee with this email already exists.');
    var old = id ? btosFindById_('EMPLOYEES','EMPLOYEE_ID',id) : null;
    if (id && !old) throw new Error('Employee record not found.');
    id = id || btosId_('EMP');
    var record = {
      EMPLOYEE_ID:id,FULL_NAME:input.fullName,EMAIL:input.email,PHONE:input.phone,
      DEPARTMENT_ID:input.departmentId,ROLE_ID:input.roleId,DESIGNATION:input.designation,
      JOINING_DATE:input.joiningDate,STATUS:input.status,CREATED_AT:old ? old.CREATED_AT : new Date(),
      CREATED_BY:old ? old.CREATED_BY : actor,PROFILE_PHOTO_URL:input.photoUrl
    };
    if (old) {
      var oldEmail=String(old.EMAIL||'').trim().toLowerCase();
      var emailChanged=oldEmail!==input.email;
      var deactivated=String(old.STATUS).toUpperCase()==='ACTIVE'&&input.status==='INACTIVE';
      var roomScopeChanged=String(old.DEPARTMENT_ID)!==input.departmentId||String(old.ROLE_ID)!==input.roleId;
      // Revoke direct file access before committing a change that removes the user's entitlement.
      // A Drive failure aborts the employee update instead of silently leaving access behind.
      if(emailChanged||deactivated) revokeBtosEmployeeDriveAccess_(old.EMAIL);
      else {
        if(roomScopeChanged) btosRevokeRoomFileAccessForEmail_(old.EMAIL);
        if(String(old.STATUS).toUpperCase()==='ACTIVE'&&input.status==='ACTIVE'&&btosHasPermission_(old,'CALLS','VIEW')&&!btosHasPermission_(record,'CALLS','VIEW')) btosRevokeCallRecordingAccessForEmail_(old.EMAIL);
      }
      btosUpdateRecord_('EMPLOYEES','EMPLOYEE_ID',id,record);
    } else btosAppend_('EMPLOYEES',record);
    btosAudit_(actor,old?'UPDATE':'CREATE','EMPLOYEES',id,'Employee profile saved: '+input.email);
    return {success:true,employeeId:id};
  });
}
function btosUpdateRecord_(sheetName,idColumn,id,record) {
  var sheet=getBtosSheet_(sheetName),headers=btosHeaders_(sheet),idx=headers.indexOf(idColumn);
  if (idx<0) throw new Error('Invalid schema.');
  var values=sheet.getRange(2,idx+1,Math.max(0,sheet.getLastRow()-1),1).getDisplayValues().flat();
  var offset=values.indexOf(String(id));
  if (offset<0) throw new Error('Record not found.');
  sheet.getRange(offset+2,1,1,headers.length).setValues([headers.map(function(h){return record[h]===undefined?'':record[h];})]);
}
function revokeBtosEmployeeDriveAccess_(email) {
  var ids=[];
  btosRows_('ROOM_MESSAGES').forEach(function(m){if(m.ATTACHMENT_ID)ids.push(String(m.ATTACHMENT_ID));});
  btosRows_('RECORDINGS').forEach(function(r){if(r.DRIVE_FILE_ID)ids.push(String(r.DRIVE_FILE_ID));});
  var failures=[];
  ids.filter(function(id,index){return ids.indexOf(id)===index;}).forEach(function(id){
    try{btosRemoveDriveAccess_(DriveApp.getFileById(id),email);}
    catch(error){failures.push(id);Logger.log('Drive viewer revocation failed for '+id+': '+error.message);}
  });
  if(failures.length) throw new Error('BTOS could not verify removal of Drive access for '+failures.length+' file(s). Employee access changes were not saved. Resolve Drive sharing manually and retry.');
}
function setEmployeeStatus(employeeId,status) {
  return btosWithLock_(function() {
    var actor=btosRequireAdmin_(),id=btosText_(employeeId,80);
    var next=btosEnum_(status,['ACTIVE','INACTIVE'],'employee status');
    if (!id || id==='ADMIN') throw new Error('Invalid employee identifier.');
    var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',id);
    if(!employee) throw new Error('Employee record not found.');
    if(next==='INACTIVE') revokeBtosEmployeeDriveAccess_(employee.EMAIL);
    btosUpdateStatus_('EMPLOYEES','EMPLOYEE_ID',id,'STATUS',next);
    btosAudit_(actor,next==='ACTIVE'?'ACTIVATE':'DEACTIVATE','EMPLOYEES',id,'Employee status changed to '+next+'; Drive file access was '+(next==='INACTIVE'?'revoked where directly shared':'not changed')+'.');
    return {success:true,status:next};
  });
}
function saveDepartment(payload) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(), name=btosText_(payload && payload.name,100), description=btosText_(payload && payload.description,500);
  if (!name) throw new Error('Department name is required.');
  if (btosRows_('DEPARTMENTS').some(function(r){return String(r.DEPARTMENT_NAME).toLowerCase()===name.toLowerCase();})) throw new Error('Department already exists.');
  var id=btosId_('DEPT');
  btosAppend_('DEPARTMENTS',{DEPARTMENT_ID:id,DEPARTMENT_NAME:name,DESCRIPTION:description,STATUS:'ACTIVE',CREATED_AT:new Date()});
  btosAudit_(actor,'CREATE','DEPARTMENTS',id,'Department created: '+name);
  return {success:true,departmentId:id};

  });
}
function saveRole(payload) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(), name=btosText_(payload && payload.name,100), description=btosText_(payload && payload.description,500);
  if (!name) throw new Error('Role name is required.');
  if (btosRows_('ROLES').some(function(r){return String(r.ROLE_NAME).toLowerCase()===name.toLowerCase();})) throw new Error('Role already exists.');
  var id=btosId_('ROLE');
  btosAppend_('ROLES',{ROLE_ID:id,ROLE_NAME:name,DESCRIPTION:description,IS_SYSTEM_ROLE:false,STATUS:'ACTIVE',CREATED_AT:new Date()});
  btosAudit_(actor,'CREATE','ROLES',id,'Role created: '+name);
  return {success:true,roleId:id};

  });
}
function setRolePermission(roleId,permissionId,granted) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(), role=btosFindById_('ROLES','ROLE_ID',roleId), permission=btosFindById_('PERMISSIONS','PERMISSION_ID',permissionId);
  if (!role || !permission) throw new Error('Role or permission not found.');
  if (String(role.ROLE_NAME).toLowerCase()==='super administrator') throw new Error('Super Administrator permissions cannot be reduced here.');
  var isGranted=granted===true || String(granted).toUpperCase()==='TRUE' || String(granted)==='1';
  var existing=btosRows_('ROLE_PERMISSIONS').filter(function(r){return String(r.ROLE_ID)===String(roleId)&&String(r.PERMISSION_ID)===String(permissionId);})[0];
  // Complete direct Drive revocation before committing a permission reduction.
  if(String(permission.MODULE).toUpperCase()==='ROOMS'&&String(permission.ACTION).toUpperCase()==='VIEW'&&!isGranted) btosRevokeRoomFileAccessForRole_(roleId);
  if(String(permission.MODULE).toUpperCase()==='CALLS'&&String(permission.ACTION).toUpperCase()==='VIEW'&&!isGranted) btosRevokeCallRecordingAccessForRole_(roleId);
  if (existing) { existing.GRANTED=isGranted; btosUpdateRecord_('ROLE_PERMISSIONS','ROLE_PERMISSION_ID',existing.ROLE_PERMISSION_ID,existing); }
  else btosAppend_('ROLE_PERMISSIONS',{ROLE_PERMISSION_ID:btosId_('RP'),ROLE_ID:roleId,PERMISSION_ID:permissionId,GRANTED:isGranted});
  btosAudit_(actor,'PERMISSION_CHANGE','ROLES',roleId,permission.MODULE+'.'+permission.ACTION+'='+isGranted);
  return {success:true};

  });
}

/* PRIVATE DEPARTMENT ROOMS */
function getRooms() {
  var employee=btosRequire_('ROOMS','VIEW'), all=btosRows_('ROOMS');
  if (employee.IS_ADMIN) return all.filter(function(room){return String(room.STATUS).toUpperCase()==='ACTIVE';}).map(btosSafeRecord_);
  var memberships=btosRows_('ROOM_MEMBERS').filter(function(m){return String(m.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID)&&String(m.STATUS).toUpperCase()==='ACTIVE';});
  var ids=memberships.map(function(m){return String(m.ROOM_ID);});
  return all.filter(function(room){
    if(String(room.STATUS).toUpperCase()!=='ACTIVE') return false;
    var type=String(room.ACCESS_TYPE).toUpperCase();
    if(type==='COMPANY') return true;
    if(type==='DEPARTMENT') return String(room.DEPARTMENT_ID)===String(employee.DEPARTMENT_ID);
    return type==='PRIVATE' && ids.indexOf(String(room.ROOM_ID))>=0;
  }).map(btosSafeRecord_);
}
function saveRoom(payload) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(), name=btosText_(payload && payload.name,100), description=btosText_(payload && payload.description,1000);
  var access=btosEnum_(payload && payload.accessType || 'PRIVATE',['PRIVATE','DEPARTMENT','COMPANY'],'room access type');
  var departmentId=btosText_(payload && payload.departmentId,80);
  if (!name) throw new Error('Room name is required.');
  if (access==='DEPARTMENT' && !departmentId) throw new Error('Department is required for a department room.');
  if (access==='DEPARTMENT' && !btosRows_('DEPARTMENTS').some(function(d){return String(d.DEPARTMENT_ID)===departmentId&&String(d.STATUS).toUpperCase()==='ACTIVE';})) throw new Error('Select an active department.');
  btosEnsureRoomDepartmentColumn_();
  var id=btosId_('ROOM');
  btosAppend_('ROOMS',{ROOM_ID:id,ROOM_NAME:name,DESCRIPTION:description,ACCESS_TYPE:access,STATUS:'ACTIVE',CREATED_AT:new Date(),CREATED_BY:actor,DEPARTMENT_ID:access==='DEPARTMENT'?departmentId:''});
  // Department room access is derived from DEPARTMENT_ID; no per-user membership rows are needed.
  btosAudit_(actor,'CREATE','ROOMS',id,'Room created: '+name);
  return {success:true,roomId:id};

  });
}
function addRoomMember(roomId,employeeId) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(), room=btosFindById_('ROOMS','ROOM_ID',roomId), employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',employeeId);
  if (!room || String(room.STATUS).toUpperCase()!=='ACTIVE' || !employee || String(employee.STATUS).toUpperCase()!=='ACTIVE') throw new Error('Active room and employee are required.');
  if(String(room.ACCESS_TYPE).toUpperCase()!=='PRIVATE') throw new Error('Individual members can only be assigned to private rooms.');
  var membership=btosRows_('ROOM_MEMBERS').filter(function(m){return String(m.ROOM_ID)===String(roomId)&&String(m.EMPLOYEE_ID)===String(employeeId);})[0];
  if (membership) { membership.STATUS='ACTIVE'; btosUpdateRecord_('ROOM_MEMBERS','MEMBERSHIP_ID',membership.MEMBERSHIP_ID,membership); }
  else btosAppend_('ROOM_MEMBERS',{MEMBERSHIP_ID:btosId_('MEM'),ROOM_ID:roomId,EMPLOYEE_ID:employeeId,MEMBER_ROLE:'MEMBER',JOINED_AT:new Date(),STATUS:'ACTIVE'});
  btosAudit_(actor,'ADD_MEMBER','ROOMS',roomId,'Room member added: '+employee.EMAIL);
  if(btosHasPermission_(employee,'ROOMS','VIEW')) {
    btosRows_('ROOM_MESSAGES').filter(function(m){return String(m.ROOM_ID)===String(roomId)&&m.ATTACHMENT_ID;}).forEach(function(m){try{DriveApp.getFileById(String(m.ATTACHMENT_ID)).addViewer(employee.EMAIL);}catch(error){Logger.log('Room file share failed: '+error.message);}});
  }
  return {success:true};

  });
}
function btosCanAccessRoom_(employee,roomId) {
  var room=btosFindById_('ROOMS','ROOM_ID',roomId);
  if (!room || String(room.STATUS).toUpperCase()!=='ACTIVE') return false;
  if (employee.IS_ADMIN) return true;
  var type=String(room.ACCESS_TYPE).toUpperCase();
  if(type==='COMPANY') return true;
  if(type==='DEPARTMENT') return !!employee.DEPARTMENT_ID&&String(room.DEPARTMENT_ID)===String(employee.DEPARTMENT_ID);
  if(type!=='PRIVATE') return false;
  return btosRows_('ROOM_MEMBERS').some(function(m){return String(m.ROOM_ID)===String(roomId)&&String(m.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID)&&String(m.STATUS).toUpperCase()==='ACTIVE';});
}
function getRoomMessages(roomId) {
  var employee=btosRequire_('ROOMS','VIEW');
  if (!btosCanAccessRoom_(employee,roomId)) throw new Error('You are not a member of this private room.');
  return btosRows_('ROOM_MESSAGES').filter(function(m){return String(m.ROOM_ID)===String(roomId);}).slice(-100).map(btosSafeRecord_);
}
function postRoomMessage(roomId,message) {
  return btosWithLock_(function() {
  var employee=btosRequire_('ROOMS','CREATE');
  if(!btosHasPermission_(employee,'ROOMS','VIEW')) throw new Error('Room view permission is required to post messages.');
  if (!btosCanAccessRoom_(employee,roomId)) throw new Error('You are not a member of this private room.');
  var text=btosText_(message,4000); if (!text) throw new Error('Message cannot be empty.');
  var id=btosId_('MSG');
  btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:id,ROOM_ID:roomId,EMPLOYEE_ID:employee.EMPLOYEE_ID,MESSAGE:text,ATTACHMENT_ID:'',CREATED_AT:new Date()});
  return {success:true,messageId:id};

  });
}
function createRoomMeeting(payload) {
  return btosWithLock_(function() {
  var actor=btosCurrentEmployee_(), roomId=btosText_(payload && payload.roomId,80);
  if (!btosHasPermission_(actor,'ROOMS','VIEW') || !btosCanAccessRoom_(actor,roomId) || !btosHasPermission_(actor,'ROOMS','CREATE')) throw new Error('Room access required.');
  var title=btosText_(payload.title,150), link=btosText_(payload.meetLink,500);
  if (!title || !/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(?:[?#].*)?$/i.test(link)) throw new Error('Provide a valid Google Meet link in the form meet.google.com/xxx-xxxx-xxx.');
  var startText=btosText_(payload.startTime,40), endText=btosText_(payload.endTime,40);
  if (!!startText !== !!endText) throw new Error('Provide both a meeting start and end time.');
  if (startText) {
    var startDate=new Date(startText), endDate=new Date(endText);
    if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate.getTime()<=startDate.getTime()) throw new Error('Meeting end time must be later than a valid start time.');
  }
  var id=btosId_('MEET');
  btosAppend_('MEETINGS',{MEETING_ID:id,ROOM_ID:roomId,TITLE:title,AGENDA:btosText_(payload.agenda,2000),MEET_LINK:link,START_TIME:startText,END_TIME:endText,CREATED_BY:actor.EMAIL,STATUS:'SCHEDULED'});
  btosAudit_(actor.EMAIL,'CREATE','MEETINGS',id,'Meeting created: '+title);
  return {success:true,meetingId:id};

  });
}

/* LEADS, CALLING AND RECORDINGS */
function getLeads() {
  var employee=btosRequire_('LEADS','VIEW');
  var rows=btosRows_('LEADS');
  if (!employee.IS_ADMIN) rows=rows.filter(function(r){return String(r.ASSIGNED_TO)===String(employee.EMPLOYEE_ID);});
  return rows.map(btosSafeRecord_);
}
function saveLead(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('LEADS','CREATE');
  var company=btosText_(payload.companyName,150), contact=btosText_(payload.contactName,120);
  if (!company || !contact) throw new Error('Company and contact name are required.');
  var status=btosEnum_(payload.status || 'NEW',['NEW','CONTACTED','QUALIFIED','PROPOSAL','WON','LOST'],'lead status');
  var assignee=actor.IS_ADMIN?btosText_(payload.assignedTo,80):actor.EMPLOYEE_ID;
  if(assignee){var assignedEmployee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',assignee);if(!assignedEmployee||String(assignedEmployee.STATUS).toUpperCase()!=='ACTIVE')throw new Error('Assigned employee must be active.');}
  var id=btosId_('LEAD');
  btosAppend_('LEADS',{LEAD_ID:id,COMPANY_NAME:company,CONTACT_NAME:contact,PHONE:btosText_(payload.phone,40),EMAIL:payload.email?btosEmail_(payload.email):'',SERVICE_REQUIRED:btosText_(payload.serviceRequired,200),SOURCE:btosText_(payload.source,100),ASSIGNED_TO:assignee,STATUS:status,FOLLOW_UP_DATE:btosIsoDate_(payload.followUpDate,'lead follow-up date',false),CREATED_AT:new Date(),CREATED_BY:actor.EMAIL});
  btosAudit_(actor.EMAIL,'CREATE','LEADS',id,'Lead created: '+company);
  return {success:true,leadId:id};

  });
}
function logCall(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('CALLS','CREATE'), lead=btosFindById_('LEADS','LEAD_ID',payload.leadId);
  if (!lead) throw new Error('Lead not found.');
  if (!actor.IS_ADMIN && String(lead.ASSIGNED_TO)!==String(actor.EMPLOYEE_ID)) throw new Error('You cannot log calls for another employee’s lead.');
  var id=btosId_('CALL');
  btosAppend_('CALL_LOGS',{CALL_ID:id,LEAD_ID:payload.leadId,EMPLOYEE_ID:actor.EMPLOYEE_ID,CALL_DATE:new Date(),DURATION:Math.max(0,Number(payload.duration)||0),OUTCOME:btosText_(payload.outcome,80),REMARKS:btosText_(payload.remarks,2000),FOLLOW_UP_DATE:btosIsoDate_(payload.followUpDate,'call follow-up date',false),CREATED_AT:new Date()});
  btosAudit_(actor.EMAIL,'CREATE','CALLS',id,'Call logged for lead '+payload.leadId);
  return {success:true,callId:id};

  });
}
function listCallLogs() {
  var actor=btosRequire_('CALLS','VIEW'), rows=btosRows_('CALL_LOGS');
  if (!actor.IS_ADMIN) rows=rows.filter(function(r){return String(r.EMPLOYEE_ID)===String(actor.EMPLOYEE_ID);});
  return rows.slice(-250).reverse().map(btosSafeRecord_);
}
function uploadCallRecording(payload) {
  var actor=btosRequire_('CALLS','CREATE');
  if(!btosHasPermission_(actor,'CALLS','VIEW')) throw new Error('Calls view permission is required to upload and retrieve recordings.');
  var driveId=PropertiesService.getScriptProperties().getProperty('BTOS_RECORDINGS_FOLDER_ID');
  if (!driveId) throw new Error('Recordings folder is not configured. Administrator must set BTOS_RECORDINGS_FOLDER_ID.');
  var call=btosFindById_('CALL_LOGS','CALL_ID',payload.callId);
  if (!call || (!actor.IS_ADMIN && String(call.EMPLOYEE_ID)!==String(actor.EMPLOYEE_ID))) throw new Error('Call record not found or access denied.');
  var base64=String(payload.base64||'');
  if (!base64 || base64.length>8*1024*1024) throw new Error('Recording upload is empty or exceeds the 6 MB limit.');
  var mime=String(payload.mimeType||'audio/mpeg');
  if (!/^audio\/(mpeg|mp4|wav|ogg|webm)$/i.test(mime)) throw new Error('Unsupported recording format.');
  var bytes=Utilities.base64Decode(base64), blob=Utilities.newBlob(bytes,mime,btosText_(payload.fileName,150)||('call-'+call.CALL_ID));
  var file=DriveApp.getFolderById(driveId).createFile(blob);
  var id=btosId_('REC');
  try {
    btosWithLock_(function(){
      var current=btosRequire_('CALLS','CREATE');
      if(!btosHasPermission_(current,'CALLS','VIEW')) throw new Error('Calls view permission was removed before upload completed.');
      var currentCall=btosFindById_('CALL_LOGS','CALL_ID',payload.callId);
      if(!currentCall||(!current.IS_ADMIN&&String(currentCall.EMPLOYEE_ID)!==String(current.EMPLOYEE_ID))) throw new Error('Call record access changed before upload completed.');
      if(!current.IS_ADMIN) file.addViewer(current.EMAIL);
      btosAppend_('RECORDINGS',{RECORDING_ID:id,CALL_ID:currentCall.CALL_ID,LEAD_ID:currentCall.LEAD_ID,EMPLOYEE_ID:current.EMPLOYEE_ID,DRIVE_FILE_ID:file.getId(),FILE_NAME:file.getName(),UPLOADED_AT:new Date(),REVIEW_STATUS:'PENDING'});
      btosAudit_(current.EMAIL,'UPLOAD','RECORDINGS',id,'Call recording uploaded and shared with its authorised uploader.');
    });
  } catch(error) {
    try { file.setTrashed(true); } catch(cleanupError) { Logger.log('Unpublished recording cleanup failed: '+cleanupError.message); }
    throw new Error('The recording could not be shared with its authorised uploader and was not added to BTOS. Check the Drive folder sharing policy and retry.');
  }
  return {success:true,recordingId:id};
}
function listRecordings() {
  var actor=btosRequire_('CALLS','VIEW'), rows=btosRows_('RECORDINGS');
  if (!actor.IS_ADMIN) rows=rows.filter(function(r){return String(r.EMPLOYEE_ID)===String(actor.EMPLOYEE_ID);});
  return rows.map(function(r){
    var item={RECORDING_ID:r.RECORDING_ID,CALL_ID:r.CALL_ID,FILE_NAME:r.FILE_NAME,UPLOADED_AT:r.UPLOADED_AT,REVIEW_STATUS:r.REVIEW_STATUS};
    try {
      var file=DriveApp.getFileById(String(r.DRIVE_FILE_ID));
      if(!actor.IS_ADMIN) file.addViewer(actor.EMAIL);
      item.FILE_URL=file.getUrl();
    } catch(error) { item.FILE_URL=''; item.FILE_UNAVAILABLE=true; }
    return item;
  });
}
function reviewRecording(recordingId,status,notes) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(), next=btosEnum_(status,['REVIEWED','NEEDS_FOLLOWUP'],'recording review status');
  var rec=btosFindById_('RECORDINGS','RECORDING_ID',recordingId); if(!rec) throw new Error('Recording not found.');
  rec.REVIEW_STATUS=next; btosUpdateRecord_('RECORDINGS','RECORDING_ID',recordingId,rec);
  btosAudit_(actor,'REVIEW','RECORDINGS',recordingId,btosText_(notes,1000));
  return {success:true};

  });
}

/* PROJECTS AND TASKS */
function listProjects() {
  var employee=btosRequire_('PROJECTS','VIEW'), rows=btosRows_('PROJECTS');
  if (!employee.IS_ADMIN) rows=rows.filter(function(r){return String(r.PROJECT_MANAGER)===String(employee.EMPLOYEE_ID);});
  return rows.map(btosSafeRecord_);
}
function saveProject(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('PROJECTS','CREATE'), name=btosText_(payload.projectName,150), client=btosText_(payload.clientName,150);
  if(!name) throw new Error('Project name is required.');
  var manager=actor.IS_ADMIN?btosText_(payload.projectManager,80):actor.EMPLOYEE_ID;
  if(manager){var assignedManager=btosFindById_('EMPLOYEES','EMPLOYEE_ID',manager);if(!assignedManager||String(assignedManager.STATUS).toUpperCase()!=='ACTIVE')throw new Error('Project manager must be active.');}
  var startDate=btosIsoDate_(payload.startDate,'project start date',false),deadline=btosIsoDate_(payload.deadline,'project deadline',false);
  if(startDate&&deadline&&deadline<startDate)throw new Error('Project deadline cannot be earlier than its start date.');
  var id=btosId_('PROJ');
  btosAppend_('PROJECTS',{PROJECT_ID:id,PROJECT_NAME:name,CLIENT_NAME:client,DESCRIPTION:btosText_(payload.description,3000),PROJECT_MANAGER:manager,START_DATE:startDate,DEADLINE:deadline,STATUS:btosEnum_(payload.status||'PLANNED',['PLANNED','ACTIVE','ON_HOLD','COMPLETED','CANCELLED'],'project status'),CREATED_AT:new Date()});
  btosAudit_(actor.EMAIL,'CREATE','PROJECTS',id,'Project created: '+name);
  return {success:true,projectId:id};

  });
}
function btosCanAccessTask_(employee,task) {
  if(employee.IS_ADMIN) return true;
  if(String(task.ASSIGNED_TO)===String(employee.EMPLOYEE_ID)) return true;
  return btosHasPermission_(employee,'TASKS','ASSIGN')&&String(task.DEPARTMENT_ID)===String(employee.DEPARTMENT_ID);
}
function listTasks() {
  var employee=btosRequire_('TASKS','VIEW'), rows=btosRows_('TASKS');
  if (!employee.IS_ADMIN) rows=rows.filter(function(task){return btosCanAccessTask_(employee,task);});
  return rows.map(btosSafeRecord_);
}
function saveTask(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('TASKS','CREATE'), title=btosText_(payload.title,180);
  if(!title) throw new Error('Task title is required.');
  var canAssign=actor.IS_ADMIN||btosHasPermission_(actor,'TASKS','ASSIGN');
  var assignee=btosText_(payload.assignedTo,80);
  if (!canAssign) assignee=actor.EMPLOYEE_ID;
  var taskEmployee=null;
  if (assignee) {
    taskEmployee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',assignee);
    if(!taskEmployee||String(taskEmployee.STATUS).toUpperCase()!=='ACTIVE') throw new Error('Assigned employee must be active.');
    if(!actor.IS_ADMIN&&String(taskEmployee.DEPARTMENT_ID)!==String(actor.DEPARTMENT_ID)) throw new Error('Department Managers can assign tasks only within their own department.');
  }
  var projectId=btosText_(payload.projectId,80);
  if(projectId) {
    var selectedProject=btosFindById_('PROJECTS','PROJECT_ID',projectId);
    if(!selectedProject) throw new Error('Selected project does not exist.');
    if(!actor.IS_ADMIN&&String(selectedProject.PROJECT_MANAGER)!==String(actor.EMPLOYEE_ID)) throw new Error('You can only link tasks to your own projects.');
  }
  var departmentId=actor.IS_ADMIN?btosText_(payload.departmentId,80):actor.DEPARTMENT_ID;
  if(!departmentId&&taskEmployee) departmentId=String(taskEmployee.DEPARTMENT_ID||'');
  if(departmentId&&!btosRows_('DEPARTMENTS').some(function(d){return String(d.DEPARTMENT_ID)===departmentId&&String(d.STATUS).toUpperCase()==='ACTIVE';})) throw new Error('Selected department must be active.');
  if(!actor.IS_ADMIN&&String(departmentId)!==String(actor.DEPARTMENT_ID)) throw new Error('Tasks must stay within your own department.');
  var id=btosId_('TASK');
  var deadline=btosIsoDate_(payload.deadline,'task deadline',false);
  btosAppend_('TASKS',{TASK_ID:id,TITLE:title,DESCRIPTION:btosText_(payload.description,3000),ASSIGNED_TO:assignee,DEPARTMENT_ID:departmentId,PROJECT_ID:btosText_(payload.projectId,80),PRIORITY:btosEnum_(payload.priority||'MEDIUM',['LOW','MEDIUM','HIGH','URGENT'],'task priority'),STATUS:btosEnum_(payload.status||'TODO',['TODO','IN_PROGRESS','BLOCKED','DONE'],'task status'),DEADLINE:deadline,CREATED_AT:new Date(),CREATED_BY:actor.EMAIL});
  if(assignee&&String(assignee)!==String(actor.EMPLOYEE_ID)) btosNotifyEmployee_(assignee,'New task assigned','You have been assigned: '+title+(deadline?' · Due '+deadline:''));
  btosAudit_(actor.EMAIL,'CREATE','TASKS',id,'Task created: '+title);
  return {success:true,taskId:id};

  });
}
function updateTaskStatus(taskId,status) {
  return btosWithLock_(function() {
  var actor=btosRequire_('TASKS','EDIT'), task=btosFindById_('TASKS','TASK_ID',taskId);
  if(!task) throw new Error('Task not found.');
  if(!btosCanAccessTask_(actor,task)) throw new Error('Task access denied.');
  task.STATUS=btosEnum_(status,['TODO','IN_PROGRESS','BLOCKED','DONE'],'task status');
  btosUpdateRecord_('TASKS','TASK_ID',taskId,task);
  btosAudit_(actor.EMAIL,'STATUS_CHANGE','TASKS',taskId,'Task status changed to '+task.STATUS);
  return {success:true,status:task.STATUS};

  });
}

/* ATTENDANCE, DAILY REPORTS AND LEAVE */
function btosAttendanceDate_(value) { return String(value || '').slice(0,10); }
function getMyAttendance() {
  var employee=btosRequire_('ATTENDANCE','VIEW');
  return btosRows_('ATTENDANCE').filter(function(r){return employee.IS_ADMIN?true:String(r.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID);}).slice(-100).reverse().map(btosSafeRecord_);
}
function checkIn() {
  var employee=btosRequire_('ATTENDANCE','CREATE'), today=Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd');
  return btosWithLock_(function(){
    var duplicate=btosRows_('ATTENDANCE').some(function(r){return String(r.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID)&&btosAttendanceDate_(r.DATE)===today&&!r.CHECK_OUT;});
    if(duplicate) throw new Error('You already have an open attendance session today.');
    var id=btosId_('ATT');
    btosAppend_('ATTENDANCE',{ATTENDANCE_ID:id,EMPLOYEE_ID:employee.EMPLOYEE_ID,CHECK_IN:new Date(),CHECK_OUT:'',WORK_DURATION:'',STATUS:'PRESENT',DATE:today});
    btosAudit_(employee.EMAIL,'CHECK_IN','ATTENDANCE',id,'Attendance check-in recorded.');
    return {success:true,attendanceId:id};
  });
}
function checkOut() {
  var employee=btosRequire_('ATTENDANCE','CREATE'), today=Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd');
  return btosWithLock_(function(){
    var rows=btosRows_('ATTENDANCE'), record=rows.filter(function(r){return String(r.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID)&&btosAttendanceDate_(r.DATE)===today&&!r.CHECK_OUT;}).pop();
    if(!record) throw new Error('No open attendance session was found.');
    record.CHECK_OUT=new Date();
    var start=new Date(record.CHECK_IN), hours=Math.max(0,(record.CHECK_OUT-start)/3600000);
    record.WORK_DURATION=Math.round(hours*100)/100;
    btosUpdateRecord_('ATTENDANCE','ATTENDANCE_ID',record.ATTENDANCE_ID,record);
    btosAudit_(employee.EMAIL,'CHECK_OUT','ATTENDANCE',record.ATTENDANCE_ID,'Attendance check-out recorded.');
    return {success:true,workDuration:record.WORK_DURATION};
  });
}
function submitDailyReport(payload) {
  return btosWithLock_(function() {
  var employee=btosRequire_('DAILY_REPORTS','CREATE'), id=btosId_('REPORT');
  var work=btosText_(payload.workCompleted,3000); if(!work) throw new Error('Work completed is required.');
  btosAppend_('DAILY_REPORTS',{REPORT_ID:id,EMPLOYEE_ID:employee.EMPLOYEE_ID,REPORT_DATE:Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd'),WORK_COMPLETED:work,CHALLENGES:btosText_(payload.challenges,2000),NEXT_DAY_PLAN:btosText_(payload.nextDayPlan,2000),SUBMITTED_AT:new Date()});
  btosAudit_(employee.EMAIL,'CREATE','DAILY_REPORTS',id,'Daily report submitted.');
  return {success:true,reportId:id};

  });
}
function requestLeave(payload) {
  var employee=btosRequire_('LEAVE','CREATE');
  var fromDate=btosIsoDate_(payload.fromDate,'leave start date',true);
  var toDate=btosIsoDate_(payload.toDate,'leave end date',true);
  btosValidateDateRange_(fromDate,toDate);
  var reason=btosText_(payload.reason,1500);if(!reason)throw new Error('Leave reason is required.');
  return btosWithLock_(function(){
    var conflict=btosRows_('LEAVE_REQUESTS').some(function(row){
      if(String(row.EMPLOYEE_ID)!==String(employee.EMPLOYEE_ID)) return false;
      var status=String(row.STATUS||'').toUpperCase();
      if(status!=='PENDING'&&status!=='APPROVED') return false;
      var existingFrom=String(row.FROM_DATE||'').slice(0,10), existingTo=String(row.TO_DATE||'').slice(0,10);
      return existingFrom&&existingTo&&fromDate<=existingTo&&toDate>=existingFrom;
    });
    if(conflict) throw new Error('You already have a pending or approved leave request that overlaps these dates.');
    var id=btosId_('LEAVE');
    btosAppend_('LEAVE_REQUESTS',{REQUEST_ID:id,EMPLOYEE_ID:employee.EMPLOYEE_ID,FROM_DATE:fromDate,TO_DATE:toDate,REASON:reason,STATUS:'PENDING',APPROVED_BY:'',CREATED_AT:new Date()});
    btosAudit_(employee.EMAIL,'CREATE','LEAVE',id,'Leave request submitted.');
    return {success:true,requestId:id};
  });
}
function reviewLeave(requestId,status) {
  var actor=btosRequireAdmin_(), next=btosEnum_(status,['APPROVED','REJECTED'],'leave status');
  return btosWithLock_(function(){
    var row=btosFindById_('LEAVE_REQUESTS','REQUEST_ID',requestId);
    if(!row) throw new Error('Leave request not found.');
    if(String(row.STATUS).toUpperCase()!=='PENDING') throw new Error('Only pending leave requests can be reviewed.');
    row.STATUS=next; row.APPROVED_BY=actor;
    btosUpdateRecord_('LEAVE_REQUESTS','REQUEST_ID',requestId,row);
    btosNotifyEmployee_(row.EMPLOYEE_ID,'Leave request '+next.toLowerCase(), 'Your leave request from '+String(row.FROM_DATE).slice(0,10)+' to '+String(row.TO_DATE).slice(0,10)+' was '+next.toLowerCase()+'.');
    btosAudit_(actor,'REVIEW','LEAVE',requestId,'Leave request '+next.toLowerCase()+'.');
    return {success:true,status:next};
  });
}
function listLeaveRequests() {
  var actor=btosRequire_('LEAVE','VIEW'), rows=btosRows_('LEAVE_REQUESTS');
  if(!actor.IS_ADMIN) rows=rows.filter(function(r){return String(r.EMPLOYEE_ID)===String(actor.EMPLOYEE_ID);});
  return rows.map(btosSafeRecord_);
}

/* ACCOUNTS */
function saveInvoice(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('ACCOUNTS','CREATE'), totals=btosInvoiceTotals_(payload.amount,payload.gstRate||0), id=btosId_('INV');
  if(totals.amount<=0) throw new Error('Invoice amount must be greater than zero.');
  var client=btosText_(payload.clientName,150); if(!client) throw new Error('Client name is required.');
  var issueDate=btosIsoDate_(payload.issueDate||Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd'),'invoice issue date',true);
  var dueDate=btosIsoDate_(payload.dueDate,'invoice due date',false);
  if(dueDate&&dueDate<issueDate)throw new Error('Invoice due date cannot be earlier than its issue date.');
  var projectId=btosText_(payload.projectId,80);
  if(projectId&&!btosFindById_('PROJECTS','PROJECT_ID',projectId))throw new Error('Selected project does not exist.');
  btosAppend_('INVOICES',{INVOICE_ID:id,CLIENT_NAME:client,PROJECT_ID:projectId,AMOUNT:totals.amount,GST_AMOUNT:totals.gstAmount,TOTAL_AMOUNT:totals.totalAmount,ISSUE_DATE:issueDate,DUE_DATE:dueDate,STATUS:'UNPAID'});
  btosAudit_(actor.EMAIL,'CREATE','INVOICES',id,'Invoice created for '+client);
  return {success:true,invoiceId:id,totals:totals};

  });
}
function recordPayment(payload) {
  var actor=btosRequire_('ACCOUNTS','CREATE'), invoice=btosFindById_('INVOICES','INVOICE_ID',payload.invoiceId);
  if(!invoice) throw new Error('Invoice not found.');
  var amount=btosMoney_(payload.amount,'payment amount'); if(amount<=0) throw new Error('Payment amount must be greater than zero.');
  return btosWithLock_(function(){
    var paidBefore=btosRows_('PAYMENTS').filter(function(r){return String(r.INVOICE_ID)===String(payload.invoiceId);}).reduce(function(sum,r){return sum+Number(r.AMOUNT||0);},0);
    var total=Number(invoice.TOTAL_AMOUNT||0);
    if(paidBefore+amount>total+0.001) throw new Error('Payment exceeds the invoice’s remaining balance.');
    var id=btosId_('PAY');
    var paymentDate=btosIsoDate_(payload.paymentDate||Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd'),'payment date',true);
    btosAppend_('PAYMENTS',{PAYMENT_ID:id,INVOICE_ID:payload.invoiceId,AMOUNT:amount,PAYMENT_DATE:paymentDate,PAYMENT_METHOD:btosText_(payload.paymentMethod,50),REFERENCE:btosText_(payload.reference,150),STATUS:'RECORDED'});
    var paid=paidBefore+amount;
    invoice.STATUS=paid>=total-0.001?'PAID':(paid>0?'PARTIAL':'UNPAID');
    btosUpdateRecord_('INVOICES','INVOICE_ID',payload.invoiceId,invoice);
    btosAudit_(actor.EMAIL,'CREATE','PAYMENTS',id,'Payment recorded against invoice '+payload.invoiceId);
    return {success:true,paymentId:id,invoiceStatus:invoice.STATUS,remainingBalance:Math.max(0,Math.round((total-paid)*100)/100)};
  });
}
function saveExpense(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('ACCOUNTS','CREATE'), amount=btosMoney_(payload.amount,'expense amount');
  if(amount<=0) throw new Error('Expense amount must be greater than zero.');
  var category=btosText_(payload.category,100); if(!category) throw new Error('Expense category is required.');
  var id=btosId_('EXP');
  var expenseDate=btosIsoDate_(payload.expenseDate||Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd'),'expense date',true);
  btosAppend_('EXPENSES',{EXPENSE_ID:id,CATEGORY:category,DESCRIPTION:btosText_(payload.description,1000),AMOUNT:amount,EXPENSE_DATE:expenseDate,RECORDED_BY:actor.EMAIL,APPROVAL_STATUS:'PENDING'});
  btosAudit_(actor.EMAIL,'CREATE','EXPENSES',id,'Expense recorded.');
  return {success:true,expenseId:id};

  });
}
function getAccountsData() {
  btosRequire_('ACCOUNTS','VIEW');
  var invoices=btosRows_('INVOICES'),payments=btosRows_('PAYMENTS'),expenses=btosRows_('EXPENSES'),paidByInvoice={};
  payments.forEach(function(payment){
    var id=String(payment.INVOICE_ID||'');
    paidByInvoice[id]=(paidByInvoice[id]||0)+Number(payment.AMOUNT||0);
  });
  var outstanding=invoices.reduce(function(total,invoice){
    var remaining=Math.max(0,Number(invoice.TOTAL_AMOUNT||0)-(paidByInvoice[String(invoice.INVOICE_ID)]||0));
    return total+Math.round(remaining*100)/100;
  },0);
  return {invoices:invoices.map(btosSafeRecord_),payments:payments.map(btosSafeRecord_),expenses:expenses.map(btosSafeRecord_),outstanding:Math.round(outstanding*100)/100};
}

/* ANNOUNCEMENTS AND NOTIFICATIONS */
function publishAnnouncement(payload) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(), title=btosText_(payload.title,160), message=btosText_(payload.message,4000);
  if(!title||!message) throw new Error('Announcement title and message are required.');
  var id=btosId_('ANN');
  btosAppend_('ANNOUNCEMENTS',{ANNOUNCEMENT_ID:id,TITLE:title,MESSAGE:message,CREATED_BY:actor,CREATED_AT:new Date(),STATUS:'PUBLISHED'});
  btosRows_('EMPLOYEES').filter(function(e){return String(e.STATUS).toUpperCase()==='ACTIVE';}).forEach(function(e){btosAppend_('NOTIFICATIONS',{NOTIFICATION_ID:btosId_('NOT'),EMPLOYEE_ID:e.EMPLOYEE_ID,TITLE:title,MESSAGE:message,IS_READ:false,CREATED_AT:new Date()});});
  btosAudit_(actor,'PUBLISH','ANNOUNCEMENTS',id,'Company announcement published.');
  return {success:true,announcementId:id};

  });
}
function getAnnouncements() {
  btosRequire_('ANNOUNCEMENTS','VIEW');
  return btosRows_('ANNOUNCEMENTS').filter(function(a){return String(a.STATUS).toUpperCase()==='PUBLISHED';}).reverse().map(btosSafeRecord_);
}
function getMyNotifications() {
  var employee=btosRequire_('ANNOUNCEMENTS','VIEW');
  return btosRows_('NOTIFICATIONS').filter(function(n){return String(n.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID);}).reverse().slice(0,100).map(btosSafeRecord_);
}
function markNotificationRead(notificationId) {
  return btosWithLock_(function() {
  var employee=btosRequire_('ANNOUNCEMENTS','VIEW'), row=btosFindById_('NOTIFICATIONS','NOTIFICATION_ID',notificationId);
  if(!row||String(row.EMPLOYEE_ID)!==String(employee.EMPLOYEE_ID)) throw new Error('Notification not found.');
  row.IS_READ=true; btosUpdateRecord_('NOTIFICATIONS','NOTIFICATION_ID',notificationId,row);
  return {success:true};

  });
}

/* DASHBOARD AND ANALYTICS */
function getDashboardData() {
  var employee=btosCurrentEmployee_(), isAdmin=!!employee.IS_ADMIN;
  function visible(name, field) {
    var rows=btosRows_(name);
    if(isAdmin) return rows;
    return rows.filter(function(r){return String(r[field]||'')===String(employee.EMPLOYEE_ID)||String(r.DEPARTMENT_ID||'')===String(employee.DEPARTMENT_ID||'');});
  }
  // Dashboard summaries follow exactly the same module permissions as their pages.
  var canTasks=isAdmin||btosHasPermission_(employee,'TASKS','VIEW');
  var canLeads=isAdmin||btosHasPermission_(employee,'LEADS','VIEW');
  var canProjects=isAdmin||btosHasPermission_(employee,'PROJECTS','VIEW');
  var canCalls=isAdmin||btosHasPermission_(employee,'CALLS','VIEW');
  var tasks=canTasks?btosRows_('TASKS').filter(function(task){return isAdmin||btosCanAccessTask_(employee,task);}):[];
  var leads=canLeads?visible('LEADS','ASSIGNED_TO'):[];
  var projects=canProjects?visible('PROJECTS','PROJECT_MANAGER'):[];
  var invoices=isAdmin?btosRows_('INVOICES'):[];
  var expenses=isAdmin?btosRows_('EXPENSES'):[];
  var now=Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd');
  var canViewAttendance=isAdmin||btosHasPermission_(employee,'ATTENDANCE','VIEW');
  var attendance=canViewAttendance?btosRows_('ATTENDANCE').filter(function(r){return String(r.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID)&&btosAttendanceDate_(r.DATE)===now;}):[];
  var calls=canCalls?visible('CALL_LOGS','EMPLOYEE_ID'):[];
  var callsToday=calls.filter(function(r){return String(r.CALL_DATE).slice(0,10)===now;}).length;
  return {
    employee:employee.FULL_NAME || 'Administrator',
    counts:{employees:isAdmin?btosRows_('EMPLOYEES').filter(function(e){return String(e.STATUS).toUpperCase()==='ACTIVE';}).length:null,leads:canLeads?leads.length:null,projects:canProjects?projects.length:null,tasks:canTasks?tasks.length:null,tasksOpen:canTasks?tasks.filter(function(t){return String(t.STATUS).toUpperCase()!=='DONE';}).length:null,callsToday:canCalls?callsToday:null,rooms:isAdmin?btosRows_('ROOMS').length:null},
    tasks:tasks.slice(-8).reverse().map(btosSafeRecord_),
    announcements:(isAdmin||btosHasPermission_(employee,'ANNOUNCEMENTS','VIEW'))?btosRows_('ANNOUNCEMENTS').filter(function(a){return String(a.STATUS).toUpperCase()==='PUBLISHED';}).slice(-5).reverse().map(btosSafeRecord_):[],
    attendance:canViewAttendance?attendance.some(function(r){return !r.CHECK_OUT;}):null,
    finance:isAdmin?{invoiced:invoices.reduce(function(s,r){return s+Number(r.TOTAL_AMOUNT||0);},0),expenses:expenses.reduce(function(s,r){return s+Number(r.AMOUNT||0);},0)}:null
  };
}
function getAnalyticsData() {
  var actor=btosRequire_('ANALYTICS','VIEW');
  if(!actor.IS_ADMIN) throw new Error('Company-wide analytics is restricted to administrators.');
  var employees=btosRows_('EMPLOYEES'),active=employees.filter(function(e){return String(e.STATUS).toUpperCase()==='ACTIVE';});
  var tasks=btosRows_('TASKS'), leads=btosRows_('LEADS'), attendance=btosRows_('ATTENDANCE'), invoices=btosRows_('INVOICES'), expenses=btosRows_('EXPENSES'), calls=btosRows_('CALL_LOGS'), projects=btosRows_('PROJECTS'), payments=btosRows_('PAYMENTS');
  var byStatus={},byLeadStatus={},byProjectStatus={};
  tasks.forEach(function(t){var key=String(t.STATUS||'UNKNOWN');byStatus[key]=(byStatus[key]||0)+1;});
  leads.forEach(function(l){var key=String(l.STATUS||'UNKNOWN');byLeadStatus[key]=(byLeadStatus[key]||0)+1;});
  projects.forEach(function(p){var key=String(p.STATUS||'UNKNOWN');byProjectStatus[key]=(byProjectStatus[key]||0)+1;});
  var today=Utilities.formatDate(new Date(),BTOS.TIME_ZONE,'yyyy-MM-dd');
  var attendanceToday=attendance.filter(function(r){return String(r.DATE)===today;});
  var todayEmployees={};attendanceToday.forEach(function(r){todayEmployees[String(r.EMPLOYEE_ID)]=true;});
  var deptStats=btosRows_('DEPARTMENTS').filter(function(d){return String(d.STATUS).toUpperCase()==='ACTIVE';}).map(function(d){
    var members=active.filter(function(e){return String(e.DEPARTMENT_ID)===String(d.DEPARTMENT_ID);});
    var memberIds=members.map(function(e){return String(e.EMPLOYEE_ID);});
    var deptTasks=tasks.filter(function(t){return String(t.DEPARTMENT_ID)===String(d.DEPARTMENT_ID)||memberIds.indexOf(String(t.ASSIGNED_TO))>=0;});
    var done=deptTasks.filter(function(t){return String(t.STATUS).toUpperCase()==='DONE';}).length;
    var deptLeads=leads.filter(function(l){return memberIds.indexOf(String(l.ASSIGNED_TO))>=0;});
    var deptCalls=calls.filter(function(c){return memberIds.indexOf(String(c.EMPLOYEE_ID))>=0;});
    return {department:d.DEPARTMENT_NAME,employees:members.length,tasks:deptTasks.length,tasksDone:done,completionRate:deptTasks.length?Math.round(done/deptTasks.length*100):0,leads:deptLeads.length,calls:deptCalls.length,checkedIn:members.filter(function(e){return !!todayEmployees[String(e.EMPLOYEE_ID)];}).length};
  });
  var invoiced=invoices.reduce(function(s,r){return s+Number(r.TOTAL_AMOUNT||0);},0);
  var paid=payments.reduce(function(s,r){return s+Number(r.AMOUNT||0);},0);
  var expenseTotal=expenses.reduce(function(s,r){return s+Number(r.AMOUNT||0);},0);
  return {
    employees:employees.length,activeEmployees:active.length,taskCount:tasks.length,taskStatus:byStatus,leadStatus:byLeadStatus,projectStatus:byProjectStatus,
    attendanceRows:attendance.length,attendanceToday:attendanceToday.length,calls:calls.length,callsToday:calls.filter(function(c){return String(c.CALL_DATE).slice(0,10)===today;}).length,
    tasksDone:byStatus.DONE||0,taskCompletionRate:tasks.length?Math.round((byStatus.DONE||0)/tasks.length*100):0,
    projectsActive:projects.filter(function(p){return String(p.STATUS).toUpperCase()==='ACTIVE';}).length,
    leadsWon:leads.filter(function(l){return String(l.STATUS).toUpperCase()==='WON';}).length,
    invoiced:invoiced,paid:paid,outstanding:Math.max(0,Math.round((invoiced-paid)*100)/100),expenses:expenseTotal,netAfterExpenses:paid-expenseTotal,
    departments:deptStats
  };
}

/* Generic read API for modules with defined access policy. */
function getModuleRows(moduleName) {
  var map={LEADS:'LEADS',CALLS:'CALL_LOGS',PROJECTS:'PROJECTS',TASKS:'TASKS',ATTENDANCE:'ATTENDANCE',ANNOUNCEMENTS:'ANNOUNCEMENTS',ROOMS:'ROOMS'};
  var module=btosEnum_(moduleName,Object.keys(map),'module');
  var employee=btosRequire_(module,'VIEW'), rows=btosRows_(map[module]);
  if(employee.IS_ADMIN) return rows.map(btosSafeRecord_);
  if(module==='ROOMS') return getRooms();
  if(module==='ANNOUNCEMENTS') rows=rows.filter(function(r){return String(r.STATUS).toUpperCase()==='PUBLISHED';});
  else if(module==='LEADS') rows=rows.filter(function(r){return String(r.ASSIGNED_TO)===String(employee.EMPLOYEE_ID);});
  else if(module==='CALLS') rows=rows.filter(function(r){return String(r.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID);});
  else if(module==='PROJECTS') rows=rows.filter(function(r){return String(r.PROJECT_MANAGER)===String(employee.EMPLOYEE_ID);});
  else if(module==='TASKS') rows=rows.filter(function(task){return btosCanAccessTask_(employee,task);});
  else if(module==='ATTENDANCE') rows=rows.filter(function(r){return String(r.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID);});
  return rows.map(btosSafeRecord_);
}

function getMyDailyReports() {
  var employee=btosRequire_('DAILY_REPORTS','VIEW'),rows=btosRows_('DAILY_REPORTS');
  if(!employee.IS_ADMIN) rows=rows.filter(function(r){return String(r.EMPLOYEE_ID)===String(employee.EMPLOYEE_ID);});
  return rows.slice(-100).reverse().map(btosSafeRecord_);
}
function setDepartmentStatus(departmentId,status) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(),id=btosText_(departmentId,80),next=btosEnum_(status,['ACTIVE','INACTIVE'],'department status');
  var department=btosFindById_('DEPARTMENTS','DEPARTMENT_ID',id);
  if(!department) throw new Error('Department not found.');
  if(next==='INACTIVE'&&btosRows_('EMPLOYEES').some(function(e){return String(e.DEPARTMENT_ID)===id&&String(e.STATUS).toUpperCase()==='ACTIVE';})) throw new Error('Move or deactivate active employees before deactivating this department.');
  department.STATUS=next;btosUpdateRecord_('DEPARTMENTS','DEPARTMENT_ID',id,department);
  btosAudit_(actor,'STATUS_CHANGE','DEPARTMENTS',id,'Department status changed to '+next);
  return {success:true,status:next};

  });
}
function setRoleStatus(roleId,status) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(),id=btosText_(roleId,80),next=btosEnum_(status,['ACTIVE','INACTIVE'],'role status');
  var role=btosFindById_('ROLES','ROLE_ID',id);
  if(!role) throw new Error('Role not found.');
  if(String(role.ROLE_NAME).toLowerCase()==='super administrator') throw new Error('The reserved Super Administrator role cannot be deactivated.');
  if(next==='INACTIVE'&&btosRows_('EMPLOYEES').some(function(e){return String(e.ROLE_ID)===id&&String(e.STATUS).toUpperCase()==='ACTIVE';})) throw new Error('Reassign active employees before deactivating this role.');
  role.STATUS=next;btosUpdateRecord_('ROLES','ROLE_ID',id,role);
  btosAudit_(actor,'STATUS_CHANGE','ROLES',id,'Role status changed to '+next);
  return {success:true,status:next};

  });
}

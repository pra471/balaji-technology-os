/** Remove an explicit Drive permission and verify that the direct grant is gone. */
function btosRemoveDriveAccess_(file,email) {
  if(typeof file.getAccess==='function'&&typeof file.revokePermissions==='function') {
    var before=file.getAccess(email),kind=String(before||'NONE').toUpperCase();
    if(!before||kind==='NONE') return false;
    file.revokePermissions(email);
    var after=file.getAccess(email);
    if(after&&String(after).toUpperCase()!=='NONE') throw new Error('Direct Drive permission remains after revocation ('+String(after)+').');
    return true;
  }
  // Test doubles and older Drive adapters may not expose the verification methods.
  file.removeViewer(email);
  return true;
}

/** Advanced workspace features and administration read models. */

function seedBtosRoleDefaults() {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_();
  var defaults={
    'Employee':[
      'ROOMS.VIEW','ROOMS.CREATE','TASKS.VIEW','TASKS.EDIT',
      'ATTENDANCE.VIEW','ATTENDANCE.CREATE','DAILY_REPORTS.VIEW','DAILY_REPORTS.CREATE',
      'LEAVE.VIEW','LEAVE.CREATE','ANNOUNCEMENTS.VIEW'
    ],
    'Department Manager':[
      'ROOMS.VIEW','ROOMS.CREATE','TASKS.VIEW','TASKS.CREATE','TASKS.EDIT','TASKS.ASSIGN',
      'ATTENDANCE.VIEW','ATTENDANCE.CREATE','DAILY_REPORTS.VIEW','DAILY_REPORTS.CREATE',
      'LEAVE.VIEW','LEAVE.CREATE','ANNOUNCEMENTS.VIEW',
      'LEADS.VIEW','LEADS.CREATE','LEADS.EDIT','CALLS.VIEW','CALLS.CREATE','PROJECTS.VIEW','PROJECTS.CREATE','PROJECTS.EDIT'
    ],
    'Sales Executive':[
      'ROOMS.VIEW','ROOMS.CREATE','TASKS.VIEW','TASKS.EDIT','ATTENDANCE.VIEW','ATTENDANCE.CREATE',
      'DAILY_REPORTS.VIEW','DAILY_REPORTS.CREATE','LEAVE.VIEW','LEAVE.CREATE','ANNOUNCEMENTS.VIEW',
      'LEADS.VIEW','LEADS.CREATE','LEADS.EDIT','CALLS.VIEW','CALLS.CREATE'
    ],
    'Accounts Officer':[
      'ROOMS.VIEW','ROOMS.CREATE','TASKS.VIEW','TASKS.EDIT','ATTENDANCE.VIEW','ATTENDANCE.CREATE',
      'DAILY_REPORTS.VIEW','DAILY_REPORTS.CREATE','LEAVE.VIEW','LEAVE.CREATE','ANNOUNCEMENTS.VIEW',
      'ACCOUNTS.VIEW','ACCOUNTS.CREATE'
    ],
    'Software Developer':[
      'ROOMS.VIEW','ROOMS.CREATE','TASKS.VIEW','TASKS.CREATE','TASKS.EDIT','ATTENDANCE.VIEW','ATTENDANCE.CREATE',
      'DAILY_REPORTS.VIEW','DAILY_REPORTS.CREATE','LEAVE.VIEW','LEAVE.CREATE','ANNOUNCEMENTS.VIEW',
      'PROJECTS.VIEW','PROJECTS.CREATE','PROJECTS.EDIT'
    ],
    'Data Collection Associate':[
      'ROOMS.VIEW','ROOMS.CREATE','TASKS.VIEW','TASKS.EDIT','ATTENDANCE.VIEW','ATTENDANCE.CREATE',
      'DAILY_REPORTS.VIEW','DAILY_REPORTS.CREATE','LEAVE.VIEW','LEAVE.CREATE','ANNOUNCEMENTS.VIEW',
      'LEADS.VIEW','LEADS.CREATE'
    ]
  };
  var roleSeeds=[
    ['Sales Executive','Lead outreach, qualification and follow-up'],
    ['Accounts Officer','Invoices, payments and expense operations'],
    ['Software Developer','Software project and task delivery'],
    ['Data Collection Associate','Client research and data entry']
  ];
  roleSeeds.forEach(function(seed){
    var exists=btosRows_('ROLES').some(function(r){return String(r.ROLE_NAME).toLowerCase()===seed[0].toLowerCase();});
    if(!exists) btosAppend_('ROLES',{ROLE_ID:btosId_('ROLE'),ROLE_NAME:seed[0],DESCRIPTION:seed[1],IS_SYSTEM_ROLE:true,STATUS:'ACTIVE',CREATED_AT:new Date()});
  });
  Object.keys(defaults).forEach(function(roleName) {
    var role=btosRows_('ROLES').filter(function(r){return String(r.ROLE_NAME).toLowerCase()===roleName.toLowerCase();})[0];
    if(!role) return;
    defaults[roleName].forEach(function(pair) {
      var pieces=pair.split('.'),moduleName=pieces[0],action=pieces[1];
      var permission=btosRows_('PERMISSIONS').filter(function(p){return String(p.MODULE).toUpperCase()===moduleName&&String(p.ACTION).toUpperCase()===action;})[0];
      if(!permission) {
        permission={PERMISSION_ID:btosId_('PERM'),MODULE:moduleName,ACTION:action,DESCRIPTION:action+' '+moduleName.toLowerCase()};
        btosAppend_('PERMISSIONS',permission);
      }
      var existing=btosRows_('ROLE_PERMISSIONS').filter(function(link){return String(link.ROLE_ID)===String(role.ROLE_ID)&&String(link.PERMISSION_ID)===String(permission.PERMISSION_ID);})[0];
      if(!existing) btosAppend_('ROLE_PERMISSIONS',{ROLE_PERMISSION_ID:btosId_('RP'),ROLE_ID:role.ROLE_ID,PERMISSION_ID:permission.PERMISSION_ID,GRANTED:true});
    });
  });
  btosAudit_(actor,'SEED','SETTINGS','ROLE_DEFAULTS','Default employee and department manager permissions checked.');
  return {success:true};
  });
}

function getRolePermissionData() {
  btosRequireAdmin_();
  return {roles:btosRows_('ROLES'),permissions:btosRows_('PERMISSIONS'),rolePermissions:btosRows_('ROLE_PERMISSIONS')};
}
function getAuditLogs(limit) {
  btosRequireAdmin_();
  var rows=btosRows_('AUDIT_LOG');
  rows.sort(function(a,b){return new Date(b.TIMESTAMP)-new Date(a.TIMESTAMP);});
  return rows.slice(0,Math.min(250,Math.max(1,Number(limit)||100))).map(btosSafeRecord_);
}
function listRoomMeetings(roomId) {
  var employee=btosRequire_('ROOMS','VIEW');
  if(!btosCanAccessRoom_(employee,roomId)) throw new Error('You are not a member of this private room.');
  return btosRows_('MEETINGS').filter(function(m){return String(m.ROOM_ID)===String(roomId);}).map(btosSafeRecord_);
}
function saveMeetingNotes(payload) {
  return btosWithLock_(function() {
  var employee=btosRequire_('ROOMS','CREATE');
  if(!btosHasPermission_(employee,'ROOMS','VIEW')) throw new Error('Room view permission required.');
  var meeting=btosFindById_('MEETINGS','MEETING_ID',payload.meetingId);
  if(!meeting||!btosCanAccessRoom_(employee,meeting.ROOM_ID)) throw new Error('Meeting not found or room access denied.');
  var id=btosId_('NOTE');
  btosAppend_('MEETING_NOTES',{NOTE_ID:id,MEETING_ID:meeting.MEETING_ID,NOTES:btosText_(payload.notes,5000),ACTION_ITEMS:btosText_(payload.actionItems,3000),CREATED_BY:employee.EMAIL,CREATED_AT:new Date()});
  btosAudit_(employee.EMAIL,'CREATE','MEETING_NOTES',id,'Meeting notes saved.');
  return {success:true,noteId:id};

  });
}
function listMeetingNotes(meetingId) {
  var employee=btosRequire_('ROOMS','VIEW'), meeting=btosFindById_('MEETINGS','MEETING_ID',meetingId);
  if(!meeting||!btosCanAccessRoom_(employee,meeting.ROOM_ID)) throw new Error('Meeting not found or room access denied.');
  return btosRows_('MEETING_NOTES').filter(function(n){return String(n.MEETING_ID)===String(meetingId);}).map(btosSafeRecord_);
}
function uploadRoomAttachment(payload) {
  var employee=btosRequire_('ROOMS','CREATE');
  if(!btosHasPermission_(employee,'ROOMS','VIEW')) throw new Error('Room view permission is required to upload attachments.');
  var roomId=btosText_(payload.roomId,80);
  if(!btosCanAccessRoom_(employee,roomId)) throw new Error('You are not a member of this private room.');
  var folderId=PropertiesService.getScriptProperties().getProperty('BTOS_ROOM_FILES_FOLDER_ID');
  if(!folderId) throw new Error('Room files folder is not configured. Set BTOS_ROOM_FILES_FOLDER_ID in Script Properties.');
  var base64=String(payload.base64||'');
  if(!base64||base64.length>8*1024*1024) throw new Error('File is empty or exceeds the 6 MB upload limit.');
  var mime=String(payload.mimeType||'application/octet-stream');
  if(!/^(application\/pdf|image\/(png|jpeg|webp)|text\/(plain|csv)|application\/(vnd\.openxmlformats-officedocument\.[a-z.]+|zip))$/i.test(mime)) throw new Error('Unsupported attachment type.');
  var blob=Utilities.newBlob(Utilities.base64Decode(base64),mime,btosText_(payload.fileName,150)||'room-attachment');
  var file=DriveApp.getFolderById(folderId).createFile(blob);
  var id=btosId_('MSG');
  try {
    btosWithLock_(function(){
      var current=btosRequire_('ROOMS','CREATE');
      if(!btosHasPermission_(current,'ROOMS','VIEW')||!btosCanAccessRoom_(current,roomId)) throw new Error('Room access changed before the upload completed.');
      btosShareRoomFile_(file,roomId);
      btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:id,ROOM_ID:roomId,EMPLOYEE_ID:current.EMPLOYEE_ID,MESSAGE:'Shared a file: '+file.getName(),ATTACHMENT_ID:file.getId(),CREATED_AT:new Date()});
      btosAudit_(current.EMAIL,'UPLOAD','ROOMS',id,'Room attachment uploaded and shared with authorised room members.');
    });
  } catch(error) {
    try { file.setTrashed(true); } catch(cleanupError) { Logger.log('Unpublished room attachment cleanup failed: '+cleanupError.message); }
    throw error;
  }
  return {success:true,messageId:id,fileName:file.getName()};
}
function getRoomMessagesDetailed(roomId) {
  var employee=btosRequire_('ROOMS','VIEW');
  if(!btosCanAccessRoom_(employee,roomId)) throw new Error('You are not a member of this private room.');
  return btosRows_('ROOM_MESSAGES').filter(function(m){return String(m.ROOM_ID)===String(roomId);}).slice(-100).map(function(m){
    var row=btosSafeRecord_(m);
    var sender=btosFindById_('EMPLOYEES','EMPLOYEE_ID',m.EMPLOYEE_ID);
    row.SENDER_NAME=sender?sender.FULL_NAME:(String(m.EMPLOYEE_ID)==='ADMIN'?'Administrator':String(m.EMPLOYEE_ID||'Employee'));
    if(m.ATTACHMENT_ID) {
      try {
        var file=DriveApp.getFileById(String(m.ATTACHMENT_ID));
        if(!employee.IS_ADMIN) file.addViewer(employee.EMAIL);
        row.ATTACHMENT_URL=file.getUrl();
        row.ATTACHMENT_UNAVAILABLE=false;
      } catch(error) {
        row.ATTACHMENT_URL='';
        row.ATTACHMENT_UNAVAILABLE=true;
        Logger.log('Room attachment could not be made available to an authorised member: '+error.message);
      }
    }
    return row;
  });
}
function updateProjectStatus(projectId,status) {
  return btosWithLock_(function() {
  var actor=btosRequire_('PROJECTS','EDIT'), project=btosFindById_('PROJECTS','PROJECT_ID',projectId);
  if(!project) throw new Error('Project not found.');
  if(!actor.IS_ADMIN&&String(project.PROJECT_MANAGER)!==String(actor.EMPLOYEE_ID)) throw new Error('You cannot update this project.');
  project.STATUS=btosEnum_(status,['PLANNED','ACTIVE','ON_HOLD','COMPLETED','CANCELLED'],'project status');
  btosUpdateRecord_('PROJECTS','PROJECT_ID',projectId,project);
  btosAudit_(actor.EMAIL,'STATUS_CHANGE','PROJECTS',projectId,'Project status changed to '+project.STATUS);
  return {success:true,status:project.STATUS};

  });
}
function approveExpense(expenseId,status) {
  var actor=btosRequireAdmin_(),next=btosEnum_(status,['APPROVED','REJECTED'],'expense approval status');
  return btosWithLock_(function(){
    var expense=btosFindById_('EXPENSES','EXPENSE_ID',expenseId);
    if(!expense) throw new Error('Expense not found.');
    if(String(expense.APPROVAL_STATUS).toUpperCase()!=='PENDING') throw new Error('Only pending expenses can be reviewed.');
    expense.APPROVAL_STATUS=next;
    btosUpdateRecord_('EXPENSES','EXPENSE_ID',expenseId,expense);
    btosAudit_(actor,'APPROVAL','EXPENSES',expenseId,'Expense '+next.toLowerCase()+'.');
    return {success:true,status:next};
  });
}
function addTaskComment(taskId,comment) {
  return btosWithLock_(function() {
  var employee=btosRequire_('TASKS','EDIT'),task=btosFindById_('TASKS','TASK_ID',taskId);
  if(!task) throw new Error('Task not found.');
  if(!btosCanAccessTask_(employee,task)) throw new Error('Task access denied.');
  var text=btosText_(comment,2000);if(!text) throw new Error('Comment cannot be empty.');
  var id=btosId_('TC');
  btosAppend_('TASK_COMMENTS',{COMMENT_ID:id,TASK_ID:taskId,EMPLOYEE_ID:employee.EMPLOYEE_ID,COMMENT:text,CREATED_AT:new Date()});
  btosAudit_(employee.EMAIL,'COMMENT','TASKS',taskId,'Task comment added.');
  return {success:true,commentId:id};

  });
}
function listTaskComments(taskId) {
  var employee=btosRequire_('TASKS','VIEW'),task=btosFindById_('TASKS','TASK_ID',taskId);
  if(!task||!btosCanAccessTask_(employee,task)) throw new Error('Task access denied.');
  return btosRows_('TASK_COMMENTS').filter(function(r){return String(r.TASK_ID)===String(taskId);}).map(btosSafeRecord_);
}

function btosEnsureRoomDepartmentColumn_() {
  var sheet=getBtosSheet_('ROOMS'),headers=btosHeaders_(sheet);
  if(headers.indexOf('DEPARTMENT_ID')<0) {
    var col=headers.length+1;
    sheet.getRange(1,col).setValue('DEPARTMENT_ID').setBackground('#382F30').setFontColor('#F1EAE4').setFontWeight('bold');
    sheet.setColumnWidth(col,160);
  }
}
function btosShareRoomFile_(file,roomId) {
  var room=btosFindById_('ROOMS','ROOM_ID',roomId);
  if(!room) throw new Error('Room not found.');
  var employees=btosRows_('EMPLOYEES').filter(function(e){
    return String(e.STATUS).toUpperCase()==='ACTIVE' && btosHasPermission_(e,'ROOMS','VIEW');
  });
  var memberEmails=[];
  if(String(room.ACCESS_TYPE).toUpperCase()==='COMPANY') memberEmails=employees.map(function(e){return e.EMAIL;});
  else if(String(room.ACCESS_TYPE).toUpperCase()==='DEPARTMENT') memberEmails=employees.filter(function(e){return String(e.DEPARTMENT_ID)===String(room.DEPARTMENT_ID);}).map(function(e){return e.EMAIL;});
  else memberEmails=btosRows_('ROOM_MEMBERS').filter(function(m){return String(m.ROOM_ID)===String(roomId)&&String(m.STATUS).toUpperCase()==='ACTIVE';}).map(function(m){
    var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',m.EMPLOYEE_ID);
    return employee && String(employee.STATUS).toUpperCase()==='ACTIVE' && btosHasPermission_(employee,'ROOMS','VIEW') ? employee.EMAIL : '';
  }).filter(Boolean);
  var failures=0;
  memberEmails.forEach(function(email){
    try { file.addViewer(email); }
    catch(error) { failures++; Logger.log('Could not share room attachment with an authorised room member: '+error.message); }
  });
  if(failures) throw new Error('The attachment could not be shared with '+failures+' authorised room member(s). Check the Drive folder sharing policy and retry.');
  return {success:true,sharedWith:memberEmails.length};
}

/** Revokes direct Drive access when an employee loses a room-view entitlement or scope. */
function btosRevokeRoomFileAccessForEmail_(email,roomId) {
  var address=String(email||'').trim().toLowerCase();
  if(!address) return;
  var ids=btosRows_('ROOM_MESSAGES').filter(function(m){return !!m.ATTACHMENT_ID&&(!roomId||String(m.ROOM_ID)===String(roomId));}).map(function(m){return String(m.ATTACHMENT_ID);});
  var failures=[];
  ids.filter(function(id,index){return ids.indexOf(id)===index;}).forEach(function(id){
    try { btosRemoveDriveAccess_(DriveApp.getFileById(id),address); }
    catch(error) { failures.push(id);Logger.log('Room file access revocation failed for '+address+': '+error.message); }
  });
  if(failures.length) throw new Error('BTOS could not verify removal of room-file access for '+failures.length+' file(s). The membership or permission change was not saved. Resolve Drive sharing manually and retry.');
}

function btosRevokeRoomFileAccessForRole_(roleId) {
  btosRows_('EMPLOYEES').filter(function(e){
    return String(e.ROLE_ID)===String(roleId);
  }).forEach(function(e){btosRevokeRoomFileAccessForEmail_(e.EMAIL);});
}

/** Revokes direct Drive access to an employee's own call recordings. */
function btosRevokeCallRecordingAccessForEmail_(email) {
  var address=String(email||'').trim().toLowerCase();
  if(!address) return;
  var ids=btosRows_('RECORDINGS').filter(function(r){return !!r.DRIVE_FILE_ID;}).map(function(r){return String(r.DRIVE_FILE_ID);});
  var failures=[];
  ids.filter(function(id,index){return ids.indexOf(id)===index;}).forEach(function(id){
    try { btosRemoveDriveAccess_(DriveApp.getFileById(id),address); }
    catch(error) { failures.push(id);Logger.log('Recording access revocation failed for '+address+': '+error.message); }
  });
  if(failures.length) throw new Error('BTOS could not verify removal of recording access for '+failures.length+' file(s). The permission change was not saved. Resolve Drive sharing manually and retry.');
}

function btosRevokeCallRecordingAccessForRole_(roleId) {
  btosRows_('EMPLOYEES').filter(function(e){
    return String(e.ROLE_ID)===String(roleId);
  }).forEach(function(e){btosRevokeCallRecordingAccessForEmail_(e.EMAIL);});
}


/** Creates restricted-by-default company Drive folders once; no public sharing is enabled. */
function initializeBtosDriveFolders() {
  var actor=btosRequireAdmin_(),properties=PropertiesService.getScriptProperties();
  var folders=[
    {property:'BTOS_EMPLOYEE_PHOTOS_FOLDER_ID',name:'BTOS - Employee Photos'},
    {property:'BTOS_ROOM_FILES_FOLDER_ID',name:'BTOS - Department Room Files'},
    {property:'BTOS_RECORDINGS_FOLDER_ID',name:'BTOS - Call Recordings'}
  ];
  var result={};
  folders.forEach(function(item){
    var id=properties.getProperty(item.property),folder=null;
    if(id) {
      try { folder=DriveApp.getFolderById(id); }
      catch(error) { folder=null; }
    }
    if(!folder) folder=DriveApp.createFolder(item.name);
    // Files inherit folder-level general access. Keep these roots private and prevent editors from resharing.
    folder.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
    folder.setShareableByEditors(false);
    if(String(folder.getSharingAccess())!=='PRIVATE') throw new Error('Drive folder '+item.name+' is not restricted to individual access.');
    properties.setProperty(item.property,folder.getId());
    result[item.property]={
      name:folder.getName(),id:folder.getId(),url:folder.getUrl(),
      ownerEmail:folder.getOwner()?folder.getOwner().getEmail():'',
      sharingAccess:String(folder.getSharingAccess()),sharingPermission:String(folder.getSharingPermission()),
      shareableByEditors:folder.isShareableByEditors(),
      directEditors:folder.getEditors().map(function(user){return user.getEmail();}),
      directViewers:folder.getViewers().map(function(user){return user.getEmail();})
    };
  });
  btosAudit_(actor,'INITIALIZE','SETTINGS','DRIVE_FOLDERS','Configured restricted company Drive folders.');
  return {success:true,folders:result,sharing:'Restricted by default; individual files are shared only with authorised users.'};
}
function getBtosDriveFolderStatus() {
  btosRequireAdmin_();
  var p=PropertiesService.getScriptProperties(),result={};
  [
    ['BTOS_EMPLOYEE_PHOTOS_FOLDER_ID','Employee photos'],
    ['BTOS_ROOM_FILES_FOLDER_ID','Room files'],
    ['BTOS_RECORDINGS_FOLDER_ID','Call recordings']
  ].forEach(function(item){
    var id=p.getProperty(item[0]),exists=false,name='';
    var sharingAccess='',sharingPermission='',shareableByEditors=null;
    if(id) {
      try {
        var f=DriveApp.getFolderById(id);exists=true;name=f.getName();
        sharingAccess=String(f.getSharingAccess());sharingPermission=String(f.getSharingPermission());
        shareableByEditors=f.isShareableByEditors();
      } catch(error) {}
    }
    var ownerEmail='',directEditors=[],directViewers=[];
    if(exists) {
      try {
        ownerEmail=f.getOwner()?f.getOwner().getEmail():'';
        directEditors=f.getEditors().map(function(user){return user.getEmail();});
        directViewers=f.getViewers().map(function(user){return user.getEmail();});
      } catch(error) {}
    }
    result[item[0]]={label:item[1],configured:exists,name:name,ownerEmail:ownerEmail,sharingAccess:sharingAccess,sharingPermission:sharingPermission,shareableByEditors:shareableByEditors,directEditors:directEditors,directViewers:directViewers,restricted:exists&&sharingAccess==='PRIVATE'&&shareableByEditors===false};
  });
  return result;
}

function getRoomMembers(roomId) {
  btosRequireAdmin_();
  var room=btosFindById_('ROOMS','ROOM_ID',roomId);
  if(!room) throw new Error('Room not found.');
  return btosRows_('ROOM_MEMBERS').filter(function(m){return String(m.ROOM_ID)===String(roomId)&&String(m.STATUS).toUpperCase()==='ACTIVE';}).map(function(m){
    var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',m.EMPLOYEE_ID);
    return {MEMBERSHIP_ID:m.MEMBERSHIP_ID,EMPLOYEE_ID:m.EMPLOYEE_ID,FULL_NAME:employee?employee.FULL_NAME:'Unknown employee',EMAIL:employee?employee.EMAIL:'',DEPARTMENT_ID:employee?employee.DEPARTMENT_ID:'',MEMBER_ROLE:m.MEMBER_ROLE};
  });
}
function removeRoomMember(roomId,employeeId) {
  return btosWithLock_(function() {
  var actor=btosRequireAdmin_(),room=btosFindById_('ROOMS','ROOM_ID',roomId);
  if(!room||String(room.STATUS).toUpperCase()!=='ACTIVE') throw new Error('Active room not found.');
  if(String(room.ACCESS_TYPE).toUpperCase()!=='PRIVATE') throw new Error('Company and department room access is determined by scope, not individual membership removal.');
  var membership=btosRows_('ROOM_MEMBERS').filter(function(m){return String(m.ROOM_ID)===String(roomId)&&String(m.EMPLOYEE_ID)===String(employeeId)&&String(m.STATUS).toUpperCase()==='ACTIVE';})[0];
  if(!membership) throw new Error('Active room membership not found.');
  var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',employeeId);
  if(employee) btosRevokeRoomFileAccessForEmail_(employee.EMAIL,roomId);
  membership.STATUS='INACTIVE';
  btosUpdateRecord_('ROOM_MEMBERS','MEMBERSHIP_ID',membership.MEMBERSHIP_ID,membership);
  btosAudit_(actor,'REMOVE_MEMBER','ROOMS',roomId,'Member removed from private room: '+employeeId);
  return {success:true};

  });
}

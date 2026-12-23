/**
 * BALAJI TECHNOLOGY OS — Apps Script entry points.
 * Existing 26-sheet schema retained; setupDatabase_() is safe to rerun from the editor.
 */
function btosRpc(sessionToken,methodName,args){
 var email=btosResolveSessionEmail_(sessionToken);
 var handlers={'btosSeedSystem':btosSeedSystem,'addRoomMember':addRoomMember,'addTaskComment':addTaskComment,'approveExpense':approveExpense,'checkIn':checkIn,'checkOut':checkOut,'createRoomMeeting':createRoomMeeting,'getAccountsData':getAccountsData,'getAnalyticsData':getAnalyticsData,'getAnnouncements':getAnnouncements,'getAuditLogs':getAuditLogs,'getBtosBootstrap':getBtosBootstrap,'getBtosDriveFolderStatus':getBtosDriveFolderStatus,'getDashboardData':getDashboardData,'getEmployeeManagementData':getEmployeeManagementData,'getLeads':getLeads,'getMyAttendance':getMyAttendance,'getMyDailyReports':getMyDailyReports,'getMyNotificationsWithCount':getMyNotificationsWithCount,'getRolePermissionData':getRolePermissionData,'getRoomMembers':getRoomMembers,'getRoomMessagesDetailed':getRoomMessagesDetailed,'getRooms':getRooms,'initializeBtosDriveFolders':initializeBtosDriveFolders,'listCallLogs':listCallLogs,'listDepartmentEmployeesForTaskAssignment':listDepartmentEmployeesForTaskAssignment,'listEmployeesForAssignment':listEmployeesForAssignment,'listLeaveRequests':listLeaveRequests,'listMeetingNotes':listMeetingNotes,'listProjects':listProjects,'listRecordings':listRecordings,'listRoomMeetings':listRoomMeetings,'listTaskComments':listTaskComments,'listTasks':listTasks,'logCall':logCall,'markNotificationRead':markNotificationRead,'postRoomMessage':postRoomMessage,'publishAnnouncement':publishAnnouncement,'recordPayment':recordPayment,'removeRoomMember':removeRoomMember,'requestLeave':requestLeave,'reviewLeave':reviewLeave,'reviewRecording':reviewRecording,'runBtosDiagnostics':runBtosDiagnostics,'saveDepartment':saveDepartment,'saveEmployee':saveEmployee,'saveExpense':saveExpense,'saveInvoice':saveInvoice,'saveLead':saveLead,'saveMeetingNotes':saveMeetingNotes,'saveProject':saveProject,'saveRole':saveRole,'saveRoom':saveRoom,'saveTask':saveTask,'seedBtosRoleDefaults':seedBtosRoleDefaults,'setDepartmentStatus':setDepartmentStatus,'setRoleStatus':setRoleStatus,'setEmployeeStatus':setEmployeeStatus,'setRolePermission':setRolePermission,'submitDailyReport':submitDailyReport,'updateLead':updateLead,'updateLeadStatus':updateLeadStatus,'updateProject':updateProject,'updateProjectStatus':updateProjectStatus,'updateTask':updateTask,'updateTaskStatus':updateTaskStatus,'uploadCallRecording':uploadCallRecording,'uploadRoomAttachment':uploadRoomAttachment};
 methodName=String(methodName||'');
 if(!Object.prototype.hasOwnProperty.call(handlers,methodName)||typeof handlers[methodName]!=='function')throw new Error('This operation is not available.');
 if(args===undefined||args===null)args=[];
 if(!Array.isArray(args)||args.length>12)throw new Error('Invalid operation arguments.');
 var previous=BTOS_REQUEST_CONTEXT_;BTOS_REQUEST_CONTEXT_={email:email,authType:'EMAIL_OTP'};
 BTOS_REQUEST_DB_=null;BTOS_REQUEST_SHEETS_={};
 try{return handlers[methodName].apply(null,args);}finally{BTOS_REQUEST_CONTEXT_=previous||null;BTOS_REQUEST_DB_=null;BTOS_REQUEST_SHEETS_={};}
}
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(BTOS.APP_NAME)
    .addMetaTag('viewport','width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function setupDatabase_() {
  var properties=PropertiesService.getScriptProperties();
  var existingId=properties.getProperty(BTOS.DB_PROPERTY);
  if(existingId) {
    var existing=SpreadsheetApp.openById(existingId);
    Logger.log('Database already exists: '+existing.getUrl());
    return {created:false,databaseId:existingId,url:existing.getUrl()};
  }
  var database=SpreadsheetApp.create('BTOS_COMPANY_DATABASE');
  Object.keys(BTOS.SCHEMAS).forEach(function(name,index) {
    var sheet;
    if(index===0) { sheet=database.getSheets()[0]; sheet.setName(name); }
    else sheet=database.insertSheet(name);
    var headers=BTOS.SCHEMAS[name];
    sheet.getRange(1,1,1,headers.length).setValues([headers])
      .setBackground('#382F30').setFontColor('#F1EAE4').setFontWeight('bold').setWrap(true);
    sheet.setFrozenRows(1); sheet.setRowHeight(1,36); sheet.setTabColor('#9D8478');
    for(var col=1;col<=headers.length;col++) sheet.setColumnWidth(col,160);
  });
  database.getSheetByName('CONFIG').getRange(2,1,3,3).setValues([
    ['APP_NAME',BTOS.APP_NAME,'Application name'],
    ['APP_VERSION',BTOS.VERSION,'Application version'],
    ['TIMEZONE',BTOS.TIME_ZONE,'Company timezone']
  ]);
  properties.setProperty(BTOS.DB_PROPERTY,database.getId());
  Logger.log('DATABASE CREATED: '+database.getUrl());
  return {created:true,databaseId:database.getId(),url:database.getUrl()};
}

function initializeBtosSystem_() {
  var previous=BTOS_REQUEST_CONTEXT_;
  var actor=btosEditorActiveEmail_();
  BTOS_REQUEST_CONTEXT_={email:actor,authType:'EDITOR_BOOTSTRAP'};
  try {
    var foundation=initializeBtosFoundation_();
    var seeds=btosSeedSystem();
    var roleDefaults=seedBtosRoleDefaults();
    return {success:true,foundation:foundation,seeds:seeds,roleDefaults:roleDefaults};
  } finally {
    BTOS_REQUEST_CONTEXT_=previous||null;
  }
}

/** Safe runtime diagnostics. Only owner/admin can call this. */
function runBtosDiagnostics() {
  var actor=btosRequireAdmin_(), db=btosValidateDatabase_();
  var checks={
    database:db.valid,
    schema:Object.keys(BTOS.SCHEMAS).every(function(name){return !!getBtosDatabase_().getSheetByName(name);}),
    administrator:actor===btosAdminEmail_(),
    timezone:BTOS.TIME_ZONE==='Asia/Kolkata',
    identity:!!actor
  };
  return {success:Object.keys(checks).every(function(k){return checks[k];}),checks:checks,version:BTOS.VERSION};
}

function testCurrentUserIdentity_() {
  var active='';
  try { active=Session.getActiveUser().getEmail()||''; } catch(error) {}
  var effective='';
  try { effective=Session.getEffectiveUser().getEmail()||''; } catch(error) {}
  Logger.log('Active User Email: '+active);
  Logger.log('Effective User Email: '+effective);
  return {activeUserEmail:active,effectiveUserEmail:effective};
}

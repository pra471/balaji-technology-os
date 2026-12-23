
function updateLeadStatus(leadId,status) {
  return btosWithLock_(function() {
  var actor=btosRequire_('LEADS','EDIT'),lead=btosFindById_('LEADS','LEAD_ID',leadId);
  if(!lead) throw new Error('Lead not found.');
  if(!actor.IS_ADMIN&&String(lead.ASSIGNED_TO)!==String(actor.EMPLOYEE_ID)) throw new Error('You cannot update another employee’s lead.');
  lead.STATUS=btosEnum_(status,['NEW','CONTACTED','QUALIFIED','PROPOSAL','WON','LOST'],'lead status');
  btosUpdateRecord_('LEADS','LEAD_ID',leadId,lead);
  btosAudit_(actor.EMAIL,'STATUS_CHANGE','LEADS',leadId,'Lead status changed to '+lead.STATUS);
  return {success:true,status:lead.STATUS};

  });
}
function listDailyReports() {
  btosRequireAdmin_();
  return btosRows_('DAILY_REPORTS').slice(-250).reverse().map(btosSafeRecord_);
}
function listEmployeesForAssignment() {
  btosRequireAdmin_();
  return btosRows_('EMPLOYEES').filter(function(e){return String(e.STATUS).toUpperCase()==='ACTIVE';}).map(function(e){return {EMPLOYEE_ID:e.EMPLOYEE_ID,FULL_NAME:e.FULL_NAME,EMAIL:e.EMAIL,DEPARTMENT_ID:e.DEPARTMENT_ID};});
}

/** Department-scoped roster for users granted TASKS.ASSIGN. */
function listDepartmentEmployeesForTaskAssignment() {
  var actor=btosRequire_('TASKS','ASSIGN');
  return btosRows_('EMPLOYEES').filter(function(e){
    return String(e.STATUS).toUpperCase()==='ACTIVE'&&String(e.DEPARTMENT_ID)===String(actor.DEPARTMENT_ID);
  }).map(function(e){
    return {EMPLOYEE_ID:e.EMPLOYEE_ID,FULL_NAME:e.FULL_NAME,EMAIL:e.EMAIL,DEPARTMENT_ID:e.DEPARTMENT_ID};
  });
}
function getMyNotificationsWithCount() {
  var rows=getMyNotifications();
  return {items:rows,unread:rows.filter(function(r){return r.IS_READ!==true&&String(r.IS_READ).toUpperCase()!=='TRUE'&&String(r.IS_READ)!=='1';}).length};
}


/** Writes a notification for an active employee using their employee record ID. */
function btosNotifyEmployee_(employeeId,title,message) {
  var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',employeeId);
  if(!employee||String(employee.STATUS).toUpperCase()!=='ACTIVE') return false;
  btosAppend_('NOTIFICATIONS',{
    NOTIFICATION_ID:btosId_('NOT'),
    EMPLOYEE_ID:employee.EMPLOYEE_ID,
    TITLE:btosText_(title,160),
    MESSAGE:btosText_(message,1000),
    IS_READ:false,
    CREATED_AT:new Date()
  });
  return true;
}

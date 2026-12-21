/** Identity and role enforcement. Every public service checks permissions server-side. */
function btosActiveEmail_() {
  var email = '';
  try { email = Session.getActiveUser().getEmail(); } catch (error) {}
  email = String(email || '').trim().toLowerCase();
  if (!email) throw new Error('Google identity could not be verified. Access is denied.');
  return email;
}
function btosAdminEmail_() {
  var configured = PropertiesService.getScriptProperties().getProperty(BTOS.ADMIN_PROPERTY);
  return String(configured || BTOS.DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}
function btosIsAdmin_(email) { return String(email || '').toLowerCase() === btosAdminEmail_(); }
function btosRequireAdmin_() {
  var email = btosActiveEmail_();
  if (!btosIsAdmin_(email)) throw new Error('Administrator permission required.');
  return email;
}
function btosCurrentEmployee_() {
  var email = btosActiveEmail_();
  if (btosIsAdmin_(email)) return { EMPLOYEE_ID: 'ADMIN', FULL_NAME: 'Administrator', EMAIL: email, STATUS: 'ACTIVE', IS_ADMIN: true };
  var employee = btosRows_('EMPLOYEES').filter(function(row) {
    return String(row.EMAIL || '').trim().toLowerCase() === email && String(row.STATUS).toUpperCase() === 'ACTIVE';
  })[0];
  if (!employee) throw new Error('Your Google account is not registered as an active employee.');
  employee.IS_ADMIN = false;
  return employee;
}
function btosHasPermission_(employee, moduleName, action) {
  if (employee.IS_ADMIN) return true;
  var roles = btosRows_('ROLES');
  var role = roles.filter(function(row) { return String(row.ROLE_ID) === String(employee.ROLE_ID) && String(row.STATUS).toUpperCase() === 'ACTIVE'; })[0];
  if (!role) return false;
  if (String(role.ROLE_NAME).toLowerCase() === 'super administrator') return true;
  var permissions = btosRows_('PERMISSIONS');
  var rolePermissions = btosRows_('ROLE_PERMISSIONS');
  var permission = permissions.filter(function(row) {
    return String(row.MODULE).toUpperCase() === String(moduleName).toUpperCase() &&
      String(row.ACTION).toUpperCase() === String(action).toUpperCase();
  })[0];
  if (!permission) return false;
  return rolePermissions.some(function(row) {
    return String(row.ROLE_ID) === String(employee.ROLE_ID) &&
      String(row.PERMISSION_ID) === String(permission.PERMISSION_ID) &&
      (row.GRANTED === true || String(row.GRANTED).toUpperCase() === 'TRUE' || String(row.GRANTED) === '1');
  });
}
function btosRequire_(moduleName, action) {
  var employee = btosCurrentEmployee_();
  if (!btosHasPermission_(employee, moduleName, action)) throw new Error('You do not have permission to ' + action.toLowerCase() + ' ' + moduleName.toLowerCase() + '.');
  return employee;
}
function initializeBtosFoundation() {
  var actor = btosActiveEmail_();
  if (actor !== BTOS.DEFAULT_ADMIN_EMAIL && !btosIsAdmin_(actor)) throw new Error('Only the designated company administrator can initialize BTOS.');
  var validation = btosValidateDatabase_();
  PropertiesService.getScriptProperties().setProperty(BTOS.ADMIN_PROPERTY, BTOS.DEFAULT_ADMIN_EMAIL);
  btosEnsureEmployeePhotoColumn_();
  btosAudit_(actor, 'INITIALIZE', 'SETTINGS', 'FOUNDATION', 'Foundation validation completed; no existing rows were deleted.');
  return { success: true, administrator: BTOS.DEFAULT_ADMIN_EMAIL, database: validation.name, sheets: validation.sheetCount };
}
function getBtosFoundationStatus() {
  var actor = btosRequireAdmin_();
  var validation = btosValidateDatabase_();
  return { success: true, application: BTOS.APP_NAME, version: BTOS.VERSION, authenticatedAs: actor, database: validation.name, sheetCount: validation.sheetCount };
}

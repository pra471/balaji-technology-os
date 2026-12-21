/** Identity and role enforcement. Every service checks permissions server-side. */
var BTOS_REQUEST_CONTEXT_ = null;
function btosActiveEmail_() {
  var context = BTOS_REQUEST_CONTEXT_;
  var email = context && (context.authType === 'EMAIL_OTP' || context.authType === 'EDITOR_BOOTSTRAP') ? context.email : '';
  email = String(email || '').trim().toLowerCase();
  if (!email) throw new Error('A valid BTOS OTP session is required. Sign in again.');
  return email;
}
function btosEditorActiveEmail_() {
  var email = '';
  try { email = Session.getActiveUser().getEmail() || ''; } catch (error) {}
  email = String(email || '').trim().toLowerCase();
  if (!email) throw new Error('Google identity could not be verified. Access is denied.');
  return email;
}
function btosAdminEmail_() {
  var configured = PropertiesService.getScriptProperties().getProperty(BTOS.ADMIN_PROPERTY);
  return String(configured || '').trim().toLowerCase();
}
function btosIsAdmin_(email) {
  var configured = btosAdminEmail_();
  return !!configured && String(email || '').trim().toLowerCase() === configured;
}
function btosRequireAdmin_() {
  var email = btosActiveEmail_();
  if (!btosAdminEmail_()) throw new Error('Administrator is not configured. Run initializeBtosSystem_ from the Apps Script editor while signed into the intended company owner account.');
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
  // These areas expose company-wide employee, administration or analytics data.
  // They remain administrator-only even if a role-permission row is edited manually.
  var adminOnly = ['EMPLOYEES','ANALYTICS','SETTINGS'];
  if (adminOnly.indexOf(String(moduleName || '').toUpperCase()) >= 0) return false;
  var roles = btosRows_('ROLES');
  var role = roles.filter(function(row) { return String(row.ROLE_ID) === String(employee.ROLE_ID) && String(row.STATUS).toUpperCase() === 'ACTIVE'; })[0];
  if (!role) return false;
  // The reserved Super Administrator role is not a substitute for the configured
  // administrator identity. A manually edited employee row must never inherit admin.
  if (String(role.ROLE_NAME).toLowerCase() === 'super administrator') return false;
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
function initializeBtosFoundation_() {
  // This underscore-suffixed bootstrap is intentionally callable only from the
  // Apps Script editor, never from google.script.run.
  var actor = btosEditorActiveEmail_();
  var properties = PropertiesService.getScriptProperties();
  var configured = String(properties.getProperty(BTOS.ADMIN_PROPERTY) || '').trim().toLowerCase();
  if (configured && configured !== actor) throw new Error('Only the already configured company administrator can initialize BTOS.');
  var validation = btosValidateDatabase_();
  if (!configured) properties.setProperty(BTOS.ADMIN_PROPERTY, actor);
  btosEnsureEmployeePhotoColumn_();
  btosAudit_(actor, 'INITIALIZE', 'SETTINGS', 'FOUNDATION', 'Foundation validated; first administrator bound to the active editor account; no existing rows were deleted.');
  return { success: true, administrator: actor, database: validation.name, sheets: validation.sheetCount };
}
function getBtosFoundationStatus() {
  var actor = btosRequireAdmin_();
  var validation = btosValidateDatabase_();
  return { success: true, application: BTOS.APP_NAME, version: BTOS.VERSION, authenticatedAs: actor, database: validation.name, sheetCount: validation.sheetCount };
}

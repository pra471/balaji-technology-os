/**
 * BALAJI TECHNOLOGY OS — Apps Script entry points.
 * Existing 26-sheet schema retained; setupDatabase_() is safe to rerun from the editor.
 */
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
  var foundation=initializeBtosFoundation_();
  var seeds=btosSeedSystem();
  var roleDefaults=seedBtosRoleDefaults();
  return {success:true,foundation:foundation,seeds:seeds,roleDefaults:roleDefaults};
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

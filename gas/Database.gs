/** Spreadsheet repository. High-contention multi-step writes use a script lock. */
var BTOS_REQUEST_DB_ = null;
var BTOS_REQUEST_SHEETS_ = {};
function getBtosDatabase_() {
  if (BTOS_REQUEST_DB_) return BTOS_REQUEST_DB_;
  var id = PropertiesService.getScriptProperties().getProperty(BTOS.DB_PROPERTY);
  if (!id) throw new Error('Company database is not configured. Run setupDatabase_() once or set BTOS_DATABASE_ID.');
  BTOS_REQUEST_DB_ = SpreadsheetApp.openById(id);
  return BTOS_REQUEST_DB_;
}
function getBtosSheet_(name) {
  if (BTOS_REQUEST_SHEETS_[name]) return BTOS_REQUEST_SHEETS_[name];
  var sheet = getBtosDatabase_().getSheetByName(name);
  if (!sheet) throw new Error('Required database sheet is missing: ' + name);
  BTOS_REQUEST_SHEETS_[name] = sheet;
  return sheet;
}
function btosHeaders_(sheet) {
  if (sheet.getLastColumn() < 1) throw new Error('Sheet has no header row: ' + sheet.getName());
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(String);
}
function btosRows_(name) {
  var sheet = getBtosSheet_(name);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var headers = btosHeaders_(sheet);
  return sheet.getRange(2, 1, lastRow - 1, headers.length).getValues()
    .filter(function(row) { return row.some(function(v) { return v !== '' && v !== null; }); })
    .map(function(row) {
      var out = {};
      headers.forEach(function(key, index) {
        var value = row[index];
        out[key] = value instanceof Date ? Utilities.formatDate(value, BTOS.TIME_ZONE, "yyyy-MM-dd'T'HH:mm:ss") : value;
      });
      return out;
    });
}
function btosAppend_(name, record) {
  var sheet = getBtosSheet_(name);
  var headers = btosHeaders_(sheet);
  sheet.appendRow(headers.map(function(key) { return record[key] === undefined ? '' : record[key]; }));
}
function btosUpdateById_(name, idColumn, id, record) {
  var sheet = getBtosSheet_(name);
  var headers = btosHeaders_(sheet);
  var index = headers.indexOf(idColumn);
  if (index < 0) throw new Error('Missing identifier column ' + idColumn + ' in ' + name + '.');
  var last = sheet.getLastRow();
  if (last < 2) throw new Error('Record not found.');
  var values = sheet.getRange(2, index + 1, last - 1, 1).getDisplayValues().flat();
  var offset = values.indexOf(String(id));
  if (offset < 0) throw new Error('Record not found.');
  sheet.getRange(offset + 2, 1, 1, headers.length).setValues([headers.map(function(key) {
    return record[key] === undefined ? '' : record[key];
  })]);
  return offset + 2;
}
function btosId_(prefix) { return prefix + '-' + Utilities.getUuid().split('-')[0].toUpperCase(); }
function btosWithLock_(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return callback(); } finally { lock.releaseLock(); }
}
function btosEnsureEmployeePhotoColumn_() {
  var sheet = getBtosSheet_('EMPLOYEES');
  var headers = btosHeaders_(sheet);
  if (headers.indexOf(BTOS.PROFILE_PHOTO_COLUMN) < 0) {
    var column = headers.length + 1;
    sheet.getRange(1, column).setValue(BTOS.PROFILE_PHOTO_COLUMN)
      .setBackground('#382F30').setFontColor('#F1EAE4').setFontWeight('bold');
    sheet.setColumnWidth(column, 220);
  }
}
function btosValidateDatabase_() {
  var db = getBtosDatabase_();
  var missingSheets = [];
  var missingHeaders = [];
  Object.keys(BTOS.SCHEMAS).forEach(function(name) {
    var sheet = db.getSheetByName(name);
    if (!sheet) {
      missingSheets.push(name);
      return;
    }
    var actual = btosHeaders_(sheet);
    var missing = BTOS.SCHEMAS[name].filter(function(header) { return actual.indexOf(header) < 0; });
    if (missing.length) missingHeaders.push(name + ': ' + missing.join(', '));
  });
  if (missingSheets.length) throw new Error('Database sheets missing: ' + missingSheets.join(', '));
  if (missingHeaders.length) throw new Error('Database required headers missing: ' + missingHeaders.join('; '));
  return { name: db.getName(), sheetCount: db.getSheets().length, valid: true };
}

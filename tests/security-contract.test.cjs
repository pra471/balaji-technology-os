const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gas = path.join(__dirname, '..', 'gas');
const read = name => fs.readFileSync(path.join(gas,name),'utf8');
test('identity derives from active user, never effective user', () => {
  const source=read('Security.gs');
  assert.match(source,/Session\.getActiveUser\(\)\.getEmail\(\)/);
  assert.doesNotMatch(source,/Session\.getEffectiveUser\(\)\.getEmail\(\)/);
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
test('initial manifest remains owner-only', () => {
  const manifest=JSON.parse(read('appsscript.json'));
  assert.equal(manifest.webapp.executeAs,'USER_DEPLOYING');
  assert.equal(manifest.webapp.access,'MYSELF');
});
test('Apps Script connection file is excluded from source control', () => {
  const ignore=fs.readFileSync(path.join(gas,'../.gitignore'),'utf8');
  assert.match(ignore,/\.clasp\.json/);
});
test('no live database or Script ID is committed in manifest', () => {
  const manifest=read('appsscript.json');
  assert.doesNotMatch(manifest,/1AD6RInTnhDS0foyoYE2jvCAglIz7UYoorDg8rACA8GCH_XrKKQhm6937/);
});

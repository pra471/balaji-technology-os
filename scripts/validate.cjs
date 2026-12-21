const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const gas = path.join(root, 'gas');
const files = fs.readdirSync(gas).filter(name => name.endsWith('.gs') || name.endsWith('.js'));
let failures = 0;
for (const file of files) {
  const source = fs.readFileSync(path.join(gas, file), 'utf8');
  try { new vm.Script(source, { filename: file }); }
  catch (error) { failures++; process.stderr.write(file + ': ' + (error.stack || error.message) + '\n'); }
}
const html = fs.readFileSync(path.join(gas, 'Index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
if (!scripts.length) { failures++; process.stderr.write('Index.html: no inline application script found\n'); }
scripts.forEach((source, index) => {
  try { new vm.Script(source, { filename: 'Index.html inline script ' + (index + 1) }); }
  catch (error) { failures++; process.stderr.write('Index.html: ' + (error.stack || error.message) + '\n'); }
});
const manifest = JSON.parse(fs.readFileSync(path.join(gas, 'appsscript.json'), 'utf8'));
if (manifest.runtimeVersion !== 'V8') { failures++; process.stderr.write('Manifest must use V8 runtime\n'); }
if (!manifest.webapp || manifest.webapp.executeAs !== 'USER_DEPLOYING' || manifest.webapp.access !== 'ANYONE') { failures++; process.stderr.write('Web app must run as deployer and require a signed-in Google account\n'); }
if (!(manifest.oauthScopes || []).includes('https://www.googleapis.com/auth/script.send_mail')) { failures++; process.stderr.write('MailApp send scope is required for employee email verification\n'); }
if (failures) process.exit(1);
process.stdout.write('Validated ' + files.length + ' Apps Script source files, ' + scripts.length + ' inline UI script(s), and manifest.\n');

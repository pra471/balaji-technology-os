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
if (!manifest.webapp || manifest.webapp.access !== 'ANYONE' || manifest.webapp.executeAs !== 'USER_DEPLOYING') { failures++; process.stderr.write('Authenticated employee web app must execute as owner and accept Google-account visitors\n'); }
if (!manifest.oauthScopes.includes('https://www.googleapis.com/auth/script.external_request')) { failures++; process.stderr.write('Manifest must include the external request scope for server-side identity verification\n'); }
if (failures) process.exit(1);
process.stdout.write('Validated ' + files.length + ' Apps Script source files, ' + scripts.length + ' inline UI script(s), and manifest.\n');

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gas = path.join(__dirname, '..', 'gas');
const read = name => fs.readFileSync(path.join(gas, name), 'utf8');

test('every module used by client permission checks is exposed by bootstrap', () => {
  const config = read('Config.gs');
  const ui = read('Index.html');
  const declaration = config.match(/MODULES:\s*\[([^\]]+)\]/);
  assert.ok(declaration, 'BTOS.MODULES catalogue must exist');
  const modules = new Set([...declaration[1].matchAll(/'([A-Z_]+)'/g)].map(match => match[1]));
  const clientModules = new Set([...ui.matchAll(/can\(['"]([A-Z_]+)['"],\s*['"](?:view|create|edit|delete|manage|assign)['"]\)/g)].map(match => match[1]));
  for (const moduleName of clientModules) assert.ok(modules.has(moduleName), moduleName + ' must be available in getBtosBootstrap()');
});

test('all UI RPC calls are allowlisted and every allowlisted handler is implemented', () => {
  const code = read('Code.js');
  const ui = read('Index.html');
  const sources = fs.readdirSync(gas)
    .filter(name => /\.(?:gs|js)$/.test(name))
    .map(name => fs.readFileSync(path.join(gas, name), 'utf8'))
    .join('\n');
  const allowlist = new Set([...code.matchAll(/'([A-Za-z_$][\w$]*)'\s*:\s*([A-Za-z_$][\w$]*)/g)].map(match => match[1]));
  const declarations = new Set([...sources.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(match => match[1]));
  const calls = new Set([...ui.matchAll(/\b(?:call|load)\(\s*['"]([A-Za-z_$][\w$]*)['"]/g)].map(match => match[1]));
  for (const name of calls) assert.ok(allowlist.has(name), 'UI call ' + name + ' must be in btosRpc allowlist');
  for (const name of allowlist) assert.ok(declarations.has(name), 'RPC handler ' + name + ' must have a server implementation');
  for (const name of ['requestBtosLoginCode', 'verifyBtosLoginCode', 'logoutBtosSession']) assert.ok(declarations.has(name), name + ' public authentication endpoint must exist');
});

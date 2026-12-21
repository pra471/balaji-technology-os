const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const gas = path.join(__dirname, '..', 'gas');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(gas, 'Config.gs'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(gas, 'Domain.gs'), 'utf8') + '\nthis.api={btosText_,btosEmail_,btosEnum_,btosMoney_,btosValidateEmployeeInput_,btosIsoDate_,btosValidateDateRange_,btosInvoiceTotals_};', context);
const api = context.api;

test('canonical schema retains all 26 original sheets', () => {
  assert.equal(Object.keys(context.BTOS.SCHEMAS).length, 26);
  assert.deepEqual(Array.from(context.BTOS.SCHEMAS.EMPLOYEES), ['EMPLOYEE_ID','FULL_NAME','EMAIL','PHONE','DEPARTMENT_ID','ROLE_ID','DESIGNATION','JOINING_DATE','STATUS','CREATED_AT','CREATED_BY']);
  assert.deepEqual(Array.from(context.BTOS.SCHEMAS.ROOM_MESSAGES), ['MESSAGE_ID','ROOM_ID','EMPLOYEE_ID','MESSAGE','ATTACHMENT_ID','CREATED_AT']);
});

test('email normalisation lowercases valid email addresses', () => {
  assert.equal(api.btosEmail_('  ADMIN@Example.COM '), 'admin@example.com');
});
test('invalid email is rejected', () => {
  assert.throws(() => api.btosEmail_('not-an-email'), /valid email/i);
});
test('enum values are constrained', () => {
  assert.equal(api.btosEnum_('active',['ACTIVE','INACTIVE'],'status'), 'ACTIVE');
  assert.throws(() => api.btosEnum_('ROOT',['ACTIVE','INACTIVE'],'status'), /Invalid status/);
});
test('text length is bounded', () => {
  assert.throws(() => api.btosText_('x'.repeat(6),5), /exceeds 5/);
});
test('money rejects negative and non-numeric values', () => {
  assert.throws(() => api.btosMoney_(-1,'amount'), /Invalid amount/);
  assert.throws(() => api.btosMoney_('abc','amount'), /Invalid amount/);
});
test('invoice GST calculation rounds to paise', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(api.btosInvoiceTotals_(1000,18))), {amount:1000,gstAmount:180,totalAmount:1180});
});
test('employee payload validates and normalises', () => {
  const result = api.btosValidateEmployeeInput_({fullName:'Test Employee',email:'TEST@EXAMPLE.COM',departmentId:'D1',roleId:'R1',status:'active',photoUrl:'https://example.com/a.png'});
  assert.equal(result.email,'test@example.com');
  assert.equal(result.status,'ACTIVE');
});
test('employee payload rejects unsupported profile photo schemes', () => {
  assert.throws(() => api.btosValidateEmployeeInput_({fullName:'Test Employee',email:'test@example.com',departmentId:'D1',roleId:'R1',photoUrl:'javascript:alert(1)'}), /HTTPS/);
});
test('employee payload requires department and role', () => {
  assert.throws(() => api.btosValidateEmployeeInput_({fullName:'Test Employee',email:'test@example.com'}), /Department and role/);
});
test('date range rejects inverted range', () => {
  assert.throws(() => api.btosValidateDateRange_('2026-12-22','2026-12-21'), /valid date range/);
});
test('date range accepts valid ISO dates', () => {
  assert.equal(api.btosValidateDateRange_('2026-12-21','2026-12-22'), true);
});


test('strict ISO calendar validation rejects impossible and non-ISO dates', () => {
  assert.equal(api.btosIsoDate_('2026-12-21','date',true),'2026-12-21');
  assert.throws(() => api.btosIsoDate_('2026-02-31','date',true),/valid date/i);
  assert.throws(() => api.btosIsoDate_('21-12-2026','date',true),/YYYY-MM-DD/i);
  assert.equal(api.btosIsoDate_('','date',false),'');
});

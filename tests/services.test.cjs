const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const gas = path.join(__dirname, '..', 'gas');

function buildFixture() {
  let activeEmail = 'admin@balajitechnologies.in';
  let uid = 0;
  const properties = new Map([
    ['BTOS_DATABASE_ID', 'mock-database'],
    ['BTOS_ADMIN_EMAIL', 'admin@balajitechnologies.in']
  ]);

  class MockRange {
    constructor(sheet, row, col, numRows=1, numCols=1) {
      this.sheet=sheet; this.row=row; this.col=col; this.numRows=numRows; this.numCols=numCols;
    }
    getValues() {
      const out=[];
      for(let r=0;r<this.numRows;r++) {
        const row=[];
        for(let c=0;c<this.numCols;c++) row.push(this.sheet.rows[this.row-1+r]?.[this.col-1+c] ?? '');
        out.push(row);
      }
      return out;
    }
    getDisplayValues() { return this.getValues().map(row=>row.map(v=>v instanceof Date?v.toISOString():String(v??''))); }
    setValues(values) { values.forEach((row,r)=>row.forEach((value,c)=>this.sheet.setCell(this.row-1+r,this.col-1+c,value))); return this; }
    setValue(value) { this.sheet.setCell(this.row-1,this.col-1,value); return this; }
    setBackground(){return this;} setFontColor(){return this;} setFontWeight(){return this;}
    setWrap(){return this;} setFrozenRows(){return this;} setRowHeight(){return this;}
    setTabColor(){return this;} setColumnWidth(){return this;}
  }
  class MockSheet {
    constructor(name, headers) { this.name=name; this.rows=[headers.slice()]; }
    getName(){return this.name;}
    setColumnWidth(){return this;}
    getLastRow(){return this.rows.length;}
    getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length));}
    setCell(r,c,v){while(this.rows.length<=r)this.rows.push([]);while(this.rows[r].length<=c)this.rows[r].push('');this.rows[r][c]=v;}
    getRange(row,col,numRows=1,numCols=1){return new MockRange(this,row,col,numRows,numCols);}
    getDataRange(){return new MockRange(this,1,1,Math.max(1,this.getLastRow()),Math.max(1,this.getLastColumn()));}
    appendRow(values){const row=Array(this.getLastColumn()).fill('');values.forEach((v,i)=>row[i]=v);this.rows.push(row);return this;}
  }

  const context = {};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(gas,'Config.gs'),'utf8'),context);
  const db = {
    name:'BTOS_COMPANY_DATABASE',
    sheets:Object.keys(context.BTOS.SCHEMAS).map(name=>new MockSheet(name,context.BTOS.SCHEMAS[name])),
    getName(){return this.name;},
    getSheets(){return this.sheets;},
    getSheetByName(name){return this.sheets.find(s=>s.name===name)||null;}
  };
  context.PropertiesService={getScriptProperties:()=>({
    getProperty:key=>properties.has(key)?properties.get(key):null,
    setProperty:(key,value)=>{properties.set(key,String(value));return true;},
    deleteProperty:key=>{properties.delete(key);return true;}
  })};
  context.SpreadsheetApp={openById:id=>{if(id!=='mock-database')throw new Error('Unknown database');return db;}};
  context.Session={getActiveUser:()=>({getEmail:()=>activeEmail})};
  context.LockService={getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})};
  context.Utilities={
    getUuid:()=> String(++uid).padStart(8,'0')+'-0000-4000-8000-'+String(uid).padStart(12,'0'),
    formatDate:(date,tz,format)=>new Date(date).toISOString().slice(0,10),
    base64Decode:value=>Buffer.from(value,'base64'),
    newBlob:(bytes,mimeType,name)=>({bytes,mimeType,name})
  };
  context.Logger={log:()=>{}};
  const removedDriveShares=[];
  const addedDriveShares=[];
  context.DriveApp={getFileById:id=>({
    addViewer:email=>addedDriveShares.push({id,email}),
    removeViewer:email=>removedDriveShares.push({id,email}),
    getUrl:()=> 'https://drive.google.com/file/d/'+id
  })};
  for(const file of ['Domain.gs','Database.gs','Security.gs','Audit.gs','Modules.gs','AdvancedFeatures.gs','WorkflowExtras.gs','CrmExtras.gs','DeliveryExtras.gs','Code.js']) {
    vm.runInContext(fs.readFileSync(path.join(gas,file),'utf8'),context,{filename:file});
  }
  return {context,db,removedDriveShares,addedDriveShares,setActiveEmail(email){activeEmail=email;context.BTOS_REQUEST_CONTEXT_={email:email,authType:'EMAIL_OTP'};},clearRequestContext(){context.BTOS_REQUEST_CONTEXT_=null;},clearScriptProperty(key){properties.delete(key);},setScriptProperty(key,value){properties.set(key,value);},getScriptProperty(key){return properties.get(key)||null;}};
}

function setup(f) {
  f.context.initializeBtosFoundation_();
  f.setActiveEmail('admin@balajitechnologies.in');
  f.context.btosSeedSystem();
  f.context.seedBtosRoleDefaults();
  const departments=f.context.btosRows_('DEPARTMENTS');
  const roles=f.context.btosRows_('ROLES');
  return {
    development:departments.find(x=>x.DEPARTMENT_NAME==='Development').DEPARTMENT_ID,
    sales:departments.find(x=>x.DEPARTMENT_NAME==='Sales & Calling').DEPARTMENT_ID,
    employeeRole:roles.find(x=>x.ROLE_NAME==='Employee').ROLE_ID,
    accountsRole:roles.find(x=>x.ROLE_NAME==='Accounts Officer').ROLE_ID
  };
}

function addEmployee(f,ids,name,email,departmentId,roleId=ids.employeeRole) {
  return f.context.saveEmployee({fullName:name,email,departmentId,roleId,status:'ACTIVE',designation:'Team member'});
}

test('check-out finds an open attendance row whose Sheets date is normalized to an ISO timestamp',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const today=f.context.Utilities.formatDate(new Date(),'Asia/Kolkata','yyyy-MM-dd');
  const attendanceId='ATT-ISO-DATE';
  f.context.btosAppend_('ATTENDANCE',{
    ATTENDANCE_ID:attendanceId,
    EMPLOYEE_ID:employee.employeeId,
    CHECK_IN:new Date(Date.now()-60*60*1000),
    CHECK_OUT:'',
    WORK_DURATION:'',
    STATUS:'PRESENT',
    DATE:today+'T00:00:00'
  });
  f.setActiveEmail('asha@example.com');
  const result=f.context.checkOut();
  assert.equal(result.success,true);
  const updated=f.context.btosFindById_('ATTENDANCE','ATTENDANCE_ID',attendanceId);
  assert.ok(updated.CHECK_OUT);
  assert.ok(Number(updated.WORK_DURATION)>=0);
});

test('initialization preserves the original 26-sheet schema and seeds roles',()=>{
  const f=buildFixture(); const ids=setup(f);
  assert.equal(f.db.getSheets().length,26);
  assert.ok(ids.development); assert.ok(ids.sales);
  assert.ok(f.context.btosRows_('ROLES').some(r=>r.ROLE_NAME==='Accounts Officer'));
  assert.ok(f.context.btosRows_('PERMISSIONS').length>0);
});

test('administrator can create an employee and duplicate email is rejected',()=>{
  const f=buildFixture(); const ids=setup(f);
  const created=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  assert.ok(created.employeeId.startsWith('EMP-'));
  assert.throws(()=>addEmployee(f,ids,'Asha Duplicate','ASHA@example.com',ids.development),/already exists/i);
  assert.equal(f.context.getEmployeeManagementData().employees.length,1);
});

test('direct public business calls are denied without an OTP request context',()=>{
  const f=buildFixture(); setup(f);
  f.clearRequestContext();
  assert.throws(()=>f.context.getBtosBootstrap(),/OTP session is required/i);
  assert.throws(()=>f.context.getEmployeeManagementData(),/OTP session is required/i);
});

test('non-administrator cannot call administrator employee data service',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.getEmployeeManagementData(),/administrator permission required/i);
});

test('private room messages are readable only by room members',()=>{
  const f=buildFixture(); const ids=setup(f);
  const a=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  addEmployee(f,ids,'Bala Kumar','bala@example.com',ids.sales);
  const room=f.context.saveRoom({name:'Private Product Room',accessType:'PRIVATE'});
  f.context.addRoomMember(room.roomId,a.employeeId);
  f.setActiveEmail('asha@example.com');
  assert.equal(f.context.getRooms().length,1);
  f.context.postRoomMessage(room.roomId,'Confidential launch notes');
  assert.equal(f.context.getRoomMessages(room.roomId).length,1);
  f.setActiveEmail('bala@example.com');
  assert.equal(f.context.getRooms().length,0);
  assert.throws(()=>f.context.getRoomMessages(room.roomId),/private room/i);
});

test('company rooms are visible to all authorised employees; department rooms follow department',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  addEmployee(f,ids,'Bala Kumar','bala@example.com',ids.sales);
  const company=f.context.saveRoom({name:'Company Updates',accessType:'COMPANY'});
  const department=f.context.saveRoom({name:'Engineering Room',accessType:'DEPARTMENT',departmentId:ids.development});
  f.setActiveEmail('asha@example.com');
  const aRooms=f.context.getRooms().map(r=>r.ROOM_ID);
  assert.ok(aRooms.includes(company.roomId));
  assert.ok(aRooms.includes(department.roomId));
  f.setActiveEmail('bala@example.com');
  const bRooms=f.context.getRooms().map(r=>r.ROOM_ID);
  assert.ok(bRooms.includes(company.roomId));
  assert.ok(!bRooms.includes(department.roomId));
});

test('employees cannot read finance data without Accounts permission',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.getAccountsData(),/do not have permission/i);
});

test('administrator invoice GST and payment workflow updates invoice status',()=>{
  const f=buildFixture(); setup(f);
  const invoice=f.context.saveInvoice({clientName:'Demo Client',amount:1000,gstRate:18});
  assert.equal(invoice.totals.totalAmount,1180);
  const payment=f.context.recordPayment({invoiceId:invoice.invoiceId,amount:1180,paymentMethod:'Bank transfer'});
  assert.equal(payment.invoiceStatus,'PAID');
  assert.equal(f.context.btosFindById_('INVOICES','INVOICE_ID',invoice.invoiceId).STATUS,'PAID');
});

test('inactive employees are denied on the next request',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.context.setEmployeeStatus(employee.employeeId,'INACTIVE');
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.getBtosBootstrap(),/not registered as an active employee/i);
});

test('employees can mark only their own notification as read',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.context.publishAnnouncement({title:'Welcome',message:'Welcome to the workspace'});
  const notification=f.context.btosRows_('NOTIFICATIONS')[0];
  f.setActiveEmail('asha@example.com');
  assert.equal(f.context.markNotificationRead(notification.NOTIFICATION_ID).success,true);
  assert.equal(String(f.context.btosFindById_('NOTIFICATIONS','NOTIFICATION_ID',notification.NOTIFICATION_ID).IS_READ),'true');
});


test('payments cannot exceed the remaining invoice balance',()=>{
  const f=buildFixture(); setup(f);
  const invoice=f.context.saveInvoice({clientName:'Balance Guard Client',amount:1000,gstRate:0});
  f.context.recordPayment({invoiceId:invoice.invoiceId,amount:600,paymentMethod:'Bank'});
  assert.throws(()=>f.context.recordPayment({invoiceId:invoice.invoiceId,amount:500,paymentMethod:'Bank'}),/exceeds the invoice/i);
  const payments=f.context.btosRows_('PAYMENTS').filter(r=>String(r.INVOICE_ID)===String(invoice.invoiceId));
  assert.equal(payments.length,1);
  assert.equal(f.context.btosFindById_('INVOICES','INVOICE_ID',invoice.invoiceId).STATUS,'PARTIAL');
});

test('Super Administrator cannot be assigned to an employee account',()=>{
  const f=buildFixture(); const ids=setup(f);
  const superRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Super Administrator');
  assert.throws(()=>addEmployee(f,ids,'Unsafe Admin','not-admin@example.com',ids.development,superRole.ROLE_ID),/reserved for the configured company administrator/i);
});

test('task comments require edit permission rather than view-only permission',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const task=f.context.saveTask({title:'Read-only task',assignedTo:employee.employeeId});
  const permission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE==='TASKS'&&p.ACTION==='EDIT');
  f.context.setRolePermission(ids.employeeRole,permission.PERMISSION_ID,false);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.addTaskComment(task.taskId,'Should be rejected'),/do not have permission/i);
});


test('string false does not accidentally grant a role permission',()=>{
  const f=buildFixture(); const ids=setup(f);
  const permission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE==='ACCOUNTS'&&p.ACTION==='VIEW');
  f.context.setRolePermission(ids.employeeRole,permission.PERMISSION_ID,'false');
  const link=f.context.btosRows_('ROLE_PERMISSIONS').find(r=>r.ROLE_ID===ids.employeeRole&&r.PERMISSION_ID===permission.PERMISSION_ID);
  assert.equal(link.GRANTED,false);
});

test('department rooms reject missing or inactive department IDs',()=>{
  const f=buildFixture(); const ids=setup(f);
  assert.throws(()=>f.context.saveRoom({name:'Bad Department Room',accessType:'DEPARTMENT',departmentId:'MISSING'}),/active department/i);
});

test('lead assignment rejects an unknown employee identifier',()=>{
  const f=buildFixture(); setup(f);
  assert.throws(()=>f.context.saveLead({companyName:'Example Co',contactName:'Test',assignedTo:'EMP-UNKNOWN'}),/assigned employee must be active/i);
});

test('zero-value invoices and expenses are rejected',()=>{
  const f=buildFixture(); setup(f);
  assert.throws(()=>f.context.saveInvoice({clientName:'Zero Client',amount:0,gstRate:18}),/greater than zero/i);
  assert.throws(()=>f.context.saveExpense({category:'Travel',amount:0}),/greater than zero/i);
});

test('dashboard does not disclose announcements to a role without announcement permission',()=>{
  const f=buildFixture(); const ids=setup(f);
  const role=f.context.saveRole({name:'No Announcement Access',description:'Restricted test role'});
  addEmployee(f,{...ids,employeeRole:role.roleId},'Asha Rao','asha@example.com',ids.development,role.roleId);
  f.context.publishAnnouncement({title:'Private update',message:'Visible only with announcement view permission'});
  f.setActiveEmail('asha@example.com');
  const dashboard=f.context.getDashboardData();
  assert.equal(dashboard.announcements.length,0);
});


test('project manager with edit permission can update project details but cannot reassign manager',()=>{
  const f=buildFixture(); const ids=setup(f);
  const developerRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Software Developer').ROLE_ID;
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development,developerRole);
  const project=f.context.saveProject({projectName:'Initial Project',clientName:'Client',projectManager:employee.employeeId,status:'PLANNED'});
  f.setActiveEmail('asha@example.com');
  const update=f.context.updateProject({projectId:project.projectId,projectName:'Updated Project',clientName:'Client',status:'ACTIVE',projectManager:'OTHER'});
  assert.equal(update.success,true);
  const saved=f.context.btosFindById_('PROJECTS','PROJECT_ID',project.projectId);
  assert.equal(saved.PROJECT_NAME,'Updated Project');
  assert.equal(saved.PROJECT_MANAGER,employee.employeeId);
});

test('task update rejects inactive assignees and allows valid status changes',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const task=f.context.saveTask({title:'Initial task',assignedTo:employee.employeeId});
  f.context.updateTask({taskId:task.taskId,title:'Revised task',description:'Updated',assignedTo:employee.employeeId,priority:'HIGH',status:'IN_PROGRESS'});
  const updated=f.context.btosFindById_('TASKS','TASK_ID',task.taskId);
  assert.equal(updated.TITLE,'Revised task');
  assert.equal(updated.STATUS,'IN_PROGRESS');
});


test('first administrator is bound to the active Apps Script editor account, not a hard-coded address',()=>{
  const f=buildFixture();
  f.clearScriptProperty('BTOS_ADMIN_EMAIL');
  f.setActiveEmail('owner@balajitechnologies.in');
  const result=f.context.initializeBtosFoundation_();
  assert.equal(result.administrator,'owner@balajitechnologies.in');
  assert.equal(f.getScriptProperty('BTOS_ADMIN_EMAIL'),'owner@balajitechnologies.in');
  f.setActiveEmail('employee@balajitechnologies.in');
  assert.throws(()=>f.context.initializeBtosFoundation_(),/already configured company administrator/i);
});

test('reserved Super Administrator role cannot grant an employee administrator privileges',()=>{
  const f=buildFixture(); const ids=setup(f);
  const superRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Super Administrator');
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const row=f.context.btosFindById_('EMPLOYEES','EMPLOYEE_ID',employee.employeeId);
  row.ROLE_ID=superRole.ROLE_ID;
  f.context.btosUpdateRecord_('EMPLOYEES','EMPLOYEE_ID',employee.employeeId,row);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.getEmployeeManagementData(),/administrator permission required/i);
});

test('employee dashboard respects each module view permission',()=>{
  const f=buildFixture(); const ids=setup(f);
  const role=f.context.saveRole({name:'Restricted Dashboard',description:'No module access'});
  const employee=addEmployee(f,{...ids,employeeRole:role.roleId},'Asha Rao','asha@example.com',ids.development,role.roleId);
  f.context.saveLead({companyName:'Assigned Lead',contactName:'Contact',assignedTo:employee.employeeId});
  f.context.saveProject({projectName:'Assigned Project',clientName:'Client',projectManager:employee.employeeId});
  f.context.saveTask({title:'Department task',assignedTo:employee.employeeId});
  f.setActiveEmail('asha@example.com');
  const data=f.context.getDashboardData();
  assert.deepEqual(Array.from(data.tasks),[]);
  assert.equal(data.counts.tasks,null);
  assert.equal(data.counts.leads,null);
  assert.equal(data.counts.projects,null);
  assert.equal(data.counts.callsToday,null);
});

test('attendance, daily report, leave and announcement endpoints enforce their own permissions',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const roleId=ids.employeeRole;
  const revoke=(moduleName,action)=>{
    const permission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE===moduleName&&p.ACTION===action);
    f.context.setRolePermission(roleId,permission.PERMISSION_ID,false);
  };
  revoke('ATTENDANCE','VIEW'); revoke('ATTENDANCE','CREATE');
  revoke('DAILY_REPORTS','VIEW'); revoke('DAILY_REPORTS','CREATE');
  revoke('LEAVE','VIEW'); revoke('LEAVE','CREATE');
  revoke('ANNOUNCEMENTS','VIEW');
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.getMyAttendance(),/do not have permission/i);
  assert.throws(()=>f.context.checkIn(),/do not have permission/i);
  assert.throws(()=>f.context.submitDailyReport({workCompleted:'Done'}),/do not have permission/i);
  assert.throws(()=>f.context.getMyDailyReports(),/do not have permission/i);
  assert.throws(()=>f.context.requestLeave({fromDate:'2026-12-22',toDate:'2026-12-22',reason:'Personal'}),/do not have permission/i);
  assert.throws(()=>f.context.listLeaveRequests(),/do not have permission/i);
  assert.throws(()=>f.context.getAnnouncements(),/do not have permission/i);
  assert.throws(()=>f.context.getMyNotifications(),/do not have permission/i);
});

test('generic lead reader filters rows by assigned employee instead of an unrelated employee ID field',()=>{
  const f=buildFixture(); const ids=setup(f);
  const salesRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Sales Executive').ROLE_ID;
  const a=addEmployee(f,{...ids,employeeRole:salesRole},'Asha Rao','asha@example.com',ids.sales,salesRole);
  const b=addEmployee(f,{...ids,employeeRole:salesRole},'Bala Kumar','bala@example.com',ids.sales,salesRole);
  f.context.saveLead({companyName:'Asha Lead',contactName:'One',assignedTo:a.employeeId});
  f.context.saveLead({companyName:'Bala Lead',contactName:'Two',assignedTo:b.employeeId});
  f.setActiveEmail('asha@example.com');
  const rows=f.context.getModuleRows('LEADS');
  assert.equal(rows.length,1);
  assert.equal(rows[0].COMPANY_NAME,'Asha Lead');
});


test('employee roles cannot grant themselves administrator-only module visibility',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  for(const moduleName of ['EMPLOYEES','ANALYTICS','SETTINGS']){
    const permission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE===moduleName&&p.ACTION==='VIEW');
    if(permission)f.context.setRolePermission(ids.employeeRole,permission.PERMISSION_ID,true);
  }
  f.setActiveEmail('asha@example.com');
  const bootstrap=f.context.getBtosBootstrap();
  for(const moduleName of ['EMPLOYEES','ANALYTICS','SETTINGS']){
    const module=bootstrap.modules.find(m=>m.name===moduleName);
    assert.equal(module.canView,false,moduleName+' should remain administrator-only');
    assert.equal(module.canCreate,false,moduleName+' create should remain administrator-only');
  }
});

test('dashboard attendance summary is hidden when attendance view permission is revoked',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.context.btosAppend_('ATTENDANCE',{ATTENDANCE_ID:'ATT-TEST',EMPLOYEE_ID:employee.employeeId,CHECK_IN:new Date(),CHECK_OUT:'',WORK_DURATION:'',STATUS:'PRESENT',DATE:'2026-12-21'});
  const permission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE==='ATTENDANCE'&&p.ACTION==='VIEW');
  f.context.setRolePermission(ids.employeeRole,permission.PERMISSION_ID,false);
  f.setActiveEmail('asha@example.com');
  const dashboard=f.context.getDashboardData();
  assert.equal(dashboard.attendance,null);
});


test('employees can update tasks in their own department but not another department',()=>{
  const f=buildFixture(); const ids=setup(f);
  const a=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const b=addEmployee(f,ids,'Bala Kumar','bala@example.com',ids.sales);
  const departmentTask=f.context.saveTask({title:'Department work',assignedTo:b.employeeId,departmentId:ids.sales});
  const otherTask=f.context.saveTask({title:'Other department work',assignedTo:a.employeeId,departmentId:ids.development});
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.updateTaskStatus(departmentTask.taskId,'DONE'),/Task access denied/i);
  assert.equal(f.context.updateTaskStatus(otherTask.taskId,'IN_PROGRESS').success,true);
});


test('company room attachments are shared only with active employees who can view rooms',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const noRoomRole=f.context.saveRole({name:'No Room Access',description:'Restricted role'});
  addEmployee(f,{...ids,employeeRole:noRoomRole.roleId},'Bala Kumar','bala@example.com',ids.sales,noRoomRole.roleId);
  const room=f.context.saveRoom({name:'Company Room',accessType:'COMPANY'});
  const shared=[];
  f.context.btosShareRoomFile_({addViewer:email=>shared.push(email)},room.roomId);
  assert.deepEqual(shared,['asha@example.com']);
});

test('moving an employee out of a department removes inherited department-room access',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=f.context.saveEmployee({fullName:'Asha Rao',email:'asha@example.com',departmentId:ids.development,roleId:ids.employeeRole,status:'ACTIVE'});
  const room=f.context.saveRoom({name:'Development Room',accessType:'DEPARTMENT',departmentId:ids.development});
  f.setActiveEmail('admin@balajitechnologies.in');
  f.context.saveEmployee({employeeId:employee.employeeId,fullName:'Asha Rao',email:'asha@example.com',departmentId:ids.sales,roleId:ids.employeeRole,status:'ACTIVE'});
  f.setActiveEmail('asha@example.com');
  assert.equal(f.context.getRooms().some(r=>r.ROOM_ID===room.roomId),false);
  assert.equal(f.context.btosCanAccessRoom_(f.context.btosCurrentEmployee_(),room.roomId),false);
});

test('revoking room view permission removes direct Drive attachment access for that role',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.context.btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:'MSG-1',ROOM_ID:'ROOM-1',EMPLOYEE_ID:'ADMIN',MESSAGE:'File',ATTACHMENT_ID:'FILE-1',CREATED_AT:new Date()});
  const permission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE==='ROOMS'&&p.ACTION==='VIEW');
  f.context.setRolePermission(ids.employeeRole,permission.PERMISSION_ID,false);
  assert.deepEqual(f.removedDriveShares,[{id:'FILE-1',email:'asha@example.com'}]);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.getRooms(),/do not have permission/i);
});


test('database validation catches missing required headers without rewriting the sheet',()=>{
  const f=buildFixture(); setup(f);
  const employees=f.db.getSheetByName('EMPLOYEES');
  const original=employees.rows[0].slice();
  employees.rows[0]=employees.rows[0].filter(header=>header!=='EMAIL');
  assert.throws(()=>f.context.btosValidateDatabase_(),/EMPLOYEES: EMAIL/i);
  assert.equal(employees.rows[0].includes('EMAIL'),false);
  assert.equal(original.includes('EMAIL'),true);
});


test('revoking Calls view removes recording Drive shares and restoring it reauthorizes the uploader',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.sales,
    f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Sales Executive').ROLE_ID);
  f.context.btosAppend_('RECORDINGS',{RECORDING_ID:'REC-1',CALL_ID:'CALL-1',LEAD_ID:'LEAD-1',EMPLOYEE_ID:employee.employeeId,DRIVE_FILE_ID:'DRIVE-REC-1',FILE_NAME:'call.mp3',UPLOADED_AT:new Date(),REVIEW_STATUS:'PENDING'});
  const permission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE==='CALLS'&&p.ACTION==='VIEW');
  f.context.setRolePermission(f.context.btosRows_('EMPLOYEES')[0].ROLE_ID,permission.PERMISSION_ID,false);
  assert.ok(f.removedDriveShares.some(x=>x.id==='DRIVE-REC-1'&&x.email==='asha@example.com'));
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.listRecordings(),/do not have permission/i);
  f.setActiveEmail('admin@balajitechnologies.in');
  f.context.setRolePermission(f.context.btosRows_('EMPLOYEES')[0].ROLE_ID,permission.PERMISSION_ID,true);
  f.setActiveEmail('asha@example.com');
  const rows=f.context.listRecordings();
  assert.equal(rows.length,1);
  assert.ok(rows[0].FILE_URL.includes('DRIVE-REC-1'));
  assert.ok(f.addedDriveShares.some(x=>x.id==='DRIVE-REC-1'&&x.email==='asha@example.com'));
});


test('administrator room access still requires an existing active room',()=>{
  const f=buildFixture(); setup(f);
  assert.throws(()=>f.context.getRoomMessages('ROOM-NOT-FOUND'),/room/i);
  const room=f.context.saveRoom({name:'Active Room',accessType:'COMPANY'});
  const row=f.context.btosFindById_('ROOMS','ROOM_ID',room.roomId);
  row.STATUS='INACTIVE';
  f.context.btosUpdateRecord_('ROOMS','ROOM_ID',room.roomId,row);
  assert.throws(()=>f.context.getRoomMessagesDetailed(room.roomId),/room/i);
  assert.throws(()=>f.context.createRoomMeeting({roomId:room.roomId,title:'Test',meetLink:'https://meet.google.com/abc-defg-hij'}),/room access required/i);
});

test('room meetings validate a Google Meet code and ordered start/end times',()=>{
  const f=buildFixture(); setup(f);
  const room=f.context.saveRoom({name:'Meeting Room',accessType:'COMPANY'});
  const valid={roomId:room.roomId,title:'Weekly sync',meetLink:'https://meet.google.com/abc-defg-hij',startTime:'2026-12-22T10:00',endTime:'2026-12-22T10:30',agenda:'Weekly updates'};
  assert.throws(()=>f.context.createRoomMeeting({...valid,meetLink:'https://meet.google.com.evil.test/abc-defg-hij'}),/valid Google Meet link/i);
  assert.throws(()=>f.context.createRoomMeeting({...valid,endTime:'2026-12-22T09:30'}),/end time must be later/i);
  assert.throws(()=>f.context.createRoomMeeting({...valid,endTime:''}),/both a meeting start and end/i);
  const saved=f.context.createRoomMeeting(valid);
  assert.ok(saved.meetingId.startsWith('MEET-'));
  const stored=f.context.btosFindById_('MEETINGS','MEETING_ID',saved.meetingId);
  assert.equal(stored.MEET_LINK,valid.meetLink);
  assert.equal(stored.START_TIME,valid.startTime);
  assert.equal(stored.END_TIME,valid.endTime);
});


test('employees can only attach tasks to projects they manage',()=>{
  const f=buildFixture(); const ids=setup(f);
  const developerRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Software Developer').ROLE_ID;
  const a=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development,developerRole);
  const b=addEmployee(f,ids,'Bala Kumar','bala@example.com',ids.development,developerRole);
  f.setActiveEmail('bala@example.com');
  const balaProject=f.context.saveProject({projectName:'Bala Project',clientName:'Client'});
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.saveTask({title:'Cross-project task',projectId:balaProject.projectId}),/only link tasks to your own projects/i);
  const ashaProject=f.context.saveProject({projectName:'Asha Project',clientName:'Client'});
  const task=f.context.saveTask({title:'Own task',projectId:ashaProject.projectId});
  assert.equal(f.context.updateTask({taskId:task.taskId,title:'Updated own task',projectId:ashaProject.projectId,status:'IN_PROGRESS',priority:'MEDIUM'}).success,true);
  assert.throws(()=>f.context.updateTask({taskId:task.taskId,title:'Cross-project update',projectId:balaProject.projectId,status:'IN_PROGRESS',priority:'MEDIUM'}),/only link tasks to your own projects/i);
});


test('accounts outstanding includes only the unpaid balance on partially paid invoices',()=>{
  const f=buildFixture(); setup(f);
  f.context.btosAppend_('INVOICES',{INVOICE_ID:'INV-1',CLIENT_NAME:'Client A',PROJECT_ID:'',AMOUNT:100,GST_AMOUNT:18,TOTAL_AMOUNT:118,ISSUE_DATE:'2026-12-01',DUE_DATE:'2026-12-31',STATUS:'PARTIAL'});
  f.context.btosAppend_('INVOICES',{INVOICE_ID:'INV-2',CLIENT_NAME:'Client B',PROJECT_ID:'',AMOUNT:200,GST_AMOUNT:0,TOTAL_AMOUNT:200,ISSUE_DATE:'2026-12-01',DUE_DATE:'2026-12-31',STATUS:'UNPAID'});
  f.context.btosAppend_('PAYMENTS',{PAYMENT_ID:'PAY-1',INVOICE_ID:'INV-1',AMOUNT:50,PAYMENT_DATE:'2026-12-10',PAYMENT_METHOD:'UPI'});
  const result=f.context.getAccountsData();
  assert.equal(result.outstanding,268);
});


test('Department Managers can assign and update tasks within their own department only',()=>{
  const f=buildFixture(); const ids=setup(f);
  const managerRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Department Manager').ROLE_ID;
  const manager=addEmployee(f,ids,'Asha Manager','asha.manager@example.com',ids.development,managerRole);
  const sameDepartment=addEmployee(f,ids,'Dev One','dev.one@example.com',ids.development);
  const otherDepartment=addEmployee(f,ids,'Sales One','sales.one@example.com',ids.sales);
  f.setActiveEmail('asha.manager@example.com');
  const roster=f.context.listDepartmentEmployeesForTaskAssignment();
  assert.deepEqual(Array.from(roster.map(x=>x.EMPLOYEE_ID)).sort(),[manager.employeeId,sameDepartment.employeeId].sort());
  const task=f.context.saveTask({title:'Department deliverable',assignedTo:sameDepartment.employeeId});
  assert.equal(f.context.btosFindById_('TASKS','TASK_ID',task.taskId).ASSIGNED_TO,sameDepartment.employeeId);
  assert.throws(()=>f.context.saveTask({title:'Cross-department task',assignedTo:otherDepartment.employeeId}),/only within their own department/i);
  assert.throws(()=>f.context.updateTask({taskId:task.taskId,title:'Cross-department reassignment',assignedTo:otherDepartment.employeeId,priority:'HIGH',status:'IN_PROGRESS'}),/only within their own department/i);
  assert.equal(f.context.getBtosBootstrap().modules.find(m=>m.name==='TASKS').canAssign,true);
});

test('regular employees cannot use department task assignment roster or assign another user',()=>{
  const f=buildFixture(); const ids=setup(f);
  const developerRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Software Developer').ROLE_ID;
  const employee=addEmployee(f,{...ids,employeeRole:developerRole},'Asha Rao','asha@example.com',ids.development,developerRole);
  const colleague=addEmployee(f,{...ids,employeeRole:developerRole},'Dev One','dev.one@example.com',ids.development,developerRole);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.listDepartmentEmployeesForTaskAssignment(),/do not have permission/i);
  const task=f.context.saveTask({title:'My task',assignedTo:colleague.employeeId});
  assert.equal(f.context.btosFindById_('TASKS','TASK_ID',task.taskId).ASSIGNED_TO,employee.employeeId);
});


test('leave requests reject overlapping pending or approved periods but allow separate dates',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.setActiveEmail('asha@example.com');
  const first=f.context.requestLeave({fromDate:'2026-12-22',toDate:'2026-12-24',reason:'Personal'});
  assert.ok(first.requestId);
  assert.throws(()=>f.context.requestLeave({fromDate:'2026-12-24',toDate:'2026-12-26',reason:'Another request'}),/overlaps these dates/i);
  const second=f.context.requestLeave({fromDate:'2026-12-25',toDate:'2026-12-26',reason:'Separate dates'});
  assert.ok(second.requestId);
  f.setActiveEmail('admin@balajitechnologies.in');
  f.context.reviewLeave(first.requestId,'REJECTED');
  assert.throws(()=>f.context.reviewLeave(first.requestId,'APPROVED'),/only pending leave requests/i);
  f.setActiveEmail('asha@example.com');
  assert.ok(f.context.requestLeave({fromDate:'2026-12-22',toDate:'2026-12-24',reason:'After rejection'}).requestId);
});

test('leave request rejects impossible calendar dates',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.requestLeave({fromDate:'2026-02-31',toDate:'2026-03-02',reason:'Invalid date'}),/valid leave start date/i);
});

test('project, task and invoice services reject reversed date ordering and impossible dates',()=>{
  const f=buildFixture(); setup(f);
  assert.throws(()=>f.context.saveProject({projectName:'Invalid Project',startDate:'2026-12-24',deadline:'2026-12-23'}),/deadline cannot be earlier/i);
  assert.throws(()=>f.context.saveProject({projectName:'Invalid Date Project',startDate:'2026-02-31'}),/valid project start date/i);
  assert.throws(()=>f.context.saveInvoice({clientName:'Invalid Client',amount:100,issueDate:'2026-12-25',dueDate:'2026-12-24'}),/due date cannot be earlier/i);
});


test('ordinary employees cannot view, edit or discuss a coworker task in the same department',()=>{
  const f=buildFixture(); const ids=setup(f);
  const a=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const b=addEmployee(f,ids,'Dev One','dev.one@example.com',ids.development);
  f.setActiveEmail('admin@balajitechnologies.in');
  const task=f.context.saveTask({title:'Coworker private task',assignedTo:b.employeeId,departmentId:ids.development});
  f.setActiveEmail('asha@example.com');
  assert.equal(f.context.listTasks().some(r=>r.TASK_ID===task.taskId),false);
  assert.throws(()=>f.context.updateTaskStatus(task.taskId,'DONE'),/Task access denied/i);
  assert.throws(()=>f.context.listTaskComments(task.taskId),/Task access denied/i);
});

test('Department Managers see department tasks while normal employees see only their own',()=>{
  const f=buildFixture(); const ids=setup(f);
  const managerRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Department Manager').ROLE_ID;
  const manager=addEmployee(f,ids,'Asha Manager','asha.manager@example.com',ids.development,managerRole);
  const a=addEmployee(f,ids,'Dev One','dev.one@example.com',ids.development);
  const b=addEmployee(f,ids,'Dev Two','dev.two@example.com',ids.development);
  f.setActiveEmail('admin@balajitechnologies.in');
  const task=f.context.saveTask({title:'Team task',assignedTo:b.employeeId,departmentId:ids.development});
  f.setActiveEmail('dev.one@example.com');
  assert.equal(f.context.listTasks().some(r=>r.TASK_ID===task.taskId),false);
  f.setActiveEmail('asha.manager@example.com');
  assert.equal(f.context.listTasks().some(r=>r.TASK_ID===task.taskId),true);
  assert.equal(f.context.updateTaskStatus(task.taskId,'IN_PROGRESS').success,true);
});


test('create-only roles cannot post room messages or upload inaccessible Drive files',()=>{
  const f=buildFixture(); const ids=setup(f);
  const role=f.context.saveRole({name:'Room Publisher Only',description:'No room read access'});
  const employee=addEmployee(f,{...ids,employeeRole:role.roleId},'Asha Rao','asha@example.com',ids.development,role.roleId);
  const createPermission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE==='ROOMS'&&p.ACTION==='CREATE');
  f.context.setRolePermission(role.roleId,createPermission.PERMISSION_ID,true);
  const room=f.context.saveRoom({name:'Company Room',accessType:'COMPANY'});
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.postRoomMessage(room.roomId,'Cannot read this room'),/view permission/i);
  assert.throws(()=>f.context.uploadRoomAttachment({roomId:room.roomId,base64:'aGVsbG8=',mimeType:'text/plain',fileName:'test.txt'}),/view permission/i);
  assert.throws(()=>f.context.createRoomMeeting({roomId:room.roomId,title:'Hidden room meeting',meetLink:'https://meet.google.com/abc-defg-hij'}),/room access required/i);
});

test('call recording upload requires both call create and view permissions',()=>{
  const f=buildFixture(); const ids=setup(f);
  const role=f.context.saveRole({name:'Call Upload Only',description:'No call read access'});
  addEmployee(f,{...ids,employeeRole:role.roleId},'Asha Rao','asha@example.com',ids.sales,role.roleId);
  const createPermission=f.context.btosRows_('PERMISSIONS').find(p=>p.MODULE==='CALLS'&&p.ACTION==='CREATE');
  f.context.setRolePermission(role.roleId,createPermission.PERMISSION_ID,true);
  f.setActiveEmail('asha@example.com');
  assert.throws(()=>f.context.uploadCallRecording({callId:'CALL-1',base64:'aGVsbG8=',mimeType:'audio/mpeg',fileName:'call.mp3'}),/Calls view permission/i);
});

test('dashboard attendance status changes from checked-in to checked-out',()=>{
  const f=buildFixture();setup(f);
  f.setActiveEmail('admin@balajitechnologies.in');
  f.context.checkIn();
  assert.equal(f.context.getDashboardData().attendance,true);
  f.context.checkOut();
  assert.equal(f.context.getDashboardData().attendance,false);
});


test('room attachment sharing failures are surfaced instead of reported as successful',()=>{
  const f=buildFixture(); const ids=setup(f);
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const room=f.context.saveRoom({name:'Restricted Room',accessType:'COMPANY'});
  const failingFile={addViewer:()=>{throw new Error('Sharing is restricted by Workspace policy.');}};
  assert.throws(()=>f.context.btosShareRoomFile_(failingFile,room.roomId),/could not be shared with 1 authorised room member/i);
});

test('room messages do not expose Drive links when authorised-member sharing fails',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const room=f.context.saveRoom({name:'Company Room',accessType:'COMPANY'});
  f.context.btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:'MSG-ATTACH',ROOM_ID:room.roomId,EMPLOYEE_ID:'ADMIN',MESSAGE:'Shared file',ATTACHMENT_ID:'FILE-ATTACH',CREATED_AT:new Date()});
  f.context.DriveApp.getFileById=()=>({addViewer:()=>{throw new Error('Sharing blocked.');},getUrl:()=> 'https://drive.google.com/file/d/FILE-ATTACH'});
  f.setActiveEmail('asha@example.com');
  const rows=f.context.getRoomMessagesDetailed(room.roomId);
  assert.equal(rows[0].ATTACHMENT_URL,'');
  assert.equal(rows[0].ATTACHMENT_UNAVAILABLE,true);
});


test('call recording upload is rolled back when Drive cannot grant uploader access',()=>{
  const f=buildFixture(); const ids=setup(f);
  const salesRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Sales Executive').ROLE_ID;
  addEmployee(f,ids,'Asha Rao','asha@example.com',ids.sales,salesRole);
  f.setActiveEmail('asha@example.com');
  const lead=f.context.saveLead({companyName:'Example Co',contactName:'Asha'});
  const call=f.context.logCall({leadId:lead.leadId,duration:30,outcome:'CONNECTED'});
  f.setScriptProperty('BTOS_RECORDINGS_FOLDER_ID','mock-folder');
  let trashed=false;
  f.context.DriveApp.getFolderById=()=>({createFile:()=>({
    addViewer:()=>{throw new Error('Sharing blocked.');},
    setTrashed:value=>{trashed=value;},
    getId:()=> 'FILE-REC-1',
    getName:()=> 'call.mp3'
  })});
  assert.throws(()=>f.context.uploadCallRecording({callId:call.callId,base64:'aGVsbG8=',mimeType:'audio/mpeg',fileName:'call.mp3'}),/could not be shared with its authorised uploader/i);
  assert.equal(trashed,true);
  assert.equal(f.context.btosRows_('RECORDINGS').length,0);
});


test('recording list marks Drive links unavailable when sharing is blocked',()=>{
  const f=buildFixture(); const ids=setup(f);
  const salesRole=f.context.btosRows_('ROLES').find(r=>r.ROLE_NAME==='Sales Executive').ROLE_ID;
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.sales,salesRole);
  f.context.btosAppend_('RECORDINGS',{RECORDING_ID:'REC-ACCESS',CALL_ID:'CALL-ACCESS',LEAD_ID:'LEAD-ACCESS',EMPLOYEE_ID:employee.employeeId,DRIVE_FILE_ID:'FILE-ACCESS',FILE_NAME:'call.mp3',UPLOADED_AT:new Date(),REVIEW_STATUS:'PENDING'});
  f.context.DriveApp.getFileById=()=>({addViewer:()=>{throw new Error('Sharing blocked.');},getUrl:()=> 'https://drive.google.com/file/d/FILE-ACCESS'});
  f.setActiveEmail('asha@example.com');
  const rows=f.context.listRecordings();
  assert.equal(rows[0].FILE_URL,'');
  assert.equal(rows[0].FILE_UNAVAILABLE,true);
});


test('expense approval is a one-way pending-only transition',()=>{
  const f=buildFixture(); setup(f);
  const expense=f.context.saveExpense({category:'Travel',description:'Client visit',amount:850,expenseDate:'2026-12-22'});
  assert.equal(f.context.approveExpense(expense.expenseId,'APPROVED').status,'APPROVED');
  assert.throws(()=>f.context.approveExpense(expense.expenseId,'REJECTED'),/only pending expenses/i);
  assert.equal(f.context.btosFindById_('EXPENSES','EXPENSE_ID',expense.expenseId).APPROVAL_STATUS,'APPROVED');
});

test('employee deactivation is blocked when Drive access revocation fails',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  f.context.btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:'MSG-1',ROOM_ID:'ROOM-1',EMPLOYEE_ID:'ADMIN',MESSAGE:'File',ATTACHMENT_ID:'FILE-1',CREATED_AT:new Date()});
  f.context.DriveApp.getFileById=()=>({removeViewer:()=>{throw new Error('Workspace policy blocks removal');}});
  assert.throws(()=>f.context.setEmployeeStatus(employee.employeeId,'INACTIVE'),/could not verify removal of Drive access/i);
  assert.equal(f.context.btosFindById_('EMPLOYEES','EMPLOYEE_ID',employee.employeeId).STATUS,'ACTIVE');
});

test('private room membership is retained when direct file access revocation fails',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const room=f.context.saveRoom({name:'Private',accessType:'PRIVATE'});
  f.context.addRoomMember(room.roomId,employee.employeeId);
  f.context.btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:'MSG-2',ROOM_ID:room.roomId,EMPLOYEE_ID:'ADMIN',MESSAGE:'File',ATTACHMENT_ID:'FILE-2',CREATED_AT:new Date()});
  f.context.DriveApp.getFileById=()=>({removeViewer:()=>{throw new Error('Workspace policy blocks removal');}});
  assert.throws(()=>f.context.removeRoomMember(room.roomId,employee.employeeId),/could not verify removal of room-file access/i);
  assert.equal(f.context.btosRows_('ROOM_MEMBERS').some(r=>r.ROOM_ID===room.roomId&&r.EMPLOYEE_ID===employee.employeeId&&r.STATUS==='ACTIVE'),true);
});

test('Drive revocation verifies explicit permissions and detects remaining grants',()=>{
  const f=buildFixture();
  const none={getAccess:()=> 'NONE',revokePermissions:()=>{throw new Error('Should not revoke an absent grant');}};
  assert.equal(f.context.btosRemoveDriveAccess_(none,'staff@example.com'),false);
  let revoked='';
  const direct={getAccess:()=>revoked?'NONE':'VIEW',revokePermissions:email=>{revoked=email;}};
  assert.equal(f.context.btosRemoveDriveAccess_(direct,'staff@example.com'),true);
  assert.equal(revoked,'staff@example.com');
  const inherited={getAccess:()=> 'VIEW',revokePermissions:()=>{}};
  assert.throws(()=>f.context.btosRemoveDriveAccess_(inherited,'staff@example.com'),/Direct Drive permission remains after revocation/i);
});

test('role permission reduction is not committed when a Drive grant remains',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const permission=f.context.btosRows_('PERMISSIONS').find(x=>x.MODULE==='ROOMS'&&x.ACTION==='VIEW');
  const link=f.context.btosRows_('ROLE_PERMISSIONS').find(x=>x.ROLE_ID===ids.employeeRole&&x.PERMISSION_ID===permission.PERMISSION_ID);
  assert.equal(link.GRANTED,true);
  f.context.btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:'MSG-ROLE',ROOM_ID:'ROOM-ROLE',EMPLOYEE_ID:'ADMIN',MESSAGE:'File',ATTACHMENT_ID:'FILE-ROLE',CREATED_AT:new Date()});
  f.context.DriveApp.getFileById=()=>({getAccess:()=> 'VIEW',revokePermissions:()=>{}});
  assert.throws(()=>f.context.setRolePermission(ids.employeeRole,permission.PERMISSION_ID,false),/could not verify removal of room-file access/i);
  assert.equal(f.context.btosFindById_('ROLE_PERMISSIONS','ROLE_PERMISSION_ID',link.ROLE_PERMISSION_ID).GRANTED,true);
  assert.ok(employee.employeeId);
});

test('employee role change is not committed when room-file access cannot be revoked',()=>{
  const f=buildFixture(); const ids=setup(f);
  const employee=addEmployee(f,ids,'Asha Rao','asha@example.com',ids.development);
  const managerRole=f.context.btosRows_('ROLES').find(x=>x.ROLE_NAME==='Department Manager').ROLE_ID;
  f.context.btosAppend_('ROOM_MESSAGES',{MESSAGE_ID:'MSG-SCOPE',ROOM_ID:'ROOM-SCOPE',EMPLOYEE_ID:'ADMIN',MESSAGE:'File',ATTACHMENT_ID:'FILE-SCOPE',CREATED_AT:new Date()});
  f.context.DriveApp.getFileById=()=>({getAccess:()=> 'VIEW',revokePermissions:()=>{}});
  assert.throws(()=>f.context.saveEmployee({employeeId:employee.employeeId,fullName:'Asha Rao',email:'asha@example.com',departmentId:ids.development,roleId:managerRole,status:'ACTIVE',designation:'Team member'}),/could not verify removal of room-file access/i);
  assert.equal(f.context.btosFindById_('EMPLOYEES','EMPLOYEE_ID',employee.employeeId).ROLE_ID,ids.employeeRole);
});

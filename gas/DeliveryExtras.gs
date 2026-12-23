
function updateProject(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('PROJECTS','EDIT'),id=btosText_(payload.projectId,80),project=btosFindById_('PROJECTS','PROJECT_ID',id);
  if(!project) throw new Error('Project not found.');
  if(!actor.IS_ADMIN&&String(project.PROJECT_MANAGER)!==String(actor.EMPLOYEE_ID)) throw new Error('You cannot edit this project.');
  var name=btosText_(payload.projectName,150);
  if(!name) throw new Error('Project name is required.');
  var manager=actor.IS_ADMIN?btosText_(payload.projectManager,80):String(project.PROJECT_MANAGER||actor.EMPLOYEE_ID);
  if(manager){var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',manager);if(!employee||String(employee.STATUS).toUpperCase()!=='ACTIVE')throw new Error('Project manager must be active.');}
  project.PROJECT_NAME=name;
  project.CLIENT_NAME=btosText_(payload.clientName,150);
  project.DESCRIPTION=btosText_(payload.description,3000);
  project.PROJECT_MANAGER=manager;
  var startDate=btosIsoDate_(payload.startDate,'project start date',false),deadline=btosIsoDate_(payload.deadline,'project deadline',false);
  if(startDate&&deadline&&deadline<startDate)throw new Error('Project deadline cannot be earlier than its start date.');
  project.START_DATE=startDate;
  project.DEADLINE=deadline;
  project.STATUS=btosEnum_(payload.status,['PLANNED','ACTIVE','ON_HOLD','COMPLETED','CANCELLED'],'project status');
  btosUpdateRecord_('PROJECTS','PROJECT_ID',id,project);
  btosAudit_(actor.EMAIL,'UPDATE','PROJECTS',id,'Project updated: '+name);
  return {success:true,projectId:id};

  });
}
function updateTask(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('TASKS','EDIT'),id=btosText_(payload.taskId,80),task=btosFindById_('TASKS','TASK_ID',id);
  if(!task) throw new Error('Task not found.');
  if(!btosCanAccessTask_(actor,task)) throw new Error('Task access denied.');
  var title=btosText_(payload.title,180);if(!title)throw new Error('Task title is required.');
  var canAssign=actor.IS_ADMIN||btosHasPermission_(actor,'TASKS','ASSIGN');
  var assignee=canAssign?btosText_(payload.assignedTo,80):String(task.ASSIGNED_TO||actor.EMPLOYEE_ID);
  if(assignee){
    var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',assignee);
    if(!employee||String(employee.STATUS).toUpperCase()!=='ACTIVE')throw new Error('Task assignee must be active.');
    if(!actor.IS_ADMIN&&String(employee.DEPARTMENT_ID)!==String(actor.DEPARTMENT_ID))throw new Error('Department Managers can assign tasks only within their own department.');
  }
  var projectId=btosText_(payload.projectId,80);
  if(projectId) {
    var selectedProject=btosFindById_('PROJECTS','PROJECT_ID',projectId);
    if(!selectedProject) throw new Error('Selected project does not exist.');
    if(!actor.IS_ADMIN&&projectId!==String(task.PROJECT_ID||'')&&String(selectedProject.PROJECT_MANAGER)!==String(actor.EMPLOYEE_ID)) throw new Error('You can only link tasks to your own projects.');
  }
  var departmentId=actor.IS_ADMIN?btosText_(payload.departmentId,80):String(task.DEPARTMENT_ID||'');
  if(departmentId&&!btosRows_('DEPARTMENTS').some(function(d){return String(d.DEPARTMENT_ID)===departmentId&&String(d.STATUS).toUpperCase()==='ACTIVE';})) throw new Error('Selected department must be active.');
  var previousAssignee=String(task.ASSIGNED_TO||'');
  task.TITLE=title;
  task.DESCRIPTION=btosText_(payload.description,3000);
  task.ASSIGNED_TO=assignee;
  if(assignee&&String(assignee)!==previousAssignee) btosNotifyEmployee_(assignee,'Task reassigned to you','You are now responsible for: '+title+(task.DEADLINE?' · Due '+task.DEADLINE:''));
  task.DEPARTMENT_ID=departmentId;
  task.PROJECT_ID=projectId;
  task.PRIORITY=btosEnum_(payload.priority,['LOW','MEDIUM','HIGH','URGENT'],'task priority');
  task.STATUS=btosEnum_(payload.status,['TODO','IN_PROGRESS','BLOCKED','DONE'],'task status');
  task.DEADLINE=btosIsoDate_(payload.deadline,'task deadline',false);
  btosUpdateRecord_('TASKS','TASK_ID',id,task);
  btosAudit_(actor.EMAIL,'UPDATE','TASKS',id,'Task updated: '+title);
  return {success:true,taskId:id};

  });
}

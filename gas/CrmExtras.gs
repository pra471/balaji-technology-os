
function updateLead(payload) {
  return btosWithLock_(function() {
  var actor=btosRequire_('LEADS','EDIT'),id=btosText_(payload.leadId,80),lead=btosFindById_('LEADS','LEAD_ID',id);
  if(!lead) throw new Error('Lead not found.');
  if(!actor.IS_ADMIN&&String(lead.ASSIGNED_TO)!==String(actor.EMPLOYEE_ID)) throw new Error('You cannot edit another employee’s lead.');
  var company=btosText_(payload.companyName,150),contact=btosText_(payload.contactName,120);
  if(!company||!contact) throw new Error('Company and contact name are required.');
  var assigned=actor.IS_ADMIN?btosText_(payload.assignedTo,80):String(lead.ASSIGNED_TO||actor.EMPLOYEE_ID);
  if(assigned){var employee=btosFindById_('EMPLOYEES','EMPLOYEE_ID',assigned);if(!employee||String(employee.STATUS).toUpperCase()!=='ACTIVE')throw new Error('Assigned employee must be active.');}
  lead.COMPANY_NAME=company;
  lead.CONTACT_NAME=contact;
  lead.PHONE=btosText_(payload.phone,40);
  lead.EMAIL=payload.email?btosEmail_(payload.email):'';
  lead.SERVICE_REQUIRED=btosText_(payload.serviceRequired,200);
  lead.SOURCE=btosText_(payload.source,100);
  lead.ASSIGNED_TO=assigned;
  lead.STATUS=btosEnum_(payload.status,['NEW','CONTACTED','QUALIFIED','PROPOSAL','WON','LOST'],'lead status');
  lead.FOLLOW_UP_DATE=btosIsoDate_(payload.followUpDate,'lead follow-up date',false);
  btosUpdateRecord_('LEADS','LEAD_ID',id,lead);
  btosAudit_(actor.EMAIL,'UPDATE','LEADS',id,'Lead updated: '+company);
  return {success:true,leadId:id};

  });
}

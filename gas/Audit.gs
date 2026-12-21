function btosAudit_(actorEmail, action, moduleName, recordId, details) {
  var cleanDetails = String(details || '').replace(/(?:token|password|secret|authorization)\s*[:=]\s*[^,; ]+/ig, '$1=[REDACTED]').slice(0, 1500);
  btosAppend_('AUDIT_LOG', {
    LOG_ID: btosId_('LOG'),
    ACTOR_ID: actorEmail || '',
    ACTION: action || '',
    MODULE: moduleName || '',
    RECORD_ID: recordId || '',
    TIMESTAMP: new Date(),
    DETAILS: cleanDetails
  });
}

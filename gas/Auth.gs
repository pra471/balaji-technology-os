/**
 * Google sign-in exchange and short-lived BTOS API sessions.
 *
 * Google Identity Services supplies a Google ID token in the browser.
 * Firebase Identity Toolkit validates/exchanges that token. The Firebase ID
 * token never leaves Apps Script; the browser receives only an opaque,
 * short-lived session handle.
 */
var BTOS_REQUEST_ACTOR_EMAIL_ = '';

function btosAuthProperties_() {
  return PropertiesService.getScriptProperties();
}

function getBtosLoginConfig() {
  var properties = btosAuthProperties_();
  var clientId = String(properties.getProperty('BTOS_GOOGLE_CLIENT_ID') || '').trim();
  var apiKey = String(properties.getProperty('BTOS_FIREBASE_API_KEY') || '').trim();
  if (!clientId || !apiKey) {
    return { configured: false, message: 'Google sign-in has not been configured by the administrator yet.' };
  }
  var nonce = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('BTOS_LOGIN_NONCE_' + nonce, '1', 600);
  return { configured: true, clientId: clientId, nonce: nonce };
}

/**
 * Decode JWT claims for preliminary shape/nonce checks only.
 * The signature is NOT trusted here. Firebase Identity Toolkit verifies the
 * Google credential cryptographically before an application session is issued.
 */
function btosReadGoogleCredentialClaims_(credential) {
  var token = String(credential || '');
  if (token.length < 100 || token.length > 12000) throw new Error('Google sign-in credential is missing or malformed.');
  var parts = token.split('.');
  if (parts.length !== 3) throw new Error('Google sign-in credential is malformed.');
  var header, claims;
  try {
    header = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString('UTF-8'));
    claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString('UTF-8'));
  } catch (error) {
    throw new Error('Google sign-in credential could not be decoded.');
  }
  if (!header || header.alg !== 'RS256' || !header.kid) throw new Error('Google sign-in credential uses an unsupported signature format.');
  if (!claims || !claims.sub || !claims.email) throw new Error('Google sign-in credential is missing required identity claims.');
  return claims;
}

function btosValidateGoogleCredentialClaims_(claims, nonce, clientId) {
  var now = Math.floor(Date.now() / 1000);
  var issuer = String(claims.iss || '');
  if (issuer !== 'accounts.google.com' && issuer !== 'https://accounts.google.com') {
    throw new Error('Google sign-in issuer is invalid.');
  }
  if (String(claims.aud || '') !== String(clientId)) throw new Error('Google sign-in audience does not match this application.');
  if (!claims.exp || Number(claims.exp) <= now + 15) throw new Error('Google sign-in credential has expired.');
  if (!claims.iat || Number(claims.iat) > now + 60 || Number(claims.iat) < now - 600) {
    throw new Error('Google sign-in credential is too old. Please sign in again.');
  }
  if (String(claims.nonce || '') !== String(nonce || '')) throw new Error('Google sign-in nonce is invalid or has expired.');
  if (claims.email_verified !== true && String(claims.email_verified).toLowerCase() !== 'true') {
    throw new Error('Use a Google account with a verified email address.');
  }
  return String(claims.email || '').trim().toLowerCase();
}

function btosRequireRegisteredAccount_(email) {
  var normalized = String(email || '').trim().toLowerCase();
  if (!normalized) throw new Error('Google account email is missing.');
  if (btosIsAdmin_(normalized)) return true;
  var active = btosRows_('EMPLOYEES').some(function(row) {
    return String(row.EMAIL || '').trim().toLowerCase() === normalized &&
      String(row.STATUS || '').toUpperCase() === 'ACTIVE';
  });
  if (!active) throw new Error('This Google account is not registered as an active BTOS employee. Contact the administrator.');
  return true;
}

function btosAuthSessionKey_(sessionToken) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(sessionToken || ''),
    Utilities.Charset.UTF_8
  );
  return 'BTOS_AUTH_SESSION_' + Utilities.base64EncodeWebSafe(digest).replace(/=+$/g, '');
}

function btosIssueAuthSession_(email, uid, ttlSeconds) {
  var ttl = Math.max(60, Math.min(3300, Number(ttlSeconds) || 3300));
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  var session = {
    email: String(email || '').trim().toLowerCase(),
    uid: String(uid || ''),
    issuedAt: Date.now(),
    expiresAt: Date.now() + ttl * 1000
  };
  CacheService.getScriptCache().put(btosAuthSessionKey_(token), JSON.stringify(session), ttl);
  return token;
}

function btosReadAuthSession_(sessionToken) {
  var token = String(sessionToken || '');
  if (!/^[A-Za-z0-9-]{60,100}$/.test(token)) throw new Error('AUTH_SESSION_EXPIRED: Please sign in again.');
  var raw = CacheService.getScriptCache().get(btosAuthSessionKey_(token));
  if (!raw) throw new Error('AUTH_SESSION_EXPIRED: Your sign-in session has expired. Please sign in again.');
  var session;
  try { session = JSON.parse(raw); } catch (error) { throw new Error('AUTH_SESSION_EXPIRED: Please sign in again.'); }
  if (!session.email || !session.uid || Number(session.expiresAt) <= Date.now()) {
    CacheService.getScriptCache().remove(btosAuthSessionKey_(token));
    throw new Error('AUTH_SESSION_EXPIRED: Your sign-in session has expired. Please sign in again.');
  }
  return session;
}

function btosExchangeGoogleCredential_(credential, apiKey) {
  var url = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + encodeURIComponent(apiKey);
  var payload = {
    postBody: 'id_token=' + encodeURIComponent(credential) + '&providerId=google.com',
    requestUri: 'https://script.google.com',
    returnSecureToken: true
  };
  var response;
  try {
    response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
  } catch (error) {
    throw new Error('Google sign-in verification service is temporarily unavailable. Please try again.');
  }
  var status = response.getResponseCode();
  var body = {};
  try { body = JSON.parse(response.getContentText() || '{}'); } catch (error) {}
  if (status !== 200) {
    var code = body && body.error && body.error.message ? String(body.error.message).split(/\s+/)[0] : 'VERIFICATION_FAILED';
    throw new Error('Google sign-in could not be verified (' + code + '). Check the Firebase Google provider configuration.');
  }
  return body;
}

/** Public login endpoint. It never accepts an email address from the browser. */
function btosSignInWithGoogle(credential, nonce) {
  var properties = btosAuthProperties_();
  var clientId = String(properties.getProperty('BTOS_GOOGLE_CLIENT_ID') || '').trim();
  var apiKey = String(properties.getProperty('BTOS_FIREBASE_API_KEY') || '').trim();
  if (!clientId || !apiKey) throw new Error('Google sign-in is not configured. Contact the BTOS administrator.');

  var cache = CacheService.getScriptCache();
  var nonceKey = 'BTOS_LOGIN_NONCE_' + String(nonce || '');
  if (!nonce || cache.get(nonceKey) !== '1') throw new Error('Google sign-in challenge has expired. Refresh the page and try again.');

  var claims = btosReadGoogleCredentialClaims_(credential);
  var email = btosValidateGoogleCredentialClaims_(claims, nonce, clientId);

  // Reject unknown/inactive accounts before asking Firebase to create or exchange
  // an identity. The email is still treated as untrusted until Firebase verifies
  // the signed Google credential below.
  btosRequireRegisteredAccount_(email);

  // Consume the one-time nonce before making the external verification request.
  cache.remove(nonceKey);
  var identity = btosExchangeGoogleCredential_(credential, apiKey);
  var verifiedEmail = String(identity.email || '').trim().toLowerCase();
  if (identity.providerId !== 'google.com' || !identity.localId || !identity.idToken || !identity.federatedId) {
    throw new Error('Firebase did not return a verified Google identity.');
  }
  var expectedFederatedId = 'https://accounts.google.com/' + String(claims.sub);
  if (String(identity.federatedId) !== expectedFederatedId) throw new Error('Verified Google account subject did not match the sign-in request.');
  if (!verifiedEmail || verifiedEmail !== email) throw new Error('Verified Google account did not match the sign-in request.');
  if (identity.emailVerified !== true && String(identity.emailVerified).toLowerCase() !== 'true') {
    throw new Error('Google account email verification is required.');
  }

  // Re-check active employee membership after the external exchange in case the
  // administrator changed the employee record while sign-in was in progress.
  btosRequireRegisteredAccount_(verifiedEmail);
  var expiresIn = Number(identity.expiresIn) || 3600;
  var sessionToken = btosIssueAuthSession_(verifiedEmail, identity.localId, expiresIn - 120);
  return {
    success: true,
    sessionToken: sessionToken,
    expiresIn: Math.min(3300, Math.max(60, expiresIn - 120)),
    user: { email: verifiedEmail }
  };
}

function btosSignOut(sessionToken) {
  if (sessionToken) CacheService.getScriptCache().remove(btosAuthSessionKey_(sessionToken));
  return { success: true };
}

/**
 * Single allow-listed RPC entry point for employee sessions. Direct calls to
 * module functions remain fail-closed when Apps Script cannot identify the
 * accessing user; the browser must call this dispatcher with its opaque session.
 */
function btosApi(sessionToken, methodName, args) {
  var session = btosReadAuthSession_(sessionToken);
  var methods = {
    addRoomMember: addRoomMember,
    addTaskComment: addTaskComment,
    approveExpense: approveExpense,
    btosSeedSystem: btosSeedSystem,
    checkIn: checkIn,
    checkOut: checkOut,
    createRoomMeeting: createRoomMeeting,
    getAccountsData: getAccountsData,
    getAnalyticsData: getAnalyticsData,
    getAnnouncements: getAnnouncements,
    getAuditLogs: getAuditLogs,
    getBtosBootstrap: getBtosBootstrap,
    getBtosDriveFolderStatus: getBtosDriveFolderStatus,
    getDashboardData: getDashboardData,
    getEmployeeManagementData: getEmployeeManagementData,
    getLeads: getLeads,
    getMyAttendance: getMyAttendance,
    getMyDailyReports: getMyDailyReports,
    getMyNotificationsWithCount: getMyNotificationsWithCount,
    getRolePermissionData: getRolePermissionData,
    getRoomMembers: getRoomMembers,
    getRoomMessagesDetailed: getRoomMessagesDetailed,
    getRooms: getRooms,
    initializeBtosDriveFolders: initializeBtosDriveFolders,
    listCallLogs: listCallLogs,
    listDepartmentEmployeesForTaskAssignment: listDepartmentEmployeesForTaskAssignment,
    listEmployeesForAssignment: listEmployeesForAssignment,
    listLeaveRequests: listLeaveRequests,
    listMeetingNotes: listMeetingNotes,
    listProjects: listProjects,
    listRecordings: listRecordings,
    listRoomMeetings: listRoomMeetings,
    listTaskComments: listTaskComments,
    listTasks: listTasks,
    logCall: logCall,
    markNotificationRead: markNotificationRead,
    postRoomMessage: postRoomMessage,
    publishAnnouncement: publishAnnouncement,
    recordPayment: recordPayment,
    removeRoomMember: removeRoomMember,
    requestLeave: requestLeave,
    reviewLeave: reviewLeave,
    reviewRecording: reviewRecording,
    runBtosDiagnostics: runBtosDiagnostics,
    saveDepartment: saveDepartment,
    saveEmployee: saveEmployee,
    saveExpense: saveExpense,
    saveInvoice: saveInvoice,
    saveLead: saveLead,
    saveMeetingNotes: saveMeetingNotes,
    saveProject: saveProject,
    saveRole: saveRole,
    saveRoom: saveRoom,
    saveTask: saveTask,
    seedBtosRoleDefaults: seedBtosRoleDefaults,
    setEmployeeStatus: setEmployeeStatus,
    setRolePermission: setRolePermission,
    submitDailyReport: submitDailyReport,
    updateLead: updateLead,
    updateLeadStatus: updateLeadStatus,
    updateProject: updateProject,
    updateProjectStatus: updateProjectStatus,
    updateTask: updateTask,
    updateTaskStatus: updateTaskStatus,
    uploadCallRecording: uploadCallRecording,
    uploadRoomAttachment: uploadRoomAttachment
  };
  var operation = String(methodName || '');
  if (!Object.prototype.hasOwnProperty.call(methods, operation)) throw new Error('This BTOS operation is not available through the authenticated API.');
  var method = methods[operation];
  if (typeof method !== 'function') throw new Error('This BTOS operation is not available through the authenticated API.');
  if (!Array.isArray(args) || args.length > 10) throw new Error('Invalid request arguments.');

  var previousActor = BTOS_REQUEST_ACTOR_EMAIL_;
  try {
    BTOS_REQUEST_ACTOR_EMAIL_ = session.email;
    btosCurrentEmployee_(); // Re-check active status on every API request.
    return method.apply(null, args);
  } finally {
    BTOS_REQUEST_ACTOR_EMAIL_ = previousActor;
  }
}

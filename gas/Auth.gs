/**
 * Passwordless mailbox verification for BTOS employees.
 * This verifies mailbox ownership, not Google OIDC SSO.
 */
var BTOS_AUTH_CONFIG_ = {
  OTP_TTL_SECONDS: 300, SESSION_TTL_SECONDS: 21600, MAX_OTP_ATTEMPTS: 5,
  EMAIL_REQUEST_LIMIT: 3, EMAIL_WINDOW_SECONDS: 900,
  GLOBAL_REQUEST_LIMIT: 20, GLOBAL_WINDOW_SECONDS: 900,
  UNKNOWN_GLOBAL_REQUEST_LIMIT: 60, UNKNOWN_GLOBAL_WINDOW_SECONDS: 900
};
function btosAuthCache_(){return CacheService.getScriptCache();}
function btosAuthUuid_(){return String(Utilities.getUuid()).replace(/-/g,'').toLowerCase();}
function btosAuthHash_(value){
  var bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value),Utilities.Charset.UTF_8);
  return bytes.map(function(b){var n=(b+256)%256;return ('0'+n.toString(16)).slice(-2);}).join('');
}
function btosAuthSafeEqual_(a,b){
  a=String(a||'');b=String(b||'');if(a.length!==b.length)return false;
  var diff=0;for(var i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
function btosAuthIncrementWindow_(cache,key,limit,windowSeconds,now){
  var v=null;try{v=JSON.parse(cache.get(key)||'null');}catch(e){}
  if(!v||!v.windowEndsAt||now>=Number(v.windowEndsAt))v={count:0,windowEndsAt:now+windowSeconds*1000};
  if(Number(v.count)>=limit)return false;v.count=Number(v.count)+1;
  cache.put(key,JSON.stringify(v),Math.max(1,Math.ceil((Number(v.windowEndsAt)-now)/1000)));return true;
}
function btosAuthRateAllowed_(email){
  var lock=LockService.getScriptLock();lock.waitLock(5000);
  try{
    var cache=btosAuthCache_(),now=Date.now();
    if(!btosAuthIncrementWindow_(cache,'BTOS_OTP_EMAIL_RATE_'+btosAuthHash_(email),BTOS_AUTH_CONFIG_.EMAIL_REQUEST_LIMIT,BTOS_AUTH_CONFIG_.EMAIL_WINDOW_SECONDS,now))return false;
    return btosAuthIncrementWindow_(cache,'BTOS_OTP_GLOBAL_RATE',BTOS_AUTH_CONFIG_.GLOBAL_REQUEST_LIMIT,BTOS_AUTH_CONFIG_.GLOBAL_WINDOW_SECONDS,now);
  }finally{lock.releaseLock();}
}
function btosAuthUnknownRateAllowed_(){
  var lock=LockService.getScriptLock();lock.waitLock(5000);
  try{
    return btosAuthIncrementWindow_(btosAuthCache_(),'BTOS_OTP_UNKNOWN_GLOBAL_RATE',BTOS_AUTH_CONFIG_.UNKNOWN_GLOBAL_REQUEST_LIMIT,BTOS_AUTH_CONFIG_.UNKNOWN_GLOBAL_WINDOW_SECONDS,Date.now());
  }finally{lock.releaseLock();}
}
function btosAuthEmailIsEligible_(email){
  var normalized=String(email||'').trim().toLowerCase();
  if(normalized&&normalized===btosAdminEmail_())return true;
  return btosRows_('EMPLOYEES').some(function(e){return String(e.EMAIL||'').trim().toLowerCase()===normalized&&String(e.STATUS||'').toUpperCase()==='ACTIVE';});
}
function btosAuthRemoveChallenge_(cache,id,email){
  cache.remove('BTOS_OTP_CHALLENGE_'+id);
  var currentKey='BTOS_OTP_CURRENT_'+btosAuthHash_(email);
  if(cache.get(currentKey)===id)cache.remove(currentKey);
}
function btosAuthGenericResponse_(id){
  return {success:true,challengeId:id,expiresInSeconds:BTOS_AUTH_CONFIG_.OTP_TTL_SECONDS,message:'If this email belongs to an active BTOS account, a verification code has been sent.'};
}
function requestBtosLoginCode(email){
  var normalized=btosEmail_(email),id=btosAuthUuid_();
  if(!btosAuthEmailIsEligible_(normalized)){
    btosAuthUnknownRateAllowed_();
    return btosAuthGenericResponse_(id);
  }
  if(!btosAuthRateAllowed_(normalized))return btosAuthGenericResponse_(id);
  var code=String(parseInt(btosAuthUuid_().slice(0,8),16)%1000000).padStart(6,'0');
  var challenge={email:normalized,codeHash:btosAuthHash_(id+':'+code),attempts:0,expiresAt:Date.now()+BTOS_AUTH_CONFIG_.OTP_TTL_SECONDS*1000};
  var cache=btosAuthCache_(),current='BTOS_OTP_CURRENT_'+btosAuthHash_(normalized),lock=LockService.getScriptLock();
  lock.waitLock(5000);
  try{
    var previous=cache.get(current);if(previous)cache.remove('BTOS_OTP_CHALLENGE_'+previous);
    cache.put('BTOS_OTP_CHALLENGE_'+id,JSON.stringify(challenge),BTOS_AUTH_CONFIG_.OTP_TTL_SECONDS);
    cache.put(current,id,BTOS_AUTH_CONFIG_.OTP_TTL_SECONDS);
  }finally{lock.releaseLock();}
  try{
    if(MailApp.getRemainingDailyQuota()<=0)throw new Error('Mail quota unavailable.');
    MailApp.sendEmail({to:normalized,subject:'Your Balaji Technology OS sign-in code',body:'Your Balaji Technology OS verification code is: '+code+'\n\nThis code expires in 5 minutes and can be used only once. If you did not request it, ignore this email.'});
  }catch(error){
    btosAuthRemoveChallenge_(cache,id,normalized);
    Logger.log('BTOS sign-in email delivery failed: '+String(error&&error.message||error).slice(0,200));
  }
  return btosAuthGenericResponse_(id);
}
function authorizeBtosMail(){btosRequireAdmin_();return {success:true,remainingDailyQuota:MailApp.getRemainingDailyQuota()};}
function verifyBtosLoginCode(challengeId,email,code){
  challengeId=String(challengeId||'').trim().toLowerCase();var normalized=btosEmail_(email);code=String(code||'').trim();
  if(!/^[a-f0-9]{32}$/.test(challengeId)||!/^\d{6}$/.test(code))throw new Error('The code is invalid or expired. Request a new code.');
  var cache=btosAuthCache_(),key='BTOS_OTP_CHALLENGE_'+challengeId,lock=LockService.getScriptLock(),outcome=null;
  lock.waitLock(5000);
  try{
    var raw=cache.get(key);if(!raw)throw new Error('The code is invalid or expired. Request a new code.');
    var c;try{c=JSON.parse(raw);}catch(e){cache.remove(key);throw new Error('The code is invalid or expired. Request a new code.');}
    if(String(c.email||'').toLowerCase()!==normalized||Date.now()>=Number(c.expiresAt)||Number(c.attempts)>=BTOS_AUTH_CONFIG_.MAX_OTP_ATTEMPTS){
      btosAuthRemoveChallenge_(cache,challengeId,normalized);throw new Error('The code is invalid or expired. Request a new code.');
    }
    var hash=btosAuthHash_(challengeId+':'+code);
    if(!btosAuthSafeEqual_(c.codeHash,hash)){
      c.attempts=Number(c.attempts)+1;var remaining=Math.ceil((Number(c.expiresAt)-Date.now())/1000);
      if(c.attempts>=BTOS_AUTH_CONFIG_.MAX_OTP_ATTEMPTS||remaining<=0)btosAuthRemoveChallenge_(cache,challengeId,normalized);
      else cache.put(key,JSON.stringify(c),remaining);
      outcome={success:false};
    }else{
      if(!btosAuthEmailIsEligible_(normalized)){btosAuthRemoveChallenge_(cache,challengeId,normalized);throw new Error('The code is invalid or expired. Request a new code.');}
      btosAuthRemoveChallenge_(cache,challengeId,normalized);
      var token=btosAuthUuid_()+btosAuthUuid_(),expires=Date.now()+BTOS_AUTH_CONFIG_.SESSION_TTL_SECONDS*1000;
      cache.put('BTOS_SESSION_'+btosAuthHash_(token),JSON.stringify({email:normalized,expiresAt:expires}),BTOS_AUTH_CONFIG_.SESSION_TTL_SECONDS);
      outcome={success:true,token:token,expiresAt:expires};
    }
  }finally{lock.releaseLock();}
  if(!outcome||!outcome.success)throw new Error('The code is invalid or expired. Request a new code.');
  return {success:true,token:outcome.token,expiresAt:outcome.expiresAt};
}
function btosResolveSessionEmail_(token){
  token=String(token||'');if(token.length<48||token.length>128)throw new Error('Your BTOS session is invalid or expired. Sign in again.');
  var cache=btosAuthCache_(),key='BTOS_SESSION_'+btosAuthHash_(token),raw=cache.get(key);
  if(!raw)throw new Error('Your BTOS session is invalid or expired. Sign in again.');
  var s;try{s=JSON.parse(raw);}catch(e){cache.remove(key);throw new Error('Your BTOS session is invalid or expired. Sign in again.');}
  if(!s.email||Date.now()>=Number(s.expiresAt)){cache.remove(key);throw new Error('Your BTOS session is invalid or expired. Sign in again.');}
  return String(s.email).trim().toLowerCase();
}
function logoutBtosSession(token){
  token=String(token||'');if(token.length>=48&&token.length<=128)btosAuthCache_().remove('BTOS_SESSION_'+btosAuthHash_(token));
  return {success:true};
}

// Outgoing call from the browser dialer. Public URL (the call is processed in IE1, so the US1
// signature check cannot be used): only our account, our shared secret, German non-premium numbers.
const PREMIUM = /^\+49(900|137|138|118|19|180|700|32)/;
exports.handler = (context, event, callback) => {
  const twiml = new Twilio.twiml.VoiceResponse();
  const to = String(event.To || '');
  const allowed = event.AccountSid === context.ACCOUNT_SID && event.Key === context.DIALER_SECRET
    && /^\+49\d{6,13}$/.test(to) && !PREMIUM.test(to);
  if (!allowed) {
    twiml.reject();
    return callback(null, twiml);
  }
  // Dual channel: channel 1 = me (parent leg), channel 2 = the lead.
  const dial = twiml.dial({ callerId: context.CALLER_ID, answerOnBridge: true,
    ...(event.Record === '1' ? { record: 'record-from-answer-dual' } : {}) });
  dial.number(to);
  return callback(null, twiml);
};

// Callback to our number: ring the browser dialer for 25 s, then voicemail.
exports.handler = (context, event, callback) => {
  const twiml = new Twilio.twiml.VoiceResponse();
  const dial = twiml.dial({ timeout: 25, action: '/voicemail', record: 'record-from-answer-dual' });
  const client = dial.client({}, context.CLIENT_IDENTITY || 'dialer');
  client.parameter({ name: 'From', value: event.From || '' });
  client.parameter({ name: 'ParentSid', value: event.CallSid || '' });
  return callback(null, twiml);
};

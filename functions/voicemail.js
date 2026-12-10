exports.handler = (context, event, callback) => {
  const twiml = new Twilio.twiml.VoiceResponse();
  // done=1: back from <Record>; without an action Twilio re-runs this handler and repeats the greeting.
  if (event.DialCallStatus === 'completed' || event.done === '1') {
    twiml.hangup();
    return callback(null, twiml);
  }
  twiml.say({ language: 'de-DE', voice: 'Polly.Daniel-Neural' }, context.VOICEMAIL_GREETING
    || 'Hallo, ich bin gerade im Gespräch. Bitte hinterlassen Sie Ihren Namen und Ihre Nummer, ich rufe Sie zurück.');
  twiml.record({ maxLength: 120, playBeep: true, finishOnKey: '#', action: '/voicemail?done=1' });
  return callback(null, twiml);
};

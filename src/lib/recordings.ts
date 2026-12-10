import type { Direction, RecordingKind } from './domain';

export const SPEAKERS_BY_KIND: Record<RecordingKind, readonly string[]> = {
  // Outgoing: channel 1 = me (browser leg), channel 2 = the lead.
  anruf: ['Ich', 'Lead'],
  // Callback: the caller's PSTN leg is channel 1, my browser client channel 2.
  rueckruf: ['Lead', 'Ich'],
  mailbox: ['Anrufer'],
};

/**
 * Which kind a recording is. A known call (callmap) decides by direction; an unknown call is
 * inbound by definition: dual channel = answered callback, mono = voicemail.
 */
export function recordingKind(input: { knownDirection: Direction | null; channels: number }): RecordingKind {
  if (input.knownDirection === 'outbound') return 'anruf';
  if (input.knownDirection === 'inbound') return 'rueckruf';
  return input.channels === 2 ? 'rueckruf' : 'mailbox';
}

/** Unanswered callback legs leave a near-empty recording, and Whisper invents words on silence. */
export const MIN_RECORDING_SECONDS = 3;

export function shouldFetchRecording(rec: { status: string; duration: number }): boolean {
  return rec.status === 'completed' && rec.duration >= MIN_RECORDING_SECONDS;
}

/** File name used on disk: <HHMMSS>_<kind>_<RecordingSid>.mp3 inside <YYYY-MM-DD>/. */
export function recordingFileName(localTime: string, kind: RecordingKind, recordingSid: string): string {
  return `${localTime}_${kind}_${recordingSid}.mp3`;
}

/** Strip the "# title" header transcribe.py writes. */
export function transcriptBody(markdown: string): string {
  return markdown.replace(/^# .*\n+/, '').trim();
}

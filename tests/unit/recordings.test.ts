import { describe, expect, it } from 'vitest';
import { recordingKind, shouldFetchRecording, SPEAKERS_BY_KIND, transcriptBody } from '@/lib/recordings';

describe('recording kind and speakers', () => {
  it('maps known directions', () => {
    expect(recordingKind({ knownDirection: 'outbound', channels: 2 })).toBe('anruf');
    expect(recordingKind({ knownDirection: 'inbound', channels: 2 })).toBe('rueckruf');
  });
  it('maps unknown inbound calls by channel count', () => {
    expect(recordingKind({ knownDirection: null, channels: 2 })).toBe('rueckruf');
    expect(recordingKind({ knownDirection: null, channels: 1 })).toBe('mailbox');
  });
  it('puts me on channel 1 for outgoing and the lead on channel 1 for callbacks', () => {
    expect(SPEAKERS_BY_KIND.anruf).toEqual(['Ich', 'Lead']);
    expect(SPEAKERS_BY_KIND.rueckruf).toEqual(['Lead', 'Ich']);
    expect(SPEAKERS_BY_KIND.mailbox).toEqual(['Anrufer']);
  });
  it('skips recordings under 3 s and unfinished ones', () => {
    expect(shouldFetchRecording({ status: 'completed', duration: 2 })).toBe(false);
    expect(shouldFetchRecording({ status: 'completed', duration: 3 })).toBe(true);
    expect(shouldFetchRecording({ status: 'processing', duration: 40 })).toBe(false);
  });
  it('strips the transcript title', () => {
    expect(transcriptBody('# Testanruf\n\n[0:00] **Ich:** Hallo\n')).toBe('[0:00] **Ich:** Hallo');
  });
});

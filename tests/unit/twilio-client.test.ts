import { describe, expect, it } from 'vitest';
import { describeCallError } from '@/lib/twilio-client';

const general = { code: 31000, message: 'General Error' };

describe('describeCallError', () => {
  it('reports an unanswered outbound call as no answer', () => {
    expect(describeCallError(general, 'outbound', false)).toBe('Nicht abgenommen oder besetzt.');
  });

  it('keeps the Twilio error once the call was answered', () => {
    expect(describeCallError(general, 'outbound', true)).toContain('31000');
  });

  it('keeps the Twilio error for inbound calls and other codes', () => {
    expect(describeCallError(general, 'inbound', false)).toContain('31000');
    expect(describeCallError({ code: 31005, message: 'Connection error' }, 'outbound', false)).toContain('31005');
  });
});

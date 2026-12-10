import { describe, expect, it } from 'vitest';
import { saveResultInput, updateLeadInput } from '@/lib/api';
import { DISPOSITIONS, isStage, STAGES, validateStageChange } from '@/lib/domain';
import { translate } from '@/lib/i18n';

describe('stages', () => {
  it('every stage has a label and help text', () => {
    for (const s of STAGES) expect(translate('de', `stage.${s}`) && translate('en', `stage.${s}.help`)).toBeTruthy();
  });
  it('rejects unknown stages', () => {
    expect(isStage('geprueft')).toBe(true);
    expect(isStage('geprüft')).toBe(false);
    expect(updateLeadInput.safeParse({ stage: 'nope' }).success).toBe(false);
  });
  it('in_bearbeitung requires a next contact', () => {
    expect(validateStageChange({ stage: 'in_bearbeitung', nextContactAt: null, disqualifyReason: null }).ok).toBe(false);
    expect(
      validateStageChange({ stage: 'in_bearbeitung', nextContactAt: '2026-12-11T13:00:00Z', disqualifyReason: null }).ok,
    ).toBe(true);
  });
  it('ungeeignet requires a reason', () => {
    expect(validateStageChange({ stage: 'ungeeignet', nextContactAt: null, disqualifyReason: '  ' }).ok).toBe(false);
    expect(validateStageChange({ stage: 'ungeeignet', nextContactAt: null, disqualifyReason: 'Kette' }).ok).toBe(true);
  });
});

describe('dispositions', () => {
  const base = { callSid: null, note: '', stage: 'geprueft', nextContactAt: null, disqualifyReason: null };
  it('accepts the three dispositions only', () => {
    for (const d of DISPOSITIONS) expect(saveResultInput.safeParse({ ...base, disposition: d }).success).toBe(true);
    expect(saveResultInput.safeParse({ ...base, disposition: 'voicemail' }).success).toBe(false);
  });
  it('requires a UTC timestamp for the next contact', () => {
    expect(saveResultInput.safeParse({ ...base, disposition: null, nextContactAt: 'Do 14 Uhr' }).success).toBe(false);
  });
});

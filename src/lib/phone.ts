// German phone helpers. E.164 is the storage format; display follows the usual "030 1234567" style.

/** Normalise any German-style number to E.164 (+49...). Returns null when it is not a phone number. */
export function normalizePhone(raw: string | null | undefined, defaultCountry = '49'): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/\(0\)/g, '');
  const plus = s.startsWith('+');
  s = s.replace(/\D/g, '');
  if (!s) return null;
  if (plus) return s.length >= 8 ? `+${s}` : null;
  if (s.startsWith('00')) return `+${s.slice(2)}`;
  if (s.startsWith('0')) return `+${defaultCountry}${s.slice(1)}`;
  return s.length >= 8 ? `+${s}` : null;
}

const TWO_DIGIT_AREAS = new Set(['30', '40', '69', '89']);

/** Length of the German area code without the leading 0 (heuristic, good for display only). */
function germanAreaLength(national: string): number {
  if (/^1[5-7]/.test(national)) return 3;
  if (TWO_DIGIT_AREAS.has(national.slice(0, 2))) return 2;
  if (/^[2-9]\d1/.test(national)) return 3;
  return 4;
}

export function formatPhoneDisplay(e164: string | null | undefined): string {
  if (!e164) return '';
  if (!e164.startsWith('+49')) return e164;
  const national = e164.slice(3);
  const len = germanAreaLength(national);
  return `0${national.slice(0, len)} ${national.slice(len)}`;
}

/** Whole euros. No compact notation: German drops the currency sign below one million. */
export const EURO: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 };

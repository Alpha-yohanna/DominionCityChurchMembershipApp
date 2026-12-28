/**
 * Normalise a phone number to E.164. Nigerian local formats are assumed when
 * no country code is given (e.g. 0803 123 4567 → +2348031234567).
 * Returns null when the input cannot be a valid number.
 */
export function normalisePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  let e164: string;
  if (hasPlus) {
    e164 = `+${digits}`;
  } else if (digits.startsWith("234")) {
    e164 = `+${digits}`;
  } else if (digits.startsWith("0") && digits.length === 11) {
    e164 = `+234${digits.slice(1)}`;
  } else if (digits.length === 10 && /^[789]/.test(digits)) {
    e164 = `+234${digits}`;
  } else {
    return null;
  }

  // Nigerian numbers: +234 followed by 10 digits starting 7, 8 or 9.
  if (e164.startsWith("+234")) {
    return /^\+234[789]\d{9}$/.test(e164) ? e164 : null;
  }
  // Other countries: E.164 allows up to 15 digits.
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null;
}

/** Display form, e.g. +234 803 123 4567 */
export function formatPhone(e164: string | null): string {
  if (!e164) return "—";
  const m = /^\+234(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `+234 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

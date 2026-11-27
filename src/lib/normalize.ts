export type BondInput = { alphabet: string | null; number: string };
export type Bond = BondInput & { id: string; created_at: string };
export type SearchResult = {
  original: string;
  matched: BondInput[];
  missing: { input: string; number: string }[];
  invalid: { input: string; reason: string }[];
};
export const numberError = "Enter exactly 7 Bangla or English digits.";
export const alphabetError = "Use exactly two English letters for the alphabet, or leave it blank.";

export function toEnglishDigits(value: string) {
  return value.replace(/[০-৯]/g, digit => String(digit.charCodeAt(0) - 0x09e6));
}

export function validateBond(alphabet: string, number: string) {
  const prefix = alphabet.trim();
  const digits = toEnglishDigits(number.trim());
  const errors = [];
  if (prefix && !/^[A-Za-z]{2}$/.test(prefix)) errors.push(alphabetError);
  if (!/^[0-9]{7}$/.test(digits)) errors.push(numberError);
  return errors.length
    ? { error: errors.join(" "), record: null }
    : { error: null, record: { alphabet: prefix.toUpperCase() || null, number: digits } };
}

export function splitSearchInput(raw: string) {
  const tokens = raw.match(/[A-Za-z]{2}[^\S\r\n]+[0-9০-৯]+(?=$|[\s,])|[^\s,]+/g) ?? [];
  const valid: SearchResult["missing"] = [];
  const invalid: SearchResult["invalid"] = [];
  for (const input of tokens) {
    const match = /^(?:[A-Za-z]{2}[^\S\r\n]*)?([0-9]{7})$/.exec(toEnglishDigits(input));
    if (match) valid.push({ input, number: match[1] });
    else invalid.push({ input, reason: "Use exactly 7 digits with an optional two-letter English prefix." });
  }
  return { valid, invalid };
}

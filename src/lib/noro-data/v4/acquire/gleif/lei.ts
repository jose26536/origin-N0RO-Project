/** ISO 17442 LEI: 20 alphanumeric chars, check digits mod 97 == 1. */

export function normalizeLei(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function leiCheckRemainder(lei: string): number {
  const converted = lei.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (const ch of converted) remainder = (remainder * 10 + Number(ch)) % 97;
  return remainder;
}

export function isValidLei(raw: string): boolean {
  const lei = normalizeLei(raw);
  if (!/^[A-Z0-9]{20}$/.test(lei)) return false;
  return leiCheckRemainder(lei) === 1;
}

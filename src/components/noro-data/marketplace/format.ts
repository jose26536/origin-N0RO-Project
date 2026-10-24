export function dollarsFromCents(cents: string | number | null | undefined) {
  const n = Number(cents);
  if (!Number.isFinite(n)) return "—";
  return `$${(n / 100).toFixed(2)}`;
}

export function centsFromDollars(dollars: string) {
  const n = Number(dollars);
  if (!Number.isFinite(n) || n < 0) return "0";
  return String(Math.round(n * 100));
}

export function initialsFromEmail(email: string) {
  const part = email.split("@")[0] || "N";
  return part.slice(0, 2).toUpperCase();
}

export function categoryLabel(raw: unknown) {
  const s = String(raw || "").trim();
  return s || "General";
}

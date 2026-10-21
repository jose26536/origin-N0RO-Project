/** Shared legal-name normalisation for US registry imports. */
export function normaliseName(n) {
  return String(n || "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\(THE\)|^THE\s+/g, " ")
    .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LLC|LTD|LIMITED|LLP|LP|PLC)\b\.?/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

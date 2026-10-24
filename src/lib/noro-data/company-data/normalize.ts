/** Match local registry `nameNormalised` style (uppercase, legal suffixes stripped). */
export function normaliseRegistryName(input: string): string {
  return String(input || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9& ]+/g, " ")
    .replace(
      /\b(INCORPORATED|INCORPORATION|CORPORATION|COMPANY|LIMITED|LTD|LLC|L\.?L\.?C\.?|INC|CORP|PLC|LP|LLP|PC|PA|PLLC)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

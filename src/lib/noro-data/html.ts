const MAX_CHARS = 80_000;

function strip(html: string, tag: string) {
  const re = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi");
  return html.replace(re, " ");
}

function attr(html: string, attrName: string): string | undefined {
  const re = new RegExp(`${attrName}\\s*=\\s*["']([^"']+)["']`, "i");
  return re.exec(html)?.[1];
}

export function htmlToText(html: string): string {
  let next = strip(strip(html, "script"), "style");
  next = next.replace(/<br\s*\/?>/gi, "\n");
  next = next.replace(/<\/p>/gi, "\n\n");
  next = next.replace(/<[^>]+>/g, " ");
  next = next.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  next = next.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  next = next.replace(/[ \t]{2,}/g, " ").trim();
  return next.slice(0, MAX_CHARS);
}

export function extractMetadata(html: string): {
  title: string | null;
  description: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  canonical: string | null;
} {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? null;
  const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
  let description: string | null = null;
  let ogTitle: string | null = null;
  let ogDescription: string | null = null;
  let canonical: string | null = null;

  for (const tag of metas) {
    const name = attr(tag, "name")?.toLowerCase();
    const property = attr(tag, "property")?.toLowerCase();
    const content = attr(tag, "content") ?? null;
    if (name === "description") description = content;
    if (property === "og:title") ogTitle = content;
    if (property === "og:description") ogDescription = content;
  }

  const link = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of link) {
    if (attr(tag, "rel")?.toLowerCase() === "canonical") {
      canonical = attr(tag, "href") ?? null;
    }
  }

  return { title, description, ogTitle, ogDescription, canonical };
}

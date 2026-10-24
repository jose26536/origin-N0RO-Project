import { Readable } from "node:stream";
import { assertPublicHttpUrl } from "../ssrf";
import { parseCsvStream, parseJsonRecords, type CsvParseResult } from "./csv-import";
import { MARKETPLACE_MAX_UPLOAD_BYTES } from "./storage";

const MAX_API_BYTES = Math.min(MARKETPLACE_MAX_UPLOAD_BYTES, 10 * 1024 * 1024);
const FETCH_TIMEOUT_MS = 15_000;

export type ApiSourceInput = {
  url: string;
  /** Optional bearer token (never logged). */
  bearerToken?: string | null;
  /** Optional format hint when Content-Type is ambiguous. */
  format?: "json" | "csv" | "auto";
};

/**
 * Pull a public HTTPS JSON/CSV feed into marketplace import shape.
 * SSRF-safe: only public http(s) hosts; size and time bounded.
 */
export async function fetchMarketplaceApiSource(
  input: ApiSourceInput,
  fetchImpl: typeof fetch = fetch,
): Promise<{ parsed: CsvParseResult; filename: string; mimeType: string; byteSize: number; buffer: Buffer }> {
  const url = input.url.trim();
  await assertPublicHttpUrl(url);

  const headers: Record<string, string> = {
    accept: "application/json,text/csv,text/plain,*/*",
    "user-agent": "N0RO-Marketplace-API-Source/1.0",
  };
  if (input.bearerToken?.trim()) {
    headers.authorization = `Bearer ${input.bearerToken.trim()}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchImpl(url, { method: "GET", headers, redirect: "error", signal: controller.signal });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch_failed";
    throw Object.assign(new Error(msg.includes("abort") ? "api_source_timeout" : "api_source_unreachable"), {
      code: msg.includes("abort") ? "api_source_timeout" : "api_source_unreachable",
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw Object.assign(new Error(`api_source_http_${res.status}`), {
      code: "api_source_http_error",
      message: `API source returned HTTP ${res.status}`,
    });
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length <= 0) {
    throw Object.assign(new Error("api_source_empty"), { code: "api_source_empty" });
  }
  if (buf.length > MAX_API_BYTES) {
    throw Object.assign(new Error("api_source_too_large"), {
      code: "api_source_too_large",
      message: `API source exceeds ${MAX_API_BYTES} bytes`,
    });
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const format =
    input.format && input.format !== "auto"
      ? input.format
      : contentType.includes("json")
        ? "json"
        : contentType.includes("csv")
          ? "csv"
          : buf.subarray(0, 1).toString("utf8") === "{" || buf.subarray(0, 1).toString("utf8") === "["
            ? "json"
            : "csv";

  const parsed =
    format === "json"
      ? parseJsonRecords(buf)
      : await parseCsvStream(Readable.from(buf));

  if (!parsed.rowCount) {
    throw Object.assign(new Error("api_source_no_rows"), { code: "api_source_no_rows" });
  }

  const host = new URL(url).hostname.replace(/[^a-z0-9.-]+/gi, "_").slice(0, 40);
  return {
    parsed,
    filename: `api_${host}.${format === "json" ? "json" : "csv"}`,
    mimeType: format === "json" ? "application/json" : "text/csv",
    byteSize: buf.length,
    buffer: buf,
  };
}

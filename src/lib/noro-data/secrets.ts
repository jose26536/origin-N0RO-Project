/** Redact upstream credentials from any customer-facing or logged string. */

const KEY_QUERY = /(?:[?&](?:key|api[_-]?key|token|access_token|apikey)=)[^&\s]+/gi;
const GOOGLE_KEY = /\bAIza[0-9A-Za-z_-]{20,}\b/g;
const NORO_KEY = /\bnoro_[a-f0-9]{16,}\b/gi;
const BEARER = /(?:Bearer\s+)[A-Za-z0-9._\-]{12,}/gi;
const HEADER_KEY = /(?:x-api-key|apikey)\s*[:=]\s*["']?[^"'\s,]+/gi;

export function redactSecrets(value: string): string {
  return value
    .replace(KEY_QUERY, (m) => `${m.slice(0, m.indexOf("=") + 1)}[redacted]`)
    .replace(GOOGLE_KEY, "[redacted-google-key]")
    .replace(NORO_KEY, "noro_[redacted]")
    .replace(BEARER, "Bearer [redacted]")
    .replace(HEADER_KEY, "[redacted-provider-key]");
}

export function youtubeApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  const key =
    env.YOUTUBE_API_KEY?.trim() ||
    env.YOUTUBE_DATA_API_KEY?.trim() ||
    "";
  if (key.length < 20) return null;
  if (/^your[_-]?api[_-]?key$/i.test(key)) return null;
  return key;
}

export function youtubeCredentialPresent(env: NodeJS.ProcessEnv = process.env): boolean {
  return youtubeApiKeyFromEnv(env) != null;
}

function presentSecret(value: string | undefined, min = 8): string | null {
  const key = value?.trim() ?? "";
  if (key.length < min) return null;
  if (/^your[_-]?api[_-]?key$/i.test(key)) return null;
  return key;
}

export function apolloApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  return presentSecret(env.APOLLO_API_KEY || env.APOLLO_IO_API_KEY, 12);
}

export function apolloCredentialPresent(env: NodeJS.ProcessEnv = process.env): boolean {
  return apolloApiKeyFromEnv(env) != null;
}

export function coresignalApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  return presentSecret(env.CORESIGNAL_API_KEY || env.CORESIGNAL_API_TOKEN, 16);
}

export function coresignalCredentialPresent(env: NodeJS.ProcessEnv = process.env): boolean {
  return coresignalApiKeyFromEnv(env) != null;
}

export function braveSearchApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  return presentSecret(env.BRAVE_SEARCH_API_KEY, 12);
}

export function ipinfoTokenPresent(env: NodeJS.ProcessEnv = process.env): boolean {
  return presentSecret(env.IPINFO_LITE_TOKEN, 8) != null;
}

export function newsApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  return presentSecret(env.NEWS_API_KEY, 8);
}

export function alphaVantageApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  return presentSecret(env.ALPHA_VANTAGE_API_KEY, 8);
}

export function openAlexApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  return presentSecret(env.OPENALEX_API_KEY, 8);
}

export function metaAppCredentialsPresent(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    presentSecret(env.META_APP_ID || env.FACEBOOK_APP_ID, 5) != null &&
    presentSecret(env.META_APP_SECRET || env.FACEBOOK_APP_SECRET, 8) != null
  );
}

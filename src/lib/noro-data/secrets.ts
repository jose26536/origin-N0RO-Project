/** Redact upstream credentials from any customer-facing or logged string. */

const KEY_QUERY = /(?:[?&](?:key|api[_-]?key|token|access_token)=)[^&\s]+/gi;
const GOOGLE_KEY = /\bAIza[0-9A-Za-z_-]{20,}\b/g;
const NORO_KEY = /\bnoro_[a-f0-9]{16,}\b/gi;

export function redactSecrets(value: string): string {
  return value
    .replace(KEY_QUERY, (m) => `${m.slice(0, m.indexOf("=") + 1)}[redacted]`)
    .replace(GOOGLE_KEY, "[redacted-google-key]")
    .replace(NORO_KEY, "noro_[redacted]");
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

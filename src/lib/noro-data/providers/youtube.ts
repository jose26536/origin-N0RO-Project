import { redactSecrets, youtubeApiKeyFromEnv } from "../secrets";
import type {
  DataProvider,
  DataProviderHealth,
  MoneyTag,
  NormalizedRecord,
  ProviderFetchResult,
} from "../types";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function money(amountUsd: number, note: string): MoneyTag {
  return { amountUsd, kind: "FACT", note };
}

function raw(value: unknown) {
  return { provenance: "raw" as const, value };
}

const YOUTUBE_V3 = "https://www.googleapis.com/youtube/v3";
const ATTRIBUTION = "Data from YouTube. https://www.youtube.com";

/** Quota documented 2026-09-15: search.list is 1 unit in a 100/day bucket; other list methods are 1 unit in the 10k/day pool. */
export const YOUTUBE_QUOTA: Record<
  string,
  { units: number; bucket: string; dailyCap: number }
> = {
  search: { units: 1, bucket: "search.list", dailyCap: 100 },
  video: { units: 1, bucket: "default", dailyCap: 10_000 },
  channel: { units: 1, bucket: "default", dailyCap: 10_000 },
  comments: { units: 1, bucket: "default", dailyCap: 10_000 },
  playlist: { units: 2, bucket: "default", dailyCap: 10_000 },
};

type YoutubeErrorBody = {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
};

function googleReason(payload: YoutubeErrorBody | null): string {
  return payload?.error?.errors?.[0]?.reason ?? "";
}

function watchUrl(videoId: string) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

function channelUrl(channelId: string) {
  return `https://www.youtube.com/channel/${encodeURIComponent(channelId)}`;
}

export function createYoutubeProvider(opts?: {
  fetchImpl?: FetchLike;
  apiKey?: string | null;
}): DataProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const resolveKey = () =>
    opts?.apiKey !== undefined ? opts.apiKey : youtubeApiKeyFromEnv();
  let requests = 0;
  let errors = 0;
  let healthy: DataProviderHealth = resolveKey() ? "up" : "down";

  async function youtubeGet(
    path: string,
    params: Record<string, string>,
    quota: { units: number; bucket: string },
  ): Promise<
    | { ok: true; json: Record<string, unknown>; quotaUnits: number; quotaBucket: string }
    | { ok: false; result: Extract<ProviderFetchResult, { ok: false }> }
  > {
    const key = resolveKey();
    if (!key) {
      errors += 1;
      healthy = "down";
      return {
        ok: false,
        result: {
          ok: false,
          code: "provider_unconfigured",
          message:
            "YouTube Data API v3 is not configured on this NORO deployment. Customers authenticate with a noro_ key only.",
          retryable: false,
          quotaUnits: 0,
        },
      };
    }
    const url = new URL(`${YOUTUBE_V3}/${path}`);
    for (const [k, v] of Object.entries(params)) {
      if (v) url.searchParams.set(k, v);
    }
    url.searchParams.set("key", key);
    try {
      const res = await fetchImpl(url.toString(), {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        json = {};
      }
      const errBody = json as YoutubeErrorBody;
      const reason = googleReason(errBody);
      if (res.status === 403 && reason === "commentsDisabled") {
        return {
          ok: true,
          json: {
            items: [],
            commentsDisabled: true,
            reason: "comments_disabled",
          },
          quotaUnits: quota.units,
          quotaBucket: quota.bucket,
        };
      }
      if (!res.ok) {
        errors += 1;
        const code =
          reason === "quotaExceeded" || reason === "dailyLimitExceeded"
            ? "provider_quota_exceeded"
            : reason === "keyInvalid" ||
                reason === "invalid" ||
                reason === "ipRefererBlocked" ||
                reason === "accessNotConfigured"
              ? "invalid_credential"
              : res.status === 400 && /key/i.test(String(errBody.error?.message ?? ""))
                ? "invalid_credential"
            : res.status === 404
              ? "not_found"
              : "upstream_failure";
        return {
          ok: false,
          result: {
            ok: false,
            code,
            message: redactSecrets(
              errBody.error?.message || `youtube_http_${res.status}`,
            ),
            retryable: res.status >= 500 || code === "provider_quota_exceeded",
            quotaUnits: Math.max(1, quota.units),
          },
        };
      }
      return { ok: true, json, quotaUnits: quota.units, quotaBucket: quota.bucket };
    } catch (error) {
      errors += 1;
      return {
        ok: false,
        result: {
          ok: false,
          code: "upstream_failure",
          message: redactSecrets(error instanceof Error ? error.message : "youtube_failed"),
          retryable: true,
          quotaUnits: 0,
        },
      };
    }
  }

  function snippetFields(item: Record<string, unknown>) {
    const snippet = (item.snippet ?? {}) as Record<string, unknown>;
    const id = item.id;
    const videoId =
      typeof id === "string"
        ? id
        : id && typeof id === "object"
          ? String((id as { videoId?: string }).videoId ?? "")
          : "";
    return { snippet, videoId };
  }

  const provider: DataProvider = {
    id: "youtube",
    capabilityId: "youtube.search",
    supports(action) {
      return ["search", "video", "channel", "comments", "playlist"].includes(action);
    },
    estimateCost(input) {
      const action = String(input.action ?? "search");
      const q = YOUTUBE_QUOTA[action] ?? YOUTUBE_QUOTA.search!;
      return money(
        0,
        `YouTube Data API v3 ${q.bucket} ${q.units} unit(s); FACT $0 within free daily quota (cap ${q.dailyCap}/day).`,
      );
    },
    async fetch(input): Promise<ProviderFetchResult> {
      requests += 1;
      const action = String(input.action ?? "search");
      const quota = YOUTUBE_QUOTA[action] ?? YOUTUBE_QUOTA.search!;

      if (action === "search") {
        const q = String(input.q ?? input.query ?? "").trim();
        if (!q) {
          errors += 1;
          return { ok: false, code: "invalid_query", message: "q is required", retryable: false };
        }
        const got = await youtubeGet(
          "search",
          {
            part: "snippet",
            type: String(input.type ?? "video"),
            q,
            maxResults: String(Math.min(Number(input.maxResults ?? 8) || 8, 25)),
            safeSearch: "moderate",
            ...(input.pageToken ? { pageToken: String(input.pageToken) } : {}),
          },
          quota,
        );
        if (!got.ok) return got.result;
        const items = Array.isArray(got.json.items) ? (got.json.items as Record<string, unknown>[]) : [];
        const results = items.map((item) => {
          const { snippet, videoId } = snippetFields(item);
          const idObj = item.id as { videoId?: string; channelId?: string; playlistId?: string } | string;
          const kind =
            typeof idObj === "object"
              ? idObj.videoId
                ? "video"
                : idObj.channelId
                  ? "channel"
                  : "playlist"
              : "video";
          const id =
            typeof idObj === "object"
              ? idObj.videoId || idObj.channelId || idObj.playlistId || ""
              : videoId;
          return {
            id,
            kind,
            title: snippet.title ?? null,
            description: snippet.description ?? null,
            channelId: snippet.channelId ?? null,
            channelTitle: snippet.channelTitle ?? null,
            publishedAt: snippet.publishedAt ?? null,
            thumbnail:
              ((snippet.thumbnails as Record<string, { url?: string }> | undefined)?.medium?.url ??
                (snippet.thumbnails as Record<string, { url?: string }> | undefined)?.default?.url) ||
              null,
            url: kind === "video" && id ? watchUrl(id) : null,
          };
        });
        return {
          ok: true,
          raw: { kind: "search", resultCount: results.length },
          normalized: {
            fields: {
              query: raw(q),
              results: raw(results),
              nextPageToken: raw(got.json.nextPageToken ?? null),
              prevPageToken: raw(got.json.prevPageToken ?? null),
              source: raw("YouTube"),
              attribution: raw(ATTRIBUTION),
            },
          },
          costUsd: 0,
          costKind: "FACT",
          quotaUnits: got.quotaUnits,
          quotaBucket: got.quotaBucket,
        };
      }

      if (action === "video") {
        const id = String(input.id ?? input.videoId ?? "").trim();
        if (!id) {
          errors += 1;
          return { ok: false, code: "invalid_id", message: "id is required", retryable: false };
        }
        const got = await youtubeGet(
          "videos",
          { part: "snippet,contentDetails,statistics,status", id },
          quota,
        );
        if (!got.ok) return got.result;
        const item = Array.isArray(got.json.items)
          ? (got.json.items[0] as Record<string, unknown> | undefined)
          : undefined;
        if (!item) {
          errors += 1;
          return {
            ok: false,
            code: "not_found",
            message: "YouTube video not found.",
            retryable: false,
            quotaUnits: got.quotaUnits,
          };
        }
        const snippet = (item.snippet ?? {}) as Record<string, unknown>;
        const statistics = (item.statistics ?? {}) as Record<string, unknown>;
        const contentDetails = (item.contentDetails ?? {}) as Record<string, unknown>;
        return {
          ok: true,
          raw: { kind: "video", id },
          normalized: {
            fields: {
              id: raw(item.id ?? id),
              title: raw(snippet.title ?? null),
              description: raw(snippet.description ?? null),
              channelId: raw(snippet.channelId ?? null),
              channelTitle: raw(snippet.channelTitle ?? null),
              publishedAt: raw(snippet.publishedAt ?? null),
              duration: raw(contentDetails.duration ?? null),
              viewCount: raw(statistics.viewCount ?? null),
              likeCount: raw(statistics.likeCount ?? null),
              commentCount: raw(statistics.commentCount ?? null),
              url: raw(watchUrl(id)),
              source: raw("YouTube"),
              attribution: raw(ATTRIBUTION),
            },
          },
          costUsd: 0,
          costKind: "FACT",
          quotaUnits: got.quotaUnits,
          quotaBucket: got.quotaBucket,
        };
      }

      if (action === "channel") {
        const id = String(input.id ?? input.channelId ?? "").trim();
        const handle = String(input.handle ?? "").trim();
        if (!id && !handle) {
          errors += 1;
          return {
            ok: false,
            code: "invalid_id",
            message: "id or handle is required",
            retryable: false,
          };
        }
        const params: Record<string, string> = { part: "snippet,statistics,contentDetails" };
        if (id) params.id = id;
        else params.forHandle = handle.replace(/^@/, "");
        const got = await youtubeGet("channels", params, quota);
        if (!got.ok) return got.result;
        const item = Array.isArray(got.json.items)
          ? (got.json.items[0] as Record<string, unknown> | undefined)
          : undefined;
        if (!item) {
          errors += 1;
          return {
            ok: false,
            code: "not_found",
            message: "YouTube channel not found.",
            retryable: false,
            quotaUnits: got.quotaUnits,
          };
        }
        const snippet = (item.snippet ?? {}) as Record<string, unknown>;
        const statistics = (item.statistics ?? {}) as Record<string, unknown>;
        const channelId = String(item.id ?? id);
        return {
          ok: true,
          raw: { kind: "channel", id: channelId },
          normalized: {
            fields: {
              id: raw(channelId),
              title: raw(snippet.title ?? null),
              description: raw(snippet.description ?? null),
              customUrl: raw(snippet.customUrl ?? null),
              publishedAt: raw(snippet.publishedAt ?? null),
              subscriberCount: raw(statistics.subscriberCount ?? null),
              videoCount: raw(statistics.videoCount ?? null),
              viewCount: raw(statistics.viewCount ?? null),
              url: raw(channelUrl(channelId)),
              source: raw("YouTube"),
              attribution: raw(ATTRIBUTION),
            },
          },
          costUsd: 0,
          costKind: "FACT",
          quotaUnits: got.quotaUnits,
          quotaBucket: got.quotaBucket,
        };
      }

      if (action === "comments") {
        const videoId = String(input.videoId ?? input.id ?? "").trim();
        if (!videoId) {
          errors += 1;
          return {
            ok: false,
            code: "invalid_id",
            message: "videoId is required",
            retryable: false,
          };
        }
        const got = await youtubeGet(
          "commentThreads",
          {
            part: "snippet",
            videoId,
            maxResults: String(Math.min(Number(input.maxResults ?? 20) || 20, 50)),
            textFormat: "plainText",
          },
          quota,
        );
        if (!got.ok) return got.result;
        const commentsDisabled = got.json.commentsDisabled === true;
        const items = Array.isArray(got.json.items) ? (got.json.items as Record<string, unknown>[]) : [];
        const comments = items.map((thread) => {
          const top = ((thread.snippet as Record<string, unknown> | undefined)?.topLevelComment ??
            {}) as Record<string, unknown>;
          const sn = (top.snippet ?? {}) as Record<string, unknown>;
          return {
            id: top.id ?? thread.id ?? null,
            author: sn.authorDisplayName ?? null,
            text: sn.textDisplay ?? sn.textOriginal ?? null,
            publishedAt: sn.publishedAt ?? null,
            likeCount: sn.likeCount ?? null,
          };
        });
        return {
          ok: true,
          raw: { kind: "comments", videoId, commentsDisabled },
          normalized: {
            fields: {
              videoId: raw(videoId),
              comments: raw(comments),
              commentsDisabled: raw(commentsDisabled),
              reason: raw(commentsDisabled ? "comments_disabled" : null),
              url: raw(watchUrl(videoId)),
              source: raw("YouTube"),
              attribution: raw(ATTRIBUTION),
            },
          },
          costUsd: 0,
          costKind: "FACT",
          quotaUnits: got.quotaUnits,
          quotaBucket: got.quotaBucket,
        };
      }

      if (action === "playlist") {
        const playlistId = String(input.id ?? input.playlistId ?? "").trim();
        if (!playlistId) {
          errors += 1;
          return {
            ok: false,
            code: "invalid_id",
            message: "id is required",
            retryable: false,
          };
        }
        const meta = await youtubeGet("playlists", { part: "snippet,contentDetails", id: playlistId }, {
          units: 1,
          bucket: "default",
        });
        if (!meta.ok) return meta.result;
        const playlist = Array.isArray(meta.json.items)
          ? (meta.json.items[0] as Record<string, unknown> | undefined)
          : undefined;
        if (!playlist) {
          errors += 1;
          return {
            ok: false,
            code: "not_found",
            message: "YouTube playlist not found.",
            retryable: false,
            quotaUnits: meta.quotaUnits,
          };
        }
        const itemsGot = await youtubeGet(
          "playlistItems",
          {
            part: "snippet,contentDetails",
            playlistId,
            maxResults: String(Math.min(Number(input.maxResults ?? 20) || 20, 50)),
          },
          { units: 1, bucket: "default" },
        );
        if (!itemsGot.ok) return itemsGot.result;
        const snippet = (playlist.snippet ?? {}) as Record<string, unknown>;
        const items = Array.isArray(itemsGot.json.items)
          ? (itemsGot.json.items as Record<string, unknown>[])
          : [];
        const videos = items.map((row) => {
          const sn = (row.snippet ?? {}) as Record<string, unknown>;
          const details = (row.contentDetails ?? {}) as Record<string, unknown>;
          const videoId = String(details.videoId ?? (sn.resourceId as { videoId?: string } | undefined)?.videoId ?? "");
          return {
            videoId,
            title: sn.title ?? null,
            position: sn.position ?? null,
            url: videoId ? watchUrl(videoId) : null,
          };
        });
        return {
          ok: true,
          raw: { kind: "playlist", id: playlistId },
          normalized: {
            fields: {
              id: raw(playlist.id ?? playlistId),
              title: raw(snippet.title ?? null),
              description: raw(snippet.description ?? null),
              channelId: raw(snippet.channelId ?? null),
              channelTitle: raw(snippet.channelTitle ?? null),
              itemCount: raw(((playlist.contentDetails as Record<string, unknown> | undefined)?.itemCount) ?? videos.length),
              items: raw(videos),
              url: raw(`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`),
              source: raw("YouTube"),
              attribution: raw(ATTRIBUTION),
            },
          },
          costUsd: 0,
          costKind: "FACT",
          quotaUnits: meta.quotaUnits + itemsGot.quotaUnits,
          quotaBucket: "default",
        };
      }

      errors += 1;
      return {
        ok: false,
        code: "unknown_action",
        message: `YouTube provider does not support ${action}`,
        retryable: false,
      };
    },
    normalize(rawPayload): NormalizedRecord {
      return { fields: { raw: raw(rawPayload) } };
    },
    async health() {
      return resolveKey() ? healthy : "down";
    },
    usage() {
      return { requests, errors };
    },
  };

  return provider;
}

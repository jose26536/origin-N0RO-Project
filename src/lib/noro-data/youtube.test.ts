import { entitleTestAccount } from "./test-helpers/launch-entitlement";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runAcquisition } from "./acquisition-agent";
import { createGateway } from "./gateway";
import { SOURCE_LICENSES } from "./licensing";
import { providerEconomics } from "./economics";
import { createYoutubeProvider } from "./providers/youtube";
import { ProviderRouter } from "./router";
import { redactSecrets } from "./secrets";
import { createMemoryStore } from "./store";
import type { DataProvider } from "./types";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockYoutube(counter: { urls: string[] }): DataProvider {
  return createYoutubeProvider({
    apiKey: "test-youtube-key-aaaaaaaaaaaaaaaa",
    fetchImpl: async (url) => {
      counter.urls.push(String(url));
      const parsed = new URL(String(url));
      const path = parsed.pathname;
      if (path.endsWith("/search")) {
        return jsonResponse({
          nextPageToken: "CAUQAA",
          items: [
            {
              id: { videoId: "abc123xyz" },
              snippet: {
                title: "NORO demo",
                description: "A public video",
                channelId: "UCdemo",
                channelTitle: "Demo channel",
                publishedAt: "2026-01-01T00:00:00Z",
                thumbnails: { default: { url: "https://i.ytimg.com/vi/abc123xyz/default.jpg" } },
              },
            },
          ],
        });
      }
      if (path.endsWith("/videos")) {
        return jsonResponse({
          items: [
            {
              id: "abc123xyz",
              snippet: {
                title: "NORO demo",
                description: "A public video",
                channelId: "UCdemo",
                channelTitle: "Demo channel",
                publishedAt: "2026-01-01T00:00:00Z",
              },
              contentDetails: { duration: "PT62S" },
              statistics: { viewCount: "10", likeCount: "1", commentCount: "0" },
            },
          ],
        });
      }
      if (path.endsWith("/channels")) {
        return jsonResponse({
          items: [
            {
              id: "UCdemo",
              snippet: { title: "Demo channel", description: "Public channel", customUrl: "@demo" },
              statistics: { subscriberCount: "9", videoCount: "3", viewCount: "100" },
            },
          ],
        });
      }
      if (path.endsWith("/commentThreads")) {
        return jsonResponse({
          error: { code: 403, errors: [{ reason: "commentsDisabled", message: "disabled" }] },
        }, 403);
      }
      if (path.endsWith("/playlists")) {
        return jsonResponse({
          items: [
            {
              id: "PLdemo",
              snippet: { title: "Demo list", channelId: "UCdemo", channelTitle: "Demo channel" },
              contentDetails: { itemCount: 1 },
            },
          ],
        });
      }
      if (path.endsWith("/playlistItems")) {
        return jsonResponse({
          items: [
            {
              snippet: { title: "Item 1", position: 0, resourceId: { videoId: "abc123xyz" } },
              contentDetails: { videoId: "abc123xyz" },
            },
          ],
        });
      }
      return jsonResponse({ error: { message: "unexpected" } }, 500);
    },
  });
}

async function twoCustomers() {
  const store = createMemoryStore();
  const a = await store.createAccount("yt-a@example.com");
  await entitleTestAccount(store, a.id, "api");
  const b = await store.createAccount("yt-b@example.com");
  await entitleTestAccount(store, b.id, "api");
  const keyA = await store.issueKey(a.id, "a", ["*"]);
  const keyB = await store.issueKey(b.id, "b", ["*"]);
  return { store, keyA: keyA.plaintextOnce!, keyB: keyB.plaintextOnce! };
}

describe("YouTube store-first", () => {
  it("keeps YouTube YELLOW TTL cache and Reddit blocked", () => {
    assert.equal(SOURCE_LICENSES.youtube.classification, "YELLOW");
    assert.equal(SOURCE_LICENSES.youtube.legal, "CLEARED WITH CONDITIONS");
    assert.equal(SOURCE_LICENSES.youtube.storagePermitted, true);
    assert.equal(SOURCE_LICENSES.youtube.redistributionPermitted, false);
    assert.equal(SOURCE_LICENSES.reddit.classification, "BLOCKED");
  });

  it("customer B reuses customer A YouTube search without a second upstream call", async () => {
    const { store, keyA, keyB } = await twoCustomers();
    const counter = { urls: [] as string[] };
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockYoutube(counter)]),
    });
    const first = await gw.handle({
      apiKey: keyA,
      category: "youtube",
      action: "search",
      input: { q: "noro" },
    });
    const second = await gw.handle({
      apiKey: keyB,
      category: "youtube",
      action: "search",
      input: { q: "noro" },
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.equal(first.meta.origin, "REFRESH");
    assert.equal(second.meta.origin, "STORE_HIT");
    assert.equal(second.meta.cached, true);
    assert.equal(second.meta.attribution, "Data from YouTube. https://www.youtube.com");
    assert.ok(!JSON.stringify(first).includes("test-youtube-key"));
    assert.equal(counter.urls.length, 1);
    const stats = await store.data.providerStats();
    assert.equal(stats.fetches, 1);
    assert.ok(stats.storeHits >= 1);
    assert.equal(stats.quotaUnits, 1);
    assert.ok(stats.cacheHitRatio > 0);
    const econ = await providerEconomics(store);
    const yt = econ.byProvider.find((p) => p.providerId === "youtube");
    assert.ok(yt);
    assert.equal(yt!.provider_requests, 1);
    assert.equal(yt!.customer_requests, 2);
    assert.equal(yt!.quota_units, 1);
    assert.equal(yt!.provider_cost.amountUsd, 0);
    assert.equal(yt!.provider_cost.kind, "FACT");
  });

  it("returns comments_disabled without fabricating comments", async () => {
    const { store, keyA } = await twoCustomers();
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockYoutube({ urls: [] })]),
    });
    const res = await gw.handle({
      apiKey: keyA,
      category: "youtube",
      action: "comments",
      input: { videoId: "abc123xyz" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.data.commentsDisabled, true);
    assert.equal(res.data.reason, "comments_disabled");
    assert.deepEqual(res.data.comments, []);
  });

  it("serves video, channel, playlist, and content.video via the router", async () => {
    const { store, keyA } = await twoCustomers();
    const counter = { urls: [] as string[] };
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockYoutube(counter)]),
    });
    const video = await gw.handle({
      apiKey: keyA,
      category: "youtube",
      action: "video",
      input: { id: "abc123xyz" },
    });
    const channel = await gw.handle({
      apiKey: keyA,
      category: "youtube",
      action: "channel",
      input: { id: "UCdemo" },
    });
    const playlist = await gw.handle({
      apiKey: keyA,
      category: "youtube",
      action: "playlist",
      input: { id: "PLdemo" },
    });
    const contentVideo = await gw.handle({
      apiKey: keyA,
      category: "content",
      action: "video",
      input: { id: "abc123xyz" },
    });
    assert.equal(video.ok, true);
    assert.equal(channel.ok, true);
    assert.equal(playlist.ok, true);
    assert.equal(contentVideo.ok, true);
    if (contentVideo.ok) assert.equal(contentVideo.meta.origin, "STORE_HIT");
    if (contentVideo.ok) assert.equal(contentVideo.meta.provider, "youtube");
  });

  it("does not require a customer YouTube key and redacts Google keys", async () => {
    const missing = await createYoutubeProvider({ apiKey: null }).fetch({
      action: "search",
      q: "noro",
    });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.code, "provider_unconfigured");
    assert.equal(
      redactSecrets("https://www.googleapis.com/youtube/v3/search?key=AIzaSyAAAAAAAAAAAAAAAAAAAAAAAAA"),
      "https://www.googleapis.com/youtube/v3/search?key=[redacted]",
    );
  });

  it("content.search acquires YouTube when requested and keeps Reddit blocked", async () => {
    const { store, keyA, keyB } = await twoCustomers();
    const counter = { urls: [] as string[] };
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockYoutube(counter)]),
    });
    const first = await gw.handle({
      apiKey: keyA,
      category: "content",
      action: "search",
      input: { q: "noro", sources: "youtube,reddit" },
    });
    const second = await gw.handle({
      apiKey: keyB,
      category: "content",
      action: "search",
      input: { q: "noro", sources: "youtube,reddit" },
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    const unavailable = first.data.unavailable as Array<{ source: string }>;
    assert.ok(unavailable.some((u) => u.source === "reddit"));
    assert.equal(unavailable.some((u) => u.source === "youtube"), false);
    const results = first.data.results as Array<{ type: string }>;
    assert.ok(results.some((r) => r.type === "youtube.search"));
    assert.equal(counter.urls.filter((u) => u.includes("/search")).length, 1);
  });

  it("does not invent a fallback when YouTube is the only named provider", async () => {
    const router = new ProviderRouter([mockYoutube({ urls: [] })]);
    const scores = router.scoreCandidates(["youtube", "made-up-serp"], "search", { q: "noro" });
    assert.equal(scores.find((s) => s.providerId === "made-up-serp")?.registered, false);
    assert.equal(scores.find((s) => s.providerId === "youtube")?.available, true);
  });

  it("forwards pageToken and returns nextPageToken", async () => {
    const { store, keyA } = await twoCustomers();
    const counter = { urls: [] as string[] };
    const gw = createGateway({
      store,
      router: new ProviderRouter([mockYoutube(counter)]),
    });
    const res = await gw.handle({
      apiKey: keyA,
      category: "youtube",
      action: "search",
      input: { q: "noro", pageToken: "CAUQAA" },
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.data.nextPageToken, "CAUQAA");
    assert.ok(res.meta.pagination?.nextPageToken);
    assert.ok(counter.urls.some((u) => u.includes("pageToken=CAUQAA")));
  });

  it("maps quotaExceeded and keyInvalid without fabricating results", async () => {
    const quota = createYoutubeProvider({
      apiKey: "test-youtube-key-aaaaaaaaaaaaaaaa",
      fetchImpl: async () =>
        jsonResponse({ error: { code: 403, errors: [{ reason: "quotaExceeded", message: "quota" }] } }, 403),
    });
    const q = await quota.fetch({ action: "search", q: "noro" });
    assert.equal(q.ok, false);
    if (!q.ok) assert.equal(q.code, "provider_quota_exceeded");

    const invalid = createYoutubeProvider({
      apiKey: "test-youtube-key-aaaaaaaaaaaaaaaa",
      fetchImpl: async () =>
        jsonResponse({ error: { code: 400, message: "API key not valid. Please pass a valid API key." } }, 400),
    });
    const bad = await invalid.fetch({ action: "search", q: "noro" });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.code, "invalid_credential");
  });
});

describe("Provider acquisition agent", () => {
  it("classifies YouTube as HUMAN_CREDENTIAL_REQUIRED without a NORO key", () => {
    const report = runAcquisition("youtube", {});
    assert.equal(report.classification, "HUMAN_CREDENTIAL_REQUIRED");
    assert.match(report.humanAction ?? "", /YOUTUBE_API_KEY/);
    assert.equal(report.authMethod, "api_key");
  });

  it("classifies YouTube as READY_FREE when the NORO key is present", () => {
    const report = runAcquisition("youtube", {
      YOUTUBE_API_KEY: "AIzaSyDummyKeyForClassificationOnly12",
    });
    assert.equal(report.classification, "READY_FREE");
    assert.equal(report.humanAction, null);
  });

  it("blocks Brave redistribution and defers Reddit", () => {
    assert.equal(runAcquisition("brave_search").classification, "REDISTRIBUTION_BLOCKED");
    assert.equal(runAcquisition("reddit").classification, "BLOCKED");
  });
});

describe("live YouTube Data API v3", () => {
  const key = process.env.YOUTUBE_API_KEY?.trim() || process.env.YOUTUBE_DATA_API_KEY?.trim();
  it("proves real YouTube search/video/channel when a NORO-owned key is set", {
    skip: !key || key.length < 20,
  }, async () => {
    const provider = createYoutubeProvider({ apiKey: key });
    const search = await provider.fetch({ action: "search", q: "YouTube", maxResults: 1 });
    assert.equal(search.ok, true);
    if (!search.ok) return;
    const results = search.normalized.fields.results?.value as Array<{ id?: string }>;
    assert.ok(Array.isArray(results) && results.length > 0);
    const videoId = String(results[0]?.id ?? "");
    const video = await provider.fetch({ action: "video", id: videoId });
    assert.equal(video.ok, true);
    const channel = await provider.fetch({ action: "channel", handle: "YouTube" });
    assert.equal(channel.ok, true);
    assert.ok(!JSON.stringify(search).includes(key));
  });

  it("maps a real Google invalid-key response without leaking the probe key", async () => {
    const probe = "AIzaSyInvalidNoroProbeKey00000000000";
    const provider = createYoutubeProvider({ apiKey: probe });
    const search = await provider.fetch({ action: "search", q: "YouTube", maxResults: 1 });
    assert.equal(search.ok, false);
    if (!search.ok) {
      assert.ok(
        search.code === "invalid_credential" || search.code === "upstream_failure",
        search.code,
      );
    }
    assert.equal(JSON.stringify(search).includes(probe), false);
  });
});

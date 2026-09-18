import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { overlayProbeResults, evidenceSourceCatalog } from "./source-evidence";
import { probeAllSources, resetSourceProbeCache } from "./source-probe";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("bounded source probes", () => {
  it("never treats a present key as LIVE without a real call", async () => {
    resetSourceProbeCache();
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("sec.gov")) {
        return jsonResponse({ name: "Apple Inc.", cik: "0000320193", tickers: ["AAPL"] });
      }
      if (url.includes("openalex.org")) {
        return jsonResponse({ results: [{ id: "https://openalex.org/I1", display_name: "MIT" }] });
      }
      if (url.includes("collinfo.json")) {
        return jsonResponse([{ id: "CC-MAIN-2026-01" }]);
      }
      if (url.includes("index.commoncrawl.org") && url.includes("apple.com")) {
        return new Response('{"url":"https://www.apple.com/","timestamp":"20260101","status":"200","mime":"text/html","digest":"sha1"}\n', {
          status: 200,
        });
      }
      if (url.includes("apollo.io")) {
        return jsonResponse({ healthy: true, is_logged_in: true });
      }
      if (url.includes("coresignal.com")) {
        return jsonResponse(["id-1"]);
      }
      if (url.includes("googleapis.com/youtube")) {
        return jsonResponse({ items: [{ id: "vid1" }] });
      }
      if (url.includes("api.search.brave.com")) {
        return jsonResponse({ web: { results: [{ title: "n0ro" }] } });
      }
      if (url.includes("newsapi.org")) {
        return jsonResponse({ sources: [{ id: "bbc-news" }] });
      }
      if (url.includes("alphavantage.co")) {
        return jsonResponse({ "Global Quote": { "01. symbol": "IBM" } });
      }
      if (url.includes("ipinfo.io")) {
        return jsonResponse({ country: "US", as_name: "Google" });
      }
      if (url.includes("graph.facebook.com/oauth")) {
        return jsonResponse({ access_token: "app-token" });
      }
      return jsonResponse({ error: "unexpected" }, 404);
    };

    const results = await probeAllSources({
      fetchImpl,
      env: {
        APOLLO_API_KEY: "apollo-key-present-xx",
        CORESIGNAL_API_KEY: "coresignal-key-present",
        YOUTUBE_API_KEY: "AIzaSyDummyYouTubeKey00000",
        BRAVE_SEARCH_API_KEY: "brave-key-present",
        NEWS_API_KEY: "news-key-present",
        ALPHA_VANTAGE_API_KEY: "alpha-key-present",
        IPINFO_LITE_TOKEN: "ipinfo-token",
        META_APP_ID: "1234567890",
        META_APP_SECRET: "meta-secret-present",
        OPENALEX_API_KEY: "openalex-key",
      },
    });

    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    assert.equal(byId["sec-edgar"]?.FINAL_STATUS, "LIVE");
    assert.equal(byId["sec-edgar"]?.REAL_CALL, true);
    assert.equal(byId.openalex?.FINAL_STATUS, "LIVE");
    assert.equal(byId.apollo?.FINAL_STATUS, "ON-DEMAND");
    assert.notEqual(byId.apollo?.FINAL_STATUS, "LIVE");
    assert.equal(byId.coresignal?.FINAL_STATUS, "ON-DEMAND");
    assert.equal(byId.youtube?.FINAL_STATUS, "QUOTA LIMITED");
    assert.equal(byId.brave?.FINAL_STATUS, "ON-DEMAND");
    assert.equal(byId.brave?.storedInCorpus, false);
    assert.equal(byId.news?.storedInCorpus, false);
    assert.equal(byId["alpha-vantage"]?.FINAL_STATUS, "QUOTA LIMITED");
    assert.equal(byId.ipinfo?.FINAL_STATUS, "LIVE");
    assert.equal(byId.meta?.FINAL_STATUS, "PERMISSION REQUIRED");
    assert.equal(byId.meta?.USEFUL_DATA, false);

    const cards = overlayProbeResults(evidenceSourceCatalog(), results);
    const apollo = cards.find((c) => c.id === "apollo" || c.name === "Apollo");
    assert.ok(apollo);
    assert.notEqual(apollo?.status, "LIVE");
    assert.equal(apollo?.credentialIsNotProof, true);
  });
});

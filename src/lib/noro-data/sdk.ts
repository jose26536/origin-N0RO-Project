import { createGateway } from "./gateway";
import { createFrankfurterProvider } from "./providers/fx";
import { createIpinfoLiteProvider } from "./providers/geo";
import { createNoroFetchProvider } from "./providers/web";
import { ProviderRouter } from "./router";
import { getStore } from "./store";
import type { GatewayResponse } from "./types";

/**
 * Public SDK contract: noro.data.<category>.<action>(...)
 * Callers never receive upstream credentials — only a scoped NORO gateway key.
 */
export type NoroDataClient = ReturnType<typeof createNoroDataClient>;

export function createNoroDataClient(opts?: { apiKey?: string }) {
  const store = getStore();
  const router = new ProviderRouter([
    createFrankfurterProvider(),
    createIpinfoLiteProvider(),
    createNoroFetchProvider(),
  ]);
  const gateway = createGateway({ store, router });
  const apiKey = opts?.apiKey ?? process.env.NORO_DATA_APP_KEY ?? "";

  async function call(
    category: string,
    action: string,
    input: Record<string, unknown>,
  ): Promise<GatewayResponse> {
    return gateway.handle({ apiKey, category, action, input });
  }

  return {
    fx: {
      latest: (input: { base?: string } = {}) => call("fx", "latest", input),
      convert: (input: { base: string; quote: string; amount: number }) =>
        call("fx", "convert", input),
    },
    geo: {
      lookup: (input: { ip: string }) => call("geo", "lookup", input),
    },
    web: {
      extract: (input: { url: string }) => call("web", "extract", input),
      metadata: (input: { url: string }) => call("web", "metadata", input),
    },
  };
}

export const data = createNoroDataClient();

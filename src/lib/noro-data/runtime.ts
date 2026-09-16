import { createGateway } from "./gateway";
import { createApolloProvider } from "./providers/apollo";
import { createCoresignalProvider } from "./providers/coresignal";
import { createFrankfurterProvider } from "./providers/fx";
import { createEcbXmlProvider } from "./providers/ecb";
import { createIpinfoLiteProvider } from "./providers/geo";
import { createNoroFetchProvider } from "./providers/web";
import { createWikidataProvider } from "./providers/wikidata";
import { createWorldBankProvider } from "./providers/worldbank";
import { createPaidSimProvider } from "./providers/paid-sim";
import { createYoutubeProvider } from "./providers/youtube";
import { ProviderRouter } from "./router";
import { getStore, type NoroDataStore } from "./store";
import type { DataProvider } from "./types";

export type Runtime = {
  store: NoroDataStore;
  gateway: ReturnType<typeof createGateway>;
  router: ProviderRouter;
};

const g = globalThis as unknown as { __noroDataRuntime?: Runtime };

export function defaultProviders(): DataProvider[] {
  return [
    createFrankfurterProvider(),
    createEcbXmlProvider(),
    createIpinfoLiteProvider(),
    createNoroFetchProvider(),
    createYoutubeProvider(),
    createWikidataProvider(),
    createWorldBankProvider(),
    createPaidSimProvider(),
    createCoresignalProvider(),
    createApolloProvider(),
  ];
}

export function getRuntime(providers?: DataProvider[]): Runtime {
  if (providers) {
    const store = getStore();
    const router = new ProviderRouter(providers);
    return { store, router, gateway: createGateway({ store, router }) };
  }
  if (!g.__noroDataRuntime) {
    const store = getStore();
    const router = new ProviderRouter(defaultProviders());
    g.__noroDataRuntime = {
      store,
      router,
      gateway: createGateway({ store, router }),
    };
  }
  return g.__noroDataRuntime;
}

export function resetRuntime() {
  g.__noroDataRuntime = undefined;
}

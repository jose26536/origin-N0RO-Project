import { runDataFactory, type FactoryOpts } from "./agents/factory";

export type AcquireOpts = FactoryOpts;

export async function runOwnedAcquisition(opts: AcquireOpts = {}) {
  return runDataFactory(opts);
}

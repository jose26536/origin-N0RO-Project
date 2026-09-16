"use client";

import { ProductApp, type ConsoleSnap } from "./ProductApp";

export function CustomerConsole({ initial }: { initial: ConsoleSnap | null }) {
  return <ProductApp product="api" initial={initial} allowOnboarding />;
}

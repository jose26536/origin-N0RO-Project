import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  ALL_BLUEPRINT_MODES,
  CUSTOMER_ALLOWED_BLUEPRINT_MODES,
  CUSTOMER_MODE_GATE_MESSAGE,
  filterNavGroupsForCustomer,
  isBlueprintModeAllowedForCustomer,
} from "./customer-mode-gate";

const NAV_GROUPS = [
  {
    label: "Home",
    items: [{ id: "command_center", label: "Command Center" }],
  },
  {
    label: "Operate",
    items: [
      { id: "production_factory", label: "Production" },
      { id: "ai_factory", label: "AI Factory" },
    ],
  },
];

describe("Track D customer BlueprintView mode gate", () => {
  it("lists 28 modes and allows none of them to new customers", () => {
    assert.equal(ALL_BLUEPRINT_MODES.length, 28);
    assert.equal(CUSTOMER_ALLOWED_BLUEPRINT_MODES.length, 0);
    for (const mode of ALL_BLUEPRINT_MODES) {
      assert.equal(isBlueprintModeAllowedForCustomer(mode), false);
    }
  });

  it("removes unverified modes from customer navigation", () => {
    const filtered = filterNavGroupsForCustomer(NAV_GROUPS);
    assert.deepEqual(filtered, []);
  });

  it("gates BlueprintView used by the /start customer dashboard", () => {
    const view = readFileSync("src/components/brain/BlueprintView.tsx", "utf8");
    const dashboard = readFileSync(
      "src/components/product-preview/CustomerBuildDashboard.tsx",
      "utf8",
    );
    const internal = readFileSync(
      "src/app/internal/proposals/page.tsx",
      "utf8",
    );
    assert.match(view, /isBlueprintModeAllowedForCustomer/);
    assert.match(view, /filterNavGroupsForCustomer/);
    assert.match(view, /CUSTOMER_MODE_GATE_MESSAGE/);
    assert.match(dashboard, /BlueprintView/);
    assert.doesNotMatch(internal, /BlueprintView/);
    assert.equal(
      CUSTOMER_MODE_GATE_MESSAGE.includes("customer surface"),
      true,
    );
  });

  it("does not delete mode identifiers from the catalog", () => {
    const view = readFileSync("src/components/brain/BlueprintView.tsx", "utf8");
    for (const mode of ALL_BLUEPRINT_MODES) {
      assert.match(view, new RegExp(`"${mode}"`));
    }
  });
});

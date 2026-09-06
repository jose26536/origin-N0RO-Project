import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AUTH_DENIED,
  AuthDeniedError,
  requireAuthenticatedUser,
  requireCustomerBrainMode,
  requireInternalOperator,
  requireOwnedInvoice,
  requireOwnedProject,
  requireProjectAccess,
  runWithAuthRuntime,
  type AuthRuntime,
  type InvoiceAccessRow,
  type ProjectAccessRow,
} from "./guards";

const PROJECTS: Record<string, ProjectAccessRow> = {
  "proj-a": { id: "proj-a", userId: "user-a" },
  "proj-b": { id: "proj-b", userId: "user-b" },
  "proj-draft": { id: "proj-draft", userId: null },
};

const INVOICES: Record<string, InvoiceAccessRow> = {
  "inv-a": { id: "inv-a", projectId: "proj-a" },
  "inv-b": { id: "inv-b", projectId: "proj-b" },
};

function runtimeFor(
  userId: string | null,
  extra: Partial<AuthRuntime> = {},
): Partial<AuthRuntime> {
  return {
    userId,
    draftProjectId: extra.draftProjectId ?? null,
    operatorKey: extra.operatorKey ?? null,
    loadProject: async (id) => PROJECTS[id] ?? null,
    loadInvoice: async (id) => INVOICES[id] ?? null,
    ...extra,
  };
}

async function denied(fn: () => Promise<unknown>) {
  await assert.rejects(fn, (err: unknown) => {
    assert.ok(err instanceof AuthDeniedError);
    assert.equal((err as Error).message, AUTH_DENIED);
    return true;
  });
}

describe("canonical ownership guards", () => {
  it("denies unauthenticated callers", async () => {
    await runWithAuthRuntime(runtimeFor(null), async () => {
      await denied(() => requireAuthenticatedUser());
      await denied(() => requireProjectAccess("proj-a"));
      await denied(() => requireOwnedProject("proj-a"));
    });
  });

  it("denies User B reading or mutating User A's project", async () => {
    await runWithAuthRuntime(runtimeFor("user-b"), async () => {
      await denied(() => requireProjectAccess("proj-a"));
      await denied(() => requireOwnedProject("proj-a"));
      const own = await requireOwnedProject("proj-b");
      assert.equal(own.id, "proj-b");
      const readable = await requireProjectAccess("proj-b");
      assert.equal(readable.userId, "user-b");
    });
  });

  it("allows User A to access Project A", async () => {
    await runWithAuthRuntime(runtimeFor("user-a"), async () => {
      const project = await requireOwnedProject("proj-a");
      assert.equal(project.id, "proj-a");
    });
  });

  it("denies User B marking User A's invoice/project paid", async () => {
    await runWithAuthRuntime(runtimeFor("user-b"), async () => {
      await denied(() => requireOwnedProject("proj-a"));
      await denied(() => requireOwnedInvoice("inv-a"));
    });
  });

  it("allows the owner to resolve their invoice", async () => {
    await runWithAuthRuntime(runtimeFor("user-a"), async () => {
      const invoice = await requireOwnedInvoice("inv-a");
      assert.equal(invoice.id, "inv-a");
      assert.equal(invoice.projectId, "proj-a");
    });
  });

  it("does not treat a draft grant as payment ownership", async () => {
    await runWithAuthRuntime(
      runtimeFor(null, { draftProjectId: "proj-draft" }),
      async () => {
        const draft = await requireProjectAccess("proj-draft");
        assert.equal(draft.id, "proj-draft");
        await denied(() => requireOwnedProject("proj-draft"));
      },
    );
  });

  it("denies a draft grant for a different project", async () => {
    await runWithAuthRuntime(
      runtimeFor(null, { draftProjectId: "proj-draft" }),
      async () => {
        await denied(() => requireProjectAccess("proj-a"));
      },
    );
  });

  it("fails closed for unknown ids", async () => {
    await runWithAuthRuntime(runtimeFor("user-a"), async () => {
      await denied(() => requireProjectAccess("missing"));
      await denied(() => requireOwnedInvoice("missing"));
      await denied(() => requireProjectAccess(""));
    });
  });
});

describe("Brain direct-call bypass", () => {
  it("denies a customer invoking a gated Brain mode on their own project", async () => {
    await runWithAuthRuntime(runtimeFor("user-a"), async () => {
      await denied(() =>
        requireCustomerBrainMode("production_factory", "proj-a"),
      );
      await denied(() =>
        requireCustomerBrainMode("command_center", "proj-a"),
      );
      await denied(() =>
        requireCustomerBrainMode("intelligence", "proj-a"),
      );
    });
  });

  it("denies User B invoking a gated mode on User A's project even if allowlisted later", async () => {
    await runWithAuthRuntime(runtimeFor("user-b"), async () => {
      await denied(() =>
        requireCustomerBrainMode("production_factory", "proj-a"),
      );
    });
  });
});

describe("internal operator guard", () => {
  it("denies unauthenticated and customer callers", async () => {
    const prev = process.env.NORO_INTERNAL_OPERATOR_KEY;
    process.env.NORO_INTERNAL_OPERATOR_KEY = "operator-secret";
    try {
      await runWithAuthRuntime(runtimeFor(null), async () => {
        await denied(() => requireInternalOperator());
      });
      await runWithAuthRuntime(runtimeFor("user-b"), async () => {
        await denied(() => requireInternalOperator());
      });
    } finally {
      if (prev === undefined) delete process.env.NORO_INTERNAL_OPERATOR_KEY;
      else process.env.NORO_INTERNAL_OPERATOR_KEY = prev;
    }
  });

  it("denies everyone when NORO_INTERNAL_OPERATOR_KEY is unset (fail closed)", async () => {
    const prev = process.env.NORO_INTERNAL_OPERATOR_KEY;
    delete process.env.NORO_INTERNAL_OPERATOR_KEY;
    try {
      await runWithAuthRuntime(
        runtimeFor(null, { operatorKey: "anything" }),
        async () => {
          await denied(() => requireInternalOperator());
        },
      );
    } finally {
      if (prev === undefined) delete process.env.NORO_INTERNAL_OPERATOR_KEY;
      else process.env.NORO_INTERNAL_OPERATOR_KEY = prev;
    }
  });

  it("allows a matching operator key", async () => {
    const prev = process.env.NORO_INTERNAL_OPERATOR_KEY;
    process.env.NORO_INTERNAL_OPERATOR_KEY = "operator-secret";
    try {
      await runWithAuthRuntime(
        runtimeFor(null, { operatorKey: "operator-secret" }),
        async () => {
          await requireInternalOperator();
        },
      );
    } finally {
      if (prev === undefined) delete process.env.NORO_INTERNAL_OPERATOR_KEY;
      else process.env.NORO_INTERNAL_OPERATOR_KEY = prev;
    }
  });

  it("denies a wrong-length operator key without throwing", async () => {
    const prev = process.env.NORO_INTERNAL_OPERATOR_KEY;
    process.env.NORO_INTERNAL_OPERATOR_KEY = "operator-secret";
    try {
      await runWithAuthRuntime(
        runtimeFor(null, { operatorKey: "nope" }),
        async () => {
          await denied(() => requireInternalOperator());
        },
      );
    } finally {
      if (prev === undefined) delete process.env.NORO_INTERNAL_OPERATOR_KEY;
      else process.env.NORO_INTERNAL_OPERATOR_KEY = prev;
    }
  });
});

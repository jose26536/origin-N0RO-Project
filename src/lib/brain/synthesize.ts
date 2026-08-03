import type {
  ApiDesignOutput,
  ArchitectureOutput,
  BusinessAnalysisOutput,
  DatabaseDesignOutput,
  InterviewContext,
  PricingOutput,
  ProductPlanningOutput,
  RoadmapOutput,
  TechnicalAnalysisOutput,
} from "./types";

function hasPayments(ctx: InterviewContext): boolean {
  return ctx.payments.some((p) => p !== "No");
}

function hasAi(ctx: InterviewContext): boolean {
  return ctx.aiFeatures.some((f) => f !== "No AI");
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function synthesizeBusiness(
  ctx: InterviewContext,
): BusinessAnalysisOutput {
  return {
    businessSummary: `${ctx.startupName} is a ${ctx.platform.toLowerCase()} built for ${ctx.customers.toLowerCase()}, designed to turn “${ctx.ideaDescription.slice(0, 140)}${ctx.ideaDescription.length > 140 ? "…" : ""}” into a production-ready product.`,
    problem: ctx.problem,
    solution: `${ctx.startupName} solves this by delivering a focused ${ctx.platform.toLowerCase()} experience that removes friction for ${ctx.customers.toLowerCase()} and creates a clear path from first use to retained value.`,
    targetCustomers: [
      ctx.customers,
      `Early adopters within ${ctx.customers.toLowerCase()} who feel the pain acutely`,
      "Operators seeking a faster path from idea to working software",
    ],
    marketOpportunity: `Demand is rising for specialized ${ctx.platform.toLowerCase()} tools that compress time-to-value. ${ctx.startupName} can own a wedge in this category by shipping a polished MVP aligned to ${ctx.launchDate.toLowerCase()} timelines.`,
    businessModel: hasPayments(ctx)
      ? `Monetize through ${ctx.payments.filter((p) => p !== "No").join(", ")} with a clear upgrade path from core usage to premium capabilities.`
      : "Launch with a usage-led free or pilot model, then introduce monetization once retention signals are proven.",
    risks: [
      "Scope expansion beyond the core wedge before product-market fit",
      hasAi(ctx)
        ? "AI quality and cost control if model usage scales faster than pricing"
        : "Differentiation risk if the first release mirrors generic tooling",
      ctx.launchDate === "ASAP"
        ? "Aggressive launch pressure may force quality trade-offs"
        : "Timeline drift if integrations expand mid-build",
    ],
    recommendations: [
      "Lock a single primary user journey for v1 and defer secondary personas",
      "Instrument activation and retention before expanding feature surface",
      hasPayments(ctx)
        ? "Ship payment flows early enough to validate willingness to pay"
        : "Define monetization hypotheses even if payments are deferred",
    ],
  };
}

export function synthesizeTechnical(
  ctx: InterviewContext,
): TechnicalAnalysisOutput {
  const features: TechnicalAnalysisOutput["recommendedFeatures"] = [
    {
      name: "Core workspace",
      priority: "P0",
      description: `Primary ${ctx.platform.toLowerCase()} experience for ${ctx.customers.toLowerCase()}.`,
    },
    {
      name: "Onboarding",
      priority: "P0",
      description: "Guided first-run setup that captures essential account context.",
    },
  ];

  if (ctx.needsAuth) {
    features.push({
      name: "Authentication",
      priority: "P0",
      description: "Secure sign-in, session management, and protected routes.",
    });
  }
  if (hasPayments(ctx)) {
    features.push({
      name: "Billing",
      priority: "P0",
      description: `Payment handling via ${ctx.payments.filter((p) => p !== "No").join(", ")}.`,
    });
  }
  if (ctx.needsAdmin) {
    features.push({
      name: "Admin dashboard",
      priority: "P1",
      description: "Internal controls for users, content, and system health.",
    });
  }
  if (ctx.needsFileUpload) {
    features.push({
      name: "File uploads",
      priority: "P1",
      description: "Secure upload, storage, and retrieval of user assets.",
    });
  }
  if (hasAi(ctx)) {
    features.push({
      name: "AI capabilities",
      priority: "P1",
      description: `Product AI surface covering ${ctx.aiFeatures.filter((f) => f !== "No AI").join(", ")}.`,
    });
  }

  features.push({
    name: "Analytics foundation",
    priority: "P2",
    description: "Event tracking for activation, retention, and conversion.",
  });

  const roles = [
    {
      role: "End User",
      permissions: ["Use core product", "Manage own profile", "Create content"],
    },
  ];
  if (ctx.needsAdmin) {
    roles.push({
      role: "Admin",
      permissions: ["Manage users", "Configure settings", "View system metrics"],
    });
  }
  roles.push({
    role: "Owner",
    permissions: ["Billing access", "Workspace settings", "Invite members"],
  });

  return {
    recommendedFeatures: features,
    userRoles: roles,
    platformStrategy: `Deliver ${ctx.startupName} as a ${ctx.platform} with a modular core that can absorb ${ctx.integrations.filter((i) => i !== "None").join(", ") || "future"} integrations without rewriting the foundation.`,
    complexityAssessment: [
      ctx.needsAuth ? "auth" : null,
      hasPayments(ctx) ? "payments" : null,
      ctx.needsFileUpload ? "file storage" : null,
      hasAi(ctx) ? "AI services" : null,
      ctx.needsAdmin ? "admin tooling" : null,
    ]
      .filter(Boolean)
      .join(", ")
      .replace(/^/, "Moderate-to-high complexity driven by: ")
      .concat("."),
    integrationNeeds: ctx.integrations.filter((i) => i !== "None"),
  };
}

export function synthesizeProduct(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
): ProductPlanningOutput {
  const pages = [
    {
      name: "Landing / Entry",
      purpose: "Communicate value and route users into the product.",
      primaryActions: ["Start", "Sign in"],
    },
    {
      name: "Home / Dashboard",
      purpose: "Primary daily workspace for the core job-to-be-done.",
      primaryActions: ["Create", "Continue last task"],
    },
    {
      name: "Settings",
      purpose: "Account, workspace, and preference management.",
      primaryActions: ["Update profile", "Manage workspace"],
    },
  ];

  if (ctx.needsAuth) {
    pages.splice(1, 0, {
      name: "Auth",
      purpose: "Sign up, sign in, and recovery flows.",
      primaryActions: ["Create account", "Sign in"],
    });
  }
  if (hasPayments(ctx)) {
    pages.push({
      name: "Billing",
      purpose: "Plans, invoices, and payment methods.",
      primaryActions: ["Upgrade", "Manage payment method"],
    });
  }
  if (ctx.needsAdmin) {
    pages.push({
      name: "Admin",
      purpose: "Operational control plane for the product.",
      primaryActions: ["Review users", "Moderate content"],
    });
  }

  return {
    applicationPages: pages,
    navigationStructure: [
      { label: "Home", children: ["Overview", "Recent"] },
      {
        label: "Workspace",
        children: technical.recommendedFeatures
          .filter((f) => f.priority === "P0")
          .slice(0, 3)
          .map((f) => f.name),
      },
      {
        label: "Account",
        children: ["Settings", hasPayments(ctx) ? "Billing" : "Profile"].filter(
          Boolean,
        ) as string[],
      },
    ],
    uxRecommendations: [
      "Lead with one dominant action on every primary screen",
      "Keep first-run under three steps before value appears",
      "Use calm empty states that teach the next best action",
      hasAi(ctx)
        ? "Surface AI as an assistive layer, never the only path to completion"
        : "Prioritize clarity and speed over decorative complexity",
    ],
  };
}

export function synthesizeArchitecture(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
  product: ProductPlanningOutput,
): ArchitectureOutput {
  const frontend = ["Next.js", "TypeScript", "Tailwind CSS"];
  const backend = ["Node.js", "PostgreSQL", "Prisma"];
  if (hasAi(ctx)) backend.push("OpenAI API");
  if (ctx.needsFileUpload) backend.push("S3-compatible object storage");

  return {
    technicalStack: [
      ...frontend,
      ...backend,
      ctx.needsAuth ? "Auth.js / JWT sessions" : "Public + gated routes",
      hasPayments(ctx) ? "Stripe" : "No payments in v1",
    ],
    frontendStack: frontend,
    backendStack: backend,
    authentication: ctx.needsAuth
      ? "Email/password with secure session cookies; role-aware route guards for End User, Admin, and Owner."
      : "Minimal gated access with invite-only entry until full auth is required.",
    payments: hasPayments(ctx)
      ? `Implement ${ctx.payments.filter((p) => p !== "No").join(", ")} with webhook-driven entitlement sync.`
      : "No payment processing in the initial release.",
    storage: ctx.needsFileUpload
      ? "Object storage for user uploads with signed URLs and virus-scanning hooks."
      : "Application database only; no user file pipeline in v1.",
    notifications: "Transactional email for auth and critical product events; in-app toasts for immediate feedback.",
    folderStructure: [
      `${slug(ctx.startupName)}/`,
      "  apps/web/",
      "  apps/api/",
      "  packages/ui/",
      "  packages/db/",
      "  packages/config/",
      `  // ${product.applicationPages.length} primary surfaces, ${technical.userRoles.length} roles`,
    ],
  };
}

export function synthesizeDatabase(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
): DatabaseDesignOutput {
  const tables = [
    {
      name: "users",
      purpose: "Account identity and profile",
      columns: [
        { name: "id", type: "cuid", notes: "PK" },
        { name: "email", type: "string", notes: "unique" },
        { name: "role", type: "enum" },
        { name: "created_at", type: "datetime" },
      ],
    },
    {
      name: "workspaces",
      purpose: "Tenant / organization boundary",
      columns: [
        { name: "id", type: "cuid", notes: "PK" },
        { name: "name", type: "string" },
        { name: "owner_id", type: "cuid", notes: "FK users" },
      ],
    },
    {
      name: "workspace_members",
      purpose: "Membership and role assignment",
      columns: [
        { name: "workspace_id", type: "cuid" },
        { name: "user_id", type: "cuid" },
        { name: "role", type: "string" },
      ],
    },
  ];

  if (hasPayments(ctx)) {
    tables.push({
      name: "subscriptions",
      purpose: "Billing state and plan entitlements",
      columns: [
        { name: "id", type: "cuid", notes: "PK" },
        { name: "workspace_id", type: "cuid" },
        { name: "provider", type: "string" },
        { name: "status", type: "string" },
      ],
    });
  }

  if (ctx.needsFileUpload) {
    tables.push({
      name: "assets",
      purpose: "Uploaded files metadata",
      columns: [
        { name: "id", type: "cuid", notes: "PK" },
        { name: "workspace_id", type: "cuid" },
        { name: "url", type: "string" },
        { name: "mime_type", type: "string" },
      ],
    });
  }

  if (hasAi(ctx)) {
    tables.push({
      name: "ai_jobs",
      purpose: "Async AI task tracking",
      columns: [
        { name: "id", type: "cuid", notes: "PK" },
        { name: "workspace_id", type: "cuid" },
        { name: "kind", type: "string" },
        { name: "status", type: "string" },
      ],
    });
  }

  tables.push({
    name: "audit_events",
    purpose: "Security and operational trail",
    columns: [
      { name: "id", type: "cuid", notes: "PK" },
      { name: "actor_id", type: "cuid" },
      { name: "action", type: "string" },
      { name: "created_at", type: "datetime" },
    ],
  });

  return {
    tables,
    relationships: [
      {
        from: "users",
        to: "workspaces",
        type: "1:N",
        description: "A user can own multiple workspaces",
      },
      {
        from: "workspaces",
        to: "workspace_members",
        type: "1:N",
        description: "Members belong to a workspace",
      },
      ...(hasPayments(ctx)
        ? [
            {
              from: "workspaces",
              to: "subscriptions",
              type: "1:1",
              description: "Each workspace has billing state",
            },
          ]
        : []),
    ],
    indexingNotes: [
      "Unique index on users.email",
      "Composite index on workspace_members(workspace_id, user_id)",
      hasAi(ctx) ? "Index ai_jobs(status, created_at) for workers" : "Index audit_events(created_at)",
    ],
    dataRules: [
      "Soft-delete user-generated records where recovery matters",
      `Enforce role checks for: ${technical.userRoles.map((r) => r.role).join(", ")}`,
      "Never store raw payment secrets in application tables",
    ],
  };
}

export function synthesizeApi(
  ctx: InterviewContext,
): ApiDesignOutput {
  const endpoints: ApiDesignOutput["endpoints"] = [
    {
      method: "POST",
      path: "/api/v1/auth/sign-in",
      description: "Authenticate user",
      auth: false,
    },
    {
      method: "GET",
      path: "/api/v1/me",
      description: "Current user profile",
      auth: true,
    },
    {
      method: "GET",
      path: "/api/v1/workspaces/:id",
      description: "Fetch workspace",
      auth: true,
    },
    {
      method: "POST",
      path: "/api/v1/workspaces",
      description: "Create workspace",
      auth: true,
    },
  ];

  if (hasPayments(ctx)) {
    endpoints.push({
      method: "POST",
      path: "/api/v1/billing/checkout",
      description: "Start checkout session",
      auth: true,
    });
    endpoints.push({
      method: "POST",
      path: "/api/v1/billing/webhooks",
      description: "Payment provider webhooks",
      auth: false,
    });
  }

  if (ctx.needsFileUpload) {
    endpoints.push({
      method: "POST",
      path: "/api/v1/assets/upload-url",
      description: "Create signed upload URL",
      auth: true,
    });
  }

  if (hasAi(ctx)) {
    endpoints.push({
      method: "POST",
      path: "/api/v1/ai/jobs",
      description: "Enqueue AI job",
      auth: true,
    });
    endpoints.push({
      method: "GET",
      path: "/api/v1/ai/jobs/:id",
      description: "Poll AI job status",
      auth: true,
    });
  }

  if (ctx.needsAdmin) {
    endpoints.push({
      method: "GET",
      path: "/api/v1/admin/users",
      description: "List users for admin",
      auth: true,
    });
  }

  return {
    endpoints,
    authModel: ctx.needsAuth
      ? "Bearer/session auth on protected routes; role claims derived from membership."
      : "Selective protection on mutating routes only.",
    versioning: "URI versioning under /api/v1 with additive changes preferred.",
    errorStrategy:
      "Consistent JSON errors: { code, message, details }. Map validation failures to 400, auth to 401/403, missing resources to 404.",
  };
}

export function synthesizeRoadmap(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
): RoadmapOutput {
  const launchMultiplier =
    ctx.launchDate === "ASAP" ? 0.85 : ctx.launchDate === "1 Month" ? 0.9 : 1;
  const baseWeeks = Math.round(10 * launchMultiplier);

  return {
    phases: [
      {
        name: "Foundation",
        durationWeeks: Math.max(2, Math.round(baseWeeks * 0.25)),
        deliverables: [
          "Auth & workspace model",
          "Design system",
          "CI + environments",
        ],
      },
      {
        name: "Core Product",
        durationWeeks: Math.max(3, Math.round(baseWeeks * 0.4)),
        deliverables: technical.recommendedFeatures
          .filter((f) => f.priority === "P0")
          .map((f) => f.name),
      },
      {
        name: "Expansion",
        durationWeeks: Math.max(2, Math.round(baseWeeks * 0.25)),
        deliverables: technical.recommendedFeatures
          .filter((f) => f.priority === "P1")
          .map((f) => f.name)
          .slice(0, 4),
      },
      {
        name: "Launch Hardening",
        durationWeeks: Math.max(1, Math.round(baseWeeks * 0.1)),
        deliverables: ["QA pass", "Observability", "Launch checklist"],
      },
    ],
    estimatedTimeline: `Approximately ${baseWeeks} weeks to production-ready v1, aligned to a ${ctx.launchDate} preference.`,
    recommendedTeam: [
      { role: "Product Engineer", count: 2, focus: "Core product delivery" },
      { role: "Design", count: 1, focus: "UX and visual system" },
      { role: "Technical Lead", count: 1, focus: "Architecture and quality" },
      ...(hasAi(ctx)
        ? [{ role: "AI Engineer", count: 1, focus: "Model workflows and evals" }]
        : []),
    ],
    milestones: [
      "Clickable prototype of primary journey",
      "Private alpha with first customers",
      "Billing-ready or launch-ready build",
      "Public v1 release",
    ],
  };
}

export function synthesizePricing(
  ctx: InterviewContext,
  technical: TechnicalAnalysisOutput,
  roadmap: RoadmapOutput,
): PricingOutput {
  const weeks = roadmap.phases.reduce((sum, p) => sum + p.durationWeeks, 0);
  const complexityAdd =
    (ctx.needsAuth ? 4000 : 0) +
    (hasPayments(ctx) ? 8000 : 0) +
    (ctx.needsFileUpload ? 5000 : 0) +
    (hasAi(ctx) ? 12000 : 0) +
    (ctx.needsAdmin ? 6000 : 0) +
    technical.integrationNeeds.length * 2500;

  const base = weeks * 6500;
  const budgetHint = ctx.budget && ctx.budget > 0 ? ctx.budget : null;
  let total = base + complexityAdd + 8000;
  if (budgetHint) {
    total = Math.round(total * 0.65 + budgetHint * 0.35);
  }
  total = Math.round(total / 500) * 500;

  return {
    estimatedFixedPrice: total,
    currency: "USD",
    priceBreakdown: [
      { item: "Product foundation & UX", amount: Math.round(total * 0.22) },
      { item: "Core feature development", amount: Math.round(total * 0.38) },
      { item: "Infrastructure & integrations", amount: Math.round(total * 0.18) },
      { item: "QA, launch & contingency", amount: Math.round(total * 0.22) },
    ],
    assumptions: [
      `Scope locked to P0/P1 features defined in the Blueprint`,
      `Timeline of ~${weeks} weeks with the recommended team`,
      "Single primary platform for v1",
      "Founder provides timely feedback within 2 business days",
    ],
    exclusions: [
      "Ongoing marketing site content production",
      "Post-launch retainer and new feature epics",
      "Third-party SaaS subscription fees",
      "App Store / Play Store publishing costs",
    ],
  };
}

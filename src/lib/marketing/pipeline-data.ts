export type PipelineStep = {
  id: string;
  number: string;
  title: string;
  description: string;
  color: "blue" | "purple" | "violet" | "cyan" | "pink";
  icon: "idea" | "blueprint" | "list" | "nodes" | "cube" | "brain" | "sparkles" | "code" | "rocket";
};

export type FeatureItem = {
  id: string;
  title: string;
  description: string;
  color: "blue" | "purple" | "pink" | "cyan" | "green" | "orange";
  icon: "prompt" | "workers" | "pipeline" | "output" | "shield" | "memory";
};

export type WorkerCard = {
  id: string;
  name: string;
  role: string;
  description: string;
  color: "blue" | "orange" | "green" | "purple" | "gold";
  icon: "cursor" | "claude" | "qa" | "github" | "supervisor";
};

export type HeroStat = {
  id: string;
  label: string;
  icon: "workers" | "sprints" | "output" | "security";
};

export type NavLink = {
  href: string;
  label: string;
};

export type FooterColumn = {
  title: string;
  links: Array<{ href: string; label: string }>;
};

export const APP_ENTRY = "/start";
export const DATA_ENTRY = "/data";
export const API_ENTRY = "/data/api";
export const LEADS_ENTRY = "/data/leads";
export const INTEL_ENTRY = "/data/intelligence";
export const DOCS_ENTRY = "/data/docs";
export const DEMO_HREF = "/demo";

export const NAV_LINKS: NavLink[] = [
  { href: "/verify", label: "Verify" },
  { href: "/demo", label: "Demo" },
  { href: "/data/api", label: "API" },
  { href: "/data/leads", label: "Leads" },
  { href: "/data/intelligence", label: "Intelligence" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#noro-pay", label: "NORO Pay" },
  { href: "/#noro-card", label: "NORO Card" },
];

export const HERO = {
  eyebrow: "NORO",
  headlineBefore: "Verified Company Intelligence",
  headlineAccent: "With Evidence Attached",
  subtext:
    "Enterprise-grade company verification, AI-powered insights, and qualified leads. Built for serious intelligence.",
  primaryCta: "Start Free Trial",
  secondaryCta: "See How It Works",
  primaryHref: "/verify",
  secondaryHref: "#products",
};

export const HERO_STATS: HeroStat[] = [
  { id: "workers", label: "Autonomous AI Workers", icon: "workers" },
  { id: "sprints", label: "31+ Engineering Sprints", icon: "sprints" },
  { id: "output", label: "Production Ready Output", icon: "output" },
  { id: "security", label: "Enterprise Grade Security", icon: "security" },
];

export const HERO_FLOAT_CARDS = {
  sprint: { label: "Sprint Progress", value: "12 / 42", progress: 29 },
  workers: { label: "AI Workers", value: "5 Active", extra: "+2" },
  readiness: { label: "Production Readiness", value: "98%", progress: 98 },
};

export const PIPELINE_SECTION = {
  title: "From Idea to Production — The NORO Pipeline",
  subtitle: "A complete AI engineering operating system.",
};

export const PIPELINE_STEPS: PipelineStep[] = [
  {
    id: "idea",
    number: "01",
    title: "Idea",
    description: "Describe your product vision in natural language.",
    color: "blue",
    icon: "idea",
  },
  {
    id: "blueprint",
    number: "02",
    title: "Blueprint",
    description: "NORO builds a structured product blueprint.",
    color: "purple",
    icon: "blueprint",
  },
  {
    id: "requirements",
    number: "03",
    title: "Requirements",
    description: "Functional and non-functional requirements emerge.",
    color: "violet",
    icon: "list",
  },
  {
    id: "use-cases",
    number: "04",
    title: "Use Cases",
    description: "Flows, journeys, and system behavior are mapped.",
    color: "purple",
    icon: "nodes",
  },
  {
    id: "domain",
    number: "05",
    title: "Domain Model",
    description: "Entities, relationships, and bounded contexts.",
    color: "cyan",
    icon: "cube",
  },
  {
    id: "engineering",
    number: "06",
    title: "Engineering",
    description: "Architecture decisions locked by Engineering Brain.",
    color: "blue",
    icon: "brain",
  },
  {
    id: "factory",
    number: "07",
    title: "AI Factory",
    description: "Autonomous workers execute the build plan.",
    color: "pink",
    icon: "sparkles",
  },
  {
    id: "implementation",
    number: "08",
    title: "Implementation",
    description: "Real source code, tests, and docs are generated.",
    color: "blue",
    icon: "code",
  },
  {
    id: "production",
    number: "09",
    title: "Production",
    description: "Docker, CI/CD, monitoring, and deploy plans ship.",
    color: "purple",
    icon: "rocket",
  },
];

export const WHY_SECTION = {
  badge: "Why NORO?",
  title: "The AI Engineering OS built for serious builders.",
};

export const FEATURES: FeatureItem[] = [
  {
    id: "prompt",
    title: "No Prompt Engineering",
    description: "Describe the idea — NORO owns the engineering process.",
    color: "purple",
    icon: "prompt",
  },
  {
    id: "workers",
    title: "Autonomous AI Workers",
    description: "Cursor, Claude, QA, GitHub, and Supervisor collaborate.",
    color: "blue",
    icon: "workers",
  },
  {
    id: "pipeline",
    title: "End-to-End Pipeline",
    description: "From interview to production package in one OS.",
    color: "pink",
    icon: "pipeline",
  },
  {
    id: "output",
    title: "Production-Ready Output",
    description: "Source, tests, Docker, CI/CD, and deploy plans.",
    color: "cyan",
    icon: "output",
  },
  {
    id: "enterprise",
    title: "Enterprise Grade",
    description: "Validation gates, security hardening, readiness scores.",
    color: "green",
    icon: "shield",
  },
  {
    id: "memory",
    title: "AI Memory & Learning",
    description: "Knowledge Graph coaches every sprint with past lessons.",
    color: "orange",
    icon: "memory",
  },
];

export const DESCRIBE_SECTION = {
  badge: "See NORO in action",
  title: "Describe your idea.",
  example: "Example: CRM for dentists with appointments, payments, and patient portal.",
  placeholder: "Describe your idea...",
  cta: "Generate Project",
  flow: [
    { id: "idea", label: "Your Idea", tone: "blue" as const },
    { id: "building", label: "NORO is building… 42 sprints planned", tone: "orange" as const },
    { id: "ready", label: "Production Ready", tone: "green" as const },
  ],
};

export const WORKERS_SECTION = {
  title: "Autonomous AI Workers",
  subtitle: "Specialized agents that plan, build, review, test, and ship together.",
};

export const WORKERS: WorkerCard[] = [
  {
    id: "cursor",
    name: "Cursor",
    role: "AI Developer",
    description: "Implements sprint tasks inside the approved workspace.",
    color: "blue",
    icon: "cursor",
  },
  {
    id: "claude",
    name: "Claude",
    role: "AI Architect",
    description: "Reviews architecture alignment and risk before merge.",
    color: "orange",
    icon: "claude",
  },
  {
    id: "qa",
    name: "QA",
    role: "AI Tester",
    description: "Runs acceptance, regression, and verification packs.",
    color: "green",
    icon: "qa",
  },
  {
    id: "github",
    name: "GitHub",
    role: "AI DevOps",
    description: "Prepares handoff once sandbox and validators PASS.",
    color: "purple",
    icon: "github",
  },
  {
    id: "supervisor",
    name: "Supervisor",
    role: "AI Orchestrator",
    description: "Delegates work, recovers failures, and unlocks sprints.",
    color: "gold",
    icon: "supervisor",
  },
];

export const TRUSTED = {
  label: "Trusted by builders and teams",
  brands: [
    "stripe",
    "vercel",
    "railway",
    "supabase",
    "aws",
    "digitalocean",
    "cloudflare",
    "docker",
  ] as const,
};

export const CTA_BLOCK = {
  title: "Start with a company you can defend.",
  subtext:
    "The first Verify checks need no card. API, Intelligence, and Leads open from the same account. NORO Pay and NORO Card stay in private beta.",
  primaryCta: "Start Free Trial",
  secondaryCta: "See How It Works",
};

export const DASHBOARD_MOCK = {
  projectName: "Dentist CRM",
  modes: [
    "Overview",
    "Blueprint",
    "AI Factory",
    "Implementation",
    "Production",
    "Analytics",
    "Settings",
  ],
  activeMode: "AI Factory",
  tiles: [
    { label: "Active Project", value: "Dentist CRM" },
    { label: "Current Sprint", value: "12 / 42" },
    { label: "AI Workers", value: "5 Active" },
    { label: "Progress", value: "98%" },
  ],
};

export const FOOTER = {
  blurb:
    "Verified company intelligence with evidence attached. Official sources, confidence you can inspect, and qualified prospects.",
  copyright: "© 2026 NORO",
  columns: [
    {
      title: "Product",
      links: [
        { href: "/verify", label: "NORO Verify" },
        { href: "/data", label: "NORO Data" },
        { href: "/data/api", label: "NORO API" },
        { href: "/data/leads", label: "NORO Leads" },
        { href: "/data/intelligence", label: "NORO Intelligence" },
      ],
    },
    {
      title: "Resources",
      links: [
        { href: "/resources", label: "Founder resources" },
        { href: "/data/docs", label: "Documentation" },
        { href: "/data/sources", label: "Sources" },
        { href: "/data/docs", label: "API Reference" },
        { href: "/#noro-pay", label: "NORO Pay" },
      ],
    },
    {
      title: "Company",
      links: [
        { href: "/#company", label: "About" },
        { href: "/#company", label: "Blog" },
        { href: "/#company", label: "Careers" },
        { href: "mailto:hello@noro.ai", label: "Contact" },
      ],
    },
    {
      title: "Legal",
      links: [
        { href: "#", label: "Privacy" },
        { href: "#", label: "Terms" },
        { href: "#", label: "Security" },
        { href: "#", label: "Status" },
      ],
    },
  ] satisfies FooterColumn[],
  social: [
    { id: "x", href: "https://x.com", label: "X" },
    { id: "github", href: "https://github.com", label: "GitHub" },
    { id: "linkedin", href: "https://linkedin.com", label: "LinkedIn" },
    { id: "youtube", href: "https://youtube.com", label: "YouTube" },
  ] as const,
};

export const COLOR_HEX = {
  blue: "#3b82f6",
  purple: "#8b5cf6",
  violet: "#a855f7",
  pink: "#ec4899",
  cyan: "#22d3ee",
  green: "#34d399",
  orange: "#fb923c",
  gold: "#eab308",
} as const;

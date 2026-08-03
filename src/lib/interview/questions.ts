import type { InterviewQuestion } from "./types";

export const INTERVIEW_QUESTIONS: readonly InterviewQuestion[] = [
  {
    id: "startupName",
    field: "startupName",
    type: "text",
    prompt: "Let's start with the basics. What's the name of your startup?",
    placeholder: "Acme",
  },
  {
    id: "ideaDescription",
    field: "ideaDescription",
    type: "textarea",
    prompt:
      "Tell me about the idea. What are you building, and why does it matter?",
    placeholder: "Describe your product in a few sentences…",
  },
  {
    id: "customers",
    field: "customers",
    type: "single",
    prompt: "Who are your customers?",
    helper: "Pick the closest fit — we can refine later.",
    options: [
      "Startups",
      "Businesses",
      "Consumers",
      "Healthcare",
      "Education",
      "Other",
    ],
    allowCustom: true,
  },
  {
    id: "problem",
    field: "problem",
    type: "textarea",
    prompt: "What problem are you solving?",
    placeholder: "The pain point your product removes…",
  },
  {
    id: "platform",
    field: "platform",
    type: "single",
    prompt: "Which platform do you need?",
    options: [
      "SaaS",
      "Web App",
      "Mobile App",
      "Marketplace",
      "AI Platform",
      "Internal Tool",
    ],
  },
  {
    id: "needsAuth",
    field: "needsAuth",
    type: "boolean",
    prompt: "Will users need authentication?",
  },
  {
    id: "payments",
    field: "payments",
    type: "multi",
    prompt: "Will your product process payments?",
    helper: "Select all that apply.",
    options: ["Stripe", "PayPal", "Subscriptions", "One-time", "No"],
  },
  {
    id: "needsAdmin",
    field: "needsAdmin",
    type: "boolean",
    prompt: "Will you need an Admin Dashboard?",
  },
  {
    id: "needsFileUpload",
    field: "needsFileUpload",
    type: "boolean",
    prompt: "Will users upload files?",
  },
  {
    id: "aiFeatures",
    field: "aiFeatures",
    type: "multi",
    prompt: "Will your product use AI?",
    helper: "Select all that apply.",
    options: ["Chat", "LLM", "OCR", "Voice", "Image Generation", "No AI"],
  },
  {
    id: "integrations",
    field: "integrations",
    type: "multi",
    prompt: "Need third-party integrations?",
    helper: "Select all that apply.",
    options: [
      "Slack",
      "Google",
      "HubSpot",
      "Shopify",
      "Notion",
      "Custom API",
      "None",
    ],
  },
  {
    id: "launchDate",
    field: "launchDate",
    type: "single",
    prompt: "Desired launch date?",
    options: ["ASAP", "1 Month", "2 Months", "Flexible"],
  },
  {
    id: "budget",
    field: "budget",
    type: "number",
    prompt: "Expected budget?",
    helper: "USD — a rough range is fine.",
    placeholder: "25000",
  },
  {
    id: "account",
    field: "account",
    type: "account",
    prompt: "Where should we send your Blueprint?",
    helper:
      "Create your account to receive it. Password or magic link — your choice.",
  },
] as const;

export const TOTAL_QUESTIONS = INTERVIEW_QUESTIONS.length;

export function formatAnswerForDisplay(
  question: InterviewQuestion,
  value: string | number | boolean | string[],
): string {
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (Array.isArray(value)) {
    return value.join(", ");
  }
  if (typeof value === "number") {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(value);
  }
  return value;
}

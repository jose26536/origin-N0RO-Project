export type AnswerValue =
  | string
  | number
  | boolean
  | string[]
  | AccountPayload;

export type AccountPayload = {
  email: string;
  authMethod: "password" | "magic_link";
  password?: string;
};

export type QuestionType =
  | "text"
  | "textarea"
  | "single"
  | "multi"
  | "boolean"
  | "number"
  | "account";

export type ProjectField =
  | "startupName"
  | "ideaDescription"
  | "customers"
  | "problem"
  | "platform"
  | "needsAuth"
  | "payments"
  | "needsAdmin"
  | "needsFileUpload"
  | "aiFeatures"
  | "integrations"
  | "launchDate"
  | "budget";

export type InterviewQuestion = {
  id: string;
  field: ProjectField | "account";
  type: QuestionType;
  prompt: string;
  helper?: string;
  placeholder?: string;
  options?: readonly string[];
  allowCustom?: boolean;
};

export type ChatMessage = {
  id: string;
  role: "ai" | "user";
  content: string;
  questionId?: string;
};

export type InterviewPhase = "welcome" | "interview" | "complete";

export type ProjectSnapshot = {
  id: string;
  status: string;
  currentStep: number;
  startupName: string | null;
  ideaDescription: string | null;
  customers: string | null;
  problem: string | null;
  platform: string | null;
  needsAuth: boolean | null;
  payments: string | null;
  needsAdmin: boolean | null;
  needsFileUpload: boolean | null;
  aiFeatures: string | null;
  integrations: string | null;
  launchDate: string | null;
  budget: number | null;
};

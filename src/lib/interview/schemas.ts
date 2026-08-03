import { z } from "zod";

export const createProjectSchema = z.object({});

export const saveAnswerSchema = z.object({
  projectId: z.string().min(1),
  field: z.enum([
    "startupName",
    "ideaDescription",
    "customers",
    "problem",
    "platform",
    "needsAuth",
    "payments",
    "needsAdmin",
    "needsFileUpload",
    "aiFeatures",
    "integrations",
    "launchDate",
    "budget",
  ]),
  value: z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.string()),
  ]),
  step: z.number().int().min(0),
});

export const completeInterviewSchema = z.object({
  projectId: z.string().min(1),
  email: z.string().email(),
  authMethod: z.enum(["password", "magic_link"]),
  password: z.string().min(8).optional(),
});

import OpenAI from "openai";
import type { z } from "zod";

let client: OpenAI | null = null;

export function hasOpenAI(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

function getClient(): OpenAI {
  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

export async function runStructuredAgent<T>(params: {
  agentName: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  fallback: () => T;
}): Promise<T> {
  if (!hasOpenAI()) {
    return params.fallback();
  }

  try {
    const completion = await getClient().chat.completions.create({
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      temperature: 0.35,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${params.system}

You are the ${params.agentName} inside N0RO.
Return ONLY valid JSON matching the required schema.
Never return markdown.
Never return free text outside JSON.`,
        },
        { role: "user", content: params.user },
      ],
    });

    const raw = completion.choices[0]?.message?.content;
    if (!raw) {
      return params.fallback();
    }

    return params.schema.parse(JSON.parse(raw));
  } catch (error) {
    console.error(`[brain:${params.agentName}] falling back`, error);
    return params.fallback();
  }
}

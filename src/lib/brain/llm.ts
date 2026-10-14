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

/** Opt-in measured transport for the local Intelligence OS. Existing fallback behavior above is unchanged. */
export async function runMeasuredStructuredAgent<T>(params: {
  system: string; user: string; schema: z.ZodType<T>; signal: AbortSignal; maxOutputTokens: number;
}): Promise<{ output: T; usage: { provider: 'OPENAI'; model: string; inputTokens: number; outputTokens: number } }> {
  if (process.env.NORO_AI_NATIVE_LOCAL !== '1' || process.env.NORO_AI_NATIVE_MODEL_AUTHORIZED !== '1' ||
      process.env.FLY_APP_NAME || process.env.FLY_MACHINE_ID || !process.env.NORO_AI_NATIVE_MODEL_KEY?.trim()) {
    throw new Error('External reasoning is not authorized');
  }
  const { assertLocalRuntime } = await import('../ai-native/runtime');
  assertLocalRuntime();
  const model = process.env.NORO_AI_NATIVE_MODEL_NAME?.trim();
  if (!model) throw new Error('Explicit non-production model required');
  // Dedicated authorized credential avoids the legacy global client/cache and production key.
  const measuredClient = new OpenAI({ apiKey: process.env.NORO_AI_NATIVE_MODEL_KEY });
  const completion = await measuredClient.chat.completions.create({
    model, temperature: 0, max_completion_tokens: params.maxOutputTokens,
    response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: params.system }, { role: 'user', content: params.user }],
  }, { signal: params.signal });
  const raw = completion.choices[0]?.message?.content, usage = completion.usage;
  if (!raw || !usage || completion.choices[0]?.finish_reason !== 'stop') throw new Error('Incomplete measured reasoning response');
  return { output: params.schema.parse(JSON.parse(raw)), usage: { provider: 'OPENAI', model,
    inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens } };
}

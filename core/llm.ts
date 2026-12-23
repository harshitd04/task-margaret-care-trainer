import OpenAI from "openai";
import type { z } from "zod";
import type { Meter } from "./types.ts";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type Usage = OpenAI.CompletionUsage;

/** One language model, and the few ways providers differ over it. */
export interface Model {
  client: OpenAI;
  name: string;
  /** Turns off hidden thinking, which adds seconds a spoken conversation can't spare. */
  settings: object;
  /** OpenAI renamed this field. DeepSeek and OpenRouter kept the old name. */
  limit: "max_tokens" | "max_completion_tokens";
  cost: (usage: Usage) => number;
}

export const cachedTokens = (usage: Usage): number =>
  (usage as { prompt_cache_hit_tokens?: number }).prompt_cache_hit_tokens ??
  usage.prompt_tokens_details?.cached_tokens ??
  0;

export const newMeter = (): Meter => ({
  modelCalls: 0,
  inputTokens: 0,
  cachedTokens: 0,
  outputTokens: 0,
  usd: 0,
});

function record(meter: Meter, model: Model, usage: Usage | null | undefined): void {
  if (!usage) return;
  meter.modelCalls += 1;
  meter.inputTokens += usage.prompt_tokens;
  meter.cachedTokens += cachedTokens(usage);
  meter.outputTokens += usage.completion_tokens;
  meter.usd += model.cost(usage);
}

/**
 * JSON mode promises valid JSON at best, never the right fields, and DeepSeek
 * warns it can return blanks. So: parse, check against the schema, retry once.
 */
export async function askForJson<T>(
  model: Model,
  schema: z.ZodType<T>,
  messages: ChatMessage[],
  meter: Meter,
  options: { maxTokens: number; temperature: number; signal?: AbortSignal; timeout?: number },
): Promise<T> {
  let problem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await model.client.chat.completions.create(
      {
        model: model.name,
        messages,
        response_format: { type: "json_object" },
        [model.limit]: options.maxTokens,
        temperature: options.temperature,
        ...model.settings,
      },
      { signal: options.signal, timeout: options.timeout ?? 20_000 },
    );
    record(meter, model, reply.usage);
    try {
      const parsed = schema.safeParse(JSON.parse(reply.choices[0]?.message.content ?? ""));
      if (parsed.success) return parsed.data;
      problem = parsed.error.message;
    } catch (error) {
      problem = (error as Error).message;
    }
  }
  throw new Error(`The model did not return usable JSON: ${problem}`);
}

export async function* streamText(
  model: Model,
  messages: ChatMessage[],
  meter: Meter,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const stream = await model.client.chat.completions.create(
    {
      model: model.name,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      [model.limit]: 160,
      temperature: 1.0,
      ...model.settings,
    },
    { signal },
  );
  for await (const chunk of stream) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) yield text;
    record(meter, model, chunk.usage);
  }
}

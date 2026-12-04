import { GoogleGenAI } from "@google/genai";
import { safeParseJsonObject } from "@/lib/ai/json-utils";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

export type GeminiJsonResult<T> = {
  data: T | null;
  rawText: string;
  latencyMs: number;
  attempts: number;
  error?: string;
};

function isRetryableGeminiError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("500") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("rate limit") ||
    msg.includes("overloaded") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Reliable Gemini JSON interaction runner with timeout, exponential backoff retry,
 * and bulletproof JSON parsing. Never throws unhandled errors.
 */
export async function runGeminiJsonInteraction<T = Record<string, unknown>>(params: {
  apiKey: string;
  input: string | Array<Record<string, unknown>>;
  schema: Record<string, unknown>;
  model?: string;
  timeoutMs?: number;
  maxRetries?: number;
}): Promise<GeminiJsonResult<T>> {
  const {
    apiKey,
    input,
    schema,
    model = DEFAULT_GEMINI_MODEL,
    timeoutMs = 25000,
    maxRetries = 2,
  } = params;

  const startedAt = Date.now();
  const ai = new GoogleGenAI({ apiKey });

  // Gemini Interactions API v1 requires array inputs to be wrapped in a `user_input` step
  const normalizedInput =
    typeof input === "string"
      ? input
      : input.length > 0 && input[0]?.type === "user_input"
        ? input
        : [
            {
              type: "user_input",
              content: input,
            },
          ];

  let lastError = "";
  let attempts = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    attempts = attempt + 1;
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          input: normalizedInput as unknown as Parameters<
            typeof ai.interactions.create
          >[0]["input"],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema,
          },
        }),
        timeoutMs
      );

      let rawText = interaction.output_text ?? "";
      const maybeOutputs = (
        interaction as unknown as { outputs?: Array<Record<string, unknown>> }
      ).outputs;
      if (!rawText && Array.isArray(maybeOutputs)) {
        for (const out of maybeOutputs) {
          if (typeof out.text === "string" && out.text.trim()) {
            rawText = out.text;
            break;
          }
          if (Array.isArray(out.content)) {
            const textPart = (out.content as Array<Record<string, unknown>>).find(
              (c) => c.type === "text" && typeof c.text === "string"
            );
            if (textPart && typeof textPart.text === "string") {
              rawText = textPart.text;
              break;
            }
          }
        }
      }
      const parsed = safeParseJsonObject<T>(rawText);

      if (parsed) {
        return {
          data: parsed,
          rawText,
          latencyMs: Date.now() - startedAt,
          attempts,
        };
      }

      lastError = "AI returned malformed JSON payload";
      if (attempt < maxRetries) {
        await sleep(400 * (attempt + 1));
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxRetries && isRetryableGeminiError(err)) {
        await sleep(500 * Math.pow(2, attempt));
        continue;
      }
      break;
    }
  }

  return {
    data: null,
    rawText: "",
    latencyMs: Date.now() - startedAt,
    attempts,
    error: lastError || "Unknown Gemini API error",
  };
}

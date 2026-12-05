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
      reject(new Error(`Quá thời gian phản hồi (${Math.round(timeoutMs / 1000)}s)`));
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

function extractTextFromInteraction(interaction: unknown): string {
  if (!interaction || typeof interaction !== "object") return "";
  const obj = interaction as Record<string, unknown>;

  // 1. Primary SDK convenience getter
  if (typeof obj.output_text === "string" && obj.output_text.trim()) {
    return obj.output_text;
  }

  // 2. v1 `steps` array containing `model_output` steps
  if (Array.isArray(obj.steps)) {
    const texts: string[] = [];
    for (const step of obj.steps as Array<Record<string, unknown>>) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const part of step.content as Array<Record<string, unknown>>) {
          if (part?.type === "text" && typeof part.text === "string") {
            texts.push(part.text);
          }
        }
      }
    }
    if (texts.length > 0) return texts.join("\n");
  }

  // 3. Fallback `outputs` array (v1beta compatibility)
  if (Array.isArray(obj.outputs)) {
    const texts: string[] = [];
    for (const out of obj.outputs as Array<Record<string, unknown>>) {
      if (typeof out?.text === "string" && out.text.trim()) {
        texts.push(out.text);
      } else if (Array.isArray(out?.content)) {
        for (const part of out.content as Array<Record<string, unknown>>) {
          if (part?.type === "text" && typeof part.text === "string") {
            texts.push(part.text);
          }
        }
      }
    }
    if (texts.length > 0) return texts.join("\n");
  }

  return "";
}

/**
 * Reliable Gemini Interactions API v1 JSON runner with low thinking_level for fast response,
 * timeout protection, smart retry, and bulletproof JSON parsing.
 */
export async function runGeminiJsonInteraction<T = Record<string, unknown>>(params: {
  apiKey: string;
  input: string | Array<Record<string, unknown>>;
  schema: Record<string, unknown>;
  model?: string;
  thinkingLevel?: "minimal" | "low" | "medium";
  timeoutMs?: number;
  maxRetries?: number;
}): Promise<GeminiJsonResult<T>> {
  const {
    apiKey,
    input,
    schema,
    model = DEFAULT_GEMINI_MODEL,
    thinkingLevel = "low",
    timeoutMs = 45000,
    maxRetries = 1,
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
          generation_config: {
            thinking_level: thinkingLevel,
          },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema,
          },
        }),
        timeoutMs
      );

      // Surface API-level diagnostic errors if present
      if (Array.isArray(interaction.errors) && interaction.errors.length > 0) {
        const firstErr = interaction.errors[0] as { message?: string; code?: string };
        lastError =
          firstErr?.message || firstErr?.code || "Gemini API trả về lỗi nội bộ";
        if (attempt < maxRetries) {
          await sleep(500);
          continue;
        }
        break;
      }

      const rawText = extractTextFromInteraction(interaction);
      const parsed = safeParseJsonObject<T>(rawText);

      if (parsed) {
        return {
          data: parsed,
          rawText,
          latencyMs: Date.now() - startedAt,
          attempts,
        };
      }

      lastError = rawText
        ? "AI trả về JSON không đúng cấu trúc dự kiến"
        : `AI trả về nội dung rỗng (status: ${String((interaction as unknown as { status?: string }).status ?? "unknown")})`;
      if (attempt < maxRetries) {
        await sleep(400);
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxRetries && isRetryableGeminiError(err)) {
        await sleep(600);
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
    error: lastError || "Không nhận được phản hồi từ Gemini API",
  };
}

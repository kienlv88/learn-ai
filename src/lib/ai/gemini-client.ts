import { GoogleGenAI } from "@google/genai";
import { safeParseJsonObject } from "@/lib/ai/json-utils";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
export const DEEP_GEMINI_MODEL = "gemini-4-neon";
export const FAST_MULTIMODAL_MODEL = "gemini-3.6-flash";

export type GeminiJsonResult<T> = {
  data: T | null;
  rawText: string;
  latencyMs: number;
  attempts: number;
  cached?: boolean;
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
const MAX_RESPONSE_CACHE_ENTRIES = 100;
const responseCache = new Map<
  string,
  { expiresAt: number; data: unknown; rawText: string }
>();

function hashStringPair(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < value.length; i++) {
    const ch = value.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${value.length}`;
}

function buildCacheKey(params: {
  apiKey: string;
  model: string;
  thinkingLevel: string;
  input: unknown;
  schema: unknown;
}): string {
  const keyHash = hashStringPair(params.apiKey);
  const payloadHash = hashStringPair(
    JSON.stringify({
      m: params.model,
      t: params.thinkingLevel,
      i: params.input,
      s: params.schema,
    })
  );
  return `${keyHash}:${payloadHash}`;
}

function isNonRetryableApiMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("400") ||
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("404") ||
    lower.includes("invalid_argument") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthenticated") ||
    lower.includes("api key") ||
    lower.includes("quota")
  );
}

export async function runGeminiJsonInteraction<T = Record<string, unknown>>(params: {
  apiKey: string;
  input: string | Array<Record<string, unknown>>;
  schema: Record<string, unknown>;
  model?: string;
  thinkingLevel?: "minimal" | "low" | "medium" | "high" | "xhigh";
  timeoutMs?: number;
  maxRetries?: number;
  cacheTtlMs?: number;
}): Promise<GeminiJsonResult<T>> {
  const {
    apiKey,
    input,
    schema,
    model = DEFAULT_GEMINI_MODEL,
    thinkingLevel = "low",
    timeoutMs = 45000,
    maxRetries = 1,
    cacheTtlMs = 0,
  } = params;

  const startedAt = Date.now();
  const canCache =
    cacheTtlMs > 0 &&
    (typeof input === "string" ||
      !input.some((part) => part?.type === "image" || part?.type === "document"));
  const cacheKey = canCache
    ? buildCacheKey({ apiKey, model, thinkingLevel, input, schema })
    : "";

  if (canCache && cacheKey) {
    const hit = responseCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return {
        data: hit.data as T,
        rawText: hit.rawText,
        latencyMs: Date.now() - startedAt,
        attempts: 0,
        cached: true,
      };
    }
    if (hit) {
      responseCache.delete(cacheKey);
    }
  }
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
        if (attempt < maxRetries && !isNonRetryableApiMessage(lastError)) {
          await sleep(500);
          continue;
        }
        break;
      }

      const rawText = extractTextFromInteraction(interaction);
      const parsed = safeParseJsonObject<T>(rawText);

      if (parsed) {
        if (canCache && cacheKey) {
          if (responseCache.size >= MAX_RESPONSE_CACHE_ENTRIES) {
            const oldestKey = responseCache.keys().next().value;
            if (oldestKey) responseCache.delete(oldestKey);
          }
          responseCache.set(cacheKey, {
            expiresAt: Date.now() + cacheTtlMs,
            data: parsed,
            rawText,
          });
        }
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

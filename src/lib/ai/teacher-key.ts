import { createClient } from "@/lib/supabase/server";

/**
 * Resolves the active Gemini API key for a given teacher:
 * 1. Explicit override (e.g. one-off test key)
 * 2. Teacher's saved personal Gemini API key in `private.teacher_secrets`
 * 3. Server-wide `process.env.GEMINI_API_KEY` fallback
 */
export async function resolveGeminiApiKeyForTeacher(
  teacherId?: string | null,
  explicitOverride?: string
): Promise<string> {
  const override = explicitOverride?.trim();
  if (override) return override;

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (teacherId && engineSecret) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.rpc("get_teacher_gemini_key_for_engine", {
        p_engine_secret: engineSecret,
        p_teacher_id: teacherId,
      });
      if (typeof data === "string" && data.trim()) {
        return data.trim();
      }
    } catch {
      // Fallback safely to env key
    }
  }

  return process.env.GEMINI_API_KEY?.trim() || "";
}

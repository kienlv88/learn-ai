import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();

  const hasSupabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasSupabaseKey = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);
  const hasGradingSecret = Boolean(process.env.GRADING_ENGINE_SECRET);

  let supabaseStatus: "ok" | "error" = "error";
  let dbLatencyMs: number | null = null;

  if (hasSupabaseUrl && hasSupabaseKey) {
    try {
      const dbStart = Date.now();
      const supabase = await createClient();
      const { error } = await supabase
        .from("classes")
        .select("id", { count: "exact", head: true })
        .limit(1);
      dbLatencyMs = Date.now() - dbStart;
      // Even if unauthenticated RLS returns 0 rows, no connection error means Supabase is reachable
      supabaseStatus = error ? "error" : "ok";
    } catch {
      supabaseStatus = "error";
    }
  }

  const healthy =
    hasSupabaseUrl && hasSupabaseKey && hasGradingSecret && supabaseStatus === "ok";

  return NextResponse.json(
    {
      app: "Learn AI",
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      latency_ms: Date.now() - startedAt,
      checks: {
        supabase: supabaseStatus,
        db_latency_ms: dbLatencyMs,
        ai_gemini_configured: hasGeminiKey,
        grading_secret_configured: hasGradingSecret,
      },
    },
    { status: healthy ? 200 : 503 }
  );
}

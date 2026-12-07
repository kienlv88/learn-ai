import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { UserProfile, UserRole } from "@/types/database.types";

export async function getCurrentProfile(): Promise<UserProfile | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("users")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profile) {
    return profile;
  }

  // Fallback self-heal if an auth user existed prior to trigger setup
  const rawMetaRole = user.app_metadata?.role ?? user.user_metadata?.role;
  const fallbackRole: UserRole =
    rawMetaRole === "admin"
      ? "admin"
      : rawMetaRole === "teacher"
        ? "teacher"
        : "student";
  const fallbackName =
    typeof user.user_metadata?.full_name === "string" &&
    user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : (user.email?.split("@")[0] ?? "Người dùng");

  const { data: inserted } = await supabase
    .from("users")
    .insert({
      id: user.id,
      email: user.email ?? "",
      full_name: fallbackName,
      role: fallbackRole,
    })
    .select("*")
    .maybeSingle();

  return inserted ?? null;
}

export async function requireRole(expectedRole: UserRole): Promise<UserProfile> {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect("/login");
  }

  if (profile.role !== expectedRole) {
    const fallbackDashboard =
      profile.role === "admin"
        ? `/admin?denied=${expectedRole}`
        : profile.role === "teacher"
          ? `/teacher?denied=${expectedRole}`
          : `/student?denied=${expectedRole}`;
    redirect(fallbackDashboard);
  }

  return profile;
}

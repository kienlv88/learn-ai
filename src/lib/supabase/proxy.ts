import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database, UserRole } from "@/types/database.types";
import { getSupabaseEnv } from "./env";

function redirectWithCookies(
  url: URL,
  supabaseResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  supabaseResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  supabaseResponse.headers.forEach((value, key) => {
    if (
      key.toLowerCase() === "cache-control" ||
      key.toLowerCase() === "pragma" ||
      key.toLowerCase() === "expires"
    ) {
      redirectResponse.headers.set(key, value);
    }
  });
  return redirectResponse;
}

export function getDashboardPathByRole(role: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "teacher") return "/teacher";
  return "/student";
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
        Object.entries(headers).forEach(([key, value]) =>
          supabaseResponse.headers.set(key, value)
        );
      },
    },
  });

  // Always validate JWT claims via getClaims() on the server
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const userId = typeof claims?.sub === "string" ? claims.sub : null;

  const pathname = request.nextUrl.pathname;
  const isAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");
  const isTeacherRoute =
    pathname === "/teacher" || pathname.startsWith("/teacher/");
  const isStudentRoute =
    pathname === "/student" || pathname.startsWith("/student/");
  const isClassroomRoute =
    pathname === "/classroom" || pathname.startsWith("/classroom/");
  const isDashboardRoot = pathname === "/dashboard";
  const isAuthPage = pathname === "/login" || pathname === "/register";

  // 1. Block unauthenticated access to protected routes
  if (
    !userId &&
    (isAdminRoute ||
      isTeacherRoute ||
      isStudentRoute ||
      isClassroomRoute ||
      isDashboardRoot)
  ) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  // 2. Resolve authoritative role for authenticated users on role-sensitive routes
  if (
    userId &&
    (isAdminRoute ||
      isTeacherRoute ||
      isStudentRoute ||
      isDashboardRoot ||
      isAuthPage)
  ) {
    // Prefer public.users.role as the single source of truth (matches requireRole)
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    const appMeta = claims?.app_metadata as Record<string, unknown> | undefined;
    const role: UserRole | null =
      profile?.role === "admin" ||
      profile?.role === "teacher" ||
      profile?.role === "student"
        ? profile.role
        : appMeta?.role === "admin" ||
            appMeta?.role === "teacher" ||
            appMeta?.role === "student"
          ? appMeta.role
          : null;

    if (role) {
      // Redirect logged-in users away from /login, /register, or /dashboard to their role dashboard
      if (isAuthPage || isDashboardRoot) {
        const targetUrl = request.nextUrl.clone();
        targetUrl.pathname = getDashboardPathByRole(role);
        targetUrl.search = "";
        return redirectWithCookies(targetUrl, supabaseResponse);
      }

      // Strictly block cross-role access
      if (isAdminRoute && role !== "admin") {
        const deniedUrl = request.nextUrl.clone();
        deniedUrl.pathname = getDashboardPathByRole(role);
        deniedUrl.search = "";
        deniedUrl.searchParams.set("denied", "admin");
        return redirectWithCookies(deniedUrl, supabaseResponse);
      }

      if (isTeacherRoute && role !== "teacher") {
        const deniedUrl = request.nextUrl.clone();
        deniedUrl.pathname = getDashboardPathByRole(role);
        deniedUrl.search = "";
        deniedUrl.searchParams.set("denied", "teacher");
        return redirectWithCookies(deniedUrl, supabaseResponse);
      }

      if (isStudentRoute && role !== "student") {
        const deniedUrl = request.nextUrl.clone();
        deniedUrl.pathname = getDashboardPathByRole(role);
        deniedUrl.search = "";
        deniedUrl.searchParams.set("denied", "student");
        return redirectWithCookies(deniedUrl, supabaseResponse);
      }
    }
  }

  return supabaseResponse;
}

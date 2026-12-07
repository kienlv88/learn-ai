"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getDashboardPathByRole } from "@/lib/supabase/proxy";
import type { UserRole } from "@/types/database.types";

export type AuthActionState = {
  error?: string;
  successMessage?: string;
  requiresEmailConfirmation?: boolean;
};

function translateSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Email hoặc mật khẩu không chính xác.";
  }
  if (lower.includes("email not confirmed")) {
    return "Tài khoản chưa xác nhận email. Vui lòng kiểm tra hộp thư đến (hoặc mục Spam) để kích hoạt tài khoản.";
  }
  if (lower.includes("user already registered")) {
    return "Email này đã được đăng ký. Vui lòng chuyển sang trang Đăng nhập.";
  }
  if (lower.includes("password should be at least")) {
    return "Mật khẩu phải có ít nhất 6 ký tự.";
  }
  if (lower.includes("rate limit")) {
    return "Quá nhiều yêu cầu gửi đi trong thời gian ngắn. Vui lòng thử lại sau ít phút.";
  }
  return message;
}

export async function signInAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const requestedNext = String(formData.get("next") ?? "").trim();

  if (!email || !password) {
    return { error: "Vui lòng nhập đầy đủ email và mật khẩu." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return {
      error: translateSupabaseAuthError(
        error?.message ?? "Không thể đăng nhập. Vui lòng thử lại."
      ),
    };
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  const role: UserRole =
    profile?.role === "admin" ||
    profile?.role === "teacher" ||
    profile?.role === "student"
      ? profile.role
      : data.user.app_metadata?.role === "admin"
        ? "admin"
        : data.user.app_metadata?.role === "teacher"
          ? "teacher"
          : "student";

  const defaultDashboard = getDashboardPathByRole(role);

  let destination = defaultDashboard;
  if (
    role === "admin" &&
    (requestedNext === "/admin" || requestedNext.startsWith("/admin/"))
  ) {
    destination = requestedNext;
  } else if (
    requestedNext.startsWith("/classroom/")
  ) {
    destination = requestedNext;
  } else if (
    role === "teacher" &&
    (requestedNext === "/teacher" || requestedNext.startsWith("/teacher/"))
  ) {
    destination = requestedNext;
  } else if (
    role === "student" &&
    (requestedNext === "/student" ||
      requestedNext.startsWith("/student/") ||
      requestedNext.startsWith("/student?"))
  ) {
    destination = requestedNext;
  }

  revalidatePath("/", "layout");
  redirect(destination);
}

export async function signUpAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  if (process.env.NEXT_PUBLIC_ALLOW_PUBLIC_SIGNUP !== "true") {
    return {
      error:
        "Hệ thống đang ở chế độ lớp học riêng: Tài khoản học viên được Giáo viên cấp trực tiếp. Vui lòng liên hệ Giáo viên để nhận tài khoản và mã lớp.",
    };
  }

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");
  const rawRole = String(formData.get("role") ?? "").trim();

  if (!fullName || fullName.length < 2) {
    return { error: "Vui lòng nhập họ và tên hợp lệ (tối thiểu 2 ký tự)." };
  }

  if (!email || !email.includes("@")) {
    return { error: "Vui lòng nhập địa chỉ email hợp lệ." };
  }

  if (password.length < 6) {
    return { error: "Mật khẩu phải có ít nhất 6 ký tự." };
  }

  if (password !== confirmPassword) {
    return { error: "Mật khẩu nhập lại không khớp." };
  }

  if (rawRole !== "teacher" && rawRole !== "student") {
    return { error: "Vui lòng chọn vai trò Giáo viên hoặc Học sinh." };
  }

  const role: UserRole = rawRole;
  const headerStore = await headers();
  const origin =
    headerStore.get("origin") ??
    `${headerStore.get("x-forwarded-proto") ?? "http"}://${
      headerStore.get("host") ?? "localhost:3000"
    }`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: {
        full_name: fullName,
        role,
      },
    },
  });

  if (error) {
    return { error: translateSupabaseAuthError(error.message) };
  }

  // Supabase obfuscates duplicate signups when Confirm Email is ON by returning an empty identities array
  if (
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    return {
      error: "Email này đã được đăng ký. Vui lòng chuyển sang trang Đăng nhập.",
    };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect(getDashboardPathByRole(role));
  }

  return {
    requiresEmailConfirmation: true,
    successMessage: `Đăng ký thành công với vai trò ${
      role === "teacher" ? "Giáo viên" : "Học sinh"
    }! Vui lòng kiểm tra email (${email}) và nhấn vào liên kết xác nhận để kích hoạt tài khoản.`,
  };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

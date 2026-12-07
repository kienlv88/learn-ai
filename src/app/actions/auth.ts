"use server";

import { revalidatePath } from "next/cache";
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

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu cấu hình bảo mật trên máy chủ." };
  }

  const role: UserRole = rawRole;
  const supabase = await createClient();

  const { error: regErr } = await supabase.rpc("self_register_account", {
    p_engine_secret: engineSecret,
    p_full_name: fullName,
    p_email: email,
    p_password: password,
    p_role: role,
  });

  if (regErr) {
    return { error: regErr.message || "Không thể đăng ký tài khoản." };
  }

  // Immediately sign in and route to the chosen role's dashboard
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (signInErr) {
    return {
      requiresEmailConfirmation: true,
      successMessage: `Đã tạo tài khoản ${
        role === "teacher" ? "Giáo viên" : "Học sinh"
      } thành công! Vui lòng đăng nhập để bắt đầu.`,
    };
  }

  revalidatePath("/", "layout");
  redirect(getDashboardPathByRole(role));
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

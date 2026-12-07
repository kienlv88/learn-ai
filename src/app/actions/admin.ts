"use server";

import { revalidatePath } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database.types";

export type AdminTeacherActionState = {
  error?: string;
  provisioned?: {
    fullName: string;
    email: string;
    password: string;
    alreadyExisted?: boolean;
  };
};

export type AdminPasswordActionState = {
  error?: string;
  success?: string;
};

export async function adminProvisionTeacherAction(
  _prevState: AdminTeacherActionState,
  formData: FormData
): Promise<AdminTeacherActionState> {
  await requireRole("admin");

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "").trim();

  if (!fullName || fullName.length < 2) {
    return { error: "Vui lòng nhập họ và tên Giáo viên (tối thiểu 2 ký tự)." };
  }
  if (!email || !email.includes("@")) {
    return { error: "Vui lòng nhập địa chỉ email hợp lệ." };
  }
  if (password.length < 6) {
    return { error: "Mật khẩu khởi tạo phải có ít nhất 6 ký tự." };
  }

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_provision_teacher", {
    p_engine_secret: engineSecret,
    p_full_name: fullName,
    p_email: email,
    p_password: password,
  });

  if (error) {
    return { error: error.message || "Không thể cấp tài khoản Giáo viên." };
  }

  const parsed = (data ?? {}) as { already_existed?: boolean };
  const alreadyExisted = Boolean(parsed.already_existed);

  revalidatePath("/admin");

  return {
    provisioned: {
      fullName,
      email,
      password: alreadyExisted
        ? "(Giữ nguyên mật khẩu hiện tại của Giáo viên)"
        : password,
      alreadyExisted,
    },
  };
}

export async function adminResetTeacherPasswordAction(
  teacherId: string,
  newPassword: string
): Promise<{ error?: string }> {
  await requireRole("admin");
  const cleanPwd = newPassword.trim();
  if (cleanPwd.length < 6) {
    return { error: "Mật khẩu mới phải có ít nhất 6 ký tự." };
  }

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reset_teacher_password", {
    p_engine_secret: engineSecret,
    p_teacher_id: teacherId,
    p_new_password: cleanPwd,
  });

  if (error) {
    return { error: error.message || "Không thể đặt lại mật khẩu Giáo viên." };
  }

  return {};
}

export async function adminDeleteTeacherAccountAction(
  teacherId: string
): Promise<{ error?: string }> {
  await requireRole("admin");

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_disable_teacher_account", {
    p_engine_secret: engineSecret,
    p_teacher_id: teacherId,
  });

  if (error) {
    return { error: error.message || "Không thể xóa tài khoản Giáo viên." };
  }

  revalidatePath("/admin");
  return {};
}

export async function adminChangeOwnPasswordAction(
  _prevState: AdminPasswordActionState,
  formData: FormData
): Promise<AdminPasswordActionState> {
  const admin = await requireRole("admin");

  const currentPassword = String(formData.get("current_password") ?? "");
  const newPassword = String(formData.get("new_password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");

  if (!currentPassword) {
    return { error: "Vui lòng nhập mật khẩu hiện tại." };
  }
  if (newPassword.length < 6) {
    return { error: "Mật khẩu mới phải có ít nhất 6 ký tự." };
  }
  if (newPassword !== confirmPassword) {
    return { error: "Mật khẩu mới nhập lại không khớp." };
  }

  const { url, publishableKey } = getSupabaseEnv();
  const verifyClient = createSupabaseJsClient<Database>(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { error: verifyErr } = await verifyClient.auth.signInWithPassword({
    email: admin.email,
    password: currentPassword,
  });

  if (verifyErr) {
    return { error: "Mật khẩu hiện tại không chính xác." };
  }

  const supabase = await createClient();
  const { error: updateErr } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateErr) {
    return { error: `Không thể đổi mật khẩu: ${updateErr.message}` };
  }

  return { success: "Đã đổi mật khẩu Quản trị viên thành công!" };
}

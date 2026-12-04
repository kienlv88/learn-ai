"use server";

import { revalidatePath } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { runGeminiJsonInteraction } from "@/lib/ai/gemini-client";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
import type { Database } from "@/types/database.types";

export type SettingsActionState = {
  error?: string;
  success?: string;
  maskedKey?: string;
  hasKey?: boolean;
};

export async function updateTeacherNameAction(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  const teacher = await requireRole("teacher");
  const fullName = String(formData.get("full_name") ?? "").trim();

  if (!fullName || fullName.length < 2) {
    return { error: "Tên giáo viên phải có ít nhất 2 ký tự." };
  }
  if (fullName.length > 80) {
    return { error: "Tên giáo viên không vượt quá 80 ký tự." };
  }

  const supabase = await createClient();

  const [dbRes, authRes] = await Promise.all([
    supabase
      .from("users")
      .update({ full_name: fullName })
      .eq("id", teacher.id),
    supabase.auth.updateUser({
      data: { full_name: fullName },
    }),
  ]);

  if (dbRes.error) {
    return {
      error: `Không thể cập nhật tên giáo viên: ${dbRes.error.message}`,
    };
  }
  if (authRes.error) {
    return {
      error: `Đã lưu tên hồ sơ nhưng chưa đồng bộ metadata Auth: ${authRes.error.message}`,
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/teacher");
  revalidatePath("/teacher/settings");

  return {
    success: `Đã cập nhật tên hiển thị thành "${fullName}" thành công!`,
  };
}

export async function saveTeacherGeminiKeyAction(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  await requireRole("teacher");
  const intent = String(formData.get("intent") ?? "save");
  const rawKey =
    intent === "clear" ? "" : String(formData.get("gemini_api_key") ?? "").trim();

  if (intent === "save" && rawKey.length < 10) {
    return {
      error:
        "API Key không hợp lệ (quá ngắn). Vui lòng dán chính xác Gemini API Key từ Google AI Studio.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_teacher_gemini_key", {
    p_api_key: rawKey,
  });

  if (error) {
    return { error: `Không thể lưu cấu hình API: ${error.message}` };
  }

  const parsed = (data ?? {}) as {
    has_key?: boolean;
    masked_key?: string;
  };

  revalidatePath("/teacher/settings");
  revalidatePath("/teacher/questions/ai");

  if (intent === "clear") {
    return {
      success: "Đã xóa Gemini API Key riêng. Hệ thống sẽ dùng key mặc định của máy chủ (nếu có).",
      hasKey: false,
      maskedKey: "",
    };
  }

  return {
    success:
      "Đã lưu Gemini API Key bảo mật trên máy chủ! Tất cả tính năng AI Sinh đề, Chấm bài viết tay & Phân tích học sinh của bạn sẽ sử dụng key này.",
    hasKey: Boolean(parsed.has_key),
    maskedKey: parsed.masked_key ?? "",
  };
}

export async function testTeacherGeminiKeyAction(
  candidateKey?: string
): Promise<{ ok: boolean; message: string }> {
  const teacher = await requireRole("teacher");
  const activeKey = await resolveGeminiApiKeyForTeacher(
    teacher.id,
    candidateKey?.trim() || undefined
  );

  if (!activeKey) {
    return {
      ok: false,
      message:
        "Chưa có Gemini API Key nào được cấu hình (cả key riêng lẫn biến môi trường máy chủ).",
    };
  }

  const res = await runGeminiJsonInteraction<{ ok?: boolean }>({
    apiKey: activeKey,
    input: 'Trả về JSON {"ok": true}',
    schema: {
      type: "object",
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
    },
    timeoutMs: 12000,
    maxRetries: 0,
  });

  if (res.data?.ok) {
    return {
      ok: true,
      message: `Kết nối Gemini 4 Hydrogen thành công! Độ trễ phản hồi: ${res.latencyMs}ms.`,
    };
  }

  return {
    ok: false,
    message: `Kết nối Gemini thất bại: ${res.error || "API Key không hợp lệ hoặc đã hết hạn mức."}`,
  };
}

export async function changeTeacherPasswordAction(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  const teacher = await requireRole("teacher");

  const currentPassword = String(formData.get("current_password") ?? "");
  const newPassword = String(formData.get("new_password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");

  if (!currentPassword) {
    return { error: "Vui lòng nhập mật khẩu hiện tại để xác minh." };
  }
  if (newPassword.length < 6) {
    return { error: "Mật khẩu mới phải có ít nhất 6 ký tự." };
  }
  if (newPassword !== confirmPassword) {
    return { error: "Mật khẩu mới nhập lại không khớp." };
  }
  if (newPassword === currentPassword) {
    return { error: "Mật khẩu mới cần khác với mật khẩu hiện tại." };
  }

  // Verify current password using an isolated non-persistent client so current session cookies are untouched
  const { url, publishableKey } = getSupabaseEnv();
  const verifyClient = createSupabaseJsClient<Database>(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { error: verifyErr } = await verifyClient.auth.signInWithPassword({
    email: teacher.email,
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
    return {
      error: `Không thể đổi mật khẩu: ${updateErr.message}`,
    };
  }

  return {
    success: "Đã đổi mật khẩu tài khoản Giáo viên thành công!",
  };
}

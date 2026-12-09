"use server";

import { revalidatePath } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { runGeminiJsonInteraction } from "@/lib/ai/gemini-client";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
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

export type AdminApiActionState = {
  error?: string;
  success?: string;
  hasKey?: boolean;
  maskedKey?: string;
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

export async function adminSaveCenterGeminiKeyAction(
  _prevState: AdminApiActionState,
  formData: FormData
): Promise<AdminApiActionState> {
  await requireRole("admin");

  const intent = String(formData.get("intent") ?? "save");
  const rawKey =
    intent === "clear" ? "" : String(formData.get("gemini_api_key") ?? "").trim();

  if (intent === "save" && rawKey.length < 10) {
    return {
      error:
        "API Key không hợp lệ (quá ngắn). Vui lòng dán chính xác Gemini API Key từ Google AI Studio.",
    };
  }

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_save_center_gemini_key", {
    p_engine_secret: engineSecret,
    p_api_key: rawKey,
  });

  if (error) {
    return { error: `Không thể lưu API Key trung tâm: ${error.message}` };
  }

  const parsed = (data ?? {}) as { has_key?: boolean; masked_key?: string };

  revalidatePath("/admin");
  revalidatePath("/teacher/questions/ai");
  revalidatePath("/teacher/settings");

  if (intent === "clear") {
    return {
      success: "Đã xóa Gemini API Key chung của trung tâm.",
      hasKey: false,
      maskedKey: "",
    };
  }

  return {
    success:
      "Đã lưu Gemini API Key chung cho toàn trung tâm! Tất cả Giáo viên có thể sử dụng AI Sinh đề, Chấm bài và Phân tích ngay mà không cần tự cấu hình.",
    hasKey: Boolean(parsed.has_key),
    maskedKey: parsed.masked_key ?? "",
  };
}

export async function adminTestCenterGeminiKeyAction(
  candidateKey?: string
): Promise<{ ok: boolean; message: string }> {
  const admin = await requireRole("admin");
  const activeKey = await resolveGeminiApiKeyForTeacher(
    admin.id,
    candidateKey?.trim() || undefined
  );

  if (!activeKey) {
    return {
      ok: false,
      message:
        "Chưa có Gemini API Key nào được cấu hình. Hãy dán API Key và thử lại.",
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
    thinkingLevel: "minimal",
    timeoutMs: 15000,
    maxRetries: 0,
  });

  if (res.data?.ok) {
    return {
      ok: true,
      message: `Kết nối Gemini AI thành công! Độ trễ phản hồi: ${res.latencyMs}ms. Toàn bộ giáo viên trung tâm đã sẵn sàng dùng AI.`,
    };
  }

  return {
    ok: false,
    message: `Kết nối Gemini thất bại: ${res.error || "API Key không hợp lệ hoặc hết hạn mức."}`,
  };
}

export type AdminStudentActionState = {
  error?: string;
  provisioned?: {
    fullName: string;
    email: string;
    password: string;
    className: string;
  };
};

export async function adminProvisionStudentAction(
  _prevState: AdminStudentActionState,
  formData: FormData
): Promise<AdminStudentActionState> {
  await requireRole("admin");

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "").trim();
  const classId = String(formData.get("class_id") ?? "").trim();
  const className = String(formData.get("class_name") ?? "").trim();

  if (!fullName || fullName.length < 2) {
    return { error: "Vui lòng nhập họ và tên Học sinh (tối thiểu 2 ký tự)." };
  }
  if (!email || !email.includes("@")) {
    return { error: "Email Học sinh không hợp lệ." };
  }
  if (password.length < 6) {
    return { error: "Mật khẩu khởi tạo phải có ít nhất 6 ký tự." };
  }

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_provision_student", {
    p_engine_secret: engineSecret,
    p_full_name: fullName,
    p_email: email,
    p_password: password,
    p_class_id: classId || null,
  });

  if (error) {
    return { error: error.message || "Không thể cấp tài khoản Học sinh." };
  }

  revalidatePath("/admin");
  revalidatePath("/teacher");
  revalidatePath("/teacher/students");

  return {
    provisioned: {
      fullName,
      email,
      password,
      className: className || "Chưa gán lớp",
    },
  };
}

export async function adminResetStudentPasswordAction(
  studentId: string,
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
  const { error } = await supabase.rpc("admin_reset_student_password", {
    p_engine_secret: engineSecret,
    p_student_id: studentId,
    p_new_password: cleanPwd,
  });

  if (error) {
    return { error: error.message || "Không thể đặt lại mật khẩu Học sinh." };
  }

  return {};
}

export async function adminDeleteStudentAccountAction(
  studentId: string
): Promise<{ error?: string }> {
  await requireRole("admin");

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();
  const { error: disableErr } = await supabase.rpc("admin_disable_student_account", {
    p_engine_secret: engineSecret,
    p_student_id: studentId,
  });

  if (disableErr) {
    return { error: disableErr.message || "Không thể vô hiệu hóa tài khoản Học sinh." };
  }

  const { error: cmErr } = await supabase
    .from("class_members")
    .delete()
    .eq("student_id", studentId);
  if (cmErr) {
    return { error: cmErr.message || "Không thể xóa Học sinh khỏi các lớp học." };
  }

  const { error: tmsErr } = await supabase
    .from("teacher_managed_students")
    .delete()
    .eq("student_id", studentId);
  if (tmsErr) {
    return { error: tmsErr.message || "Không thể xóa liên kết quản lý Học sinh." };
  }

  const { error: tuiErr } = await supabase
    .from("student_tuition_records")
    .delete()
    .eq("student_id", studentId);
  if (tuiErr) {
    return { error: tuiErr.message || "Không thể xóa bản ghi học phí của Học sinh." };
  }

  revalidatePath("/admin");
  revalidatePath("/teacher");
  revalidatePath("/teacher/students");
  revalidatePath("/teacher/analytics");

  return {};
}

"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ProvisionStudentState = {
  error?: string;
  provisioned?: {
    fullName: string;
    email: string;
    password: string;
    classCode: string;
    className: string;
    enrolled: boolean;
    alreadyExisted?: boolean;
    note?: string;
  };
};

export async function provisionStudentAccountAction(
  _prevState: ProvisionStudentState,
  formData: FormData
): Promise<ProvisionStudentState> {
  const teacher = await requireRole("teacher");

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "").trim();
  const rawClassId = String(formData.get("class_id") ?? "").trim();
  const parentPhone = String(formData.get("parent_phone") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const autoEnroll = formData.get("auto_enroll") === "on";

  if (!fullName || fullName.length < 2) {
    return { error: "Vui lòng nhập họ và tên học sinh (tối thiểu 2 ký tự)." };
  }
  if (!email || !email.includes("@")) {
    return { error: "Vui lòng nhập địa chỉ email hợp lệ cho học sinh." };
  }
  if (password.length < 6) {
    return { error: "Mật khẩu khởi tạo phải có ít nhất 6 ký tự." };
  }

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return {
      error:
        "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ. Vui lòng kiểm tra file .env.local.",
    };
  }

  const supabase = await createClient();
  let cls: { id: string; name: string; class_code: string } | null = null;

  if (rawClassId) {
    const { data } = await supabase
      .from("classes")
      .select("id, name, class_code")
      .eq("id", rawClassId)
      .eq("teacher_id", teacher.id)
      .maybeSingle();

    if (!data) {
      return { error: "Bạn không có quyền thao tác trên lớp học này." };
    }
    cls = data;
  }

  const { data: rpcResult, error: rpcErr } = await supabase.rpc(
    "teacher_provision_student",
    {
      p_engine_secret: engineSecret,
      p_class_id: cls ? cls.id : null,
      p_full_name: fullName,
      p_email: email,
      p_password: password,
      p_auto_enroll: Boolean(cls && autoEnroll),
    }
  );

  if (rpcErr) {
    return { error: rpcErr.message || "Không thể cấp tài khoản học sinh." };
  }

  const parsed = (rpcResult ?? {}) as {
    student_id?: string;
    already_existed?: boolean;
    enrolled?: boolean;
  };

  if (parsed.student_id && (parentPhone || note)) {
    await supabase
      .from("teacher_managed_students")
      .upsert(
        {
          teacher_id: teacher.id,
          student_id: parsed.student_id,
          parent_phone: parentPhone,
          note,
        },
        { onConflict: "teacher_id,student_id" }
      );
  }

  const alreadyExisted = Boolean(parsed.already_existed);
  const enrolled = Boolean(parsed.enrolled);

  revalidatePath("/teacher");
  revalidatePath("/teacher/students");
  revalidatePath("/teacher/analytics");
  if (cls) {
    revalidatePath(`/teacher/classes/${cls.id}`);
  }

  return {
    provisioned: {
      fullName,
      email,
      password: alreadyExisted
        ? "(Giữ nguyên mật khẩu cũ của học sinh)"
        : password,
      classCode: cls?.class_code ?? "",
      className: cls?.name ?? "Chưa xếp lớp",
      enrolled,
      alreadyExisted,
      note: alreadyExisted
        ? enrolled && cls
          ? `Email "${email}" đã có tài khoản trước đó — hệ thống đã tự động xếp học sinh này vào lớp ${cls.name} (giữ nguyên mật khẩu cũ).`
          : `Email "${email}" đã có tài khoản trước đó — đã thêm vào danh sách quản lý của bạn.`
        : undefined,
    },
  };
}

export async function resetStudentPasswordAction(
  studentId: string,
  newPassword: string
): Promise<{ error?: string }> {
  await requireRole("teacher");
  const cleanPwd = newPassword.trim();
  if (cleanPwd.length < 6) {
    return { error: "Mật khẩu mới phải có ít nhất 6 ký tự." };
  }

  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("teacher_reset_student_password", {
    p_engine_secret: engineSecret,
    p_student_id: studentId,
    p_new_password: cleanPwd,
  });

  if (error) {
    return { error: error.message || "Không thể đặt lại mật khẩu học sinh." };
  }

  return {};
}

export async function updateStudentContactAction(
  studentId: string,
  parentPhone: string,
  note: string
): Promise<{ error?: string }> {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const { error } = await supabase.from("teacher_managed_students").upsert(
    {
      teacher_id: teacher.id,
      student_id: studentId,
      parent_phone: parentPhone.trim(),
      note: note.trim(),
    },
    { onConflict: "teacher_id,student_id" }
  );

  if (error) {
    return { error: `Không thể lưu thông tin liên hệ: ${error.message}` };
  }

  revalidatePath("/teacher/students");
  return {};
}

export async function createTuitionRecordAction(params: {
  studentId: string;
  classId: string | null;
  billingPeriod: string;
  amountDue: number;
  amountPaid: number;
  dueDate: string | null;
  note: string;
}): Promise<{ error?: string }> {
  const teacher = await requireRole("teacher");
  const period = params.billingPeriod.trim();
  const due = Math.max(0, Math.round(Number(params.amountDue) || 0));
  const paid = Math.max(0, Math.round(Number(params.amountPaid) || 0));

  if (!period) {
    return { error: "Vui lòng nhập kỳ thu học phí (VD: Tháng 12/2026)." };
  }
  if (due <= 0) {
    return { error: "Số tiền học phí phải lớn hơn 0." };
  }

  const status: "unpaid" | "partial" | "paid" =
    paid >= due ? "paid" : paid > 0 ? "partial" : "unpaid";

  const supabase = await createClient();
  const { error } = await supabase.from("student_tuition_records").insert({
    teacher_id: teacher.id,
    student_id: params.studentId,
    class_id: params.classId || null,
    billing_period: period,
    amount_due: due,
    amount_paid: Math.min(paid, due),
    status,
    due_date: params.dueDate || null,
    paid_at: status === "paid" ? new Date().toISOString() : null,
    note: params.note.trim(),
  });

  if (error) {
    return { error: `Không thể tạo phiếu thu học phí: ${error.message}` };
  }

  revalidatePath("/teacher/students");
  return {};
}

export async function createClassTuitionBatchAction(params: {
  classId: string;
  billingPeriod: string;
  amountDue: number;
  dueDate: string | null;
  note: string;
}): Promise<{ error?: string; createdCount?: number }> {
  const teacher = await requireRole("teacher");
  const period = params.billingPeriod.trim();
  const due = Math.max(0, Math.round(Number(params.amountDue) || 0));

  if (!params.classId) {
    return { error: "Vui lòng chọn lớp học." };
  }
  if (!period) {
    return { error: "Vui lòng nhập kỳ thu học phí (VD: Tháng 12/2026)." };
  }
  if (due <= 0) {
    return { error: "Mức học phí phải lớn hơn 0." };
  }

  const supabase = await createClient();
  const { data: members } = await supabase
    .from("class_members")
    .select("student_id")
    .eq("class_id", params.classId)
    .eq("status", "approved");

  const studentIds = (members ?? []).map((m) => m.student_id);
  if (studentIds.length === 0) {
    return { error: "Lớp học này hiện chưa có học sinh chính thức nào." };
  }

  const rows = studentIds.map((studentId) => ({
    teacher_id: teacher.id,
    student_id: studentId,
    class_id: params.classId,
    billing_period: period,
    amount_due: due,
    amount_paid: 0,
    status: "unpaid" as const,
    due_date: params.dueDate || null,
    paid_at: null,
    note: params.note.trim(),
  }));

  const { error } = await supabase.from("student_tuition_records").insert(rows);
  if (error) {
    return { error: `Không thể tạo học phí hàng loạt: ${error.message}` };
  }

  revalidatePath("/teacher/students");
  return { createdCount: rows.length };
}

export async function updateTuitionPaymentAction(
  recordId: string,
  amountPaid: number,
  amountDue: number
): Promise<{ error?: string }> {
  const teacher = await requireRole("teacher");
  const due = Math.max(0, Math.round(Number(amountDue) || 0));
  const paid = Math.max(0, Math.round(Number(amountPaid) || 0));

  const status: "unpaid" | "partial" | "paid" =
    paid >= due && due > 0 ? "paid" : paid > 0 ? "partial" : "unpaid";

  const supabase = await createClient();
  const { error } = await supabase
    .from("student_tuition_records")
    .update({
      amount_paid: paid,
      status,
      paid_at: status === "paid" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", recordId)
    .eq("teacher_id", teacher.id);

  if (error) {
    return { error: `Không thể cập nhật học phí: ${error.message}` };
  }

  revalidatePath("/teacher/students");
  return {};
}

export async function deleteTuitionRecordAction(
  recordId: string
): Promise<{ error?: string }> {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const { error } = await supabase
    .from("student_tuition_records")
    .delete()
    .eq("id", recordId)
    .eq("teacher_id", teacher.id);

  if (error) {
    return { error: `Không thể xóa phiếu thu: ${error.message}` };
  }

  revalidatePath("/teacher/students");
  return {};
}

export async function deleteStudentAccountAction(
  studentId: string
): Promise<{ error?: string }> {
  const teacher = await requireRole("teacher");
  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";
  if (!engineSecret) {
    return { error: "Thiếu biến môi trường GRADING_ENGINE_SECRET trên máy chủ." };
  }

  const supabase = await createClient();

  // 1. Permanently lock login & free email address via secure RPC
  const { error: disableErr } = await supabase.rpc(
    "teacher_disable_student_account",
    {
      p_engine_secret: engineSecret,
      p_student_id: studentId,
    }
  );

  if (disableErr) {
    return {
      error: disableErr.message || "Không thể xóa tài khoản học sinh này.",
    };
  }

  // 2. Remove student from all classes owned by this teacher, managed registry, and tuition ledger
  const { data: teacherClasses } = await supabase
    .from("classes")
    .select("id")
    .eq("teacher_id", teacher.id);

  const teacherClassIds = (teacherClasses ?? []).map((c) => c.id);

  await Promise.all([
    teacherClassIds.length > 0
      ? supabase
          .from("class_members")
          .delete()
          .eq("student_id", studentId)
          .in("class_id", teacherClassIds)
      : Promise.resolve(),
    supabase
      .from("teacher_managed_students")
      .delete()
      .eq("teacher_id", teacher.id)
      .eq("student_id", studentId),
    supabase
      .from("student_tuition_records")
      .delete()
      .eq("teacher_id", teacher.id)
      .eq("student_id", studentId),
  ]);

  revalidatePath("/teacher");
  revalidatePath("/teacher/students");
  revalidatePath("/teacher/analytics");
  for (const cid of teacherClassIds) {
    revalidatePath(`/teacher/classes/${cid}`);
  }

  return {};
}

"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import type { ClassMaterialType } from "@/types/database.types";

export type ClassroomActionState = {
  error?: string;
  success?: string;
  createdClass?: {
    id: string;
    name: string;
    class_code: string;
  };
};

function generateClassCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function createClassAction(
  _prevState: ClassroomActionState,
  formData: FormData
): Promise<ClassroomActionState> {
  const teacher = await requireRole("teacher");

  const name = String(formData.get("name") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const gradeLevel = String(formData.get("grade_level") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!name || !subject || !gradeLevel) {
    return { error: "Vui lòng nhập đầy đủ Tên lớp, Môn học và Khối lớp." };
  }

  const supabase = await createClient();
  let classCode = generateClassCode();

  // Retry once if random 6-char code collides
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase
      .from("classes")
      .insert({
        name,
        subject,
        grade_level: gradeLevel,
        description,
        class_code: classCode,
        teacher_id: teacher.id,
      })
      .select("id, name, class_code")
      .single();

    if (!error && data) {
      revalidatePath("/teacher");
      return {
        success: `Đã tạo lớp "${data.name}" thành công! Mã lớp: ${data.class_code}`,
        createdClass: data,
      };
    }

    if (error?.code === "23505") {
      classCode = generateClassCode();
      continue;
    }

    return { error: `Không thể tạo lớp học: ${error?.message ?? "Lỗi không xác định"}` };
  }

  return { error: "Không thể sinh mã lớp duy nhất, vui lòng thử lại." };
}

export async function approveMemberAction(
  memberId: string,
  classId?: string
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  await supabase
    .from("class_members")
    .update({ status: "approved" })
    .eq("id", memberId);

  revalidatePath("/teacher");
  if (classId) {
    revalidatePath(`/teacher/classes/${classId}`);
  }
}

export async function approveAllPendingMembersAction(
  classId: string
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  await supabase
    .from("class_members")
    .update({ status: "approved" })
    .eq("class_id", classId)
    .eq("status", "pending");

  revalidatePath("/teacher");
  revalidatePath(`/teacher/classes/${classId}`);
}

export async function removeMemberAction(
  memberId: string,
  classId?: string
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  await supabase.from("class_members").delete().eq("id", memberId);

  revalidatePath("/teacher");
  revalidatePath("/teacher/analytics");
  if (classId) {
    revalidatePath(`/teacher/classes/${classId}`);
  }
}

export async function removeStudentFromClassAction(
  memberId: string,
  classId?: string
): Promise<{ error?: string }> {
  await requireRole("teacher");
  const supabase = await createClient();

  const { error } = await supabase
    .from("class_members")
    .delete()
    .eq("id", memberId);

  if (error) {
    return { error: `Không thể xóa học sinh khỏi lớp: ${error.message}` };
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/analytics");
  if (classId) {
    revalidatePath(`/teacher/classes/${classId}`);
  }
  return {};
}

export async function deleteClassAction(
  classId: string
): Promise<{ error?: string }> {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const { error } = await supabase
    .from("classes")
    .delete()
    .eq("id", classId)
    .eq("teacher_id", teacher.id);

  if (error) {
    return { error: `Không thể xóa lớp học: ${error.message}` };
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/assignments");
  revalidatePath("/teacher/analytics");
  revalidatePath("/student");

  return {};
}

export async function joinClassByCodeAction(
  _prevState: ClassroomActionState,
  formData: FormData
): Promise<ClassroomActionState> {
  await requireRole("student");
  const rawInput = String(formData.get("class_code") ?? "").trim();

  // Extract class_code even if user pasted a full invite URL
  let classCode = rawInput.toUpperCase();
  try {
    if (rawInput.startsWith("http://") || rawInput.startsWith("https://")) {
      const parsed = new URL(rawInput);
      const fromQuery =
        parsed.searchParams.get("join") ?? parsed.searchParams.get("code");
      if (fromQuery) {
        classCode = fromQuery.trim().toUpperCase();
      }
    }
  } catch {
    // Not a URL; treat as raw class code
  }

  if (!classCode || classCode.length < 4) {
    return { error: "Vui lòng nhập hoặc quét mã lớp học hợp lệ." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_class_by_code", {
    p_class_code: classCode,
  });

  if (error) {
    return { error: error.message };
  }

  const result = data as {
    already_joined?: boolean;
    status?: string;
    class_name?: string;
  } | null;

  revalidatePath("/student");

  if (result?.already_joined) {
    return {
      success:
        result.status === "approved"
          ? `Bạn đã là thành viên chính thức của lớp "${result.class_name}".`
          : `Yêu cầu tham gia lớp "${result.class_name}" đang chờ Giáo viên duyệt.`,
    };
  }

  return {
    success: `Đã gửi yêu cầu tham gia lớp "${result?.class_name ?? classCode}". Vui lòng chờ Giáo viên phê duyệt!`,
  };
}

export async function createMaterialLinkAction(
  _prevState: ClassroomActionState,
  formData: FormData
): Promise<ClassroomActionState> {
  const teacher = await requireRole("teacher");

  const classId = String(formData.get("class_id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const fileUrl = String(formData.get("file_url") ?? "").trim();
  const rawType = String(formData.get("material_type") ?? "link").trim();

  const materialType: ClassMaterialType =
    rawType === "document" ||
    rawType === "video" ||
    rawType === "recording" ||
    rawType === "link"
      ? rawType
      : "link";

  if (!classId || !title || !fileUrl) {
    return { error: "Vui lòng nhập tiêu đề và đường dẫn tài liệu / video." };
  }

  if (!fileUrl.startsWith("http://") && !fileUrl.startsWith("https://")) {
    return { error: "Đường dẫn phải bắt đầu bằng http:// hoặc https://." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("class_materials").insert({
    class_id: classId,
    uploaded_by: teacher.id,
    title,
    description,
    material_type: materialType,
    file_url: fileUrl,
  });

  if (error) {
    return { error: `Không thể lưu tài liệu: ${error.message}` };
  }

  revalidatePath(`/teacher/classes/${classId}`);
  revalidatePath(`/student/classes/${classId}`);
  return { success: `Đã đăng "${title}" vào kho tài liệu lớp!` };
}

export async function registerUploadedMaterialAction(input: {
  classId: string;
  title: string;
  description?: string;
  materialType: ClassMaterialType;
  storagePath: string;
  fileName: string;
  fileSize: number;
}): Promise<{ error?: string; success?: string }> {
  const teacher = await requireRole("teacher");
  const title = input.title.trim();

  if (!input.classId || !title || !input.storagePath) {
    return { error: "Thiếu thông tin tệp tài liệu tải lên." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("class_materials").insert({
    class_id: input.classId,
    uploaded_by: teacher.id,
    title,
    description: (input.description ?? "").trim(),
    material_type: input.materialType,
    file_url: "",
    storage_path: input.storagePath,
    file_name: input.fileName,
    file_size: input.fileSize,
  });

  if (error) {
    return { error: `Không thể ghi nhận tài liệu: ${error.message}` };
  }

  revalidatePath(`/teacher/classes/${input.classId}`);
  revalidatePath(`/student/classes/${input.classId}`);
  return { success: `Đã lưu "${title}" vào kho tài liệu của lớp!` };
}

export async function deleteMaterialAction(
  materialId: string,
  classId: string,
  storagePath?: string | null
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  if (storagePath) {
    await supabase.storage.from("class-materials").remove([storagePath]);
  }

  await supabase.from("class_materials").delete().eq("id", materialId);

  revalidatePath(`/teacher/classes/${classId}`);
  revalidatePath(`/student/classes/${classId}`);
}

export async function setClassLiveStatusAction(
  classId: string,
  isLive: boolean
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  await supabase
    .from("classes")
    .update({ is_live: isLive })
    .eq("id", classId);

  // Automatically delete all shared board images (Storage + DB) when ending the live class
  if (!isLive) {
    const { data: sharedWorks } = await supabase
      .from("classroom_shared_works")
      .select("id, storage_path")
      .eq("class_id", classId);

    const paths = (sharedWorks ?? [])
      .map((w) => w.storage_path)
      .filter((p): p is string => Boolean(p));

    if (paths.length > 0) {
      await supabase.storage.from("classroom-shares").remove(paths);
    }

    await supabase
      .from("classroom_shared_works")
      .delete()
      .eq("class_id", classId);
  }

  revalidatePath("/teacher");
  revalidatePath(`/teacher/classes/${classId}`);
  revalidatePath(`/classroom/${classId}`);
  revalidatePath("/student");
  revalidatePath(`/student/classes/${classId}`);
}

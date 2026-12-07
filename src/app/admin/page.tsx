import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  AdminTeacherManager,
  type AdminClassItem,
  type AdminSummary,
  type AdminTeacherItem,
} from "@/components/admin/AdminTeacherManager";

export default async function AdminDashboardPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";

  let teachers: AdminTeacherItem[] = [];
  let classes: AdminClassItem[] = [];
  let summary: AdminSummary = {
    teacher_count: 0,
    student_count: 0,
    class_count: 0,
    assignment_count: 0,
  };

  if (engineSecret) {
    const { data } = await supabase.rpc("admin_get_center_overview", {
      p_engine_secret: engineSecret,
    });
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const obj = data as Record<string, unknown>;
      if (Array.isArray(obj.teachers)) {
        teachers = obj.teachers as AdminTeacherItem[];
      }
      if (Array.isArray(obj.classes)) {
        classes = obj.classes as AdminClassItem[];
      }
      if (obj.summary && typeof obj.summary === "object") {
        summary = obj.summary as AdminSummary;
      }
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-700 text-xs font-semibold">
          <ShieldCheck className="w-3.5 h-3.5" />
          Quản trị Trung tâm (Admin)
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
          Điều hành Trung tâm & Tài khoản Giáo viên
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Cấp mới, đặt lại mật khẩu hoặc xóa tài khoản Giáo viên trực tiếp trên
          web; theo dõi tổng quan lớp học và quy mô học viên toàn trung tâm.
        </p>
      </div>

      <AdminTeacherManager
        teachers={teachers}
        classes={classes}
        summary={summary}
      />
    </div>
  );
}

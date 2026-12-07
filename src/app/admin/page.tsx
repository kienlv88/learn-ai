import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  AdminTeacherManager,
  type AdminClassItem,
  type AdminStudentItem,
  type AdminSummary,
  type AdminTeacherItem,
} from "@/components/admin/AdminTeacherManager";

export default async function AdminDashboardPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const engineSecret = process.env.GRADING_ENGINE_SECRET?.trim() || "";

  let teachers: AdminTeacherItem[] = [];
  let students: AdminStudentItem[] = [];
  let classes: AdminClassItem[] = [];
  let summary: AdminSummary = {
    teacher_count: 0,
    student_count: 0,
    class_count: 0,
    assignment_count: 0,
  };

  let initialHasCenterKey = false;
  let initialMaskedCenterKey = "";

  if (engineSecret) {
    const [overviewRes, keyStatusRes] = await Promise.all([
      supabase.rpc("admin_get_center_overview", {
        p_engine_secret: engineSecret,
      }),
      supabase.rpc("admin_get_center_gemini_key_status", {
        p_engine_secret: engineSecret,
      }),
    ]);

    const data = overviewRes.data;
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const obj = data as Record<string, unknown>;
      if (Array.isArray(obj.teachers)) {
        teachers = obj.teachers as AdminTeacherItem[];
      }
      if (Array.isArray(obj.students)) {
        students = obj.students as AdminStudentItem[];
      }
      if (Array.isArray(obj.classes)) {
        classes = obj.classes as AdminClassItem[];
      }
      if (obj.summary && typeof obj.summary === "object") {
        summary = obj.summary as AdminSummary;
      }
    }

    const keyObj = (keyStatusRes.data ?? {}) as {
      has_key?: boolean;
      masked_key?: string;
    };
    initialHasCenterKey = Boolean(keyObj.has_key);
    initialMaskedCenterKey = keyObj.masked_key ?? "";
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-700 text-xs font-semibold">
          <ShieldCheck className="w-3.5 h-3.5" />
          Quản trị Trung tâm (Admin)
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
          Điều hành Trung tâm & Quản lý Tài khoản
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Cấp mới, đặt lại mật khẩu hoặc xóa tài khoản Giáo viên và Học sinh,
          cùng cấu hình Gemini API Key dùng chung cho toàn trung tâm.
        </p>
      </div>

      <AdminTeacherManager
        teachers={teachers}
        students={students}
        classes={classes}
        summary={summary}
        initialHasCenterKey={initialHasCenterKey}
        initialMaskedCenterKey={initialMaskedCenterKey}
        hasServerEnvKey={Boolean(process.env.GEMINI_API_KEY)}
      />
    </div>
  );
}

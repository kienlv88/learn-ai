import { Settings } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
import { TeacherSettingsForm } from "@/components/teacher/TeacherSettingsForm";

export default async function TeacherSettingsPage() {
  const teacher = await requireRole("teacher");
  const activeKey = await resolveGeminiApiKeyForTeacher(teacher.id);

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
          <Settings className="w-3.5 h-3.5" />
          Cấu hình tài khoản Giáo viên
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
          Cài đặt Giáo viên
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Chỉnh sửa tên hiển thị Giáo viên và thay đổi mật khẩu tài khoản của
          bạn. (Hệ thống AI được Quản trị viên trung tâm cấu hình dùng chung.)
        </p>
      </div>

      <TeacherSettingsForm
        initialFullName={teacher.full_name}
        email={teacher.email}
        centerAiReady={Boolean(activeKey)}
      />
    </div>
  );
}

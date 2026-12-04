import { Settings } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TeacherSettingsForm } from "@/components/teacher/TeacherSettingsForm";

export default async function TeacherSettingsPage() {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const { data: statusRaw } = await supabase.rpc(
    "get_teacher_gemini_key_status"
  );
  const statusObj = (statusRaw ?? {}) as {
    has_key?: boolean;
    masked_key?: string;
  };

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
          <Settings className="w-3.5 h-3.5" />
          Cấu hình tài khoản & AI
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
          Cài đặt Giáo viên
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Tự chỉnh sửa tên hiển thị Giáo viên, thiết lập Gemini API Key riêng
          cho các tính năng AI và thay đổi mật khẩu tài khoản an toàn.
        </p>
      </div>

      <TeacherSettingsForm
        initialFullName={teacher.full_name}
        email={teacher.email}
        initialHasKey={Boolean(statusObj.has_key)}
        initialMaskedKey={statusObj.masked_key ?? ""}
        hasServerEnvKey={Boolean(process.env.GEMINI_API_KEY)}
      />
    </div>
  );
}

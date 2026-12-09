import { Presentation } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
import { AiSlidesStudio } from "@/components/teacher/AiSlidesStudio";

export default async function TeacherAiSlidesPage() {
  const teacher = await requireRole("teacher");
  const activeKey = await resolveGeminiApiKeyForTeacher(teacher.id);

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold">
          <Presentation className="w-3.5 h-3.5" />
          Trợ lý AI Giảng dạy
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
          AI Tạo Bài Giảng PowerPoint (.pptx)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Tự động soạn nội dung giáo án chuẩn sư phạm, xem trước trình chiếu và
          tải về file PowerPoint chỉnh sửa ngay.
        </p>
      </div>

      <AiSlidesStudio
        centerAiReady={Boolean(activeKey)}
        teacherName={teacher.full_name}
      />
    </div>
  );
}

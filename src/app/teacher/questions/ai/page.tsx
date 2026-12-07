import Link from "next/link";
import { Database } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
import { AiQuestionStudio } from "@/components/exams/AiQuestionStudio";

export default async function TeacherAiQuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string; subject?: string; grade?: string }>;
}) {
  const teacher = await requireRole("teacher");
  const params = await searchParams;
  const supabase = await createClient();

  const [{ data: classes }, activeKey] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name, subject, grade_level, class_code")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false }),
    resolveGeminiApiKeyForTeacher(teacher.id),
  ]);

  const hasServerGeminiKey = Boolean(activeKey);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Module AI Tạo đề kiểm tra
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Nhập chủ đề hoặc tải tài liệu bài giảng để AI biên soạn câu hỏi chuẩn
            JSON, cho phép rà soát & chỉnh sửa trước khi lưu.
          </p>
        </div>

        <Link
          href="/teacher/question-bank"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold self-start transition"
        >
          <Database className="w-4 h-4 text-indigo-600" />
          Mở Thư viện câu hỏi
        </Link>
      </div>

      <AiQuestionStudio
        classes={classes ?? []}
        hasServerGeminiKey={hasServerGeminiKey}
        defaultTopic={params.topic || undefined}
        defaultSubject={params.subject || undefined}
        defaultGradeLevel={params.grade || undefined}
      />
    </div>
  );
}

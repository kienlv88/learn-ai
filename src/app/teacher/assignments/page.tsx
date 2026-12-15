import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Database,
  EyeOff,
  Printer,
  Send,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseAssignmentQuestions } from "@/lib/questions";
import {
  deleteAssignmentAction,
  toggleAssignmentStatusAction,
} from "@/app/actions/exams";

export default async function TeacherAssignmentsPage() {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const { data: classes } = await supabase
    .from("classes")
    .select("id, name, subject, grade_level, class_code")
    .eq("teacher_id", teacher.id)
    .order("created_at", { ascending: false });

  const classList = classes ?? [];
  const classIds = classList.map((c) => c.id);
  const classMap = new Map(classList.map((c) => [c.id, c]));

  const assignmentsRes =
    classIds.length > 0
      ? await supabase
          .from("assignments")
          .select("*")
          .in("class_id", classIds)
          .order("created_at", { ascending: false })
      : { data: [] };

  const assignments = assignmentsRes.data ?? [];
  const assignmentIds = assignments.map((a) => a.id);

  const submissionsRes =
    assignmentIds.length > 0
      ? await supabase
          .from("submissions")
          .select("id, assignment_id")
          .in("assignment_id", assignmentIds)
      : { data: [] };

  const submissions = submissionsRes.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Quản lý Bài tập & Đề kiểm tra ({assignments.length})
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi trạng thái xuất bản, thời gian làm bài, hạn nộp và số lượng
            bài nộp của từng lớp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/teacher/question-bank"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition"
          >
            <Database className="w-4 h-4 text-indigo-600" />
            Giao đề từ Thư viện
          </Link>

          <Link
            href="/teacher/questions/ai"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
          >
            <Sparkles className="w-4 h-4" />
            Tạo đề mới bằng AI
          </Link>
        </div>
      </div>

      {assignments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <ClipboardList className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="font-semibold text-slate-700">
            Chưa có bài tập nào được tạo
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Bạn có thể tạo đề nhanh bằng Gemini AI hoặc tích chọn các câu hỏi có
            sẵn trong Thư viện câu hỏi để xuất bản bài tập cho lớp.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {assignments.map((item) => {
            const cls = classMap.get(item.class_id);
            const qList = parseAssignmentQuestions(item.questions_json);
            const subCount = submissions.filter(
              (s) => s.assignment_id === item.id
            ).length;
            const isPublished = item.status === "published";

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {isPublished ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã xuất bản
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                        <EyeOff className="w-3.5 h-3.5" />
                        Bản nháp
                      </span>
                    )}

                    {cls ? (
                      <Link
                        href={`/teacher/classes/${cls.id}`}
                        className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                      >
                        {cls.name} ({cls.class_code})
                      </Link>
                    ) : null}

                    <span className="text-xs font-semibold text-slate-500">
                      {qList.length} câu • {item.total_points} điểm
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-slate-900">
                    {item.title}
                  </h2>

                  {item.description ? (
                    <p className="text-xs text-slate-600">{item.description}</p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" />
                      Thời gian:{" "}
                      <strong className="text-slate-700">
                        {item.time_limit_minutes
                          ? `${item.time_limit_minutes} phút`
                          : "Không giới hạn"}
                      </strong>
                    </span>

                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
                      Hạn nộp:{" "}
                      <strong className="text-slate-700">
                        {item.due_date
                          ? new Date(item.due_date).toLocaleString("vi-VN")
                          : "Không giới hạn"}
                      </strong>
                    </span>

                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-emerald-600" />
                      Đã nộp:{" "}
                      <strong className="text-emerald-700">
                        {subCount} học sinh
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                  <Link
                    href={`/teacher/assignments/${item.id}/print`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"
                    title="Xem trước & In đề bài khổ A4"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    In đề
                  </Link>

                  <form
                    action={toggleAssignmentStatusAction.bind(
                      null,
                      item.id,
                      isPublished ? "draft" : "published"
                    )}
                  >
                    <button
                      type="submit"
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        isPublished
                          ? "border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      {isPublished ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          Ẩn về Nháp
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          Xuất bản ngay
                        </>
                      )}
                    </button>
                  </form>

                  <form action={deleteAssignmentAction.bind(null, item.id)}>
                    <button
                      type="submit"
                      title="Xóa bài tập"
                      className="p-2 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-600 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { generateAndSaveStudentAnalytics } from "@/lib/ai/analytics";
import { refreshStudentAnalyticsAction } from "@/app/actions/exams";
import {
  safeParseSubmissionFeedback,
  type TopicCompetencyItem,
  type WeakTopicInsight,
} from "@/types/grading.types";

function formatDuration(sec: number | null): string {
  if (!sec || sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m} phút ${s} giây` : `${s} giây`;
}

export default async function TeacherStudentDetailAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string; studentId: string }>;
}) {
  const teacher = await requireRole("teacher");
  const { id: classId, studentId } = await params;
  const supabase = await createClient();

  const [classRes, studentRes, membershipRes] = await Promise.all([
    supabase
      .from("classes")
      .select("*")
      .eq("id", classId)
      .eq("teacher_id", teacher.id)
      .maybeSingle(),
    supabase
      .from("users")
      .select("id, full_name, email")
      .eq("id", studentId)
      .maybeSingle(),
    supabase
      .from("class_members")
      .select("status, joined_at")
      .eq("class_id", classId)
      .eq("student_id", studentId)
      .maybeSingle(),
  ]);

  const cls = classRes.data;
  const student = studentRes.data;
  if (!cls || !student || !membershipRes.data) {
    notFound();
  }

  const assignmentsRes = await supabase
    .from("assignments")
    .select("*")
    .eq("class_id", cls.id)
    .eq("status", "published")
    .order("created_at", { ascending: true });

  const assignments = assignmentsRes.data ?? [];
  const assignmentIds = assignments.map((a) => a.id);
  const assignmentMap = new Map(assignments.map((a) => [a.id, a]));

  const [submissionsRes, existingAnalyticsRes] = await Promise.all([
    assignmentIds.length > 0
      ? supabase
          .from("submissions")
          .select("*")
          .eq("student_id", student.id)
          .in("assignment_id", assignmentIds)
          .order("submitted_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    supabase
      .from("student_analytics")
      .select("*")
      .eq("class_id", cls.id)
      .eq("student_id", student.id)
      .maybeSingle(),
  ]);

  const submissions = submissionsRes.data ?? [];

  // Auto-generate initial student_analytics if missing
  let weakTopics: WeakTopicInsight[] = [];
  let competencies: TopicCompetencyItem[] = [];
  let trendSummary = "";
  let updatedAtIso = existingAnalyticsRes.data?.updated_at ?? null;

  if (existingAnalyticsRes.data) {
    weakTopics = Array.isArray(existingAnalyticsRes.data.weak_topics_json)
      ? (existingAnalyticsRes.data
          .weak_topics_json as unknown as WeakTopicInsight[])
      : [];
    competencies = Array.isArray(existingAnalyticsRes.data.strengths_json)
      ? (existingAnalyticsRes.data
          .strengths_json as unknown as TopicCompetencyItem[])
      : [];
    trendSummary = existingAnalyticsRes.data.trend_summary;
  } else {
    const fresh = await generateAndSaveStudentAnalytics({
      studentId: student.id,
      classId: cls.id,
    });
    weakTopics = fresh.weakTopics;
    competencies = fresh.strengths;
    trendSummary = fresh.trendSummary;
    updatedAtIso = new Date().toISOString();
  }

  // Compute summary stats & score timeline
  const timeline = submissions.map((sub) => {
    const assign = assignmentMap.get(sub.assignment_id);
    const maxPts = Number(assign?.total_points) || 10;
    const score10 =
      sub.score !== null && maxPts > 0
        ? Number(((Number(sub.score) / maxPts) * 10).toFixed(2))
        : 0;
    return {
      submissionId: sub.id,
      title: assign?.title ?? "Bài kiểm tra",
      rawScore: sub.score ?? 0,
      maxPoints: maxPts,
      score10,
      durationSeconds: sub.duration_seconds,
      submittedAt: sub.submitted_at,
      feedback: safeParseSubmissionFeedback(sub.ai_feedback_json),
    };
  });

  const avgScore10 =
    timeline.length > 0
      ? Number(
          (
            timeline.reduce((s, t) => s + t.score10, 0) / timeline.length
          ).toFixed(2)
        )
      : null;

  const timedSubs = timeline.filter(
    (t) => t.durationSeconds !== null && t.durationSeconds > 0
  );
  const avgSpeedSec =
    timedSubs.length > 0
      ? Math.round(
          timedSubs.reduce((s, t) => s + (t.durationSeconds ?? 0), 0) /
            timedSubs.length
        )
      : null;

  const needsCriticalSupport =
    (avgScore10 !== null && avgScore10 < 5.0) ||
    weakTopics.some((w) => w.severity === "high");
  const needsWarningSupport =
    !needsCriticalSupport &&
    ((avgScore10 !== null && avgScore10 < 7.0) ||
      weakTopics.length >= 2 ||
      (assignments.length > 0 && submissions.length === 0));

  return (
    <div className="space-y-8 pb-16">
      {/* Navigation & Refresh Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href={`/teacher/analytics?classId=${cls.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại Bảng báo cáo lớp {cls.name}
        </Link>

        <form
          action={refreshStudentAnalyticsAction.bind(
            null,
            student.id,
            cls.id
          )}
        >
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới Phân tích AI
          </button>
        </form>
      </div>

      {/* Student Profile & Support Alert Header */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">
              {cls.name} ({cls.subject} • Khối {cls.grade_level})
            </span>

            {needsCriticalSupport ? (
              <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold">
                <ShieldAlert className="w-3.5 h-3.5" />
                Cảnh báo: Cần hỗ trợ phụ đạo sớm
              </span>
            ) : needsWarningSupport ? (
              <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                Cần lưu ý bồi dưỡng thêm
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Tiến độ học tập tốt
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Hồ sơ Năng lực: {student.full_name}
          </h1>
          <p className="text-xs text-slate-500">
            Email: {student.email}
            {updatedAtIso
              ? ` • Cập nhật phân tích AI lúc ${new Date(
                  updatedAtIso
                ).toLocaleString("vi-VN")}`
              : ""}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 text-center">
            <span className="text-[11px] font-semibold uppercase text-slate-500 block">
              Điểm TB
            </span>
            <span className="text-2xl font-extrabold text-indigo-600 mt-0.5 block">
              {avgScore10 !== null ? `${avgScore10}/10` : "—"}
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 text-center">
            <span className="text-[11px] font-semibold uppercase text-slate-500 block">
              Hoàn thành
            </span>
            <span className="text-2xl font-extrabold text-slate-900 mt-0.5 block">
              {submissions.length}/{assignments.length}
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 text-center">
            <span className="text-[11px] font-semibold uppercase text-slate-500 block">
              Tốc độ TB
            </span>
            <span className="text-sm font-bold text-slate-900 mt-2 block">
              {formatDuration(avgSpeedSec)}
            </span>
          </div>
        </div>
      </div>

      {/* AI Executive Summary */}
      <div className="bg-gradient-to-r from-indigo-600 to-violet-700 rounded-2xl p-6 text-white shadow-md space-y-2">
        <div className="flex items-center gap-2 text-indigo-100 text-xs font-bold uppercase tracking-wider">
          <Sparkles className="w-4 h-4" />
          <span>Nhận xét Tổng quan & Xu hướng Học tập từ AI</span>
        </div>
        <p className="text-sm sm:text-base leading-relaxed font-medium">
          {trendSummary}
        </p>
      </div>

      {/* Competency Chart + Score Trend Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Topic Competency Visual Chart */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600" />
              Biểu đồ Năng lực theo Chuyên đề
            </h2>
          </div>

          {competencies.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Chưa có dữ liệu bài nộp để vẽ biểu đồ năng lực theo chuyên đề.
            </p>
          ) : (
            <div className="space-y-4">
              {competencies.map((comp) => {
                const barColor =
                  comp.status === "strong"
                    ? "bg-emerald-500"
                    : comp.status === "average"
                      ? "bg-amber-500"
                      : "bg-rose-500";
                const pillStyle =
                  comp.status === "strong"
                    ? "bg-emerald-50 text-emerald-700"
                    : comp.status === "average"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-rose-50 text-rose-700";
                const statusLabel =
                  comp.status === "strong"
                    ? "Vững vàng"
                    : comp.status === "average"
                      ? "Đạt yêu cầu"
                      : "Còn yếu";

                return (
                  <div key={comp.topic} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-slate-900 truncate">
                          {comp.topic}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${pillStyle}`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <span className="font-extrabold text-slate-800 shrink-0">
                        {comp.accuracy_percent}% ({comp.earned_points}/
                        {comp.max_points}đ)
                      </span>
                    </div>

                    <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{
                          width: `${Math.max(4, comp.accuracy_percent)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Score Progression Chart */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
            Tiến trình Điểm số qua các lần kiểm tra
          </h2>

          {timeline.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Học sinh chưa có bài nộp nào trong lớp này.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="h-44 flex items-end gap-3 pt-6 px-2 border-b border-slate-200">
                {timeline.map((item, idx) => {
                  const pct = Math.max(8, Math.round(item.score10 * 10));
                  return (
                    <div
                      key={item.submissionId}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end min-w-0"
                    >
                      <span className="text-xs font-extrabold text-slate-800">
                        {item.score10}
                      </span>
                      <div
                        className={`w-full max-w-12 rounded-t-xl ${
                          item.score10 >= 8
                            ? "bg-emerald-500"
                            : item.score10 >= 5.5
                              ? "bg-indigo-500"
                              : "bg-rose-500"
                        }`}
                        style={{ height: `${pct}%` }}
                        title={`${item.title}: ${item.score10}/10`}
                      />
                      <span className="text-[10px] font-semibold text-slate-500 truncate w-full text-center">
                        Bài {idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                {timeline.map((item, idx) => (
                  <div
                    key={item.submissionId}
                    className="flex items-center justify-between text-xs text-slate-600"
                  >
                    <span className="truncate pr-2">
                      <strong>Bài {idx + 1}:</strong> {item.title}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-800">
                      {item.rawScore}/{item.maxPoints}đ •{" "}
                      {formatDuration(item.durationSeconds)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Knowledge Gaps & Personalized AI Practice Recommendations */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Target className="w-5 h-5 text-rose-600" />
              Danh sách Lỗ hổng Kiến thức & Đề xuất Ôn tập từ AI (
              {weakTopics.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              AI đối chiếu các câu làm sai/thiếu điểm để chỉ rõ lỗi thường gặp và
              đề xuất bài tập củng cố riêng cho {student.full_name}.
            </p>
          </div>
        </div>

        {weakTopics.length === 0 ? (
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-6 text-center space-y-1.5">
            <Award className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-emerald-950">
              {submissions.length > 0
                ? "Không phát hiện lỗ hổng kiến thức nghiêm trọng!"
                : "Chưa có dữ liệu câu làm sai"}
            </p>
            <p className="text-xs text-emerald-800">
              {submissions.length > 0
                ? "Học sinh đạt độ chính xác >= 80% trên tất cả các chuyên đề đã kiểm tra. Có thể giao thêm câu hỏi mức Vận dụng cao."
                : "Khi học sinh hoàn thành bài tập, các chuyên đề dưới 80% sẽ được AI phân tích chi tiết tại đây."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {weakTopics.map((wt) => {
              const sevBadge =
                wt.severity === "high"
                  ? {
                      label: "Ưu tiên bồi dưỡng cao",
                      cls: "bg-rose-100 text-rose-800 border-rose-200",
                    }
                  : wt.severity === "medium"
                    ? {
                        label: "Cần củng cố",
                        cls: "bg-amber-100 text-amber-800 border-amber-200",
                      }
                    : {
                        label: "Rà soát nhẹ",
                        cls: "bg-sky-100 text-sky-800 border-sky-200",
                      };

              return (
                <div
                  key={wt.topic}
                  className="rounded-2xl border border-slate-200 p-5 bg-slate-50/40 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${sevBadge.cls}`}
                      >
                        {sevBadge.label}
                      </span>
                      <span className="text-xs font-extrabold text-rose-600">
                        Độ vững: {wt.accuracy_percent}% (Sai/thiếu{" "}
                        {wt.wrong_or_partial_count}/{wt.total_questions} câu)
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900">
                      Chuyên đề: {wt.topic}
                    </h3>

                    <div className="rounded-xl bg-white border border-slate-200/80 p-3 text-xs space-y-1.5">
                      <p className="text-slate-700">
                        <strong className="text-rose-700">
                          Lỗi thường gặp:{" "}
                        </strong>
                        {wt.common_mistakes}
                      </p>
                      <p className="text-slate-700">
                        <strong className="text-indigo-700">
                          Đề xuất ôn tập từ AI:{" "}
                        </strong>
                        {wt.recommended_practice}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Link
                      href={`/teacher/questions/ai?topic=${encodeURIComponent(
                        wt.topic
                      )}&subject=${encodeURIComponent(
                        cls.subject
                      )}&grade=${encodeURIComponent(cls.grade_level)}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Tạo đề ôn tập chuyên đề này bằng AI
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Submission History Details */}
      {timeline.length > 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            Lịch sử bài nộp & Nhận xét AI từng lần kiểm tra ({timeline.length})
          </h2>

          <div className="space-y-3">
            {timeline.map((item) => (
              <div
                key={item.submissionId}
                className="rounded-xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <span>
                        Nộp lúc{" "}
                        {new Date(item.submittedAt).toLocaleString("vi-VN")}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDuration(item.durationSeconds)}
                      </span>
                    </p>
                  </div>

                  <span className="px-3 py-1 rounded-xl bg-slate-900 text-white text-xs font-extrabold">
                    {item.rawScore} / {item.maxPoints} điểm
                  </span>
                </div>

                {item.feedback?.overall_comment ? (
                  <p className="text-xs text-indigo-900 bg-indigo-50/70 border border-indigo-100 rounded-lg p-3">
                    <strong>AI đánh giá:</strong> {item.feedback.overall_comment}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

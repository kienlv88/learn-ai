import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { refreshClassAnalyticsAction } from "@/app/actions/exams";

export const maxDuration = 60;
import type { SupportAlertLevel, WeakTopicInsight } from "@/types/grading.types";

function formatDurationShort(sec: number | null): string {
  if (!sec || sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}p ${s}s` : `${s}s`;
}

export default async function TeacherAnalyticsDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  const teacher = await requireRole("teacher");
  const params = await searchParams;
  const supabase = await createClient();

  const { data: classesData } = await supabase
    .from("classes")
    .select("id, name, subject, grade_level, class_code")
    .eq("teacher_id", teacher.id)
    .order("created_at", { ascending: false });

  const classes = classesData ?? [];
  const activeClass =
    classes.find((c) => c.id === params.classId) ?? classes[0] ?? null;

  if (!activeClass) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
        <BarChart3 className="w-10 h-10 text-slate-400 mx-auto" />
        <p className="font-semibold text-slate-700">
          Chưa có lớp học nào để thống kê báo cáo
        </p>
        <Link
          href="/teacher"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
        >
          Tạo lớp học đầu tiên
        </Link>
      </div>
    );
  }

  const [membersRes, assignmentsRes, analyticsRes] = await Promise.all([
    supabase
      .from("class_members")
      .select("student_id, joined_at, users:student_id(id, full_name, email)")
      .eq("class_id", activeClass.id)
      .eq("status", "approved")
      .order("joined_at", { ascending: true }),
    supabase
      .from("assignments")
      .select("id, title, total_points, due_date")
      .eq("class_id", activeClass.id)
      .eq("status", "published"),
    supabase
      .from("student_analytics")
      .select("*")
      .eq("class_id", activeClass.id),
  ]);

  const approvedMembers = membersRes.data ?? [];
  const assignments = assignmentsRes.data ?? [];
  const assignmentIds = assignments.map((a) => a.id);
  const assignmentMap = new Map(assignments.map((a) => [a.id, a]));
  const analyticsMap = new Map(
    (analyticsRes.data ?? []).map((row) => [row.student_id, row])
  );

  const submissionsRes =
    assignmentIds.length > 0
      ? await supabase
          .from("submissions")
          .select(
            "id, assignment_id, student_id, score, duration_seconds, submitted_at"
          )
          .in("assignment_id", assignmentIds)
      : { data: [] };

  const submissions = submissionsRes.data ?? [];

  type StudentReportRow = {
    studentId: string;
    fullName: string;
    email: string;
    submittedCount: number;
    totalAssigned: number;
    completionPercent: number;
    avgScore10: number | null;
    avgDurationSec: number | null;
    weakTopics: WeakTopicInsight[];
    alertLevel: SupportAlertLevel;
    alertReason: string;
  };

  const studentRows: StudentReportRow[] = approvedMembers.map((m) => {
    const u = Array.isArray(m.users) ? m.users[0] : m.users;
    const studentSubs = submissions.filter((s) => s.student_id === m.student_id);
    const submittedCount = studentSubs.length;
    const totalAssigned = assignments.length;
    const completionPercent =
      totalAssigned > 0
        ? Math.round((submittedCount / totalAssigned) * 100)
        : 0;

    const normalizedScores = studentSubs
      .filter((s) => s.score !== null)
      .map((s) => {
        const assign = assignmentMap.get(s.assignment_id);
        const maxPts = Number(assign?.total_points) || 10;
        return maxPts > 0 ? (Number(s.score) / maxPts) * 10 : Number(s.score);
      });

    const avgScore10 =
      normalizedScores.length > 0
        ? Number(
            (
              normalizedScores.reduce((acc, v) => acc + v, 0) /
              normalizedScores.length
            ).toFixed(2)
          )
        : null;

    const timed = studentSubs.filter(
      (s) => s.duration_seconds !== null && s.duration_seconds > 0
    );
    const avgDurationSec =
      timed.length > 0
        ? Math.round(
            timed.reduce((acc, s) => acc + (s.duration_seconds ?? 0), 0) /
              timed.length
          )
        : null;

    const analyticsRow = analyticsMap.get(m.student_id);
    const rawWeak = Array.isArray(analyticsRow?.weak_topics_json)
      ? (analyticsRow.weak_topics_json as unknown as WeakTopicInsight[])
      : [];

    let alertLevel: SupportAlertLevel = "stable";
    let alertReason = "Phong độ ổn định";

    if (avgScore10 !== null && avgScore10 < 5.0) {
      alertLevel = "critical";
      alertReason = `Điểm TB thấp (${avgScore10}/10) — cần phụ đạo sớm`;
    } else if (rawWeak.some((w) => w.severity === "high")) {
      alertLevel = "critical";
      alertReason = `Hổng kiến thức chuyên đề ${
        rawWeak.find((w) => w.severity === "high")?.topic ?? ""
      }`;
    } else if (totalAssigned > 0 && submittedCount === 0) {
      alertLevel = "warning";
      alertReason = "Chưa nộp bài tập nào được giao";
    } else if (
      (avgScore10 !== null && avgScore10 < 7.0) ||
      rawWeak.length >= 2
    ) {
      alertLevel = "warning";
      alertReason =
        rawWeak.length > 0
          ? `Cần củng cố ${rawWeak.length} chuyên đề`
          : "Điểm TB mức trung bình";
    }

    return {
      studentId: m.student_id,
      fullName: u?.full_name ?? "Học sinh",
      email: u?.email ?? "",
      submittedCount,
      totalAssigned,
      completionPercent,
      avgScore10,
      avgDurationSec,
      weakTopics: rawWeak,
      alertLevel,
      alertReason,
    };
  });

  const scoredStudents = studentRows.filter((r) => r.avgScore10 !== null);
  const classAvgScore =
    scoredStudents.length > 0
      ? Number(
          (
            scoredStudents.reduce((s, r) => s + (r.avgScore10 ?? 0), 0) /
            scoredStudents.length
          ).toFixed(2)
        )
      : null;

  const avgCompletion =
    studentRows.length > 0
      ? Math.round(
          studentRows.reduce((s, r) => s + r.completionPercent, 0) /
            studentRows.length
        )
      : 0;

  const supportNeededStudents = studentRows.filter(
    (r) => r.alertLevel === "critical" || r.alertLevel === "warning"
  );

  return (
    <div className="space-y-8">
      {/* Header + Class Selector + AI Refresh */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
            <BarChart3 className="w-7 h-7 text-indigo-600 shrink-0" />
            <span>Báo cáo & AI Phân tích Học sinh</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Tổng hợp điểm số, tiến độ nộp bài, phát hiện lỗ hổng kiến thức và
            cảnh báo học sinh cần hỗ trợ thêm.
          </p>
        </div>

        <form action={refreshClassAnalyticsAction.bind(null, activeClass.id)}>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Làm mới Phân tích AI cả lớp
          </button>
        </form>
      </div>

      {/* Class Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {classes.map((c) => {
          const isCurrent = c.id === activeClass.id;
          return (
            <Link
              key={c.id}
              href={`/teacher/analytics?classId=${c.id}`}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                isCurrent
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {c.name} ({c.class_code})
            </Link>
          );
        })}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Sĩ số lớp
            </span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {studentRows.length}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {assignments.length} bài tập đã xuất bản
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tỷ lệ nộp bài
            </span>
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {avgCompletion}%
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${avgCompletion}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Điểm TB lớp (Thang 10)
            </span>
            <Award className="w-4 h-4 text-violet-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {classAvgScore !== null ? classAvgScore : "—"}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {submissions.length} lượt bài đã chấm AI
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Cần hỗ trợ thêm
            </span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-rose-600">
            {supportNeededStudents.length}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Học sinh có cảnh báo lỗ hổng / chậm tiến độ
          </p>
        </div>
      </div>

      {/* Early Warning Banner for Students Needing Extra Support */}
      {supportNeededStudents.length > 0 ? (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              Cảnh báo AI: {supportNeededStudents.length} học sinh cần Giáo viên
              quan tâm hỗ trợ thêm
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {supportNeededStudents.map((st) => (
              <div
                key={st.studentId}
                className="bg-white rounded-xl border border-amber-200/80 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-slate-900 truncate">
                    {st.fullName}
                  </p>
                  <p className="text-xs text-amber-800 mt-0.5">
                    {st.alertReason}
                  </p>
                </div>

                <Link
                  href={`/teacher/classes/${activeClass.id}/students/${st.studentId}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 transition"
                >
                  Xem phân tích
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Class Roster Grades & Submission Progress Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Bảng tổng hợp Điểm & Tiến độ nộp bài — {activeClass.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nhấn vào từng học sinh để xem biểu đồ năng lực chuyên đề và đề xuất
              ôn tập cá nhân hóa từ AI.
            </p>
          </div>
        </div>

        {studentRows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Lớp học hiện chưa có học sinh chính thức nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                  <th className="py-3.5 px-5">Học sinh</th>
                  <th className="py-3.5 px-4">Tiến độ nộp bài</th>
                  <th className="py-3.5 px-4">Điểm TB</th>
                  <th className="py-3.5 px-4">Tốc độ TB</th>
                  <th className="py-3.5 px-4">Chuyên đề còn yếu (AI)</th>
                  <th className="py-3.5 px-4">Trạng thái</th>
                  <th className="py-3.5 px-5 text-right">Báo cáo riêng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {studentRows.map((row) => (
                  <tr
                    key={row.studentId}
                    className="hover:bg-slate-50/70 transition"
                  >
                    <td className="py-4 px-5">
                      <p className="font-bold text-slate-900">{row.fullName}</p>
                      <p className="text-xs text-slate-500">{row.email}</p>
                    </td>

                    <td className="py-4 px-4 min-w-[140px]">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-700">
                          {row.submittedCount}/{row.totalAssigned} bài
                        </span>
                        <span className="text-slate-400">
                          {row.completionPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${row.completionPercent}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      {row.avgScore10 !== null ? (
                        <span
                          className={`font-extrabold text-base ${
                            row.avgScore10 >= 8
                              ? "text-emerald-600"
                              : row.avgScore10 >= 5.5
                                ? "text-indigo-600"
                                : "text-rose-600"
                          }`}
                        >
                          {row.avgScore10}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-4 px-4 text-xs text-slate-600 font-medium">
                      {formatDurationShort(row.avgDurationSec)}
                    </td>

                    <td className="py-4 px-4 max-w-xs">
                      {row.weakTopics.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.weakTopics.slice(0, 2).map((wt) => (
                            <span
                              key={wt.topic}
                              className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold"
                            >
                              {wt.topic} ({wt.accuracy_percent}%)
                            </span>
                          ))}
                          {row.weakTopics.length > 2 ? (
                            <span className="text-[11px] text-slate-400">
                              +{row.weakTopics.length - 2}
                            </span>
                          ) : null}
                        </div>
                      ) : row.submittedCount > 0 ? (
                        <span className="text-xs text-emerald-700 font-medium">
                          Nắm vững các chuyên đề
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Chưa có dữ liệu
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      {row.alertLevel === "critical" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold whitespace-nowrap">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>Cần hỗ trợ khẩn</span>
                        </span>
                      ) : row.alertLevel === "warning" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Cần lưu ý</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Ổn định</span>
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <Link
                        href={`/teacher/classes/${activeClass.id}/students/${row.studentId}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold whitespace-nowrap shrink-0 transition"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Chi tiết AI</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

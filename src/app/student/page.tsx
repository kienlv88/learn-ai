import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderOpen,
  GraduationCap,
  Play,
  ShieldAlert,
  Timer,
  TrendingUp,
  Video,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseAssignmentQuestions } from "@/lib/questions";
import { JoinClassForm } from "@/components/classroom/JoinClassForm";

export default async function StudentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string; join?: string }>;
}) {
  const student = await requireRole("student");
  const params = await searchParams;
  const supabase = await createClient();

  const [membershipsRes, submissionsRes, attemptsRes] = await Promise.all([
    supabase
      .from("class_members")
      .select(
        "id, status, joined_at, classes:class_id(id, name, subject, grade_level, description, class_code, is_live)"
      )
      .eq("student_id", student.id)
      .order("joined_at", { ascending: false }),
    supabase
      .from("submissions")
      .select("id, assignment_id, score, submitted_at")
      .eq("student_id", student.id),
    supabase
      .from("assignment_attempts")
      .select("assignment_id, started_at, submitted_at")
      .eq("student_id", student.id),
  ]);

  const memberships = membershipsRes.data ?? [];
  const submissions = submissionsRes.data ?? [];
  const attempts = attemptsRes.data ?? [];

  const submissionMap = new Map(
    submissions.map((s) => [s.assignment_id, s])
  );
  const attemptMap = new Map(attempts.map((a) => [a.assignment_id, a]));

  const approvedMemberships = memberships.filter(
    (m) => m.status === "approved"
  );
  const pendingMemberships = memberships.filter((m) => m.status === "pending");

  const classNameMap = new Map<string, string>();
  const approvedClassIds = approvedMemberships
    .map((m) => {
      const cls = Array.isArray(m.classes) ? m.classes[0] : m.classes;
      if (cls?.id) {
        classNameMap.set(cls.id, cls.name);
      }
      return cls?.id;
    })
    .filter((id): id is string => Boolean(id));

  const [assignmentsRes, materialsCountRes] =
    approvedClassIds.length > 0
      ? await Promise.all([
          supabase
            .from("assignments")
            .select("*")
            .in("class_id", approvedClassIds)
            .eq("status", "published")
            .order("created_at", { ascending: false }),
          supabase
            .from("class_materials")
            .select("id", { count: "exact", head: true })
            .in("class_id", approvedClassIds),
        ])
      : [{ data: [] }, { count: 0 }];

  const publishedAssignments = assignmentsRes.data ?? [];
  const materialCount = materialsCountRes.count ?? 0;

  return (
    <div className="space-y-8">
      {params.denied === "teacher" ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl bg-red-50 border border-red-200 px-5 py-4 text-sm text-red-800"
        >
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Đã chặn truy cập chéo vai trò</p>
            <p className="text-red-700 mt-0.5">
              Tài khoản <strong>Học sinh</strong> không có quyền truy cập trang{" "}
              <strong>Quản lý lớp của Giáo viên</strong>. Bạn đã được điều hướng
              về Lớp học của tôi.
            </p>
          </div>
        </div>
      ) : null}

      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
          Bảng điều khiển Học sinh
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Xin chào <strong>{student.full_name}</strong> — theo dõi bài tập được
          giao, vào phòng học trực tuyến và xem kho bài giảng của lớp.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Lớp đã vào
            </span>
            <GraduationCap className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {approvedMemberships.length}
          </p>
          {pendingMemberships.length > 0 ? (
            <p className="text-xs text-amber-600 font-medium mt-1">
              +{pendingMemberships.length} lớp chờ duyệt
            </p>
          ) : null}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Bài tập được giao
            </span>
            <ClipboardCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {publishedAssignments.length}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Bài tập đã nộp
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {submissions.length}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tài liệu & Bản ghi
            </span>
            <FolderOpen className="w-4 h-4 text-violet-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {materialCount}
          </p>
        </div>
      </div>

      {/* Published Assignments Section */}
      {publishedAssignments.length > 0 ? (
        <div className="bg-white rounded-2xl border border-indigo-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-indigo-600" />
                Bài tập & Đề kiểm tra của bạn ({publishedAssignments.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Nhấn vào bài tập để bắt đầu tính giờ đếm ngược và nộp bài trực
                tuyến.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {publishedAssignments.map((assign) => {
              const qCount = parseAssignmentQuestions(
                assign.questions_json
              ).length;
              const sub = submissionMap.get(assign.id);
              const att = attemptMap.get(assign.id);
              const clsName = classNameMap.get(assign.class_id) ?? "Lớp học";

              return (
                <div
                  key={assign.id}
                  className="rounded-2xl border border-slate-200 p-5 bg-slate-50/50 hover:border-indigo-300 transition flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">
                        {clsName}
                      </span>

                      {sub ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {sub.score !== null
                            ? `Đã nộp • ${sub.score}/${assign.total_points}đ`
                            : "Đã nộp bài"}
                        </span>
                      ) : att ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                          <Timer className="w-3.5 h-3.5" />
                          Đang tính giờ làm bài
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-xs font-semibold">
                          Chưa làm
                        </span>
                      )}
                    </div>

                    <h3 className="font-bold text-slate-900 text-base">
                      {assign.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>
                        <strong>{qCount}</strong> câu ({assign.total_points}đ)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-indigo-500" />
                        {assign.time_limit_minutes
                          ? `${assign.time_limit_minutes} phút`
                          : "Tự do"}
                      </span>
                      {assign.due_date ? (
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
                          Hạn:{" "}
                          {new Date(assign.due_date).toLocaleDateString("vi-VN")}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 flex justify-end">
                    <Link
                      href={`/student/assignments/${assign.id}`}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
                        sub
                          ? "border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                          : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                      }`}
                    >
                      {sub ? (
                        <>
                          Xem kết quả nộp bài
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      ) : att ? (
                        <>
                          <Play className="w-3.5 h-3.5 fill-white" />
                          Tiếp tục làm bài
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-white" />
                          Vào làm bài
                        </>
                      )}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-1 space-y-6">
          <JoinClassForm initialCode={params.join} />
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4">
              Danh sách lớp học của bạn ({memberships.length})
            </h2>

            {memberships.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <TrendingUp className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-slate-700">
                  Bạn chưa tham gia lớp học nào
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Nhập mã lớp 6 ký tự hoặc quét mã QR ở khung bên trái để gửi
                  yêu cầu tham gia lớp.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {memberships.map((item) => {
                  const cls = Array.isArray(item.classes)
                    ? item.classes[0]
                    : item.classes;
                  const isApproved = item.status === "approved";

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 p-5 bg-slate-50/40 hover:border-emerald-300 transition space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold">
                              {cls?.subject ?? "Môn học"} • Khối{" "}
                              {cls?.grade_level ?? ""}
                            </span>
                            {isApproved && cls?.is_live ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping" />
                                Giáo viên đang giảng trực tuyến
                              </span>
                            ) : null}
                          </div>

                          {isApproved && cls ? (
                            <Link
                              href={`/student/classes/${cls.id}`}
                              className="block mt-2 font-bold text-slate-900 hover:text-emerald-700 text-lg transition"
                            >
                              {cls.name}
                            </Link>
                          ) : (
                            <h3 className="mt-2 font-bold text-slate-900 text-lg">
                              {cls?.name ?? "Lớp học"}
                            </h3>
                          )}

                          {cls?.description ? (
                            <p className="text-xs text-slate-500 mt-1">
                              {cls.description}
                            </p>
                          ) : null}
                        </div>

                        {isApproved ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-semibold shrink-0 self-start">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đã duyệt
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 text-xs font-semibold shrink-0 self-start">
                            <Clock className="w-3.5 h-3.5" />
                            Chờ Giáo viên duyệt
                          </span>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <span className="text-xs text-slate-500">
                          Mã lớp:{" "}
                          <strong className="font-mono text-slate-700">
                            {cls?.class_code ?? "—"}
                          </strong>{" "}
                          • Tham gia{" "}
                          {new Date(item.joined_at).toLocaleDateString("vi-VN")}
                        </span>

                        {isApproved && cls ? (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Link
                              href={`/student/classes/${cls.id}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition"
                            >
                              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                              <span>Bài tập & Tài liệu</span>
                            </Link>

                            <Link
                              href={`/classroom/${cls.id}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs transition"
                            >
                              <Video className="w-3.5 h-3.5 shrink-0" />
                              <span>Vào Phòng học</span>
                            </Link>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-700 font-medium">
                            Bạn sẽ xem được tài liệu & vào phòng học ngay khi
                            Giáo viên duyệt.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

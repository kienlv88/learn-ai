import Link from "next/link";
import {
  BookOpen,
  Check,
  ClipboardList,
  Database,
  FolderOpen,
  Settings2,
  ShieldAlert,
  Users,
  Video,
  X,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CreateClassForm } from "@/components/classroom/CreateClassForm";
import { ClassQrModal } from "@/components/classroom/ClassQrModal";
import { DeleteClassButton } from "@/components/classroom/DeleteClassButton";
import {
  approveMemberAction,
  removeMemberAction,
} from "@/app/actions/classroom";

export default async function TeacherDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const teacher = await requireRole("teacher");
  const params = await searchParams;
  const supabase = await createClient();

  const [classesRes, questionsRes] = await Promise.all([
    supabase
      .from("classes")
      .select(
        "id, name, subject, grade_level, description, class_code, is_live, created_at"
      )
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("question_bank")
      .select("id", { count: "exact", head: true })
      .eq("teacher_id", teacher.id),
  ]);

  const classes = classesRes.data ?? [];
  const classIds = classes.map((c) => c.id);

  const [membersRes, materialsRes, assignmentsRes] =
    classIds.length > 0
      ? await Promise.all([
          supabase
            .from("class_members")
            .select(
              "id, class_id, status, joined_at, users:student_id(full_name, email)"
            )
            .in("class_id", classIds)
            .order("joined_at", { ascending: false }),
          supabase
            .from("class_materials")
            .select("id, class_id")
            .in("class_id", classIds),
          supabase
            .from("assignments")
            .select("id", { count: "exact", head: true })
            .in("class_id", classIds),
        ])
      : [{ data: [] }, { data: [] }, { count: 0 }];

  const members = membersRes.data ?? [];
  const materials = materialsRes.data ?? [];
  const pendingMembers = members.filter((m) => m.status === "pending");
  const approvedCount = members.filter((m) => m.status === "approved").length;
  const questionCount = questionsRes.count ?? 0;
  const assignmentCount = assignmentsRes.count ?? 0;

  return (
    <div className="space-y-8">
      {params.denied === "student" ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 text-sm text-amber-800"
        >
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Đã chặn truy cập chéo vai trò</p>
            <p className="text-amber-700 mt-0.5">
              Tài khoản <strong>Giáo viên</strong> không truy cập khu vực làm
              bài của Học sinh. Hệ thống đã đưa bạn về trang Quản lý lớp.
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Trang Quản lý Lớp học
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Xin chào Giáo viên <strong>{teacher.full_name}</strong> — tạo lớp,
            mời học sinh qua QR, mở phòng học trực tuyến và giao bài tập AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/teacher/question-bank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition"
          >
            <Database className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>Thư viện câu hỏi</span>
          </Link>
          <Link
            href="/teacher/questions/ai"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs transition"
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span>AI Tạo đề & Giao bài</span>
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Lớp đang dạy
            </span>
            <BookOpen className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {classes.length}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Học sinh đã duyệt
            </span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {approvedCount}
          </p>
          {pendingMembers.length > 0 ? (
            <p className="text-xs text-amber-600 font-medium mt-1">
              +{pendingMembers.length} yêu cầu chờ duyệt
            </p>
          ) : null}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tài liệu & Bản ghi
            </span>
            <FolderOpen className="w-4 h-4 text-violet-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {materials.length}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Câu hỏi / Bài tập
            </span>
            <Database className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {questionCount}{" "}
            <span className="text-sm font-normal text-slate-400">
              / {assignmentCount} bài
            </span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-1 space-y-6">
          <CreateClassForm />
        </div>

        <div className="lg:col-span-2 space-y-6">
          {/* Pending Join Requests */}
          {pendingMembers.length > 0 ? (
            <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-6">
              <h2 className="text-base font-bold text-slate-900">
                Yêu cầu xin vào lớp chờ duyệt ({pendingMembers.length})
              </h2>
              <div className="mt-4 divide-y divide-amber-200/70">
                {pendingMembers.map((member) => {
                  const targetClass = classes.find(
                    (c) => c.id === member.class_id
                  );
                  const studentInfo = Array.isArray(member.users)
                    ? member.users[0]
                    : member.users;

                  return (
                    <div
                      key={member.id}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {studentInfo?.full_name ?? "Học sinh"}
                        </p>
                        <p className="text-xs text-slate-600">
                          {studentInfo?.email ?? ""} • Xin vào lớp{" "}
                          <strong>{targetClass?.name ?? ""}</strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <form
                          action={approveMemberAction.bind(
                            null,
                            member.id,
                            member.class_id
                          )}
                        >
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Duyệt
                          </button>
                        </form>
                        <form
                          action={removeMemberAction.bind(
                            null,
                            member.id,
                            member.class_id
                          )}
                        >
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white hover:bg-red-50 hover:text-red-600 text-slate-600 text-xs font-medium transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Từ chối
                          </button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Class List */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">
                Danh sách lớp học của bạn ({classes.length})
              </h2>
            </div>

            {classes.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <ClipboardList className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-slate-700">
                  Bạn chưa tạo lớp học nào
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Sử dụng biểu mẫu bên trái để khởi tạo lớp học đầu tiên và nhận
                  mã QR mời học sinh.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {classes.map((cls) => {
                  const classApprovedCount = members.filter(
                    (m) => m.class_id === cls.id && m.status === "approved"
                  ).length;
                  const classPendingCount = members.filter(
                    (m) => m.class_id === cls.id && m.status === "pending"
                  ).length;
                  const classMaterialCount = materials.filter(
                    (mat) => mat.class_id === cls.id
                  ).length;

                  return (
                    <div
                      key={cls.id}
                      className="rounded-2xl border border-slate-200 p-5 hover:border-indigo-300 transition bg-slate-50/40 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">
                              {cls.subject} • Khối {cls.grade_level}
                            </span>
                            {cls.is_live ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping" />
                                Đang học trực tuyến
                              </span>
                            ) : null}
                          </div>

                          <Link
                            href={`/teacher/classes/${cls.id}`}
                            className="block mt-2 font-bold text-slate-900 hover:text-indigo-600 text-lg transition"
                          >
                            {cls.name}
                          </Link>

                          {cls.description ? (
                            <p className="text-xs text-slate-500 mt-1">
                              {cls.description}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-mono text-xs font-bold tracking-wider">
                            {cls.class_code}
                          </div>
                          <ClassQrModal
                            classNameTitle={cls.name}
                            classCode={cls.class_code}
                            compact
                          />
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                          <span>
                            <strong>{classApprovedCount}</strong> học sinh
                          </span>
                          {classPendingCount > 0 ? (
                            <span className="text-amber-700 font-semibold">
                              • {classPendingCount} chờ duyệt
                            </span>
                          ) : null}
                          <span>
                            • <strong>{classMaterialCount}</strong> tài liệu/bản
                            ghi
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Link
                            href={`/teacher/classes/${cls.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition"
                          >
                            <Settings2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Quản lý & Tài liệu</span>
                          </Link>

                          <Link
                            href={`/classroom/${cls.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs transition"
                          >
                            <Video className="w-3.5 h-3.5 shrink-0" />
                            <span>Phòng học trực tuyến</span>
                          </Link>

                          <DeleteClassButton
                            classId={cls.id}
                            classNameTitle={cls.name}
                            classCode={cls.class_code}
                            compact
                          />
                        </div>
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

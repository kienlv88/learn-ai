import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Play,
  User,
  Video,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enrichMaterialsWithSignedUrls } from "@/lib/materials";
import { parseAssignmentQuestions } from "@/lib/questions";
import { MaterialsLibrary } from "@/components/classroom/MaterialsLibrary";
import { PendingApprovalNotice } from "@/components/classroom/PendingApprovalNotice";

export default async function StudentClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const student = await requireRole("student");
  const { id } = await params;
  const supabase = await createClient();

  const { data: membership } = await supabase
    .from("class_members")
    .select("id, status")
    .eq("class_id", id)
    .eq("student_id", student.id)
    .maybeSingle();

  if (!membership || membership.status !== "approved") {
    return (
      <PendingApprovalNotice
        mode={membership?.status === "pending" ? "pending" : "not_member"}
        studentName={student.full_name}
        targetLabel="trang lớp học này"
      />
    );
  }

  const [classRes, materialsRes, assignmentsRes, submissionsRes] =
    await Promise.all([
      supabase
        .from("classes")
        .select("*, teacher:teacher_id(full_name, email)")
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("class_materials")
        .select("*")
        .eq("class_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("assignments")
        .select("*")
        .eq("class_id", id)
        .eq("status", "published")
        .order("created_at", { ascending: false }),
      supabase
        .from("submissions")
        .select("assignment_id, score")
        .eq("student_id", student.id),
    ]);

  const cls = classRes.data;
  if (!cls) {
    redirect("/student");
  }

  const teacherInfo = Array.isArray(cls.teacher) ? cls.teacher[0] : cls.teacher;
  const enrichedMaterials = await enrichMaterialsWithSignedUrls(
    materialsRes.data ?? []
  );
  const assignments = assignmentsRes.data ?? [];
  const subMap = new Map(
    (submissionsRes.data ?? []).map((s) => [s.assignment_id, s])
  );

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/student"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-700 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại Bảng điều khiển Học sinh
        </Link>

        <div className="mt-3 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold">
                {cls.subject} • Khối {cls.grade_level}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                Mã lớp: {cls.class_code}
              </span>
              {cls.is_live ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping" />
                  Đang diễn ra buổi học trực tuyến
                </span>
              ) : null}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
              <BookOpen className="w-6 h-6 text-emerald-600 shrink-0" />
              <span>{cls.name}</span>
            </h1>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              {teacherInfo ? (
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  Giáo viên: <strong>{teacherInfo.full_name}</strong>
                </span>
              ) : null}
              {cls.description ? <span>• {cls.description}</span> : null}
            </div>
          </div>

          <div className="shrink-0">
            <Link
              href={`/classroom/${cls.id}`}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition"
            >
              <Video className="w-4 h-4" />
              Tham gia Phòng học trực tuyến
            </Link>
          </div>
        </div>
      </div>

      {/* Class Assignments */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-indigo-600" />
          Bài tập của lớp ({assignments.length})
        </h2>

        {assignments.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Lớp học hiện chưa có bài tập nào được xuất bản.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assignments.map((assign) => {
              const qCount = parseAssignmentQuestions(
                assign.questions_json
              ).length;
              const sub = subMap.get(assign.id);

              return (
                <div
                  key={assign.id}
                  className="rounded-xl border border-slate-200 p-4 bg-slate-50/40 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                        {assign.title}
                      </h3>
                      {sub ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          Đã nộp
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-2">
                      <span>
                        {qCount} câu • {assign.total_points}đ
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
                          {new Date(assign.due_date).toLocaleDateString("vi-VN")}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Link
                      href={`/student/assignments/${assign.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      {sub ? "Xem lại bài nộp" : "Làm bài ngay"}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <MaterialsLibrary
        classId={cls.id}
        materials={enrichedMaterials}
        canManage={false}
      />
    </div>
  );
}

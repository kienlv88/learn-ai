import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  Check,
  CheckCheck,
  UserCheck,
  Users,
  Video,
  X,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enrichMaterialsWithSignedUrls } from "@/lib/materials";
import { ClassQrModal } from "@/components/classroom/ClassQrModal";
import { DeleteClassButton } from "@/components/classroom/DeleteClassButton";
import { ProvisionStudentCard } from "@/components/classroom/ProvisionStudentCard";
import { RemoveStudentButton } from "@/components/classroom/RemoveStudentButton";
import { UploadMaterialPanel } from "@/components/classroom/UploadMaterialPanel";
import { MaterialsLibrary } from "@/components/classroom/MaterialsLibrary";
import {
  approveAllPendingMembersAction,
  approveMemberAction,
  removeMemberAction,
} from "@/app/actions/classroom";

export default async function TeacherClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const teacher = await requireRole("teacher");
  const { id } = await params;
  const supabase = await createClient();

  const { data: cls } = await supabase
    .from("classes")
    .select("*")
    .eq("id", id)
    .eq("teacher_id", teacher.id)
    .maybeSingle();

  if (!cls) {
    notFound();
  }

  const [membersRes, materialsRes] = await Promise.all([
    supabase
      .from("class_members")
      .select("id, status, joined_at, users:student_id(id, full_name, email)")
      .eq("class_id", cls.id)
      .order("joined_at", { ascending: false }),
    supabase
      .from("class_materials")
      .select("*")
      .eq("class_id", cls.id)
      .order("created_at", { ascending: false }),
  ]);

  const members = membersRes.data ?? [];
  const pendingMembers = members.filter((m) => m.status === "pending");
  const approvedMembers = members.filter((m) => m.status === "approved");

  const enrichedMaterials = await enrichMaterialsWithSignedUrls(
    materialsRes.data ?? []
  );

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/teacher"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại Danh sách lớp học
        </Link>

        {/* Class Header Banner */}
        <div className="mt-3 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">
                {cls.subject} • Khối {cls.grade_level}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white font-mono text-xs font-bold tracking-wider">
                Mã lớp: {cls.class_code}
              </span>
              {cls.is_live ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping" />
                  Phòng học đang mở
                </span>
              ) : null}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {cls.name}
            </h1>

            {cls.description ? (
              <p className="text-sm text-slate-600">{cls.description}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href={`/teacher/analytics?classId=${cls.id}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              Báo cáo lớp
            </Link>

            <ClassQrModal
              classNameTitle={cls.name}
              classCode={cls.class_code}
            />

            <Link
              href={`/classroom/${cls.id}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 shadow-sm transition"
            >
              <Video className="w-4 h-4 shrink-0" />
              <span>Vào Phòng học trực tuyến</span>
            </Link>

            <DeleteClassButton
              classId={cls.id}
              classNameTitle={cls.name}
              classCode={cls.class_code}
              redirectToTeacherHome
            />
          </div>
        </div>
      </div>

      {/* Main 2-column content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left column: Provision Student Account + Student Roster */}
        <div className="lg:col-span-1 space-y-6">
          <ProvisionStudentCard
            classId={cls.id}
            classCode={cls.class_code}
            classNameTitle={cls.name}
          />

          {/* Pending Approvals */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-600" />
                Chờ duyệt ({pendingMembers.length})
              </h2>

              {pendingMembers.length > 1 ? (
                <form action={approveAllPendingMembersAction.bind(null, cls.id)}>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Duyệt tất cả
                  </button>
                </form>
              ) : null}
            </div>

            {pendingMembers.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Không có yêu cầu tham gia nào đang chờ duyệt.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingMembers.map((m) => {
                  const u = Array.isArray(m.users) ? m.users[0] : m.users;
                  return (
                    <div
                      key={m.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {u?.full_name ?? "Học sinh"}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {u?.email ?? ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <form
                          action={approveMemberAction.bind(null, m.id, cls.id)}
                        >
                          <button
                            type="submit"
                            title="Duyệt vào lớp"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Duyệt
                          </button>
                        </form>
                        <form
                          action={removeMemberAction.bind(null, m.id, cls.id)}
                        >
                          <button
                            type="submit"
                            title="Từ chối"
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Approved Students */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              Học sinh đã duyệt ({approvedMembers.length})
            </h2>

            {approvedMembers.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Chưa có học sinh chính thức. Hãy chia sẻ mã lớp{" "}
                <strong className="font-mono">{cls.class_code}</strong> hoặc mã
                QR cho học sinh!
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {approvedMembers.map((m) => {
                  const u = Array.isArray(m.users) ? m.users[0] : m.users;
                  return (
                    <div
                      key={m.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {u?.full_name ?? "Học sinh"}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {u?.email ?? ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {u?.id ? (
                          <Link
                            href={`/teacher/classes/${cls.id}/students/${u.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            Báo cáo AI
                          </Link>
                        ) : null}

                        <RemoveStudentButton
                          memberId={m.id}
                          classId={cls.id}
                          studentName={u?.full_name ?? "Học sinh"}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Upload Materials + Materials & Recordings Library */}
        <div className="lg:col-span-2 space-y-6">
          <UploadMaterialPanel classId={cls.id} />

          <MaterialsLibrary
            classId={cls.id}
            materials={enrichedMaterials}
            canManage
          />
        </div>
      </div>
    </div>
  );
}

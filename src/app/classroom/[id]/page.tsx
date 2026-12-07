import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { VirtualClassroom } from "@/components/classroom/VirtualClassroom";
import { PendingApprovalNotice } from "@/components/classroom/PendingApprovalNotice";
import type {
  AttendanceRecord,
  RosterStudent,
  SharedWorkItem,
} from "@/components/classroom/ClassroomSimulationStage";

export default async function VirtualClassroomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await getCurrentProfile();
  const { id } = await params;

  if (!profile) {
    redirect(`/login?next=/classroom/${id}`);
  }

  const supabase = await createClient();

  if (profile.role === "student") {
    const { data: membership } = await supabase
      .from("class_members")
      .select("id, status")
      .eq("class_id", id)
      .eq("student_id", profile.id)
      .maybeSingle();

    if (!membership || membership.status !== "approved") {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <PendingApprovalNotice
            mode={membership?.status === "pending" ? "pending" : "not_member"}
            studentName={profile.full_name}
            targetLabel="phòng học trực tuyến này"
          />
        </div>
      );
    }
  }

  const { data: cls } = await supabase
    .from("classes")
    .select(
      "id, name, class_code, room_key, teacher_id, teacher:teacher_id(id, full_name, email)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!cls || (profile.role === "teacher" && cls.teacher_id !== profile.id)) {
    redirect(profile.role === "teacher" ? "/teacher" : "/student");
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  const [messagesRes, rosterRes, attendanceRes, sharedWorksRes] =
    await Promise.all([
      supabase
        .from("class_messages")
        .select("*")
        .eq("class_id", cls.id)
        .order("created_at", { ascending: true })
        .limit(100),
      supabase
        .from("class_members")
        .select("student_id, joined_at, users:student_id(id, full_name, email)")
        .eq("class_id", cls.id)
        .eq("status", "approved")
        .order("joined_at", { ascending: true }),
      supabase
        .from("class_attendance")
        .select("student_id, status, stars, checked_in_at")
        .eq("class_id", cls.id)
        .eq("session_date", todayStr),
      supabase
        .from("classroom_shared_works")
        .select("*")
        .eq("class_id", cls.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const rawTeacher = Array.isArray(cls.teacher) ? cls.teacher[0] : cls.teacher;
  const teacherInfo = {
    id: rawTeacher?.id ?? cls.teacher_id,
    full_name: rawTeacher?.full_name ?? "Giáo viên",
    email: rawTeacher?.email ?? "",
  };

  const roster: RosterStudent[] = (rosterRes.data ?? []).map((m) => {
    const u = Array.isArray(m.users) ? m.users[0] : m.users;
    return {
      id: u?.id ?? m.student_id,
      full_name: u?.full_name ?? "Học sinh",
      email: u?.email ?? "",
    };
  });

  const initialAttendance: AttendanceRecord[] = (attendanceRes.data ?? []).map(
    (a) => ({
      student_id: a.student_id,
      status: a.status,
      stars: a.stars,
      checked_in_at: a.checked_in_at,
    })
  );

  // Batch generate signed URLs for shared exercise photos
  const rawWorks = sharedWorksRes.data ?? [];
  const storagePaths = rawWorks.map((w) => w.storage_path).filter(Boolean);
  const signedMap = new Map<string, string>();

  if (storagePaths.length > 0) {
    const { data: signedList } = await supabase.storage
      .from("classroom-shares")
      .createSignedUrls(storagePaths, 60 * 60 * 2);

    signedList?.forEach((entry) => {
      if (entry.path && entry.signedUrl) {
        signedMap.set(entry.path, entry.signedUrl);
      }
    });
  }

  const initialSharedWorks: SharedWorkItem[] = rawWorks.map((w) => ({
    id: w.id,
    author_id: w.author_id,
    author_name: w.author_name,
    author_role: w.author_role,
    caption: w.caption,
    storage_path: w.storage_path,
    imageUrl: signedMap.get(w.storage_path) ?? "",
    is_pinned_on_board: w.is_pinned_on_board,
    teacher_comment: w.teacher_comment,
    approval_status: w.approval_status ?? "approved",
    annotations: Array.isArray(w.annotations)
      ? (w.annotations as SharedWorkItem["annotations"])
      : [],
    created_at: w.created_at,
  }));

  const backHref =
    profile.role === "teacher"
      ? `/teacher/classes/${cls.id}`
      : `/student/classes/${cls.id}`;

  return (
    <VirtualClassroom
      classId={cls.id}
      classNameTitle={cls.name}
      classCode={cls.class_code}
      roomKey={cls.room_key}
      teacherInfo={teacherInfo}
      roster={roster}
      initialAttendance={initialAttendance}
      initialSharedWorks={initialSharedWorks}
      profile={profile}
      initialMessages={messagesRes.data ?? []}
      backHref={backHref}
    />
  );
}

import { Wallet } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  StudentTuitionManager,
  type ManagedClassOption,
  type ManagedStudentRow,
  type TuitionItemView,
} from "@/components/teacher/StudentTuitionManager";

export default async function TeacherStudentsPage() {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const [classesRes, managedRes, tuitionRes] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name, class_code")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("teacher_managed_students")
      .select(
        "student_id, parent_phone, note, created_at, users:student_id(id, full_name, email, created_at)"
      )
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("student_tuition_records")
      .select("*")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false }),
  ]);

  const classes: ManagedClassOption[] = classesRes.data ?? [];
  const classIds = classes.map((c) => c.id);
  const classMap = new Map(classes.map((c) => [c.id, c]));

  const membersRes =
    classIds.length > 0
      ? await supabase
          .from("class_members")
          .select(
            "class_id, student_id, status, joined_at, users:student_id(id, full_name, email, created_at)"
          )
          .in("class_id", classIds)
      : { data: [] };

  const studentMap = new Map<string, ManagedStudentRow>();

  // 1. Add all students from teacher_managed_students (including newly provisioned students not yet in a class)
  for (const row of managedRes.data ?? []) {
    const u = Array.isArray(row.users) ? row.users[0] : row.users;
    if (!u) continue;
    studentMap.set(row.student_id, {
      studentId: row.student_id,
      fullName: u.full_name,
      email: u.email,
      createdAt: u.created_at ?? row.created_at,
      parentPhone: row.parent_phone ?? "",
      note: row.note ?? "",
      classes: [],
      tuitionRecords: [],
    });
  }

  // 2. Merge class memberships
  for (const m of membersRes.data ?? []) {
    const u = Array.isArray(m.users) ? m.users[0] : m.users;
    const cls = classMap.get(m.class_id);
    if (!cls) continue;

    let entry = studentMap.get(m.student_id);
    if (!entry) {
      entry = {
        studentId: m.student_id,
        fullName: u?.full_name ?? "Học sinh",
        email: u?.email ?? "",
        createdAt: u?.created_at ?? m.joined_at,
        parentPhone: "",
        note: "",
        classes: [],
        tuitionRecords: [],
      };
      studentMap.set(m.student_id, entry);
    }

    if (!entry.classes.some((c) => c.id === cls.id)) {
      entry.classes.push({
        id: cls.id,
        name: cls.name,
        classCode: cls.class_code,
        status: m.status,
      });
    }
  }

  // 3. Attach tuition records
  for (const rec of tuitionRes.data ?? []) {
    const entry = studentMap.get(rec.student_id);
    if (!entry) continue;
    const cls = rec.class_id ? classMap.get(rec.class_id) : undefined;
    const item: TuitionItemView = {
      id: rec.id,
      student_id: rec.student_id,
      class_id: rec.class_id,
      class_name: cls?.name ?? null,
      billing_period: rec.billing_period,
      amount_due: rec.amount_due,
      amount_paid: rec.amount_paid,
      status: rec.status,
      due_date: rec.due_date,
      paid_at: rec.paid_at,
      note: rec.note,
      created_at: rec.created_at,
    };
    entry.tuitionRecords.push(item);
  }

  const students = Array.from(studentMap.values());

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
          <Wallet className="w-3.5 h-3.5" />
          Quản lý Học viên & Thu học phí
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
          Tài khoản Học sinh & Quản lý Học phí
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Theo dõi toàn bộ tài khoản học sinh đã cấp, đặt lại mật khẩu khi cần,
          lưu liên hệ phụ huynh và quản lý tình trạng đóng học phí từng học
          sinh theo kỳ.
        </p>
      </div>

      <StudentTuitionManager classes={classes} students={students} />
    </div>
  );
}

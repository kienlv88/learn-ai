"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  adminChangeOwnPasswordAction,
  adminDeleteStudentAccountAction,
  adminDeleteTeacherAccountAction,
  adminProvisionStudentAction,
  adminProvisionTeacherAction,
  adminResetStudentPasswordAction,
  adminResetTeacherPasswordAction,
  adminSaveCenterGeminiKeyAction,
  adminTestCenterGeminiKeyAction,
  type AdminApiActionState,
  type AdminPasswordActionState,
  type AdminStudentActionState,
  type AdminTeacherActionState,
} from "@/app/actions/admin";

export type AdminTeacherItem = {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  class_count: number;
  student_count: number;
  has_api_key: boolean;
};

export type AdminStudentItem = {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  classes: Array<{ id: string; name: string; class_code: string }>;
  tuition_due: number;
  tuition_paid: number;
};

export type AdminClassItem = {
  id: string;
  name: string;
  subject: string;
  grade_level: string;
  class_code: string;
  teacher_id: string;
  teacher_name: string;
  student_count: number;
  created_at: string;
};

export type AdminSummary = {
  teacher_count: number;
  student_count: number;
  class_count: number;
  assignment_count: number;
};

function generateFriendlyPassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `Teach@${digits}`;
}

function generateStudentPassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `HocSinh@${digits}`;
}

export function AdminTeacherManager({
  teachers,
  students,
  classes,
  summary,
  initialHasCenterKey,
  initialMaskedCenterKey,
  hasServerEnvKey,
}: {
  teachers: AdminTeacherItem[];
  students: AdminStudentItem[];
  classes: AdminClassItem[];
  summary: AdminSummary;
  initialHasCenterKey: boolean;
  initialMaskedCenterKey: string;
  hasServerEnvKey: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<
    "teachers" | "students" | "classes" | "api" | "security"
  >("teachers");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Center-wide Gemini API Key config (managed by Admin)
  const [apiState, apiAction, apiPending] = useActionState<
    AdminApiActionState,
    FormData
  >(adminSaveCenterGeminiKeyAction, {
    hasKey: initialHasCenterKey,
    maskedKey: initialMaskedCenterKey,
  });
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const effectiveHasKey = apiState.hasKey ?? initialHasCenterKey;
  const effectiveMaskedKey = apiState.maskedKey ?? initialMaskedCenterKey;

  async function handleTestApiKey() {
    setTestingApi(true);
    setTestResult(null);
    try {
      const res = await adminTestCenterGeminiKeyAction(apiKeyInput);
      setTestResult(res);
    } catch {
      setTestResult({
        ok: false,
        message: "Không thể kết nối máy chủ để kiểm tra API Key.",
      });
    } finally {
      setTestingApi(false);
    }
  }

  // Provision teacher modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addState, addAction, addPending] = useActionState<
    AdminTeacherActionState,
    FormData
  >(adminProvisionTeacherAction, {});
  const [newPwd, setNewPwd] = useState(() => generateFriendlyPassword());
  const [copiedNew, setCopiedNew] = useState(false);

  // Reset teacher password modal
  const [resetTarget, setResetTarget] = useState<AdminTeacherItem | null>(null);
  const [resetPwd, setResetPwd] = useState(() => generateFriendlyPassword());
  const [resetDoneMsg, setResetDoneMsg] = useState<string | null>(null);
  const [copiedReset, setCopiedReset] = useState(false);

  // Delete teacher modal
  const [deleteTarget, setDeleteTarget] = useState<AdminTeacherItem | null>(null);

  // Provision student modal
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [addStudentState, addStudentAction, addStudentPending] = useActionState<
    AdminStudentActionState,
    FormData
  >(adminProvisionStudentAction, {});
  const [newStudentPwd, setNewStudentPwd] = useState(() =>
    generateStudentPassword()
  );
  const [selectedStudentClassId, setSelectedStudentClassId] = useState("");
  const [copiedNewStudent, setCopiedNewStudent] = useState(false);

  // Reset student password modal
  const [resetStudentTarget, setResetStudentTarget] =
    useState<AdminStudentItem | null>(null);
  const [resetStudentPwd, setResetStudentPwd] = useState(() =>
    generateStudentPassword()
  );
  const [resetStudentDoneMsg, setResetStudentDoneMsg] = useState<string | null>(
    null
  );
  const [copiedStudentReset, setCopiedStudentReset] = useState(false);

  // Delete student modal
  const [deleteStudentTarget, setDeleteStudentTarget] =
    useState<AdminStudentItem | null>(null);

  // Change own admin password
  const [pwdState, pwdAction, pwdPending] = useActionState<
    AdminPasswordActionState,
    FormData
  >(adminChangeOwnPasswordAction, {});

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.full_name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q)
    );
  }, [search, teachers]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.classes.some(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.class_code.toLowerCase().includes(q)
        )
    );
  }, [search, students]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.class_code.toLowerCase().includes(q) ||
        c.teacher_name.toLowerCase().includes(q)
    );
  }, [classes, search]);

  async function handleCopyHandover() {
    if (!addState.provisioned) return;
    const p = addState.provisioned;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = `Chào Thầy/Cô ${p.fullName},\nTrung tâm gửi thông tin tài khoản Giáo viên trên nền tảng Learn AI:\n• Link đăng nhập: ${origin}/login\n• Email: ${p.email}\n• Mật khẩu: ${p.password}\n\nThầy/Cô đăng nhập là có thể tạo lớp, cấp tài khoản học sinh và dùng toàn bộ tính năng AI ngay (API đã được trung tâm cấu hình sẵn)!`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedNew(true);
      setTimeout(() => setCopiedNew(false), 2500);
    } catch {
      // ignore
    }
  }

  function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    startTransition(async () => {
      const res = await adminResetTeacherPasswordAction(
        resetTarget.id,
        resetPwd
      );
      if (res.error) {
        setBanner({ type: "err", text: res.error });
        return;
      }
      setResetDoneMsg(
        `Đã đặt lại mật khẩu mới cho ${resetTarget.full_name}: ${resetPwd}`
      );
    });
  }

  async function handleCopyReset() {
    if (!resetTarget) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = `Chào Thầy/Cô ${resetTarget.full_name},\nQuản trị viên đã đặt lại mật khẩu đăng nhập Learn AI:\n• Link: ${origin}/login\n• Email: ${resetTarget.email}\n• Mật khẩu mới: ${resetPwd}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedReset(true);
      setTimeout(() => setCopiedReset(false), 2500);
    } catch {
      // ignore
    }
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    const name = deleteTarget.full_name;
    startTransition(async () => {
      const res = await adminDeleteTeacherAccountAction(deleteTarget.id);
      if (res.error) {
        setBanner({ type: "err", text: res.error });
        return;
      }
      setDeleteTarget(null);
      setBanner({
        type: "ok",
        text: `Đã khóa & xóa tài khoản Giáo viên "${name}" khỏi trung tâm.`,
      });
      router.refresh();
    });
  }

  async function handleCopyStudentHandover() {
    if (!addStudentState.provisioned) return;
    const p = addStudentState.provisioned;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = `Chào ${p.fullName},\nTrung tâm gửi thông tin tài khoản Học sinh trên nền tảng Learn AI:\n• Link đăng nhập: ${origin}/login\n• Email: ${p.email}\n• Mật khẩu: ${p.password}\n• Lớp: ${p.className}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedNewStudent(true);
      setTimeout(() => setCopiedNewStudent(false), 2500);
    } catch {
      // ignore
    }
  }

  function handleConfirmResetStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!resetStudentTarget) return;
    startTransition(async () => {
      const res = await adminResetStudentPasswordAction(
        resetStudentTarget.id,
        resetStudentPwd
      );
      if (res.error) {
        setBanner({ type: "err", text: res.error });
        return;
      }
      setResetStudentDoneMsg(
        `Đã đặt lại mật khẩu mới cho ${resetStudentTarget.full_name}: ${resetStudentPwd}`
      );
    });
  }

  async function handleCopyStudentReset() {
    if (!resetStudentTarget) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = `Chào ${resetStudentTarget.full_name},\nQuản trị viên đã đặt lại mật khẩu đăng nhập Learn AI:\n• Link: ${origin}/login\n• Email: ${resetStudentTarget.email}\n• Mật khẩu mới: ${resetStudentPwd}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedStudentReset(true);
      setTimeout(() => setCopiedStudentReset(false), 2500);
    } catch {
      // ignore
    }
  }

  function handleConfirmDeleteStudent() {
    if (!deleteStudentTarget) return;
    const name = deleteStudentTarget.full_name;
    startTransition(async () => {
      const res = await adminDeleteStudentAccountAction(deleteStudentTarget.id);
      if (res.error) {
        setBanner({ type: "err", text: res.error });
        return;
      }
      setDeleteStudentTarget(null);
      setBanner({
        type: "ok",
        text: `Đã khóa & xóa tài khoản Học sinh "${name}" khỏi trung tâm.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Center KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Giáo viên trung tâm
            </span>
            <ShieldCheck className="w-4 h-4 text-violet-600" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {summary.teacher_count}
          </p>
          <p className="text-xs text-slate-400 mt-1">Tài khoản đang hoạt động</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tổng số Lớp học
            </span>
            <BookOpen className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-indigo-600">
            {summary.class_count}
          </p>
          <p className="text-xs text-slate-400 mt-1">Trên toàn hệ thống</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tổng Học sinh
            </span>
            <GraduationCap className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-emerald-600">
            {summary.student_count}
          </p>
          <p className="text-xs text-slate-400 mt-1">Học viên toàn trung tâm</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Đề & Bài tập
            </span>
            <ClipboardList className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {summary.assignment_count}
          </p>
          <p className="text-xs text-slate-400 mt-1">Đã khởi tạo trên nền tảng</p>
        </div>
      </div>

      {banner ? (
        <div
          className={`rounded-2xl border p-4 flex items-center justify-between gap-3 text-xs sm:text-sm ${
            banner.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Tabs & Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("teachers")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeTab === "teachers"
                ? "bg-violet-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Giáo viên ({teachers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("students")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeTab === "students"
                ? "bg-teal-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Học sinh ({students.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("classes")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeTab === "classes"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Tất cả lớp học ({classes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("api")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeTab === "api"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Cấu hình API (AI)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("security")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeTab === "security"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Đổi mật khẩu Admin</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === "teachers" ||
          activeTab === "students" ||
          activeTab === "classes" ? (
            <div className="relative min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeTab === "teachers"
                    ? "Tìm tên, email giáo viên..."
                    : activeTab === "students"
                      ? "Tìm tên, email, lớp học sinh..."
                      : "Tìm tên lớp, mã lớp, giáo viên..."
                }
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
          ) : null}

          {activeTab === "students" ? (
            <button
              type="button"
              onClick={() => {
                setNewStudentPwd(generateStudentPassword());
                setSelectedStudentClassId("");
                setShowAddStudentModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Cấp tài khoản Học sinh</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNewPwd(generateFriendlyPassword());
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Cấp tài khoản Giáo viên</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: Teachers List */}
      {activeTab === "teachers" ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {filteredTeachers.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Chưa có tài khoản Giáo viên nào khớp với từ khóa tìm kiếm.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredTeachers.map((t) => (
                <div
                  key={t.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 transition"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm sm:text-base">
                        {t.full_name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold whitespace-nowrap">
                        Giáo viên
                      </span>
                      {effectiveHasKey || hasServerEnvKey ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold whitespace-nowrap">
                          <Sparkles className="w-3 h-3" />
                          Dùng API chung Trung tâm
                        </span>
                      ) : t.has_api_key ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-bold whitespace-nowrap">
                          <Sparkles className="w-3 h-3" />
                          Dùng API Key cũ
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold whitespace-nowrap">
                          Chờ Admin cấu hình API
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono text-slate-600">{t.email}</span>
                      <span>
                        • <strong className="text-slate-700">{t.class_count}</strong> lớp học
                      </span>
                      <span>
                        • <strong className="text-slate-700">{t.student_count}</strong> học sinh
                      </span>
                      <span>
                        • Tạo ngày{" "}
                        {new Date(t.created_at).toLocaleDateString("vi-VN")}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(t);
                        setResetPwd(generateFriendlyPassword());
                        setResetDoneMsg(null);
                        setCopiedReset(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Đặt lại MK</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(t)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Xóa TK</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "students" ? (
        /* TAB: Students List */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {filteredStudents.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Chưa có tài khoản Học sinh nào khớp với từ khóa tìm kiếm.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredStudents.map((s) => (
                <div
                  key={s.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 transition"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm sm:text-base">
                        {s.full_name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[11px] font-bold whitespace-nowrap">
                        Học sinh
                      </span>
                      {s.classes.length > 0 ? (
                        s.classes.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold whitespace-nowrap"
                          >
                            {c.name} ({c.class_code})
                          </span>
                        ))
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold whitespace-nowrap">
                          Chưa tham gia lớp
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono text-slate-600">{s.email}</span>
                      <span>
                        • Học phí:{" "}
                        <strong className="text-emerald-700">
                          {Number(s.tuition_paid ?? 0).toLocaleString("vi-VN")}đ
                        </strong>{" "}
                        /{" "}
                        <strong className="text-slate-700">
                          {Number(s.tuition_due ?? 0).toLocaleString("vi-VN")}đ
                        </strong>
                      </span>
                      <span>
                        • Tạo ngày{" "}
                        {new Date(s.created_at).toLocaleDateString("vi-VN")}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setResetStudentTarget(s);
                        setResetStudentPwd(generateStudentPassword());
                        setResetStudentDoneMsg(null);
                        setCopiedStudentReset(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>Đặt lại MK</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteStudentTarget(s)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Xóa TK</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "classes" ? (
        /* TAB 2: All Center Classes */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {filteredClasses.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Chưa có lớp học nào trong trung tâm.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                    <th className="py-3.5 px-5">Lớp học</th>
                    <th className="py-3.5 px-4">Môn / Khối</th>
                    <th className="py-3.5 px-4">Mã lớp</th>
                    <th className="py-3.5 px-4">Giáo viên phụ trách</th>
                    <th className="py-3.5 px-5 text-right">Sĩ số</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredClasses.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-5 font-bold text-slate-900">
                        {c.name}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {c.subject} • Lớp {c.grade_level}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-xs font-bold">
                          {c.class_code}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-indigo-700">
                        {c.teacher_name}
                      </td>
                      <td className="py-3.5 px-5 text-right font-bold text-slate-900">
                        {c.student_count} HS
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : activeTab === "api" ? (
        /* TAB 3: Center-wide Gemini API Key Configuration */
        <div className="bg-white rounded-2xl border border-emerald-200/80 p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Cấu hình Gemini API Key chung cho toàn Trung tâm
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Chỉ cần Admin cấu hình tại đây một lần duy nhất —{" "}
                  <strong>toàn bộ Giáo viên</strong> sẽ tự động dùng chung cho AI
                  Sinh đề, AI Chấm bài viết tay & Phân tích học sinh mà{" "}
                  <strong>không cần tự nhập API Key</strong>.
                </p>
              </div>
            </div>

            <div className="shrink-0">
              {effectiveHasKey ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Đang dùng Key Trung tâm ({effectiveMaskedKey})
                </span>
              ) : hasServerEnvKey ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  Đang dùng Key mặc định máy chủ
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold whitespace-nowrap">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Chưa cấu hình API Key
                </span>
              )}
            </div>
          </div>

          {apiState.error ? (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{apiState.error}</span>
            </div>
          ) : null}

          {apiState.success ? (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{apiState.success}</span>
            </div>
          ) : null}

          {testResult ? (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                testResult.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{testResult.message}</span>
            </div>
          ) : null}

          <form action={apiAction} className="space-y-4">
            <div>
              <label
                htmlFor="admin-gemini-api-key"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Google Gemini API Key (lấy tại aistudio.google.com/apikey)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-gemini-api-key"
                  name="gemini_api_key"
                  type={showApiKey ? "text" : "password"}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    effectiveHasKey
                      ? "Nhập API Key mới nếu bạn muốn thay thế key hiện tại..."
                      : "Dán Gemini API Key (bắt đầu bằng AIza...)"
                  }
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-10 py-2.5 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  aria-label={showApiKey ? "Ẩn API Key" : "Hiện API Key"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  {showApiKey ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                name="intent"
                value="save"
                disabled={apiPending || !apiKeyInput.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-xs transition cursor-pointer"
              >
                {apiPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 shrink-0" />
                    <span>Lưu API Key Trung tâm</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={testingApi}
                onClick={handleTestApiKey}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer"
              >
                {testingApi ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Đang kiểm tra kết nối...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 shrink-0" />
                    <span>Kiểm tra kết nối AI</span>
                  </>
                )}
              </button>

              {effectiveHasKey ? (
                <button
                  type="submit"
                  name="intent"
                  value="clear"
                  disabled={apiPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-600 text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Xóa Key Trung tâm</span>
                </button>
              ) : null}
            </div>
          </form>
        </div>
      ) : (
        /* TAB 4: Change Own Admin Password */
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs max-w-lg space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Đổi mật khẩu Quản trị viên (Admin)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hãy đổi mật khẩu mặc định ngay khi đưa trung tâm vào hoạt động.
              </p>
            </div>
          </div>

          {pwdState.error ? (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {pwdState.error}
            </div>
          ) : null}
          {pwdState.success ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-semibold">
              {pwdState.success}
            </div>
          ) : null}

          <form action={pwdAction} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mật khẩu hiện tại
              </label>
              <input
                name="current_password"
                type="password"
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mật khẩu mới (tối thiểu 6 ký tự)
              </label>
              <input
                name="new_password"
                type="password"
                required
                minLength={6}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nhập lại mật khẩu mới
              </label>
              <input
                name="confirm_password"
                type="password"
                required
                minLength={6}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={pwdPending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              {pwdPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>Cập nhật mật khẩu Admin</span>
            </button>
          </form>
        </div>
      )}

      {/* MODAL 1: Provision New Teacher */}
      {showAddModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Cấp tài khoản Giáo viên mới
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Giáo viên nhận tài khoản là có thể tạo lớp, cấp tài khoản học
                  sinh và giảng dạy ngay.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addState.error ? (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {addState.error}
              </div>
            ) : null}

            {addState.provisioned ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2.5 text-xs">
                <p className="font-bold text-emerald-900">
                  ✓ Đã cấp tài khoản Giáo viên cho {addState.provisioned.fullName}!
                </p>
                <div className="bg-white rounded-lg p-2.5 border border-emerald-200 font-mono space-y-1">
                  <p>Email: {addState.provisioned.email}</p>
                  <p>Mật khẩu: {addState.provisioned.password}</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyHandover}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {copiedNew ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Đã sao chép tin nhắn!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Sao chép tin nhắn gửi Giáo viên</span>
                    </>
                  )}
                </button>
              </div>
            ) : null}

            <form action={addAction} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên Giáo viên *
                </label>
                <input
                  name="full_name"
                  required
                  placeholder="VD: Thầy Phạm Hoàng Nam"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email đăng nhập *
                </label>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="VD: nam.gv@trungtam.vn"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Mật khẩu khởi tạo *
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewPwd(generateFriendlyPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-600 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Ngẫu nhiên
                  </button>
                </div>
                <input
                  name="password"
                  required
                  minLength={6}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={addPending}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {addPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>Cấp tài khoản Giáo viên</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL 2: Reset Teacher Password */}
      {resetTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Đặt lại mật khẩu Giáo viên
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {resetTarget.full_name} ({resetTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetDoneMsg ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2.5 text-xs">
                <p className="font-bold text-emerald-900">{resetDoneMsg}</p>
                <button
                  type="button"
                  onClick={handleCopyReset}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {copiedReset ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Đã sao chép!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Sao chép mật khẩu gửi Giáo viên</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Mật khẩu mới
                    </label>
                    <button
                      type="button"
                      onClick={() => setResetPwd(generateFriendlyPassword())}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Ngẫu nhiên
                    </button>
                  </div>
                  <input
                    required
                    minLength={6}
                    value={resetPwd}
                    onChange={(e) => setResetPwd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  {isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>Xác nhận đặt lại mật khẩu</span>
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* MODAL 3: Delete Teacher Account */}
      {deleteTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => !isPending && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Xóa tài khoản Giáo viên?
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thao tác này không thể hoàn tác.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-rose-50/80 border border-rose-200 p-3.5 text-xs text-rose-900 leading-relaxed">
              Bạn sắp khóa & xóa tài khoản Giáo viên{" "}
              <strong>{deleteTarget.full_name}</strong> (
              <span className="font-mono">{deleteTarget.email}</span>). Giáo viên
              này sẽ mất quyền đăng nhập ngay lập tức và email sẽ được giải
              phóng để cấp lại nếu cần.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Xác nhận xóa tài khoản</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal 4: Provision Student Account */}
      {showAddStudentModal ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Cấp tài khoản Học sinh mới
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tài khoản Học sinh dùng email riêng và không trùng với Admin hay
                  Giáo viên.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddStudentModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addStudentState.error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addStudentState.error}</span>
              </div>
            ) : null}

            {addStudentState.provisioned ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-emerald-800 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đã cấp tài khoản Học sinh thành công!</span>
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  <p>
                    Họ tên: <strong>{addStudentState.provisioned.fullName}</strong>
                  </p>
                  <p>
                    Email:{" "}
                    <span className="font-mono">
                      {addStudentState.provisioned.email}
                    </span>
                  </p>
                  <p>
                    Mật khẩu:{" "}
                    <span className="font-mono font-bold text-emerald-800">
                      {addStudentState.provisioned.password}
                    </span>
                  </p>
                  <p>
                    Lớp học:{" "}
                    <strong>{addStudentState.provisioned.className}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyStudentHandover}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {copiedNewStudent ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedNewStudent
                      ? "Đã sao chép thông tin!"
                      : "Sao chép tin nhắn bàn giao"}
                  </span>
                </button>
              </div>
            ) : null}

            <form
              action={addStudentAction}
              onSubmit={() => {
                setTimeout(() => router.refresh(), 500);
              }}
              className="space-y-3.5"
            >
              <input
                type="hidden"
                name="class_name"
                value={
                  classes.find((c) => c.id === selectedStudentClassId)?.name ??
                  ""
                }
              />

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên Học sinh *
                </label>
                <input
                  type="text"
                  name="full_name"
                  required
                  placeholder="VD: Nguyễn Minh An"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email đăng nhập *
                </label>
                <input
                  type="email"
                  name="email"
                  required
                  placeholder="hocsinh@truonghoc.edu.vn"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Xếp vào lớp học (tùy chọn)
                </label>
                <select
                  name="class_id"
                  value={selectedStudentClassId}
                  onChange={(e) => setSelectedStudentClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:border-teal-500 focus:outline-none"
                >
                  <option value="">-- Chưa xếp lớp (tự nhập mã sau) --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.class_code}) - GV {c.teacher_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Mật khẩu khởi tạo *
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewStudentPwd(generateStudentPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Tạo ngẫu nhiên
                  </button>
                </div>
                <input
                  type="text"
                  name="password"
                  required
                  minLength={6}
                  value={newStudentPwd}
                  onChange={(e) => setNewStudentPwd(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddStudentModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={addStudentPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {addStudentPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  <span>Cấp tài khoản Học sinh</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal 5: Reset Student Password */}
      {resetStudentTarget ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Đặt lại mật khẩu Học sinh
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {resetStudentTarget.full_name} ({resetStudentTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetStudentTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetStudentDoneMsg ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-emerald-800">
                  {resetStudentDoneMsg}
                </p>
                <button
                  type="button"
                  onClick={handleCopyStudentReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {copiedStudentReset ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedStudentReset
                      ? "Đã sao chép!"
                      : "Sao chép mật khẩu mới"}
                  </span>
                </button>
              </div>
            ) : null}

            <form onSubmit={handleConfirmResetStudent} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Mật khẩu mới *
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetStudentPwd(generateStudentPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Tạo ngẫu nhiên
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={resetStudentPwd}
                  onChange={(e) => setResetStudentPwd(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetStudentTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5" />
                  )}
                  <span>Lưu mật khẩu mới</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal 6: Confirm Delete Student */}
      {deleteStudentTarget ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Xóa tài khoản Học sinh?
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thao tác này không thể hoàn tác.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteStudentTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-rose-50/80 border border-rose-200 p-3.5 text-xs text-rose-900 leading-relaxed">
              Bạn sắp khóa & xóa tài khoản Học sinh{" "}
              <strong>{deleteStudentTarget.full_name}</strong> (
              <span className="font-mono">{deleteStudentTarget.email}</span>).
              Học sinh này sẽ bị gỡ khỏi tất cả lớp học, mất quyền đăng nhập ngay
              lập tức và email được giải phóng.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteStudentTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmDeleteStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Xác nhận xóa tài khoản</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

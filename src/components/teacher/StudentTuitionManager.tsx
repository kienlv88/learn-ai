"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Loader2,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  createClassTuitionBatchAction,
  createTuitionRecordAction,
  deleteStudentAccountAction,
  deleteTuitionRecordAction,
  provisionStudentAccountAction,
  resetStudentPasswordAction,
  updateStudentContactAction,
  updateTuitionPaymentAction,
  type ProvisionStudentState,
} from "@/app/actions/teacher-students";

export type ManagedClassOption = {
  id: string;
  name: string;
  class_code: string;
};

export type TuitionItemView = {
  id: string;
  student_id: string;
  class_id: string | null;
  class_name: string | null;
  billing_period: string;
  amount_due: number;
  amount_paid: number;
  status: "unpaid" | "partial" | "paid";
  due_date: string | null;
  paid_at: string | null;
  note: string;
  created_at: string;
};

export type ManagedStudentRow = {
  studentId: string;
  fullName: string;
  email: string;
  createdAt: string;
  parentPhone: string;
  note: string;
  classes: Array<{ id: string; name: string; classCode: string; status: string }>;
  tuitionRecords: TuitionItemView[];
};

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.max(0, Math.round(amount)))}đ`;
}

function generateFriendlyPassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `Learn@${digits}`;
}

function getDefaultBillingPeriod(): string {
  const now = new Date();
  return `Tháng ${now.getMonth() + 1}/${now.getFullYear()}`;
}

export function StudentTuitionManager({
  classes,
  students,
}: {
  classes: ManagedClassOption[];
  students: ManagedStudentRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Filters
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [tuitionFilter, setTuitionFilter] = useState<string>("all");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Modal: Provision new student
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [provisionState, provisionAction, provisionPending] = useActionState<
    ProvisionStudentState,
    FormData
  >(provisionStudentAccountAction, {});
  const [newPwd, setNewPwd] = useState(() => generateFriendlyPassword());
  const [copiedHandover, setCopiedHandover] = useState(false);

  // Modal: Batch tuition for whole class
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchClassId, setBatchClassId] = useState(classes[0]?.id ?? "");
  const [batchPeriod, setBatchPeriod] = useState(() => getDefaultBillingPeriod());
  const [batchAmount, setBatchAmount] = useState("500000");
  const [batchDueDate, setBatchDueDate] = useState("");
  const [batchNote, setBatchNote] = useState("");

  // Modal: Add tuition for single student
  const [tuitionTarget, setTuitionTarget] = useState<ManagedStudentRow | null>(null);
  const [singleClassId, setSingleClassId] = useState("");
  const [singlePeriod, setSinglePeriod] = useState(() => getDefaultBillingPeriod());
  const [singleDue, setSingleDue] = useState("500000");
  const [singlePaid, setSinglePaid] = useState("0");
  const [singleDueDate, setSingleDueDate] = useState("");
  const [singleNote, setSingleNote] = useState("");

  // Modal: Reset student password
  const [resetTarget, setResetTarget] = useState<ManagedStudentRow | null>(null);
  const [resetPwd, setResetPwd] = useState(() => generateFriendlyPassword());
  const [resetDoneMsg, setResetDoneMsg] = useState<string | null>(null);
  const [copiedReset, setCopiedReset] = useState(false);

  // Modal: Edit student contact/note
  const [contactTarget, setContactTarget] = useState<ManagedStudentRow | null>(null);
  const [editPhone, setEditPhone] = useState("");
  const [editNote, setEditNote] = useState("");

  // Modal: Confirm permanent student account deletion
  const [deleteTarget, setDeleteTarget] = useState<ManagedStudentRow | null>(null);

  // Inline custom payment input per tuition record
  const [customPaidMap, setCustomPaidMap] = useState<Record<string, string>>({});

  // Compute per-student tuition summary + global KPIs
  const enrichedStudents = useMemo(() => {
    return students.map((s) => {
      const totalDue = s.tuitionRecords.reduce((sum, r) => sum + r.amount_due, 0);
      const totalPaid = s.tuitionRecords.reduce((sum, r) => sum + r.amount_paid, 0);
      const remaining = Math.max(0, totalDue - totalPaid);
      const overallStatus: "none" | "paid" | "partial" | "unpaid" =
        s.tuitionRecords.length === 0
          ? "none"
          : remaining === 0
            ? "paid"
            : totalPaid > 0
              ? "partial"
              : "unpaid";

      return { ...s, totalDue, totalPaid, remaining, overallStatus };
    });
  }, [students]);

  const kpis = useMemo(() => {
    const totalStudents = enrichedStudents.length;
    const totalCollected = enrichedStudents.reduce((s, x) => s + x.totalPaid, 0);
    const totalOutstanding = enrichedStudents.reduce((s, x) => s + x.remaining, 0);
    const unpaidStudents = enrichedStudents.filter((x) => x.remaining > 0).length;
    return { totalStudents, totalCollected, totalOutstanding, unpaidStudents };
  }, [enrichedStudents]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedStudents.filter((s) => {
      if (q) {
        const hit =
          s.fullName.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.parentPhone.toLowerCase().includes(q) ||
          s.note.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (classFilter !== "all") {
        if (classFilter === "unassigned") {
          if (s.classes.length > 0) return false;
        } else if (!s.classes.some((c) => c.id === classFilter)) {
          return false;
        }
      }
      if (tuitionFilter !== "all" && s.overallStatus !== tuitionFilter) {
        return false;
      }
      return true;
    });
  }, [classFilter, enrichedStudents, search, tuitionFilter]);

  function openSingleTuitionModal(st: ManagedStudentRow) {
    setTuitionTarget(st);
    setSingleClassId(st.classes[0]?.id ?? classes[0]?.id ?? "");
    setSinglePeriod(getDefaultBillingPeriod());
    setSingleDue("500000");
    setSinglePaid("0");
    setSingleDueDate("");
    setSingleNote("");
  }

  function openResetModal(st: ManagedStudentRow) {
    setResetTarget(st);
    setResetPwd(generateFriendlyPassword());
    setResetDoneMsg(null);
    setCopiedReset(false);
  }

  function openContactModal(st: ManagedStudentRow) {
    setContactTarget(st);
    setEditPhone(st.parentPhone);
    setEditNote(st.note);
  }

  async function handleCopyHandover() {
    if (!provisionState.provisioned) return;
    const p = provisionState.provisioned;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = p.classCode
      ? `Chào em ${p.fullName},\nCô/Thầy gửi thông tin tài khoản học tập trên Learn AI:\n• Link đăng nhập: ${origin}/login\n• Email: ${p.email}\n• Mật khẩu: ${p.password}\n• Lớp học: ${p.className}\n• Mã lớp: ${p.classCode}`
      : `Chào em ${p.fullName},\nCô/Thầy gửi thông tin tài khoản học tập trên Learn AI:\n• Link đăng nhập: ${origin}/login\n• Email: ${p.email}\n• Mật khẩu: ${p.password}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedHandover(true);
      setTimeout(() => setCopiedHandover(false), 2500);
    } catch {
      // ignore
    }
  }

  function handleCreateBatchTuition(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createClassTuitionBatchAction({
        classId: batchClassId,
        billingPeriod: batchPeriod,
        amountDue: Number(batchAmount) || 0,
        dueDate: batchDueDate || null,
        note: batchNote,
      });
      if (res.error) {
        setBannerMsg({ type: "err", text: res.error });
        return;
      }
      setShowBatchModal(false);
      setBannerMsg({
        type: "ok",
        text: `Đã tạo phiếu thu học phí "${batchPeriod}" cho ${res.createdCount ?? 0} học sinh trong lớp!`,
      });
      router.refresh();
    });
  }

  function handleCreateSingleTuition(e: React.FormEvent) {
    e.preventDefault();
    if (!tuitionTarget) return;
    startTransition(async () => {
      const res = await createTuitionRecordAction({
        studentId: tuitionTarget.studentId,
        classId: singleClassId || null,
        billingPeriod: singlePeriod,
        amountDue: Number(singleDue) || 0,
        amountPaid: Number(singlePaid) || 0,
        dueDate: singleDueDate || null,
        note: singleNote,
      });
      if (res.error) {
        setBannerMsg({ type: "err", text: res.error });
        return;
      }
      setExpandedStudentId(tuitionTarget.studentId);
      setTuitionTarget(null);
      setBannerMsg({
        type: "ok",
        text: `Đã thêm khoản học phí "${singlePeriod}" cho ${tuitionTarget.fullName}.`,
      });
      router.refresh();
    });
  }

  function handleMarkPayment(record: TuitionItemView, newPaid: number) {
    startTransition(async () => {
      const res = await updateTuitionPaymentAction(
        record.id,
        newPaid,
        record.amount_due
      );
      if (res.error) {
        setBannerMsg({ type: "err", text: res.error });
        return;
      }
      setBannerMsg({
        type: "ok",
        text:
          newPaid >= record.amount_due
            ? `Đã xác nhận đóng đủ học phí "${record.billing_period}"!`
            : `Đã cập nhật số tiền đã đóng: ${formatVnd(newPaid)}.`,
      });
      router.refresh();
    });
  }

  function handleDeleteTuition(recordId: string) {
    startTransition(async () => {
      const res = await deleteTuitionRecordAction(recordId);
      if (res.error) {
        setBannerMsg({ type: "err", text: res.error });
        return;
      }
      setBannerMsg({ type: "ok", text: "Đã xóa phiếu thu học phí." });
      router.refresh();
    });
  }

  function handleConfirmResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    startTransition(async () => {
      const res = await resetStudentPasswordAction(
        resetTarget.studentId,
        resetPwd
      );
      if (res.error) {
        setBannerMsg({ type: "err", text: res.error });
        return;
      }
      setResetDoneMsg(
        `Đã đặt lại mật khẩu mới cho ${resetTarget.fullName}: ${resetPwd}`
      );
    });
  }

  async function handleCopyResetMessage() {
    if (!resetTarget) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = `Chào em ${resetTarget.fullName},\nCô/Thầy đã đặt lại mật khẩu đăng nhập Learn AI cho em:\n• Link: ${origin}/login\n• Email: ${resetTarget.email}\n• Mật khẩu mới: ${resetPwd}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedReset(true);
      setTimeout(() => setCopiedReset(false), 2500);
    } catch {
      // ignore
    }
  }

  function handleSaveContact(e: React.FormEvent) {
    e.preventDefault();
    if (!contactTarget) return;
    startTransition(async () => {
      const res = await updateStudentContactAction(
        contactTarget.studentId,
        editPhone,
        editNote
      );
      if (res.error) {
        setBannerMsg({ type: "err", text: res.error });
        return;
      }
      setContactTarget(null);
      setBannerMsg({ type: "ok", text: "Đã cập nhật thông tin liên hệ & ghi chú." });
      router.refresh();
    });
  }

  function handleConfirmDeleteStudent() {
    if (!deleteTarget) return;
    const removedName = deleteTarget.fullName;
    startTransition(async () => {
      const res = await deleteStudentAccountAction(deleteTarget.studentId);
      if (res.error) {
        setBannerMsg({ type: "err", text: res.error });
        return;
      }
      setDeleteTarget(null);
      setBannerMsg({
        type: "ok",
        text: `Đã xóa vĩnh viễn tài khoản học sinh "${removedName}" và gỡ khỏi tất cả các lớp học.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tài khoản đã cấp
            </span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {kpis.totalStudents}
          </p>
          <p className="text-xs text-slate-400 mt-1">Học sinh đang quản lý</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Học phí đã thu
            </span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-emerald-600">
            {formatVnd(kpis.totalCollected)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Tổng số tiền đã xác nhận</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Còn phải thu
            </span>
            <Receipt className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-amber-600">
            {formatVnd(kpis.totalOutstanding)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Tổng công nợ học phí</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Chưa đóng đủ
            </span>
            <AlertCircle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-rose-600">
            {kpis.unpaidStudents}
          </p>
          <p className="text-xs text-slate-400 mt-1">Học sinh cần nhắc học phí</p>
        </div>
      </div>

      {bannerMsg ? (
        <div
          className={`rounded-2xl border p-4 flex items-center justify-between gap-3 text-xs sm:text-sm ${
            bannerMsg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {bannerMsg.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="font-medium">{bannerMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Toolbar: Search + Filters + Quick Actions */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, email, SĐT phụ huynh..."
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">Tất cả lớp học</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.class_code})
              </option>
            ))}
            <option value="unassigned">Chưa xếp lớp</option>
          </select>

          <select
            value={tuitionFilter}
            onChange={(e) => setTuitionFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">Mọi trạng thái học phí</option>
            <option value="paid">Đã đóng đủ</option>
            <option value="partial">Đóng một phần</option>
            <option value="unpaid">Chưa đóng</option>
            <option value="none">Chưa tạo phiếu thu</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {classes.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowBatchModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span>Tạo học phí cả lớp</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setNewPwd(generateFriendlyPassword());
              setShowProvisionModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span>Cấp tài khoản Học sinh</span>
          </button>
        </div>
      </div>

      {/* Students & Tuition Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              Không tìm thấy tài khoản học sinh nào phù hợp
            </p>
            <p className="text-xs text-slate-500">
              Nhấn nút <strong>Cấp tài khoản Học sinh</strong> ở trên để tạo tài
              khoản mới cho học viên.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredStudents.map((st) => {
              const isExpanded = expandedStudentId === st.studentId;
              return (
                <div key={st.studentId} className="p-4 sm:p-5 hover:bg-slate-50/50 transition">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Student Info */}
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm sm:text-base">
                          {st.fullName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold whitespace-nowrap">
                          Đã kích hoạt
                        </span>
                        {st.classes.length > 0 ? (
                          st.classes.map((c) => (
                            <Link
                              key={c.id}
                              href={`/teacher/classes/${c.id}`}
                              className="px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold whitespace-nowrap transition"
                            >
                              {c.name}
                            </Link>
                          ))
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-semibold whitespace-nowrap">
                            Chưa xếp lớp
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono text-slate-600">{st.email}</span>
                        {st.parentPhone ? (
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <Phone className="w-3 h-3 text-slate-400" />
                            PH: <strong>{st.parentPhone}</strong>
                          </span>
                        ) : null}
                        {st.note ? (
                          <span className="text-slate-500 italic">• {st.note}</span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openContactModal(st)}
                          className="text-indigo-600 hover:underline font-semibold cursor-pointer"
                        >
                          {st.parentPhone || st.note ? "Sửa liên hệ" : "+ Thêm SĐT PH / ghi chú"}
                        </button>
                      </div>
                    </div>

                    {/* Tuition Summary + Row Actions */}
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2 text-right min-w-[165px]">
                        <div className="flex items-center justify-end gap-1.5">
                          {st.overallStatus === "paid" ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold whitespace-nowrap">
                              Đã đóng đủ
                            </span>
                          ) : st.overallStatus === "partial" ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold whitespace-nowrap">
                              Đóng 1 phần
                            </span>
                          ) : st.overallStatus === "unpaid" ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold whitespace-nowrap">
                              Chưa đóng
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold whitespace-nowrap">
                              Chưa có phiếu
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-900 mt-1 whitespace-nowrap">
                          <span className="text-emerald-700">
                            {formatVnd(st.totalPaid)}
                          </span>{" "}
                          <span className="text-slate-400 font-normal">/</span>{" "}
                          {formatVnd(st.totalDue)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => openSingleTuitionModal(st)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Thu học phí</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openResetModal(st)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>Đặt lại MK</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedStudentId(isExpanded ? null : st.studentId)
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                      >
                        <span>Học phí ({st.tuitionRecords.length})</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(st)}
                        title={`Xóa tài khoản ${st.fullName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Xóa TK</span>
                      </button>
                    </div>
                  </div>

                  {/* Expanded Tuition Ledger for this Student */}
                  {isExpanded ? (
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                      {st.tuitionRecords.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Chưa có khoản học phí nào cho {st.fullName}. Bấm{" "}
                          <strong>+ Thu học phí</strong> để tạo kỳ thu mới.
                        </p>
                      ) : (
                        st.tuitionRecords.map((rec) => {
                          const rem = Math.max(0, rec.amount_due - rec.amount_paid);
                          const inputVal =
                            customPaidMap[rec.id] ?? String(rec.amount_paid);
                          return (
                            <div
                              key={rec.id}
                              className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-xs sm:text-sm text-slate-900">
                                    {rec.billing_period}
                                  </span>
                                  {rec.class_name ? (
                                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[11px] font-semibold">
                                      {rec.class_name}
                                    </span>
                                  ) : null}
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                                      rec.status === "paid"
                                        ? "bg-emerald-100 text-emerald-800"
                                        : rec.status === "partial"
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-rose-100 text-rose-800"
                                    }`}
                                  >
                                    {rec.status === "paid"
                                      ? "Đã đóng đủ"
                                      : rec.status === "partial"
                                        ? `Còn thiếu ${formatVnd(rem)}`
                                        : `Chưa đóng (${formatVnd(rec.amount_due)})`}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500">
                                  Phải đóng: <strong>{formatVnd(rec.amount_due)}</strong>{" "}
                                  • Đã đóng:{" "}
                                  <strong className="text-emerald-700">
                                    {formatVnd(rec.amount_paid)}
                                  </strong>
                                  {rec.due_date
                                    ? ` • Hạn: ${new Date(rec.due_date).toLocaleDateString("vi-VN")}`
                                    : ""}
                                  {rec.paid_at
                                    ? ` • Hoàn tất: ${new Date(rec.paid_at).toLocaleDateString("vi-VN")}`
                                    : ""}
                                  {rec.note ? ` • ${rec.note}` : ""}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <div className="inline-flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    step={10000}
                                    value={inputVal}
                                    onChange={(e) =>
                                      setCustomPaidMap((prev) => ({
                                        ...prev,
                                        [rec.id]: e.target.value,
                                      }))
                                    }
                                    className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                                  />
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() =>
                                      handleMarkPayment(
                                        rec,
                                        Number(inputVal) || 0
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                                  >
                                    Lưu tiền
                                  </button>
                                </div>

                                {rec.status !== "paid" ? (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() =>
                                      handleMarkPayment(rec, rec.amount_due)
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    <span>Đóng đủ</span>
                                  </button>
                                ) : null}

                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleDeleteTuition(rec.id)}
                                  title="Xóa phiếu thu này"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL 1: Provision New Student Account */}
      {showProvisionModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setShowProvisionModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Cấp tài khoản Học sinh mới
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tạo ngay không giới hạn tốc độ & tự động kích hoạt đăng nhập.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProvisionModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {provisionState.error ? (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {provisionState.error}
              </div>
            ) : null}

            {provisionState.provisioned ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2.5 text-xs">
                <p className="font-bold text-emerald-900">
                  ✓ Đã cấp tài khoản cho {provisionState.provisioned.fullName}!
                </p>
                <div className="bg-white rounded-lg p-2.5 border border-emerald-200 font-mono space-y-1">
                  <p>Email: {provisionState.provisioned.email}</p>
                  <p>Mật khẩu: {provisionState.provisioned.password}</p>
                  {provisionState.provisioned.classCode ? (
                    <p>Mã lớp: {provisionState.provisioned.classCode}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={handleCopyHandover}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {copiedHandover ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Đã sao chép tin nhắn!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Sao chép tin nhắn gửi Zalo</span>
                    </>
                  )}
                </button>
              </div>
            ) : null}

            <form action={provisionAction} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên học sinh *
                </label>
                <input
                  name="full_name"
                  required
                  placeholder="VD: Nguyễn Minh Khôi"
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
                  placeholder="VD: khoi.hs@lophoc.vn"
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
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 cursor-pointer"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Xếp vào lớp (tùy chọn)
                  </label>
                  <select
                    name="class_id"
                    defaultValue={classes[0]?.id ?? ""}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white"
                  >
                    <option value="">— Chưa xếp lớp —</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.class_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SĐT Phụ huynh (tùy chọn)
                  </label>
                  <input
                    name="parent_phone"
                    placeholder="VD: 0912345678"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú (tùy chọn)
                </label>
                <input
                  name="note"
                  placeholder="VD: Đóng học phí theo tháng, học ca tối T3-T5"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  name="auto_enroll"
                  type="checkbox"
                  defaultChecked
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Duyệt thẳng vào lớp đã chọn</span>
              </label>

              <button
                type="submit"
                disabled={provisionPending}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {provisionPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tạo tài khoản...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Cấp tài khoản Học sinh</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL 2: Batch Tuition Creation for Whole Class */}
      {showBatchModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setShowBatchModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Tạo phiếu thu học phí cho cả lớp
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tự động tạo 1 khoản học phí cho tất cả học sinh đã duyệt trong
                  lớp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBatchTuition} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chọn lớp học
                </label>
                <select
                  required
                  value={batchClassId}
                  onChange={(e) => setBatchClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.class_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kỳ thu học phí
                  </label>
                  <input
                    required
                    value={batchPeriod}
                    onChange={(e) => setBatchPeriod(e.target.value)}
                    placeholder="Tháng 12/2026"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số tiền (VNĐ)
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={10000}
                    value={batchAmount}
                    onChange={(e) => setBatchAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hạn đóng (tùy chọn)
                </label>
                <input
                  type="date"
                  value={batchDueDate}
                  onChange={(e) => setBatchDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú
                </label>
                <input
                  value={batchNote}
                  onChange={(e) => setBatchNote(e.target.value)}
                  placeholder="VD: 8 buổi / tháng"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Receipt className="w-4 h-4" />
                )}
                <span>Tạo phiếu thu cho cả lớp</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL 3: Add Single Tuition Record */}
      {tuitionTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setTuitionTarget(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Thêm khoản học phí — {tuitionTarget.fullName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tuitionTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTuitionTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSingleTuition} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lớp học
                </label>
                <select
                  value={singleClassId}
                  onChange={(e) => setSingleClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="">— Không gắn lớp cụ thể —</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.class_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kỳ thu học phí *
                </label>
                <input
                  required
                  value={singlePeriod}
                  onChange={(e) => setSinglePeriod(e.target.value)}
                  placeholder="VD: Tháng 12/2026"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phải đóng (VNĐ) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={10000}
                    value={singleDue}
                    onChange={(e) => setSingleDue(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đã đóng (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={singlePaid}
                    onChange={(e) => setSinglePaid(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hạn đóng (tùy chọn)
                </label>
                <input
                  type="date"
                  value={singleDueDate}
                  onChange={(e) => setSingleDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú (VD: Chuyển khoản VCB, miễn giảm...)
                </label>
                <input
                  value={singleNote}
                  onChange={(e) => setSingleNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Lưu khoản học phí</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL 4: Reset Student Password */}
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
                  Đặt lại mật khẩu Học sinh
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {resetTarget.fullName} ({resetTarget.email})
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
                  onClick={handleCopyResetMessage}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {copiedReset ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Đã sao chép tin nhắn!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Sao chép mật khẩu gửi Học sinh</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="space-y-3">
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
                      Tạo ngẫu nhiên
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

      {/* MODAL 5: Edit Parent Phone & Note */}
      {contactTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setContactTarget(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Thông tin liên hệ — {contactTarget.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setContactTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số điện thoại Phụ huynh
                </label>
                <input
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="VD: 0912345678"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú học viên / học phí
                </label>
                <textarea
                  rows={3}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="VD: Miễn giảm 10%, phụ huynh đóng cuối tháng..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="w-full px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {isPending ? "Đang lưu..." : "Lưu thông tin"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
      {/* MODAL 6: Confirm Permanent Student Account Deletion */}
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
                    Xóa vĩnh viễn tài khoản Học sinh?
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

            <div className="rounded-xl bg-rose-50/80 border border-rose-200 p-3.5 text-xs text-rose-900 leading-relaxed space-y-1">
              <p>
                Bạn sắp xóa tài khoản <strong>{deleteTarget.fullName}</strong> (
                <span className="font-mono">{deleteTarget.email}</span>).
              </p>
              <p className="text-rose-800">
                Học sinh sẽ ngay lập tức mất quyền đăng nhập, bị gỡ khỏi tất cả
                lớp học của bạn cùng toàn bộ phiếu thu học phí liên quan. Địa chỉ
                email sẽ được giải phóng nếu bạn cần cấp lại sau này.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmDeleteStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shadow-xs transition cursor-pointer"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Xác nhận xóa tài khoản</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

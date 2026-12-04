"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Scale,
  Send,
  X,
} from "lucide-react";
import { createAssignmentAction } from "@/app/actions/exams";
import type {
  AssignmentStatus,
  StandardQuestion,
} from "@/types/exam.types";

type SimpleClassOption = {
  id: string;
  name: string;
  subject: string;
  grade_level: string;
  class_code: string;
};

export function AssignModal({
  open,
  onClose,
  classes,
  initialQuestions,
  defaultTitle = "",
  defaultClassId,
}: {
  open: boolean;
  onClose: () => void;
  classes: SimpleClassOption[];
  initialQuestions: StandardQuestion[];
  defaultTitle?: string;
  defaultClassId?: string;
}) {
  const router = useRouter();

  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(() => {
    if (defaultClassId) return [defaultClassId];
    return classes[0] ? [classes[0].id] : [];
  });
  const [title, setTitle] = useState(
    defaultTitle ||
      `Bài kiểm tra ${initialQuestions[0]?.topic ?? "Tổng hợp"}`
  );
  const [description, setDescription] = useState(
    "Đọc kỹ đề bài trước khi làm. Hệ thống tự động tính giờ ngay khi bấm Bắt đầu."
  );
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(30);
  const [dueDateLocal, setDueDateLocal] = useState<string>(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T23:59`;
  });
  const [questions, setQuestions] =
    useState<StandardQuestion[]>(initialQuestions);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!open) return null;

  const totalPoints = Number(
    questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0).toFixed(2)
  );

  function toggleClass(id: string) {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleNormalizeTo10() {
    if (questions.length === 0) return;
    const perQuestion = Number((10 / questions.length).toFixed(2));
    setQuestions((prev) =>
      prev.map((q, idx) => ({
        ...q,
        points:
          idx === prev.length - 1
            ? Number((10 - perQuestion * (prev.length - 1)).toFixed(2))
            : perQuestion,
      }))
    );
  }

  async function handlePublish(status: AssignmentStatus) {
    setError(null);
    setSuccess(null);

    if (selectedClassIds.length === 0) {
      setError("Vui lòng chọn ít nhất 1 lớp học nhận bài.");
      return;
    }
    if (!title.trim()) {
      setError("Vui lòng nhập tiêu đề bài tập.");
      return;
    }

    setSubmitting(true);
    const dueDateIso = dueDateLocal
      ? new Date(dueDateLocal).toISOString()
      : null;

    const res = await createAssignmentAction({
      classIds: selectedClassIds,
      title: title.trim(),
      description: description.trim(),
      timeLimitMinutes: timeLimitMinutes > 0 ? timeLimitMinutes : null,
      dueDateIso,
      status,
      questions,
    });

    setSubmitting(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setSuccess(
      status === "published"
        ? `Đã xuất bản bài tập cho ${res.createdCount} lớp học thành công!`
        : "Đã lưu bản nháp bài tập!"
    );

    setTimeout(() => {
      router.push("/teacher/assignments");
      router.refresh();
    }, 900);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Cấu hình Giao bài tập
            </span>
            <h3 className="text-xl font-bold text-slate-900 mt-0.5">
              Xuất bản Đề bài cho Lớp học ({questions.length} câu • {totalPoints}{" "}
              điểm)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {success ? (
          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-700 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        ) : null}

        {/* Target classes */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Chọn lớp học nhận bài ({selectedClassIds.length} lớp đã chọn)
          </label>
          {classes.length === 0 ? (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Bạn chưa có lớp học nào. Vui lòng tạo lớp tại mục Lớp học trước khi
              giao bài!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
              {classes.map((cls) => {
                const checked = selectedClassIds.includes(cls.id);
                return (
                  <label
                    key={cls.id}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs cursor-pointer transition ${
                      checked
                        ? "border-indigo-600 bg-indigo-50/70 text-indigo-950"
                        : "border-slate-200 hover:border-slate-300 text-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleClass(cls.id)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{cls.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {cls.subject} • Khối {cls.grade_level} ({cls.class_code})
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Title & Description */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tiêu đề bài tập / bài kiểm tra
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Kiểm tra 15 phút — Chương 1 Hàm số"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hướng dẫn làm bài / Ghi chú
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Time limit & Due date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-600" />
              Thời gian làm bài (phút)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={300}
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1">
                {[15, 30, 45, 60].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTimeLimitMinutes(preset)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      timeLimitMinutes === preset
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {preset}p
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
              Hạn nộp bài (Due Date)
            </label>
            <input
              type="datetime-local"
              value={dueDateLocal}
              onChange={(e) => setDueDateLocal(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Points summary */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Tổng số câu: <strong>{questions.length} câu</strong> • Tổng điểm hiện
            tại: <strong className="text-indigo-700">{totalPoints} điểm</strong>
          </div>
          {totalPoints !== 10 ? (
            <button
              type="button"
              onClick={handleNormalizeTo10}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold transition cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              Chia đều thang 10 điểm
            </button>
          ) : null}
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={submitting || classes.length === 0}
            onClick={() => handlePublish("draft")}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            Lưu bản nháp
          </button>

          <button
            type="button"
            disabled={submitting || classes.length === 0}
            onClick={() => handlePublish("published")}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs sm:text-sm font-semibold shadow-sm transition cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang xuất bản...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Xuất bản & Giao cho lớp
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

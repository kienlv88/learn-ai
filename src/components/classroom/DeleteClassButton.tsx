"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { deleteClassAction } from "@/app/actions/classroom";

export function DeleteClassButton({
  classId,
  classNameTitle,
  classCode,
  compact = false,
  redirectToTeacherHome = false,
}: {
  classId: string;
  classNameTitle: string;
  classCode: string;
  compact?: boolean;
  redirectToTeacherHome?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleConfirmDelete() {
    setError(null);
    startTransition(async () => {
      const res = await deleteClassAction(classId);
      if (res.error) {
        setError(res.error);
        return;
      }
      setOpen(false);
      if (redirectToTeacherHome) {
        router.push("/teacher");
      }
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Xóa lớp học này"
        className={
          compact
            ? "inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
            : "inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
        }
      >
        <Trash2 className={compact ? "w-3.5 h-3.5 shrink-0" : "w-4 h-4 shrink-0"} />
        <span>Xóa lớp</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => !isPending && setOpen(false)}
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
                    Xác nhận xóa lớp học?
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thao tác này không thể hoàn tác.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-rose-50/80 border border-rose-200 p-3.5 text-xs text-rose-900 leading-relaxed space-y-1">
              <p>
                Bạn sắp xóa lớp <strong>{classNameTitle}</strong> (mã{" "}
                <strong className="font-mono">{classCode}</strong>).
              </p>
              <p className="text-rose-800">
                Toàn bộ danh sách học sinh trong lớp, bài tập đã giao, bài nộp,
                tài liệu và lịch sử điểm danh của lớp này sẽ bị xóa vĩnh viễn.
                (Tài khoản học sinh và câu hỏi trong Thư viện chung vẫn được giữ
                nguyên.)
              </p>
            </div>

            {error ? (
              <p className="text-xs text-red-600 font-medium">{error}</p>
            ) : null}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmDelete}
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
                    <span>Xác nhận xóa lớp</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

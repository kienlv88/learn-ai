"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, UserMinus, X } from "lucide-react";
import { removeStudentFromClassAction } from "@/app/actions/classroom";

export function RemoveStudentButton({
  memberId,
  classId,
  studentName,
}: {
  memberId: string;
  classId: string;
  studentName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleConfirmRemove() {
    setError(null);
    startTransition(async () => {
      const res = await removeStudentFromClassAction(memberId, classId);
      if (res.error) {
        setError(res.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Xóa ${studentName} khỏi lớp`}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200/80 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
      >
        <UserMinus className="w-3.5 h-3.5 shrink-0" />
        <span>Xóa</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => !isPending && setOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Xóa học sinh khỏi lớp?
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Học sinh <strong>{studentName}</strong> sẽ không còn truy cập
                    được tài liệu, bài tập và phòng học của lớp này.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error ? (
              <p className="text-xs text-red-600 font-medium">{error}</p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmRemove}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap transition cursor-pointer"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <UserMinus className="w-3.5 h-3.5 shrink-0" />
                    <span>Xóa khỏi lớp</span>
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

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, RefreshCw, ShieldAlert } from "lucide-react";

export function PendingApprovalNotice({
  mode,
  studentName,
  targetLabel = "không gian lớp học này",
}: {
  mode: "pending" | "not_member";
  studentName: string;
  targetLabel?: string;
}) {
  const router = useRouter();
  const isPending = mode === "pending";

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200/90 shadow-sm p-8 text-center space-y-6">
        <div
          className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
            isPending
              ? "bg-amber-50 text-amber-600 ring-1 ring-amber-200"
              : "bg-rose-50 text-rose-600 ring-1 ring-rose-200"
          }`}
        >
          {isPending ? (
            <Clock className="w-8 h-8" />
          ) : (
            <ShieldAlert className="w-8 h-8" />
          )}
        </div>

        <div className="space-y-2">
          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
              isPending
                ? "bg-amber-100 text-amber-800"
                : "bg-rose-100 text-rose-800"
            }`}
          >
            {isPending ? "Đang chờ Giáo viên phê duyệt" : "Chưa tham gia lớp học"}
          </span>

          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {isPending
              ? "Yêu cầu vào lớp của bạn đang chờ duyệt"
              : `Bạn chưa có quyền truy cập ${targetLabel}`}
          </h1>

          <p className="text-sm text-slate-600 leading-relaxed">
            {isPending ? (
              <>
                Xin chào <strong>{studentName}</strong>, yêu cầu tham gia lớp của
                bạn đã được gửi tới Giáo viên. Ngay khi Giáo viên nhấn{" "}
                <strong>Duyệt</strong>, bạn sẽ truy cập được tài liệu, bài tập và
                phòng học trực tuyến.
              </>
            ) : (
              <>
                Tài khoản <strong>{studentName}</strong> chưa là thành viên chính
                thức của {targetLabel}. Vui lòng quay lại bảng điều khiển để nhập
                mã lớp hoặc quét mã QR mời từ Giáo viên.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.refresh()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span>Kiểm tra lại trạng thái</span>
          </button>

          <Link
            href="/student"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shadow-sm transition"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Về Lớp học của tôi</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

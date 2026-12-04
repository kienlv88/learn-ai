"use client";

import { useActionState, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  UserPlus,
} from "lucide-react";
import {
  provisionStudentAccountAction,
  type ProvisionStudentState,
} from "@/app/actions/teacher-students";

function generateFriendlyPassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `Learn@${digits}`;
}

export function ProvisionStudentCard({
  classId,
  classCode,
  classNameTitle,
}: {
  classId: string;
  classCode: string;
  classNameTitle: string;
}) {
  const [state, formAction, isPending] = useActionState<
    ProvisionStudentState,
    FormData
  >(provisionStudentAccountAction, {});

  const [password, setPassword] = useState<string>(() =>
    generateFriendlyPassword()
  );
  const [copied, setCopied] = useState(false);

  async function handleCopyHandoverMessage() {
    if (!state.provisioned) return;
    const p = state.provisioned;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const loginUrl = `${origin}/login`;
    const joinUrl = `${origin}/student?join=${encodeURIComponent(p.classCode)}`;

    const message = p.enrolled
      ? `Chào em ${p.fullName},\nCô/Thầy gửi thông tin tài khoản học tập trên nền tảng Learn AI:\n• Link đăng nhập: ${loginUrl}\n• Email: ${p.email}\n• Mật khẩu: ${p.password}\n• Lớp học: ${p.className} (đã được xếp sẵn vào lớp)\n\nEm đăng nhập để xem tài liệu, làm bài tập và vào phòng học trực tuyến nhé!`
      : `Chào em ${p.fullName},\nCô/Thầy gửi thông tin tài khoản học tập trên nền tảng Learn AI:\n• Link đăng nhập: ${loginUrl}\n• Email: ${p.email}\n• Mật khẩu: ${p.password}\n• Lớp học: ${p.className}\n• Mã tham gia lớp: ${p.classCode}\n• Link vào lớp nhanh: ${joinUrl}\n\nEm đăng nhập rồi nhập mã lớp ${p.classCode} để tham gia lớp học nhé!`;

    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-indigo-200/80 p-6 shadow-sm space-y-4">
      <div className="flex items-start gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
          <UserPlus className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Cấp tài khoản Học sinh
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Tạo tài khoản cho học viên mới đăng ký và lấy tin nhắn gửi kèm mã lớp{" "}
            <strong className="font-mono text-indigo-700">{classCode}</strong>.
          </p>
        </div>
      </div>

      {state.error ? (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{state.error}</span>
        </div>
      ) : null}

      {state.provisioned ? (
        <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-4 space-y-3">
          <div className="flex items-start gap-2 text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold">
                Đã cấp tài khoản cho {state.provisioned.fullName}!
              </p>
              <p className="text-emerald-800 mt-0.5">
                {state.provisioned.enrolled
                  ? "Học sinh đã được xếp thẳng vào danh sách lớp."
                  : `Gửi email, mật khẩu và mã lớp ${state.provisioned.classCode} cho học sinh.`}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-emerald-200/80 p-3 text-xs space-y-1.5 font-mono text-slate-700">
            <p>
              <span className="text-slate-400">Email:</span>{" "}
              <strong className="text-slate-900">
                {state.provisioned.email}
              </strong>
            </p>
            <p>
              <span className="text-slate-400">Mật khẩu:</span>{" "}
              <strong className="text-slate-900">
                {state.provisioned.password}
              </strong>
            </p>
            <p>
              <span className="text-slate-400">Mã lớp:</span>{" "}
              <strong className="text-indigo-700">
                {state.provisioned.classCode}
              </strong>
            </p>
          </div>

          {state.provisioned.note ? (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              {state.provisioned.note}
            </p>
          ) : null}

          <button
            type="button"
            onClick={handleCopyHandoverMessage}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap transition cursor-pointer shadow-xs"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Đã sao chép tin nhắn gửi Zalo / Messenger!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>Sao chép tin nhắn gửi Học sinh</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      <form action={formAction} className="space-y-3">
        <input type="hidden" name="class_id" value={classId} />
        <input type="hidden" name="class_code" value={classCode} />
        <input type="hidden" name="class_name" value={classNameTitle} />

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Họ và tên học sinh
          </label>
          <input
            name="full_name"
            type="text"
            required
            placeholder="VD: Nguyễn Minh Khôi"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Email đăng nhập
          </label>
          <input
            name="email"
            type="email"
            required
            placeholder="VD: khoi.hs@lophoc.vn"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <KeyRound className="w-3.5 h-3.5 text-slate-400" />
              Mật khẩu khởi tạo
            </label>
            <button
              type="button"
              onClick={() => setPassword(generateFriendlyPassword())}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Đổi mật khẩu ngẫu nhiên
            </button>
          </div>
          <input
            name="password"
            type="text"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <label className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 cursor-pointer">
          <input
            name="auto_enroll"
            type="checkbox"
            defaultChecked
            className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span className="text-xs text-slate-600 leading-snug">
            <strong className="text-slate-800">
              Xếp thẳng vào lớp & duyệt luôn
            </strong>{" "}
            (bỏ chọn nếu bạn muốn học sinh tự nhập mã lớp{" "}
            <span className="font-mono font-semibold">{classCode}</span>).
          </span>
        </label>

        <button
          type="submit"
          disabled={isPending}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-xs transition cursor-pointer"
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Đang tạo tài khoản...</span>
            </>
          ) : (
            <>
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Cấp tài khoản Học sinh</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}

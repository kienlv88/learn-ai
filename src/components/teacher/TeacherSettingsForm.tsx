"use client";

import { useActionState, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import {
  changeTeacherPasswordAction,
  updateTeacherNameAction,
  type SettingsActionState,
} from "@/app/actions/teacher-settings";

export function TeacherSettingsForm({
  initialFullName,
  email,
  centerAiReady,
}: {
  initialFullName: string;
  email: string;
  centerAiReady: boolean;
}) {
  // 1. Profile Name State
  const [nameState, nameAction, namePending] = useActionState<
    SettingsActionState,
    FormData
  >(updateTeacherNameAction, {});

  // 2. Password Change State
  const [pwdState, pwdAction, pwdPending] = useActionState<
    SettingsActionState,
    FormData
  >(changeTeacherPasswordAction, {});
  const [showPasswords, setShowPasswords] = useState(false);

  return (
    <div className="space-y-6">
      {/* Center AI Status Banner (Managed by Admin) */}
      <div
        className={`rounded-2xl border p-4 flex items-center gap-3 text-xs sm:text-sm ${
          centerAiReady
            ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
            : "bg-amber-50/80 border-amber-200 text-amber-900"
        }`}
      >
        <Sparkles
          className={`w-5 h-5 shrink-0 ${
            centerAiReady ? "text-emerald-600" : "text-amber-600"
          }`}
        />
        <div>
          <p className="font-bold">
            {centerAiReady
              ? "Hệ thống AI Trung tâm đã được Quản trị viên (Admin) cấu hình sẵn sàng"
              : "Chức năng AI đang chờ Quản trị viên (Admin) cấu hình API Key chung"}
          </p>
          <p className="text-xs opacity-85 mt-0.5">
            Giáo viên không cần tự cấu hình API Key — toàn bộ tính năng AI Sinh
            đề, Chấm bài viết tay & Phân tích học sinh dùng chung cấu hình từ
            Trung tâm.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Teacher Profile Name */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Thông tin & Tên hiển thị Giáo viên
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tên này sẽ hiển thị trên thanh điều hướng, phòng học trực tuyến
                và tin nhắn gửi học sinh.
              </p>
            </div>
          </div>

          {nameState.error ? (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{nameState.error}</span>
            </div>
          ) : null}

          {nameState.success ? (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{nameState.success}</span>
            </div>
          ) : null}

          <form action={nameAction} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email tài khoản (không thay đổi)
              </label>
              <input
                type="email"
                value={email}
                disabled
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500 cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="teacher-full-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tên hiển thị Giáo viên
              </label>
              <input
                id="teacher-full-name"
                name="full_name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                defaultValue={initialFullName}
                placeholder="VD: Cô Nguyễn Minh Anh / Thầy Trần Văn Hùng"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={namePending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-xs transition cursor-pointer"
            >
              {namePending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 shrink-0" />
                  <span>Lưu tên Giáo viên</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Card 2: Change Teacher Password */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Đổi mật khẩu tài khoản
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nên đổi mật khẩu định kỳ và sử dụng tối thiểu 6 ký tự khó
                  đoán.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Ẩn</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Hiện</span>
                </>
              )}
            </button>
          </div>

          {pwdState.error ? (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{pwdState.error}</span>
            </div>
          ) : null}

          {pwdState.success ? (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{pwdState.success}</span>
            </div>
          ) : null}

          <form action={pwdAction} className="space-y-3.5">
            <div>
              <label
                htmlFor="current-pwd"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mật khẩu hiện tại
              </label>
              <input
                id="current-pwd"
                name="current_password"
                type={showPasswords ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="Nhập mật khẩu đang sử dụng"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="new-pwd"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Mật khẩu mới
                </label>
                <input
                  id="new-pwd"
                  name="new_password"
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-pwd"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nhập lại mật khẩu mới
                </label>
                <input
                  id="confirm-pwd"
                  name="confirm_password"
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Nhập lại khớp mật khẩu mới"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={pwdPending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-xs transition cursor-pointer"
            >
              {pwdPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Đang cập nhật...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Cập nhật mật khẩu</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

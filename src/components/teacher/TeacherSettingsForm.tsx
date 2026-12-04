"use client";

import { useActionState, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import {
  changeTeacherPasswordAction,
  saveTeacherGeminiKeyAction,
  testTeacherGeminiKeyAction,
  updateTeacherNameAction,
  type SettingsActionState,
} from "@/app/actions/teacher-settings";

export function TeacherSettingsForm({
  initialFullName,
  email,
  initialHasKey,
  initialMaskedKey,
  hasServerEnvKey,
}: {
  initialFullName: string;
  email: string;
  initialHasKey: boolean;
  initialMaskedKey: string;
  hasServerEnvKey: boolean;
}) {
  // 1. Profile Name State
  const [nameState, nameAction, namePending] = useActionState<
    SettingsActionState,
    FormData
  >(updateTeacherNameAction, {});

  // 2. Gemini API Key State
  const [apiState, apiAction, apiPending] = useActionState<
    SettingsActionState,
    FormData
  >(saveTeacherGeminiKeyAction, {
    hasKey: initialHasKey,
    maskedKey: initialMaskedKey,
  });
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const effectiveHasKey = apiState.hasKey ?? initialHasKey;
  const effectiveMaskedKey = apiState.maskedKey ?? initialMaskedKey;

  async function handleTestApiKey() {
    setTestingApi(true);
    setTestResult(null);
    try {
      const res = await testTeacherGeminiKeyAction(apiKeyInput);
      setTestResult(res);
    } catch {
      setTestResult({
        ok: false,
        message: "Không thể kết nối tới máy chủ để kiểm tra API Key.",
      });
    } finally {
      setTestingApi(false);
    }
  }

  // 3. Password Change State
  const [pwdState, pwdAction, pwdPending] = useActionState<
    SettingsActionState,
    FormData
  >(changeTeacherPasswordAction, {});
  const [showPasswords, setShowPasswords] = useState(false);

  return (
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
              Tên này sẽ hiển thị trên thanh điều hướng, phòng học trực tuyến và
              tin nhắn gửi học sinh.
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
                Nên đổi mật khẩu định kỳ và sử dụng tối thiểu 6 ký tự khó đoán.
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

      {/* Card 3: Gemini AI API Key Configuration (Full width) */}
      <div className="lg:col-span-2 bg-white rounded-2xl border border-indigo-200/80 p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cấu hình Gemini API Key riêng của Giáo viên
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                API Key được lưu bảo mật trong schema riêng trên máy chủ (không
                bao giờ gửi ra trình duyệt) và tự động dùng cho{" "}
                <strong>AI Sinh đề</strong>, <strong>AI Chấm bài viết tay</strong>{" "}
                và <strong>Phân tích Học sinh</strong> của các lớp bạn phụ trách.
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {effectiveHasKey ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Đang dùng Key riêng ({effectiveMaskedKey})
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
              htmlFor="gemini-api-key"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Google Gemini API Key mới (lấy tại Google AI Studio)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="gemini-api-key"
                name="gemini_api_key"
                type={showApiKey ? "text" : "password"}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  effectiveHasKey
                    ? "Nhập API Key mới nếu bạn muốn thay thế key hiện tại..."
                    : "Dán Gemini API Key (bắt đầu bằng AIza...)"
                }
                className="w-full rounded-xl border border-slate-300 pl-10 pr-10 py-2.5 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-xs transition cursor-pointer"
            >
              {apiPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 shrink-0" />
                  <span>Lưu API Key</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={testingApi}
              onClick={handleTestApiKey}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer"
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
                <span>Xóa Key riêng</span>
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}

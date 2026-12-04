"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  User,
  UserPlus,
} from "lucide-react";
import { signUpAction, type AuthActionState } from "@/app/actions/auth";
import type { UserRole } from "@/types/database.types";

const initialState: AuthActionState = {};

export function RegisterForm({ defaultRole }: { defaultRole?: UserRole }) {
  const [state, formAction, isPending] = useActionState(
    signUpAction,
    initialState
  );
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    defaultRole === "teacher" ? "teacher" : "student"
  );
  const [showPassword, setShowPassword] = useState(false);

  if (state.requiresEmailConfirmation && state.successMessage) {
    return (
      <div className="text-center space-y-4 py-3">
        <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Kiểm tra hộp thư của bạn
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          {state.successMessage}
        </p>
        <div className="pt-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-5 py-2.5 text-sm transition"
          >
            Quay lại trang Đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="role" value={selectedRole} />

      {state.error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{state.error}</span>
        </div>
      ) : null}

      <div>
        <span className="block text-sm font-medium text-slate-700 mb-2">
          Chọn vai trò của bạn
        </span>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setSelectedRole("teacher")}
            className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition cursor-pointer ${
              selectedRole === "teacher"
                ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${
                selectedRole === "teacher"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="font-semibold text-sm text-slate-900">
              Giáo viên
            </span>
            <span className="text-xs text-slate-500 mt-0.5">
              Tạo lớp, ngân hàng đề & giao bài
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedRole("student")}
            className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition cursor-pointer ${
              selectedRole === "student"
                ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/20"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${
                selectedRole === "student"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              <GraduationCap className="w-4 h-4" />
            </div>
            <span className="font-semibold text-sm text-slate-900">
              Học sinh
            </span>
            <span className="text-xs text-slate-500 mt-0.5">
              Tham gia lớp & làm bài tập
            </span>
          </button>
        </div>
      </div>

      <div>
        <label
          htmlFor="full_name"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Họ và tên
        </label>
        <div className="relative">
          <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="full_name"
            name="full_name"
            type="text"
            required
            minLength={2}
            placeholder={
              selectedRole === "teacher"
                ? "Nguyễn Văn A (Giáo viên Toán)"
                : "Trần Thị B"
            }
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Email
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="ban@truonghoc.edu.vn"
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Mật khẩu
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              placeholder="Ít nhất 6 ký tự"
              className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="confirm_password"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Nhập lại mật khẩu
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="confirm_password"
              name="confirm_password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              placeholder="Nhập lại mật khẩu"
              className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className={`w-full inline-flex items-center justify-center gap-2 rounded-xl text-white font-semibold py-2.5 px-4 text-sm shadow-sm transition cursor-pointer ${
          selectedRole === "teacher"
            ? "bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400"
            : "bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400"
        }`}
      >
        {isPending ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Đang khởi tạo tài khoản...
          </>
        ) : (
          <>
            <UserPlus className="w-4 h-4" />
            Đăng ký tài khoản{" "}
            {selectedRole === "teacher" ? "Giáo viên" : "Học sinh"}
          </>
        )}
      </button>

      <p className="text-center text-sm text-slate-600 pt-2">
        Đã có tài khoản?{" "}
        <Link
          href="/login"
          className="font-semibold text-indigo-600 hover:text-indigo-700"
        >
          Đăng nhập
        </Link>
      </p>
    </form>
  );
}

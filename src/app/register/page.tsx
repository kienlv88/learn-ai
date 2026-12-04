import Link from "next/link";
import { LockKeyhole, LogIn } from "lucide-react";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { BrandLogo } from "@/components/brand/BrandLogo";
import type { UserRole } from "@/types/database.types";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const allowPublicSignup =
    process.env.NEXT_PUBLIC_ALLOW_PUBLIC_SIGNUP === "true";

  if (!allowPublicSignup) {
    return (
      <div className="min-h-screen flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-indigo-50/70 via-slate-50 to-slate-100">
        <div className="sm:mx-auto sm:w-full sm:max-w-md flex flex-col items-center">
          <BrandLogo href="/" size="lg" />
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-6 shadow-sm rounded-3xl border border-slate-200/80 sm:px-8 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center ring-1 ring-indigo-100">
              <LockKeyhole className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-bold text-slate-900">
                Tài khoản do Giáo viên cấp trực tiếp
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Nền tảng <strong>Learn AI</strong> đang vận hành ở chế độ lớp học
                riêng tư. Học sinh muốn đăng ký học vui lòng liên hệ trực tiếp{" "}
                <strong>Giáo viên</strong> để được cấp tài khoản đăng nhập và nhận{" "}
                <strong>Mã lớp học</strong>.
              </p>
            </div>

            <div className="pt-2">
              <Link
                href="/login"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-bold whitespace-nowrap shadow-sm transition"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Đã có tài khoản? Đăng nhập ngay</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const params = await searchParams;
  const defaultRole: UserRole | undefined =
    params.role === "teacher"
      ? "teacher"
      : params.role === "student"
        ? "student"
        : undefined;

  return (
    <div className="min-h-screen flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-indigo-50/70 via-slate-50 to-slate-100">
      <div className="sm:mx-auto sm:w-full sm:max-w-lg flex flex-col items-center">
        <BrandLogo href="/" size="lg" />

        <h1 className="mt-6 text-center text-2xl font-bold tracking-tight text-slate-900">
          Tạo tài khoản Learn AI mới
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Chọn đúng vai trò để truy cập bảng điều khiển Giáo viên hoặc Học sinh
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="bg-white py-8 px-6 shadow-sm rounded-2xl border border-slate-200/80 sm:px-8">
          <RegisterForm defaultRole={defaultRole} />
        </div>
      </div>
    </div>
  );
}

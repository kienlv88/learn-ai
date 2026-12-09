import { RegisterForm } from "@/components/auth/RegisterForm";
import { BrandLogo } from "@/components/brand/BrandLogo";
import type { UserRole } from "@/types/database.types";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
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
        <BrandLogo href="/gioi-thieu" size="lg" />

        <h1 className="mt-6 text-center text-2xl font-bold tracking-tight text-slate-900">
          Tạo tài khoản Learn AI mới
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Lựa chọn đúng vai trò Giáo viên hoặc Học sinh để hệ thống phân quyền
          chức năng phù hợp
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

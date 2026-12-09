import { LoginForm } from "@/components/auth/LoginForm";
import { BrandLogo } from "@/components/brand/BrandLogo";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="min-h-screen flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-indigo-50/70 via-slate-50 to-slate-100">
      <div className="sm:mx-auto sm:w-full sm:max-w-md flex flex-col items-center">
        <BrandLogo href="/gioi-thieu" size="lg" />

        <h1 className="mt-6 text-center text-2xl font-bold tracking-tight text-slate-900">
          Đăng nhập vào Learn AI
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Hệ thống tự động điều hướng theo vai trò Giáo viên hoặc Học sinh
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm rounded-2xl border border-slate-200/80 sm:px-8">
          <LoginForm nextPath={params.next} initialError={params.error} />
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import {
  BookOpen,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Users,
  ClipboardCheck,
  BarChart3,
} from "lucide-react";
import { getCurrentProfile } from "@/lib/auth";
import { getDashboardPathByRole } from "@/lib/supabase/proxy";
import { signOutAction } from "@/app/actions/auth";
import { BrandLogo } from "@/components/brand/BrandLogo";

export default async function HomePage() {
  const profile = await getCurrentProfile();
  const dashboardHref = profile ? getDashboardPathByRole(profile.role) : null;
  const allowPublicSignup =
    process.env.NEXT_PUBLIC_ALLOW_PUBLIC_SIGNUP === "true";

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-indigo-50/70 via-white to-slate-50">
      <header className="border-b border-slate-200/80 bg-white/85 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <BrandLogo href="/" size="md" />

          <div className="flex items-center gap-2.5 shrink-0">
            {profile && dashboardHref ? (
              <>
                <span className="hidden md:inline-flex items-center gap-1.5 text-sm text-slate-600 whitespace-nowrap shrink-0">
                  Xin chào,{" "}
                  <strong className="text-slate-900 whitespace-nowrap">
                    {profile.full_name}
                  </strong>
                  <span
                    className={`ml-1 px-2.5 py-0.5 text-xs font-bold rounded-full whitespace-nowrap shrink-0 ${
                      profile.role === "teacher"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {profile.role === "teacher" ? "Giáo viên" : "Học sinh"}
                  </span>
                </span>
                <Link
                  href={dashboardHref}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition shadow-sm"
                >
                  <span>Vào Dashboard</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
                <form action={signOutAction} className="shrink-0">
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                  >
                    Đăng xuất
                  </button>
                </form>
              </>
            ) : allowPublicSignup ? (
              <>
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-xl text-slate-700 hover:bg-slate-100 text-sm font-semibold whitespace-nowrap shrink-0 transition"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition shadow-sm"
                >
                  <span>Đăng ký ngay</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition shadow-sm"
              >
                <span>Đăng nhập lớp học</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-semibold mb-6 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Learn AI — Lớp học Trực tuyến & Trợ giảng AI thế hệ mới</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Kết nối <span className="text-indigo-600">Giáo viên</span> &{" "}
            <span className="text-emerald-600">Học sinh</span> trên nền tảng{" "}
            <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 bg-clip-text text-transparent">
              Learn AI
            </span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed">
            Quản lý lớp học bằng mã QR, tương tác trực tiếp trong phòng học mô
            phỏng, sinh đề & chấm bài tự luận viết tay bằng AI và phân tích lộ
            trình học tập cá nhân hóa cho từng học sinh.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            {profile && dashboardHref ? (
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-semibold whitespace-nowrap shadow-md shadow-indigo-600/20 transition"
              >
                <span>
                  {profile.role === "teacher"
                    ? "Đi tới Không gian Giáo viên"
                    : "Đi tới Lớp học của tôi"}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
            ) : allowPublicSignup ? (
              <>
                <Link
                  href="/register?role=teacher"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-semibold whitespace-nowrap shadow-md shadow-indigo-600/20 transition"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Bắt đầu với vai trò Giáo viên</span>
                </Link>
                <Link
                  href="/register?role=student"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold whitespace-nowrap shadow-sm transition"
                >
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <span>Tham gia với vai trò Học sinh</span>
                </Link>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-semibold whitespace-nowrap shadow-md shadow-indigo-600/20 transition"
                >
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <span>Đăng nhập vào lớp học</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
                <p className="text-xs text-slate-500">
                  Học viên sử dụng tài khoản và mã lớp học do Giáo viên cấp để tham gia.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-lg">
              Phòng học Ảo & Mô phỏng Tương tác
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Điểm danh trực tiếp, gọi học sinh phát biểu trên bục giảng, trình
              chiếu ảnh vở bài tập lên bảng thông minh kết hợp Video WebRTC.
            </p>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-lg">
              AI Sinh đề & Chấm bài Viết tay
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Tạo đề trắc nghiệm & tự luận chuẩn cấu trúc chỉ trong vài giây, tự
              động đọc chữ viết tay/công thức từ ảnh chụp và chấm điểm chi tiết.
            </p>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-lg">
              Phân tích Năng lực Cá nhân hóa
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Theo dõi xu hướng điểm số, phát hiện chuyên đề còn hổng và đề xuất
              lộ trình ôn tập riêng cho từng học sinh trong lớp.
            </p>
          </div>
        </div>

        <div className="mt-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Learn AI • Bảo mật xác thực SSR với Supabase Auth & PostgreSQL
            Row-Level Security
          </span>
        </div>
      </main>
    </div>
  );
}

import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Headphones,
  MessageCircle,
  MonitorPlay,
  PhoneCall,
  Presentation,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { getCurrentProfile } from "@/lib/auth";
import { BrandLogo } from "@/components/brand/BrandLogo";

export default async function AboutFeaturesPage() {
  const profile = await getCurrentProfile();
  const dashboardHref =
    profile?.role === "admin"
      ? "/admin"
      : profile?.role === "teacher"
        ? "/teacher"
        : profile?.role === "student"
          ? "/student"
          : "/login";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-indigo-50/40 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <BrandLogo href="/gioi-thieu" size="md" />

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="tel:0988442977"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition"
            >
              <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
              <span>Hotline: 0988 442 977</span>
            </a>

            <Link
              href={dashboardHref}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{profile ? "Quay lại Bảng điều khiển" : "Đăng nhập hệ thống"}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        {/* Hero Section */}
        <section className="text-center max-w-4xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            Nền tảng Dạy học Trực tuyến & Quản lý Trung tâm tích hợp AI
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Learn AI — Học thông minh,{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-cyan-600">
              Kiến tạo tương lai
            </span>
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl mx-auto">
            Giải pháp trọn gói giúp Trung tâm và Giáo viên tổ chức lớp học trực
            tuyến tương tác như lớp học thật, soạn đề & tạo bài giảng PowerPoint
            bằng AI, chấm bài tự luận viết tay và quản lý học sinh – học phí tập
            trung trên một nền tảng web duy nhất.
          </p>
        </section>

        {/* Customer Care Hotline Banner (Featured) */}
        <section className="rounded-3xl bg-gradient-to-r from-indigo-700 via-violet-700 to-indigo-800 text-white p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-amber-300 text-xs font-bold uppercase tracking-wider">
                <Headphones className="w-3.5 h-3.5" />
                Tổng đài Chăm sóc Khách hàng 24/7
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                Hỗ trợ tư vấn triển khai trung tâm, cài đặt & hướng dẫn sử dụng
              </h2>
              <p className="text-xs sm:text-sm text-indigo-100 leading-relaxed">
                Đội ngũ kỹ thuật Learn AI luôn sẵn sàng hỗ trợ quý Thầy/Cô, Phụ
                huynh và Nhà trường qua điện thoại và Zalo trực tiếp.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <a
                href="tel:0988442977"
                className="inline-flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-white text-indigo-900 hover:bg-indigo-50 transition shadow-md"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Số điện thoại CSKH
                  </span>
                  <span className="text-lg font-extrabold tracking-wide text-slate-900">
                    0988 442 977
                  </span>
                </div>
              </a>

              <a
                href="https://zalo.me/0988442977"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white transition shadow-md"
              >
                <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-sky-100">
                    Zalo Hỗ trợ
                  </span>
                  <span className="text-lg font-extrabold tracking-wide">
                    0988 442 977
                  </span>
                </div>
              </a>
            </div>
          </div>
        </section>

        {/* Core Feature Pillars */}
        <section className="space-y-6">
          <div className="text-center space-y-1">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Tính năng nổi bật của hệ thống Learn AI
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Thiết kế tối ưu cho cả Quản trị Trung tâm, Giáo viên và Học sinh
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* 1. AI PowerPoint & Exam Studio */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <Presentation className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                AI Tạo Bài Giảng PowerPoint (.pptx)
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Chỉ cần nhập chủ đề và khối lớp, AI tự động soạn dàn ý chuẩn sư
                phạm (mục tiêu, kiến thức, ví dụ, hoạt động, ghi chú lời giảng),
                xem trình chiếu thử và xuất file <code>.pptx</code> tải về ngay.
              </p>
            </div>

            {/* 2. AI Question Bank & Handwriting Grading */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                AI Sinh đề & Chấm bài viết tay
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Tạo nhanh bộ câu hỏi trắc nghiệm – tự luận theo mức độ; AI hỗ
                trợ đọc ảnh chụp bài viết tay trên giấy, gợi ý điểm và nhận xét
                từng câu giúp Giáo viên tiết kiệm hàng giờ chấm bài.
              </p>
            </div>

            {/* 3. Interactive Virtual Classroom */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <MonitorPlay className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Phòng học Trực tuyến Tương tác
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Bảng Lớp Thông Minh chiếu tờ bài làm chụp dọc; Giáo viên viết
                đè, tô dạ quang, gắn ghi chú, zoom & kéo ảnh đồng bộ thời gian
                thực về máy Học sinh. Tự động xóa ảnh chia sẻ khi kết thúc lớp.
              </p>
            </div>

            {/* 4. Classroom Engagement & Fastest Hand */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Giơ tay nhanh nhất & Micro WebRTC
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Phát âm thanh chuông báo và nháy đèn xếp hạng học sinh giơ tay
                nhanh nhất (⚡#1), sơ đồ chỗ ngồi gọn gàng, tặng sao tích cực,
                duyệt ảnh bài làm và trao đổi Micro rõ nét.
              </p>
            </div>

            {/* 5. Student Math Formula Toolbar */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-cyan-100 text-cyan-700 flex items-center justify-center">
                <Calculator className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Soạn công thức Toán học & Nộp bài linh hoạt
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Học sinh làm bài trực tuyến với bàn phím ký hiệu Toán học (² ³
                √ phân số, góc, tam giác, tập hợp...) hoặc chụp ảnh vở viết tay
                nộp bài ngay trong hệ thống.
              </p>
            </div>

            {/* 6. Admin Center & Tuition Management */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Quản trị Trung tâm & Phân quyền chặt chẽ
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Admin quản lý toàn bộ tài khoản Giáo viên & Học sinh, cấu hình 1
                API Key AI dùng chung toàn trung tâm; theo dõi điểm danh, học
                phí và báo cáo phân tích năng lực học sinh bằng AI.
              </p>
            </div>
          </div>
        </section>

        {/* Role Summary */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
            <div className="flex items-center gap-2 text-violet-700 font-bold text-sm">
              <ShieldCheck className="w-5 h-5" />
              <span>Dành cho Quản trị Trung tâm (Admin)</span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Cấp mới, đổi mật khẩu, xóa tài khoản Giáo viên & Học sinh</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Cài đặt 1 Gemini API Key chung cho toàn trung tâm</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Giám sát toàn bộ lớp học & sĩ số</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
              <BookOpen className="w-5 h-5" />
              <span>Dành cho Giáo viên</span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Tạo lớp học, mã lớp / QR, duyệt học sinh & quản lý học phí</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>AI Sinh đề, AI Slide PowerPoint, AI Chấm bài & Báo cáo AI</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Dạy trực tuyến với Video, Chia sẻ màn hình & Bảng tương tác</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
            <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
              <GraduationCap className="w-5 h-5" />
              <span>Dành cho Học sinh</span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Vào lớp nhanh bằng mã lớp hoặc mã QR</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Làm bài tập có công thức Toán & chụp ảnh vở nộp bài</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Tương tác giơ tay, bật Mic, gửi bài lên bảng & xem lại bài giảng</span>
              </li>
            </ul>
          </div>
        </section>

        {/* Bottom Support Footer */}
        <footer className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-slate-600">
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            <ClipboardCheck className="w-4 h-4 text-indigo-600" />
            <span>Learn AI — Giải pháp giáo dục thông minh toàn diện</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-bold text-slate-800">
            <a
              href="tel:0988442977"
              className="inline-flex items-center gap-1.5 text-emerald-700 hover:underline"
            >
              <PhoneCall className="w-4 h-4" />
              Tổng đài CSKH: 0988 442 977
            </a>
            <a
              href="https://zalo.me/0988442977"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sky-600 hover:underline"
            >
              <MessageCircle className="w-4 h-4" />
              Zalo: 0988 442 977
            </a>
            <Link
              href={dashboardHref}
              className="inline-flex items-center gap-1.5 text-indigo-600 hover:underline"
            >
              <BarChart3 className="w-4 h-4" />
              Vào ứng dụng
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}

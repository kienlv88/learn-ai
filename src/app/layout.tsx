import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Learn AI — Nền tảng Quản lý Lớp học & Trợ giảng Thông minh",
  description:
    "Learn AI: Nền tảng quản lý lớp học trực tuyến, ngân hàng câu hỏi, giao bài tập và phân tích năng lực học sinh bằng AI dành cho Giáo viên & Học sinh.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}

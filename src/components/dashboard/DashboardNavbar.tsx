"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Database,
  GraduationCap,
  LogOut,
  Presentation,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { BrandLogo } from "@/components/brand/BrandLogo";
import type { UserProfile } from "@/types/database.types";

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "LA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function DashboardNavbar({ profile }: { profile: UserProfile }) {
  const pathname = usePathname();
  const isAdmin = profile.role === "admin";
  const isTeacher = profile.role === "teacher";

  const navItems = isAdmin
    ? [
        {
          href: "/admin",
          label: "Quản trị Trung tâm",
          icon: ShieldCheck,
          active: pathname === "/admin" || pathname.startsWith("/admin/"),
        },
      ]
    : isTeacher
    ? [
        {
          href: "/teacher",
          label: "Lớp học",
          icon: BookOpen,
          active:
            pathname === "/teacher" ||
            (pathname.startsWith("/teacher/classes") &&
              !pathname.includes("/students/")),
        },
        {
          href: "/teacher/students",
          label: "Học sinh",
          icon: Users,
          active: pathname.startsWith("/teacher/students"),
        },
        {
          href: "/teacher/questions/ai",
          label: "AI Sinh đề",
          icon: Sparkles,
          active: pathname.startsWith("/teacher/questions/ai"),
        },
        {
          href: "/teacher/slides/ai",
          label: "AI Slide PPT",
          icon: Presentation,
          active: pathname.startsWith("/teacher/slides/ai"),
        },
        {
          href: "/teacher/question-bank",
          label: "Thư viện",
          icon: Database,
          active: pathname.startsWith("/teacher/question-bank"),
        },
        {
          href: "/teacher/assignments",
          label: "Giao bài tập",
          icon: ClipboardList,
          active: pathname.startsWith("/teacher/assignments"),
        },
        {
          href: "/teacher/analytics",
          label: "Báo cáo AI",
          icon: BarChart3,
          active:
            pathname.startsWith("/teacher/analytics") ||
            pathname.includes("/students/"),
        },
        {
          href: "/teacher/settings",
          label: "Cài đặt",
          icon: Settings,
          active: pathname.startsWith("/teacher/settings"),
        },
      ]
    : [
        {
          href: "/student",
          label: "Lớp học của tôi",
          icon: GraduationCap,
          active: pathname === "/student" || pathname.startsWith("/student/"),
        },
      ];

  const initials = getInitials(profile.full_name);

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="h-16 flex items-center justify-between gap-3">
          {/* Left: Standout Learn AI Brand Logo */}
          <BrandLogo
            href={isAdmin ? "/admin" : isTeacher ? "/teacher" : "/student"}
            subtitle={
              isAdmin
                ? "Quản trị Trung tâm"
                : isTeacher
                  ? "Không gian Giáo viên"
                  : "Không gian Học sinh"
            }
            size="md"
          />

          {/* Center: Single-line Pill Navigation (Never wraps) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden xl:flex items-center gap-1 bg-slate-100/90 p-1 rounded-2xl border border-slate-200/75 shrink-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-2 xl:px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                    item.active
                      ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200/80"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      item.active ? "text-indigo-600" : "text-slate-400"
                    }`}
                  />
                  <span className="whitespace-nowrap">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Sleek User Chip + Non-wrapping Logout Button */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              title={`${profile.full_name} • ${profile.email}`}
              className="hidden sm:flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/80 shrink-0"
            >
              <div
                className={`w-7 h-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-2xs ${
                  isAdmin
                    ? "bg-gradient-to-br from-violet-600 to-rose-500"
                    : isTeacher
                      ? "bg-gradient-to-br from-indigo-600 to-violet-600"
                      : "bg-gradient-to-br from-emerald-600 to-teal-500"
                }`}
              >
                {initials}
              </div>

              <div className="flex flex-col leading-tight min-w-0">
                <span className="text-xs font-bold text-slate-900 whitespace-nowrap truncate max-w-[130px] xl:max-w-[190px]">
                  {profile.full_name}
                </span>
                <span className="hidden xl:block text-[10px] text-slate-500 whitespace-nowrap truncate max-w-[190px]">
                  {profile.email}
                </span>
              </div>

              <span
                className={`px-2 py-0.5 text-[11px] font-bold rounded-full whitespace-nowrap shrink-0 ${
                  isAdmin
                    ? "bg-violet-100 text-violet-700"
                    : isTeacher
                      ? "bg-indigo-100 text-indigo-700"
                      : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {isAdmin ? "Admin" : isTeacher ? "Giáo viên" : "Học sinh"}
              </span>
            </div>

            <form action={signOutAction} className="shrink-0">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer shadow-2xs"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Đăng xuất</span>
              </button>
            </form>
          </div>
        </div>

        {/* Mobile / Tablet Secondary Navigation (Horizontal scroll, never wraps lines) */}
        {isTeacher ? (
          <nav
            aria-label="Điều hướng di động"
            className="flex xl:hidden items-center gap-1.5 overflow-x-auto pb-2.5 -mx-1 px-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                    item.active
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </header>
  );
}

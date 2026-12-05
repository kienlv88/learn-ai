"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  PlusCircle,
} from "lucide-react";
import {
  createClassAction,
  type ClassroomActionState,
} from "@/app/actions/classroom";
import { ClassQrModal } from "./ClassQrModal";
import { GRADE_LEVEL_GROUPS } from "@/types/exam.types";

const initialState: ClassroomActionState = {};

export function CreateClassForm() {
  const [state, formAction, isPending] = useActionState(
    createClassAction,
    initialState
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
        <PlusCircle className="w-5 h-5 text-indigo-600" />
        Tạo lớp học mới
      </h2>
      <p className="text-xs text-slate-500 mt-1">
        Tự động sinh mã lớp 6 ký tự kèm mã QR mời học sinh tham gia.
      </p>

      <form action={formAction} className="mt-4 space-y-3.5">
        {state.error ? (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{state.error}</span>
          </div>
        ) : null}

        {state.success ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{state.success}</span>
            </div>
            {state.createdClass ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <ClassQrModal
                  classNameTitle={state.createdClass.name}
                  classCode={state.createdClass.class_code}
                  compact
                />
                <Link
                  href={`/teacher/classes/${state.createdClass.id}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                >
                  Quản lý lớp
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="class_name"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Tên lớp học
          </label>
          <input
            id="class_name"
            name="name"
            type="text"
            required
            placeholder="VD: Toán 12A1 — Ôn thi THPT"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="subject"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Môn học
            </label>
            <input
              id="subject"
              name="subject"
              type="text"
              required
              placeholder="VD: Toán học"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="grade_level"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Khối lớp
            </label>
            <select
              id="grade_level"
              name="grade_level"
              defaultValue="12"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {GRADE_LEVEL_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.grades.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="description"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Lịch học / Ghi chú lớp (tuỳ chọn)
          </label>
          <input
            id="description"
            name="description"
            type="text"
            placeholder="VD: Học trực tuyến Thứ 3 & Thứ 5 lúc 19:30"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold py-2.5 px-4 text-sm transition cursor-pointer"
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang khởi tạo lớp...
            </>
          ) : (
            <>
              <PlusCircle className="w-4 h-4" />
              Tạo lớp & Sinh mã QR
            </>
          )}
        </button>
      </form>
    </div>
  );
}

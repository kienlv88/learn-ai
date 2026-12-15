"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckSquare, FileText, Printer } from "lucide-react";
import type { AssignmentQuestionItem } from "@/types/exam.types";

function formatPromptForPrint(prompt: string): string {
  return prompt
    .replace(/\[Listening Script\]/gi, "Bài nghe (Audio Script):\n")
    .replace(/\[\/Listening Script\]/gi, "\n")
    .replace(/\[Audio Script\]/gi, "Bài nghe (Audio Script):\n")
    .replace(/\[\/Audio Script\]/gi, "\n")
    .replace(/\[Reading Passage\]/gi, "Đoạn văn đọc hiểu:\n")
    .replace(/\[\/Reading Passage\]/gi, "\n")
    .trim();
}

export function PrintExamSheet({
  assignmentTitle,
  description,
  classNameTitle,
  subject,
  gradeLevel,
  teacherName,
  timeLimitMinutes,
  totalPoints,
  questions,
}: {
  assignmentTitle: string;
  description: string | null;
  classNameTitle: string;
  subject: string;
  gradeLevel: string;
  teacherName: string;
  timeLimitMinutes: number | null;
  totalPoints: number;
  questions: AssignmentQuestionItem[];
}) {
  const [includeAnswerKey, setIncludeAnswerKey] = useState(false);
  const [includeWritingLines, setIncludeWritingLines] = useState(true);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-6 print:py-0 px-4 print:px-0">
      {/* Control Bar (hidden when printing) */}
      <div className="max-w-4xl mx-auto mb-5 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/teacher/assignments"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại Bài tập
          </Link>
          <div>
            <h1 className="text-sm font-bold text-slate-900">
              Xem trước bản in đề bài (Khổ A4)
            </h1>
            <p className="text-xs text-slate-500">
              {questions.length} câu hỏi • Tổng {totalPoints} điểm
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIncludeWritingLines((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              includeWritingLines
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {includeWritingLines ? "Đang chừa dòng tự luận" : "Không chừa dòng"}
          </button>

          <button
            type="button"
            onClick={() => setIncludeAnswerKey((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              includeAnswerKey
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {includeAnswerKey ? "Kèm Đáp án & Thang điểm" : "Chỉ in Đề học sinh"}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            In đề / Lưu PDF
          </button>
        </div>
      </div>

      {/* A4 Printable Paper */}
      <article className="max-w-4xl mx-auto bg-white text-slate-900 rounded-2xl print:rounded-none shadow-md print:shadow-none border border-slate-200 print:border-0 p-8 sm:p-10 print:p-0 space-y-6">
        <style jsx global>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 14mm 15mm;
            }
            body {
              background: #ffffff !important;
            }
          }
        `}</style>

        {/* Formal Exam Header */}
        <header className="border-b-2 border-slate-800 pb-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-center">
            <div className="space-y-0.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                HỆ THỐNG GIÁO DỤC LEARN AI
              </p>
              <p className="text-xs font-semibold text-slate-800">
                Lớp: {classNameTitle} — Môn: {subject} (Khối {gradeLevel})
              </p>
              <p className="text-[11px] text-slate-600">
                Giáo viên: {teacherName}
              </p>
            </div>

            <div className="space-y-0.5">
              <p className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
                ĐỀ BÀI TẬP / KIỂM TRA
              </p>
              <p className="text-xs font-semibold text-slate-800">
                Thời gian làm bài:{" "}
                {timeLimitMinutes ? `${timeLimitMinutes} phút` : "Tự do"}
              </p>
              <p className="text-[11px] text-slate-600">
                Tổng điểm: {totalPoints} điểm ({questions.length} câu)
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-400 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              Họ và tên học sinh: ....................................................................................
            </span>
            <span className="font-semibold">
              Điểm: .................
            </span>
          </div>

          <div className="text-center space-y-1 pt-1">
            <h2 className="text-lg font-extrabold uppercase text-slate-950">
              {assignmentTitle}
            </h2>
            {description ? (
              <p className="text-xs text-slate-600 italic">{description}</p>
            ) : null}
          </div>
        </header>

        {/* Questions List */}
        <section className="space-y-5">
          {questions.map((q, idx) => {
            const cleanPrompt = formatPromptForPrint(q.prompt);
            return (
              <div
                key={q.id}
                className="break-inside-avoid space-y-2 text-sm leading-relaxed"
              >
                <p className="font-medium text-slate-950 whitespace-pre-line">
                  <strong className="font-bold">
                    Câu {idx + 1} ({q.points} điểm):
                  </strong>{" "}
                  {cleanPrompt}
                </p>

                {q.question_type === "mcq" && q.options && q.options.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pl-4 text-sm">
                    {q.options.map((opt) => (
                      <div key={opt.id} className="flex items-start gap-1.5">
                        <strong className="font-bold shrink-0">
                          {opt.id}.
                        </strong>
                        <span>{opt.text}</span>
                      </div>
                    ))}
                  </div>
                ) : q.question_type === "fill_blank" ? (
                  <div className="pl-4 pt-1 text-xs text-slate-700">
                    Trả lời: ..................................................................................................................
                  </div>
                ) : includeWritingLines ? (
                  <div className="pl-4 pt-1 space-y-3">
                    <div className="border-b border-dotted border-slate-400 h-5" />
                    <div className="border-b border-dotted border-slate-400 h-5" />
                    <div className="border-b border-dotted border-slate-400 h-5" />
                    <div className="border-b border-dotted border-slate-400 h-5" />
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>

        <footer className="pt-4 text-center text-xs font-semibold text-slate-600 border-t border-slate-200">
          --- HẾT ---
        </footer>

        {/* Optional Answer Key & Rubric Section */}
        {includeAnswerKey && (
          <section className="pt-6 mt-6 border-t-2 border-dashed border-slate-400 break-before-page space-y-4">
            <h3 className="text-base font-extrabold uppercase text-center text-slate-950">
              ĐÁP ÁN &amp; HƯỚNG DẪN CHẤM BÀI
            </h3>

            <div className="space-y-3 text-xs leading-relaxed">
              {questions.map((q, idx) => (
                <div
                  key={`${q.id}_key`}
                  className="break-inside-avoid rounded-lg border border-slate-300 p-3 space-y-1"
                >
                  <p className="font-bold text-slate-900">
                    Câu {idx + 1} ({q.points} điểm) — Đáp án:{" "}
                    <span className="text-emerald-700">
                      {q.answer_key.correct_answer}
                    </span>
                  </p>
                  {q.answer_key.explanation ? (
                    <p className="text-slate-700">
                      <strong>Giải thích:</strong> {q.answer_key.explanation}
                    </p>
                  ) : null}
                  {q.answer_key.grading_rubric ? (
                    <p className="text-slate-700 whitespace-pre-line">
                      <strong>Thang điểm:</strong> {q.answer_key.grading_rubric}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  );
}

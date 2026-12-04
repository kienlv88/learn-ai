"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileUp,
  KeyRound,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { saveQuestionsToBankAction } from "@/app/actions/exams";
import { AssignModal } from "./AssignModal";
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type QuestionDifficulty,
  type QuestionType,
  type StandardQuestion,
} from "@/types/exam.types";

type SimpleClassOption = {
  id: string;
  name: string;
  subject: string;
  grade_level: string;
  class_code: string;
};

export function AiQuestionStudio({
  classes,
  hasServerGeminiKey,
  defaultSubject = "Toán học",
  defaultGradeLevel = "12",
  defaultTopic = "Khảo sát và vẽ đồ thị hàm số",
}: {
  classes: SimpleClassOption[];
  hasServerGeminiKey: boolean;
  defaultSubject?: string;
  defaultGradeLevel?: string;
  defaultTopic?: string;
}) {
  const router = useRouter();

  // Generator Form State
  const [subject, setSubject] = useState(defaultSubject);
  const [gradeLevel, setGradeLevel] = useState(defaultGradeLevel);
  const [topic, setTopic] = useState(defaultTopic);
  const [difficulties, setDifficulties] = useState<QuestionDifficulty[]>([
    "nhan_biet",
    "thong_hieu",
    "van_dung",
  ]);
  const [mcqCount, setMcqCount] = useState(4);
  const [fillBlankCount, setFillBlankCount] = useState(1);
  const [shortAnswerCount, setShortAnswerCount] = useState(1);
  const [lectureText, setLectureText] = useState("");
  const [lectureFile, setLectureFile] = useState<File | null>(null);
  const [customApiKey, setCustomApiKey] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(!hasServerGeminiKey);

  // Generated Editable Questions State
  const [questions, setQuestions] = useState<StandardQuestion[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<string | null>(null);
  const [sourceBadge, setSourceBadge] = useState<"gemini" | "smart_fallback" | null>(null);
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function toggleDifficulty(d: QuestionDifficulty) {
    setDifficulties((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d];
    });
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavedSuccess(null);

    if (!topic.trim()) {
      setError("Vui lòng nhập Chủ đề bài học để sinh câu hỏi.");
      return;
    }
    if (mcqCount + fillBlankCount + shortAnswerCount <= 0) {
      setError("Tổng số câu hỏi cần lớn hơn 0.");
      return;
    }

    setGenerating(true);
    try {
      const fd = new FormData();
      fd.set("subject", subject.trim());
      fd.set("grade_level", gradeLevel);
      fd.set("topic", topic.trim());
      fd.set("difficulties", difficulties.join(","));
      fd.set("mcq_count", String(mcqCount));
      fd.set("fill_blank_count", String(fillBlankCount));
      fd.set("short_answer_count", String(shortAnswerCount));
      fd.set("lecture_text", lectureText);
      if (customApiKey.trim()) {
        fd.set("api_key", customApiKey.trim());
      }
      if (lectureFile) {
        fd.set("lecture_file", lectureFile);
      }

      const res = await fetch("/api/ai/generate-questions", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error ?? "Không thể sinh câu hỏi.");
      } else {
        setQuestions(data.questions ?? []);
        setSourceBadge(data.source ?? "gemini");
        if (data.notice) {
          setNotice(data.notice);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi kết nối API."
      );
    } finally {
      setGenerating(false);
    }
  }

  function updateQuestion(
    index: number,
    updater: (prev: StandardQuestion) => StandardQuestion
  ) {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? updater(q) : q))
    );
  }

  function removeQuestion(index: number) {
    setQuestions((prev) => prev.filter((_, idx) => idx !== index));
  }

  function addBlankQuestion() {
    setQuestions((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        subject,
        grade_level: gradeLevel,
        topic,
        difficulty: "thong_hieu",
        question_type: "mcq",
        prompt: "",
        options: [
          { id: "A", text: "" },
          { id: "B", text: "" },
          { id: "C", text: "" },
          { id: "D", text: "" },
        ],
        points: 1,
        correct_answer: "A",
        acceptable_answers: ["A"],
        explanation: "",
        grading_rubric: "",
      },
    ]);
  }

  async function handleSaveToBank(andOpenAssign: boolean) {
    setError(null);
    setSavedSuccess(null);

    if (questions.length === 0) {
      setError("Chưa có câu hỏi nào để lưu.");
      return;
    }

    setSaving(true);
    const res = await saveQuestionsToBankAction(questions);
    setSaving(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    const savedIds = res.savedIds ?? [];
    setQuestions((prev) =>
      prev.map((q, idx) => ({
        ...q,
        id: savedIds[idx] ?? q.id,
      }))
    );

    setSavedSuccess(
      `Đã lưu ${questions.length} câu hỏi vào Thư viện (question_bank) thành công!`
    );
    router.refresh();

    if (andOpenAssign) {
      setAssignModalOpen(true);
    }
  }

  const totalPoints = Number(
    questions.reduce((s, q) => s + (Number(q.points) || 0), 0).toFixed(2)
  );

  return (
    <div className="space-y-8">
      {/* Configuration Card */}
      <form
        onSubmit={handleGenerate}
        className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Cấu hình AI Sinh đề (Google Gemini)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sinh câu hỏi trắc nghiệm, điền khuyết, tự luận ngắn theo chuẩn JSON
              kèm đáp án, lời giải và thang điểm.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowKeyInput((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 self-start cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
            {hasServerGeminiKey
              ? "Đã có GEMINI_API_KEY (.env.local)"
              : "Cấu hình Gemini API Key"}
          </button>
        </div>

        {showKeyInput ? (
          <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-4 space-y-2">
            <label className="block text-xs font-semibold text-indigo-950">
              Google Gemini API Key (tuỳ chọn nếu chưa đặt trong `.env.local`)
            </label>
            <input
              type="password"
              value={customApiKey}
              onChange={(e) => setCustomApiKey(e.target.value)}
              placeholder="AIzaSy... (Lấy miễn phí tại aistudio.google.com/apikey)"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
            <p className="text-[11px] text-indigo-700">
              Nếu để trống khi chưa có `GEMINI_API_KEY`, hệ thống vẫn tự động khởi
              tạo đề mẫu chuẩn JSON theo đúng cấu trúc để bạn kiểm thử và chỉnh sửa
              trước khi lưu!
            </p>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Môn học
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="VD: Toán học"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Khối lớp
            </label>
            <select
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {["6", "7", "8", "9", "10", "11", "12", "Đại học"].map((g) => (
                <option key={g} value={g}>
                  Khối {g}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Chủ đề / Bài học trọng tâm
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="VD: Cực trị của hàm số / Dao động điều hòa"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Difficulty & Question Type Counts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Mức độ nhận thức đưa vào đề
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                ["nhan_biet", "thong_hieu", "van_dung"] as QuestionDifficulty[]
              ).map((d) => {
                const active = difficulties.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDifficulty(d)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {active ? "✓ " : ""}
                    {DIFFICULTY_LABELS[d]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Số lượng câu hỏi theo từng dạng
            </span>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 p-2.5 bg-slate-50/60">
                <label className="block text-[11px] font-medium text-slate-500">
                  Trắc nghiệm
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={mcqCount}
                  onChange={(e) => setMcqCount(Number(e.target.value))}
                  className="mt-1 w-full bg-white rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-900"
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-2.5 bg-slate-50/60">
                <label className="block text-[11px] font-medium text-slate-500">
                  Điền khuyết
                </label>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={fillBlankCount}
                  onChange={(e) => setFillBlankCount(Number(e.target.value))}
                  className="mt-1 w-full bg-white rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-900"
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-2.5 bg-slate-50/60">
                <label className="block text-[11px] font-medium text-slate-500">
                  Tự luận ngắn
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={shortAnswerCount}
                  onChange={(e) => setShortAnswerCount(Number(e.target.value))}
                  className="mt-1 w-full bg-white rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-900"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Lecture Content Upload / Paste */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Dán tóm tắt nội dung bài giảng / kiến thức nguồn (tuỳ chọn)
            </label>
            <textarea
              rows={3}
              value={lectureText}
              onChange={(e) => setLectureText(e.target.value)}
              placeholder="Dán văn bản bài giảng, định lý, công thức hoặc đoạn đọc hiểu để AI bám sát nội dung..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <FileUp className="w-3.5 h-3.5 text-indigo-600" />
              Hoặc tải tệp bài giảng lên (PDF, TXT, MD, Ảnh trang sách — tối đa 15MB)
            </label>
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-4 flex flex-col justify-center min-h-[84px]">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md,image/*"
                onChange={(e) => setLectureFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-100 file:text-indigo-700 hover:file:bg-indigo-200 cursor-pointer"
              />
              {lectureFile ? (
                <p className="text-[11px] text-emerald-700 font-medium mt-1.5">
                  Đã đính kèm: {lectureFile.name} (
                  {(lectureFile.size / 1024).toFixed(1)} KB)
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold text-sm shadow-sm transition cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang phân tích & Sinh câu hỏi...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Sinh {mcqCount + fillBlankCount + shortAnswerCount} câu hỏi ngay
              </>
            )}
          </button>
        </div>
      </form>

      {/* Editable Generated Questions Review */}
      {questions.length > 0 ? (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-indigo-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 sticky top-18 z-20">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Bản thảo Đề bài ({questions.length} câu • Tổng {totalPoints}{" "}
                  điểm)
                </h3>
                {sourceBadge === "gemini" ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold">
                    Sinh bởi Gemini 2.5 Flash
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                    Chế độ Đề mẫu chuẩn JSON
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Giáo viên kiểm tra, chỉnh sửa trực tiếp câu hỏi, đáp án & thang
                điểm trước khi lưu.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={addBlankQuestion}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm câu
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveToBank(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Database className="w-3.5 h-3.5" />
                )}
                Lưu vào Thư viện
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveToBank(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Lưu & Giao cho lớp
              </button>
            </div>
          </div>

          {notice ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800">
              {notice}
            </div>
          ) : null}

          {savedSuccess ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{savedSuccess}</span>
            </div>
          ) : null}

          <div className="space-y-4">
            {questions.map((q, index) => (
              <div
                key={q.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                      Câu {index + 1}
                    </span>

                    <select
                      value={q.question_type}
                      onChange={(e) =>
                        updateQuestion(index, (prev) => ({
                          ...prev,
                          question_type: e.target.value as QuestionType,
                        }))
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                    >
                      {Object.entries(QUESTION_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={q.difficulty}
                      onChange={(e) =>
                        updateQuestion(index, (prev) => ({
                          ...prev,
                          difficulty: e.target.value as QuestionDifficulty,
                        }))
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                    >
                      {Object.entries(DIFFICULTY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-500 font-medium">
                      Điểm:
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      value={q.points}
                      onChange={(e) =>
                        updateQuestion(index, (prev) => ({
                          ...prev,
                          points: Number(e.target.value),
                        }))
                      }
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-indigo-700"
                    />

                    <button
                      type="button"
                      onClick={() => removeQuestion(index)}
                      title="Xóa câu hỏi này"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Prompt */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nội dung câu hỏi
                  </label>
                  <textarea
                    rows={2}
                    value={q.prompt}
                    onChange={(e) =>
                      updateQuestion(index, (prev) => ({
                        ...prev,
                        prompt: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* Options or Answer Key */}
                {q.question_type === "mcq" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect =
                        q.correct_answer.toUpperCase() === opt.id;
                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center gap-2 rounded-xl border p-2.5 ${
                            isCorrect
                              ? "border-emerald-500 bg-emerald-50/50"
                              : "border-slate-200"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={isCorrect}
                            onChange={() =>
                              updateQuestion(index, (prev) => ({
                                ...prev,
                                correct_answer: opt.id,
                                acceptable_answers: [opt.id],
                              }))
                            }
                            title="Đánh dấu là đáp án đúng"
                            className="text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                          <span className="font-bold text-xs text-slate-700 w-5">
                            {opt.id}.
                          </span>
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) =>
                              updateQuestion(index, (prev) => {
                                const nextOpts = prev.options.map((o, i) =>
                                  i === optIdx
                                    ? { ...o, text: e.target.value }
                                    : o
                                );
                                return { ...prev, options: nextOpts };
                              })
                            }
                            placeholder={`Nội dung phương án ${opt.id}`}
                            className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-emerald-700 mb-1">
                      {q.question_type === "fill_blank"
                        ? "Đáp án chính xác cần điền"
                        : "Đáp án chuẩn / Ý chính cần đạt"}
                    </label>
                    <input
                      type="text"
                      value={q.correct_answer}
                      onChange={(e) =>
                        updateQuestion(index, (prev) => ({
                          ...prev,
                          correct_answer: e.target.value,
                          acceptable_answers: [e.target.value],
                        }))
                      }
                      className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3.5 py-2 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                )}

                {/* Explanation & Rubric */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Giải thích lời giải
                    </label>
                    <input
                      type="text"
                      value={q.explanation}
                      onChange={(e) =>
                        updateQuestion(index, (prev) => ({
                          ...prev,
                          explanation: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Thang điểm / Tiêu chí chấm (Rubric)
                    </label>
                    <input
                      type="text"
                      value={q.grading_rubric}
                      onChange={(e) =>
                        updateQuestion(index, (prev) => ({
                          ...prev,
                          grading_rubric: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {assignModalOpen ? (
        <AssignModal
          open={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          classes={classes}
          initialQuestions={questions}
          defaultTitle={`Bài tập ${topic} — ${subject} ${gradeLevel}`}
        />
      ) : null}
    </div>
  );
}

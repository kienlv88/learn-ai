"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Brain,
  Camera,
  CheckCircle2,
  Copy,
  Database,
  FileText,
  FileUp,
  ImagePlus,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { saveQuestionsToBankAction } from "@/app/actions/exams";
import { analyzeAndOptimizeHandwrittenPhoto } from "@/lib/image-quality";
import { AssignModal } from "./AssignModal";
import {
  EnglishListeningPlayer,
  extractListeningScript,
} from "./EnglishListeningPlayer";
import {
  DIFFICULTY_LABELS,
  GRADE_LEVEL_GROUPS,
  QUESTION_TYPE_LABELS,
  type QuestionDifficulty,
  type QuestionType,
  type StandardQuestion,
} from "@/types/exam.types";

type ExamImagePreview = {
  id: string;
  file: File;
  previewUrl: string;
  warning: string | null;
};

type EnglishSkill = "listening" | "speaking" | "reading" | "writing";

const ENGLISH_SKILL_OPTIONS: ReadonlyArray<{
  id: EnglishSkill;
  label: string;
  desc: string;
}> = [
  {
    id: "listening",
    label: "Nghe (Listening)",
    desc: "Tạo audio script đọc tiếng Anh & câu hỏi nghe hiểu",
  },
  {
    id: "speaking",
    label: "Nói (Speaking)",
    desc: "Tình huống giao tiếp, cue card & rubric chấm nói",
  },
  {
    id: "reading",
    label: "Đọc (Reading)",
    desc: "Đoạn văn đọc hiểu, True/False & từ vựng ngữ cảnh",
  },
  {
    id: "writing",
    label: "Viết (Writing)",
    desc: "Viết lại câu, viết đoạn văn/email & bài mẫu",
  },
];

const PROMPT_PRESETS = [
  {
    label: "Toán Lớp 3 (Lời văn thực tế)",
    subject: "Toán học",
    grade: "3",
    topic: "Phép nhân và phép chia trong phạm vi 1000",
    prompt:
      "Tạo đề luyện tập cho học sinh Lớp 3 theo chương trình GDPT 2018. Ngôn ngữ gần gũi, số liệu chẵn đẹp. Có 2 bài toán lời văn thực tế gắn với mua đồ dùng học tập và chia kẹo, tránh số lẻ.",
  },
  {
    label: "Tiếng Anh Lớp 8 (4 kỹ năng Nghe - Nói - Đọc - Viết)",
    subject: "Tiếng Anh",
    grade: "8",
    topic: "Teenagers & Leisure Time (Unit 1-2)",
    prompt:
      "Thiết kế bài luyện tập tổng hợp 4 kỹ năng Tiếng Anh cho học sinh Lớp 8: có bài Nghe (hội thoại ngắn kèm câu hỏi trắc nghiệm), bài Đọc hiểu, tình huống Nói (cue card + câu hỏi phỏng vấn) và bài Viết đoạn văn ngắn có hướng dẫn chấm điểm.",
  },
  {
    label: "Toán Lớp 12 (Vận dụng THPT)",
    subject: "Toán học",
    grade: "12",
    topic: "Cực trị và GTLN-GTNN của hàm số",
    prompt:
      "Biên soạn đề bám sát cấu trúc đề thi tốt nghiệp THPT mới, tăng cường câu hỏi thông hiểu và 1 câu tự luận vận dụng thực tế tối ưu hóa chi phí/diện tích có thang điểm chấm từng bước rõ ràng.",
  },
];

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
  const [generationMode, setGenerationMode] = useState<"prompt" | "image">("prompt");
  const [imageStrategy, setImageStrategy] = useState<
    "clone_similar" | "digitize_exact"
  >("clone_similar");
  const [subject, setSubject] = useState(defaultSubject);
  const [gradeLevel, setGradeLevel] = useState(defaultGradeLevel);
  const [topic, setTopic] = useState(defaultTopic);
  const [detailedPrompt, setDetailedPrompt] = useState("");
  const [difficulties, setDifficulties] = useState<QuestionDifficulty[]>([
    "nhan_biet",
    "thong_hieu",
    "van_dung",
  ]);
  const [mcqCount, setMcqCount] = useState(4);
  const [fillBlankCount, setFillBlankCount] = useState(1);
  const [shortAnswerCount, setShortAnswerCount] = useState(1);
  const [englishSkills, setEnglishSkills] = useState<EnglishSkill[]>([
    "listening",
    "speaking",
    "reading",
    "writing",
  ]);
  const [lectureText, setLectureText] = useState("");
  const [lectureFile, setLectureFile] = useState<File | null>(null);
  const [examImages, setExamImages] = useState<ExamImagePreview[]>([]);
  const [processingImages, setProcessingImages] = useState(false);

  // Generated Editable Questions State
  const [questions, setQuestions] = useState<StandardQuestion[]>([]);
  const [analysisSummary, setAnalysisSummary] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<string | null>(null);
  const [sourceBadge, setSourceBadge] = useState<"gemini" | "smart_fallback" | null>(null);
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const examImageInputRef = useRef<HTMLInputElement | null>(null);

  async function handleExamImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    if (examImages.length + files.length > 4) {
      setError("Tối đa 4 ảnh đề bài tập cho mỗi lần phân tích AI.");
      return;
    }

    setProcessingImages(true);
    setError(null);
    try {
      const nextItems: ExamImagePreview[] = [];
      for (const file of files) {
        if (!file.type.startsWith("image/")) continue;
        const assessed = await analyzeAndOptimizeHandwrittenPhoto(file);
        nextItems.push({
          id: crypto.randomUUID(),
          file: assessed.optimizedFile,
          previewUrl: URL.createObjectURL(assessed.optimizedFile),
          warning: assessed.warning,
        });
      }
      if (nextItems.length > 0) {
        setExamImages((prev) => [...prev, ...nextItems]);
      }
    } catch {
      setError("Không thể xử lý ảnh đề tải lên. Vui lòng thử ảnh khác.");
    } finally {
      setProcessingImages(false);
    }
  }

  function removeExamImage(id: string) {
    setExamImages((prev) => prev.filter((item) => item.id !== id));
  }

  function applyPreset(preset: (typeof PROMPT_PRESETS)[number]) {
    setGenerationMode("prompt");
    setSubject(preset.subject);
    setGradeLevel(preset.grade);
    setTopic(preset.topic);
    setDetailedPrompt(preset.prompt);
  }

  function toggleDifficulty(d: QuestionDifficulty) {
    setDifficulties((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d];
    });
  }

  function toggleEnglishSkill(skill: EnglishSkill) {
    setEnglishSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  const isEnglishSubject = /tiếng anh|english|anh văn/i.test(subject.trim());

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavedSuccess(null);
    setAnalysisSummary(null);

    if (generationMode === "image" && examImages.length === 0) {
      setError(
        "Vui lòng tải lên ít nhất 1 ảnh chụp đề bài tập để AI phân tích hình ảnh."
      );
      return;
    }

    if (
      generationMode === "prompt" &&
      !topic.trim() &&
      !detailedPrompt.trim()
    ) {
      setError(
        "Vui lòng nhập Chủ đề hoặc Mô tả chi tiết yêu cầu để AI phân tích và sinh đề."
      );
      return;
    }

    if (generationMode !== "image" && mcqCount + fillBlankCount + shortAnswerCount <= 0) {
      setError("Tổng số câu hỏi cần lớn hơn 0.");
      return;
    }

    setGenerating(true);
    try {
      const fd = new FormData();
      fd.set("generation_mode", generationMode);
      fd.set("image_strategy", imageStrategy);
      fd.set("subject", subject.trim());
      fd.set("grade_level", gradeLevel);
      fd.set("topic", topic.trim());
      fd.set("detailed_prompt", detailedPrompt.trim());
      fd.set("difficulties", difficulties.join(","));
      fd.set("mcq_count", String(mcqCount));
      fd.set("fill_blank_count", String(fillBlankCount));
      fd.set("short_answer_count", String(shortAnswerCount));
      if (isEnglishSubject && englishSkills.length > 0) {
        fd.set("english_skills", englishSkills.join(","));
      }
      fd.set("lecture_text", lectureText);
      if (lectureFile) {
        fd.set("lecture_file", lectureFile);
      }
      for (const img of examImages) {
        fd.append("exam_images", img.file);
      }

      const res = await fetch("/api/ai/generate-questions", {
        method: "POST",
        body: fd,
      });
      const rawText = await res.text();
      let data: {
        error?: string;
        questions?: StandardQuestion[];
        source?: "gemini" | "smart_fallback";
        analysisSummary?: string | null;
        latencyMs?: number;
        notice?: string;
      } | null = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!res.ok || !data || data.error) {
        setError(
          data?.error ??
            (res.status >= 500
              ? "Máy chủ xử lý quá thời gian hoặc đang quá tải. Vui lòng thử lại hoặc giảm số lượng câu hỏi/ảnh."
              : "Không thể sinh câu hỏi.")
        );
      } else {
        setQuestions(data.questions ?? []);
        setSourceBadge(data.source ?? "gemini");
        setAnalysisSummary(data.analysisSummary ?? null);
        setLatencyMs(typeof data.latencyMs === "number" ? data.latencyMs : null);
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

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold self-start whitespace-nowrap ${
              hasServerGeminiKey
                ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                : "bg-amber-50 border border-amber-200 text-amber-800"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            {hasServerGeminiKey
              ? "AI Trung tâm đã sẵn sàng"
              : "Chờ Admin cấu hình API Key"}
          </span>
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Generation Mode Switcher: Deep Prompt vs Exam Image Vision */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setGenerationMode("prompt")}
            className={`flex items-start gap-3 p-4 rounded-2xl border text-left transition cursor-pointer ${
              generationMode === "prompt"
                ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/15"
                : "border-slate-200 bg-slate-50/40 hover:border-slate-300"
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                generationMode === "prompt"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Mô tả chuyên sâu theo yêu cầu
              </p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Mô tả mục tiêu, dạng bài, sách giáo khoa hoặc đối tượng học sinh
                (Lớp 1–12) để AI phân tích sâu và tạo đề.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setGenerationMode("image")}
            className={`flex items-start gap-3 p-4 rounded-2xl border text-left transition cursor-pointer ${
              generationMode === "image"
                ? "border-violet-600 bg-violet-50/70 ring-2 ring-violet-600/15"
                : "border-slate-200 bg-slate-50/40 hover:border-slate-300"
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                generationMode === "image"
                  ? "bg-violet-600 text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Tải ảnh đề bài tập (AI Vision)
              </p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Tải ảnh chụp phiếu bài tập / đề giấy để AI đọc hình ảnh, sinh đề
                tương tự hoặc số hóa thành bài thi online.
              </p>
            </div>
          </button>
        </div>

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
              placeholder="VD: Toán học, Tiếng Việt..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Khối lớp (Lớp 1 – Lớp 12)
            </label>
            <select
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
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

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Chủ đề / Bài học trọng tâm{" "}
              {generationMode === "image" ? "(tuỳ chọn — AI tự đọc từ ảnh)" : ""}
            </label>
            <input
              type="text"
              required={generationMode === "prompt" && !detailedPrompt.trim()}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="VD: Phân số lớp 5 / Cực trị hàm số lớp 12"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* English 4-Skill Selector (shown automatically when subject is English) */}
        {isEnglishSubject && (
          <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-sky-950">
                  Kỹ năng Tiếng Anh cần tạo trong đề (Nghe – Nói – Đọc – Viết)
                </h3>
                <p className="text-[11px] text-sky-700 mt-0.5">
                  Chọn 1 hoặc nhiều kỹ năng; bài Nghe sẽ tự động kèm Audio
                  Script phát giọng tiếng Anh trực tiếp cho học sinh.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEnglishSkills(
                    englishSkills.length === 4
                      ? []
                      : ["listening", "speaking", "reading", "writing"]
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-[11px] font-semibold text-sky-800 transition cursor-pointer"
              >
                {englishSkills.length === 4
                  ? "Bỏ chọn tất cả"
                  : "Chọn cả 4 kỹ năng"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {ENGLISH_SKILL_OPTIONS.map((skill) => {
                const active = englishSkills.includes(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => toggleEnglishSkill(skill.id)}
                    className={`text-left rounded-xl border p-3 transition cursor-pointer ${
                      active
                        ? "border-sky-600 bg-white shadow-xs ring-2 ring-sky-500/15"
                        : "border-sky-200/80 bg-white/60 hover:bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 flex items-center justify-between gap-2">
                      <span>{skill.label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          active
                            ? "bg-sky-600 text-white"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {active ? "Bật" : "Tắt"}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      {skill.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode-specific Main Input Area */}
        {generationMode === "image" ? (
          <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ImagePlus className="w-4 h-4 text-violet-600" />
                  Ảnh chụp đề bài tập / trang sách ({examImages.length}/4 ảnh)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Hỗ trợ ảnh chụp điện thoại, ảnh chụp màn hình đề thi — tự động
                  nén tối ưu để AI đọc công thức và chữ viết nhanh, sắc nét.
                </p>
              </div>

              <input
                ref={examImageInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleExamImageSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={processingImages || examImages.length >= 4}
                onClick={() => examImageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition cursor-pointer"
              >
                {processingImages ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang xử lý ảnh...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-4 h-4" />
                    <span>Chọn ảnh đề bài tập</span>
                  </>
                )}
              </button>
            </div>

            {examImages.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {examImages.map((img, i) => (
                  <div
                    key={img.id}
                    className="relative rounded-xl overflow-hidden border border-violet-200 bg-white aspect-4/3 shadow-2xs"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.previewUrl}
                      alt={`Ảnh đề ${i + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold">
                      Trang {i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeExamImage(img.id)}
                      title="Xóa ảnh này"
                      className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-slate-900/80 hover:bg-rose-600 text-white transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div
                onClick={() => examImageInputRef.current?.click()}
                className="rounded-xl border-2 border-dashed border-violet-300 bg-white/80 hover:bg-white p-8 text-center cursor-pointer transition"
              >
                <Camera className="w-8 h-8 text-violet-400 mx-auto mb-2" />
                <p className="text-xs sm:text-sm font-semibold text-slate-700">
                  Nhấn vào đây để chọn ảnh chụp đề bài tập / phiếu bài tập
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Định dạng JPG, PNG, WebP (tối đa 4 trang đề mỗi lần)
                </p>
              </div>
            )}

            {/* Strategy Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                  imageStrategy === "clone_similar"
                    ? "border-violet-600 bg-white shadow-2xs"
                    : "border-violet-200/70 bg-white/50 hover:bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="image_strategy"
                  checked={imageStrategy === "clone_similar"}
                  onChange={() => setImageStrategy("clone_similar")}
                  className="mt-1 text-violet-600"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-900 flex items-center gap-1">
                    <Copy className="w-3.5 h-3.5 text-violet-600" />
                    Sinh đề MỚI tương tự đề trong ảnh
                  </p>
                  <p className="text-slate-500 mt-0.5">
                    Giữ nguyên dạng bài & mức độ khó trong ảnh nhưng đổi số liệu /
                    ngữ cảnh mới hoàn toàn.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                  imageStrategy === "digitize_exact"
                    ? "border-violet-600 bg-white shadow-2xs"
                    : "border-violet-200/70 bg-white/50 hover:bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="image_strategy"
                  checked={imageStrategy === "digitize_exact"}
                  onChange={() => setImageStrategy("digitize_exact")}
                  className="mt-1 text-violet-600"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-900 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-violet-600" />
                    Số hóa CHÍNH XÁC đề trong ảnh
                  </p>
                  <p className="text-slate-500 mt-0.5">
                    Trích xuất nguyên vẹn các câu hỏi trong ảnh thành bài tập
                    trực tuyến kèm đáp án & lời giải.
                  </p>
                </div>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Yêu cầu bổ sung cho AI khi xử lý ảnh (tuỳ chọn)
              </label>
              <textarea
                rows={2}
                value={detailedPrompt}
                onChange={(e) => setDetailedPrompt(e.target.value)}
                placeholder="VD: Chỉ sinh lại các bài tự luận trong ảnh và tăng thêm 2 câu trắc nghiệm củng cố; đổi số liệu chẵn đẹp cho học sinh trung bình..."
                className="w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Brain className="w-4 h-4 text-indigo-600" />
                Mô tả chi tiết yêu cầu để AI phân tích chuyên sâu
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {PROMPT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-50 text-[11px] font-semibold text-indigo-700 whitespace-nowrap transition cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={4}
              value={detailedPrompt}
              onChange={(e) => setDetailedPrompt(e.target.value)}
              placeholder="Mô tả chi tiết yêu cầu của bạn: bộ sách giáo khoa (Kết nối tri thức / Chân trời sáng tạo / Cánh diều), mục tiêu đánh giá, dạng bài mong muốn, đối tượng học sinh (khá giỏi hay cần củng cố nền tảng), ràng buộc số liệu..."
              className="w-full rounded-xl border border-indigo-200 bg-white px-4 py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        )}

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
                {generationMode === "image"
                  ? "AI đang đọc hình ảnh & sinh đề..."
                  : "AI đang phân tích chuyên sâu & sinh đề..."}
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {generationMode === "image"
                  ? imageStrategy === "digitize_exact"
                    ? "Phân tích ảnh & Số hóa đề ngay"
                    : "Phân tích ảnh & Sinh đề tương tự"
                  : `Phân tích & Sinh ${mcqCount + fillBlankCount + shortAnswerCount} câu hỏi`}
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
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold whitespace-nowrap">
                    Sinh bởi Gemini 4 Hydrogen
                    {latencyMs ? ` (${(latencyMs / 1000).toFixed(1)}s)` : ""}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold whitespace-nowrap">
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

          {analysisSummary ? (
            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 px-4 py-3.5 text-xs sm:text-sm text-indigo-950 flex items-start gap-2.5 leading-relaxed">
              <Brain className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold block mb-0.5">
                  Phân tích chuyên sâu từ Trợ giảng AI:
                </strong>
                <span>{analysisSummary}</span>
              </div>
            </div>
          ) : null}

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
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nội dung câu hỏi
                  </label>
                  {extractListeningScript(q.prompt).script && (
                    <EnglishListeningPlayer
                      prompt={q.prompt}
                      defaultShowTranscript
                    />
                  )}
                  <textarea
                    rows={extractListeningScript(q.prompt).script ? 4 : 2}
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

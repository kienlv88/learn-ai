"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Plus,
  Presentation,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  GeneratedDeckPayload,
  GeneratedSlideItem,
} from "@/app/api/ai/generate-slides/route";

type ThemePreset = {
  id: "indigo" | "emerald" | "amber" | "slate";
  name: string;
  primaryHex: string;
  accentHex: string;
  bgHex: string;
  cardBgHex: string;
  textHex: string;
  headerBgClass: string;
  badgeClass: string;
  accentBorderClass: string;
};

const THEME_PRESETS: ThemePreset[] = [
  {
    id: "indigo",
    name: "Xanh Học thuật",
    primaryHex: "3730A3",
    accentHex: "4F46E5",
    bgHex: "F8FAFC",
    cardBgHex: "EEF2FF",
    textHex: "0F172A",
    headerBgClass: "from-indigo-800 to-violet-700 text-white",
    badgeClass: "bg-indigo-100 text-indigo-800",
    accentBorderClass: "border-indigo-500",
  },
  {
    id: "emerald",
    name: "Xanh Ngọc Sáng tạo",
    primaryHex: "065F46",
    accentHex: "10B981",
    bgHex: "F0FDF4",
    cardBgHex: "DCFCE7",
    textHex: "0F172A",
    headerBgClass: "from-emerald-800 to-teal-700 text-white",
    badgeClass: "bg-emerald-100 text-emerald-800",
    accentBorderClass: "border-emerald-500",
  },
  {
    id: "amber",
    name: "Vàng Cam Nổi bật",
    primaryHex: "B45309",
    accentHex: "F59E0B",
    bgHex: "FFFBEB",
    cardBgHex: "FEF3C7",
    textHex: "1E293B",
    headerBgClass: "from-amber-700 to-orange-600 text-white",
    badgeClass: "bg-amber-100 text-amber-800",
    accentBorderClass: "border-amber-500",
  },
  {
    id: "slate",
    name: "Tối Công nghệ",
    primaryHex: "1E293B",
    accentHex: "38BDF8",
    bgHex: "0F172A",
    cardBgHex: "1E293B",
    textHex: "F8FAFC",
    headerBgClass: "from-slate-900 to-sky-900 text-white",
    badgeClass: "bg-sky-100 text-sky-900",
    accentBorderClass: "border-sky-500",
  },
];

const SLIDE_TYPE_LABELS: Record<GeneratedSlideItem["slideType"], string> = {
  title: "Trang bìa",
  objectives: "Mục tiêu",
  concept: "Kiến thức trọng tâm",
  example: "Ví dụ minh họa",
  activity: "Hoạt động lớp",
  summary: "Tổng kết",
};

export function AiSlidesStudio({
  centerAiReady,
  teacherName,
}: {
  centerAiReady: boolean;
  teacherName: string;
}) {
  const [subject, setSubject] = useState("Toán học");
  const [gradeLevel, setGradeLevel] = useState("Lớp 9");
  const [topic, setTopic] = useState("");
  const [slideCount, setSlideCount] = useState(7);
  const [lessonNotes, setLessonNotes] = useState("");
  const [themeId, setThemeId] = useState<ThemePreset["id"]>("indigo");

  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [deck, setDeck] = useState<GeneratedDeckPayload | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [slideshowOpen, setSlideshowOpen] = useState(false);

  const activeTheme =
    THEME_PRESETS.find((t) => t.id === themeId) ?? THEME_PRESETS[0];

  useEffect(() => {
    if (!slideshowOpen || !deck) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSlideshowOpen(false);
      } else if (e.key === "ArrowRight" || e.key === " ") {
        setSelectedIdx((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setSelectedIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deck, slideshowOpen]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);

    if (!topic.trim() || topic.trim().length < 3) {
      setErrorMsg("Vui lòng nhập Chủ đề / Tên bài giảng (tối thiểu 3 ký tự).");
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch("/api/ai/generate-slides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          gradeLevel,
          topic: topic.trim(),
          slideCount,
          lessonNotes: lessonNotes.trim(),
        }),
      });
      const json = (await res.json()) as {
        deck?: GeneratedDeckPayload;
        source?: string;
        notice?: string;
        error?: string;
      };

      if (!res.ok || !json.deck) {
        setErrorMsg(json.error || "Không thể tạo bài giảng PowerPoint.");
        return;
      }

      setDeck(json.deck);
      setSelectedIdx(0);
      if (json.notice) {
        setNoticeMsg(json.notice);
      } else {
        setNoticeMsg(
          `AI đã soạn xong ${json.deck.slides.length} slide bài giảng! Bạn có thể chỉnh sửa trực tiếp hoặc bấm Tải file PowerPoint (.pptx).`
        );
      }
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi tạo bài giảng.");
    } finally {
      setGenerating(false);
    }
  }

  function updateSlide(idx: number, patch: Partial<GeneratedSlideItem>) {
    setDeck((prev) => {
      if (!prev) return prev;
      const nextSlides = prev.slides.map((s, i) =>
        i === idx ? { ...s, ...patch } : s
      );
      return { ...prev, slides: nextSlides };
    });
  }

  function addBlankSlide() {
    if (!deck) return;
    const newSlide: GeneratedSlideItem = {
      slideType: "concept",
      title: "Nội dung bổ sung",
      bullets: ["Ý chính 1", "Ý chính 2", "Ý chính 3"],
      speakerNotes: "",
    };
    const nextIdx = deck.slides.length;
    setDeck({ ...deck, slides: [...deck.slides, newSlide] });
    setSelectedIdx(nextIdx);
  }

  function deleteSlide(idx: number) {
    if (!deck || deck.slides.length <= 1) return;
    const nextSlides = deck.slides.filter((_, i) => i !== idx);
    setDeck({ ...deck, slides: nextSlides });
    setSelectedIdx((cur) => Math.min(cur, nextSlides.length - 1));
  }

  async function handleExportPptx() {
    if (!deck) return;
    setExporting(true);
    try {
      const PptxGenJS = (await import("pptxgenjs")).default;
      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_16x9";
      pptx.author = teacherName;
      pptx.subject = subject;
      pptx.title = deck.presentationTitle;

      const isDark = activeTheme.id === "slate";

      deck.slides.forEach((s, idx) => {
        const slide = pptx.addSlide();
        slide.background = { color: activeTheme.bgHex };

        if (s.speakerNotes?.trim()) {
          slide.addNotes(s.speakerNotes.trim());
        }

        if (s.slideType === "title" || idx === 0) {
          // Full colored title banner slide
          slide.background = { color: activeTheme.primaryHex };
          slide.addShape(pptx.ShapeType.rect, {
            x: 0,
            y: 4.9,
            w: 10,
            h: 0.72,
            fill: { color: activeTheme.accentHex },
            line: { color: activeTheme.accentHex },
          });

          slide.addText(s.title, {
            x: 0.8,
            y: 1.5,
            w: 8.4,
            h: 1.5,
            fontSize: 34,
            bold: true,
            color: "FFFFFF",
            align: "center",
            valign: "middle",
          });

          slide.addText(deck.subtitle || `${subject} • ${gradeLevel}`, {
            x: 1.0,
            y: 3.1,
            w: 8.0,
            h: 0.7,
            fontSize: 18,
            color: "E2E8F0",
            align: "center",
          });

          slide.addText(`Giáo viên: ${teacherName}  |  Learn AI`, {
            x: 0.8,
            y: 5.02,
            w: 8.4,
            h: 0.45,
            fontSize: 13,
            bold: true,
            color: "FFFFFF",
            align: "center",
          });
          return;
        }

        // Top header bar
        slide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 10,
          h: 0.95,
          fill: { color: activeTheme.primaryHex },
          line: { color: activeTheme.primaryHex },
        });

        slide.addText(s.title, {
          x: 0.55,
          y: 0.14,
          w: 8.2,
          h: 0.68,
          fontSize: 22,
          bold: true,
          color: "FFFFFF",
          valign: "middle",
        });

        slide.addText(`${idx + 1}/${deck.slides.length}`, {
          x: 8.9,
          y: 0.25,
          w: 0.75,
          h: 0.45,
          fontSize: 12,
          bold: true,
          color: "E2E8F0",
          align: "right",
        });

        // Content bullets
        const hasExample = Boolean(s.exampleBox?.trim());
        const bulletHeight = hasExample ? 2.75 : 3.9;

        const bulletRuns = s.bullets.map((b) => ({
          text: b,
          options: {
            bullet: true,
            breakLine: true,
            paraSpaceAfter: 10,
          },
        }));

        if (bulletRuns.length > 0) {
          slide.addText(bulletRuns, {
            x: 0.65,
            y: 1.25,
            w: 8.7,
            h: bulletHeight,
            fontSize: 16,
            color: activeTheme.textHex,
            valign: "top",
          });
        }

        // Example callout box
        if (hasExample) {
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 0.65,
            y: 4.1,
            w: 8.7,
            h: 1.1,
            fill: { color: activeTheme.cardBgHex },
            line: { color: activeTheme.accentHex, width: 1.5 },
          });

          slide.addText(`Ví dụ / Ghi chú nổi bật: ${s.exampleBox}`, {
            x: 0.85,
            y: 4.2,
            w: 8.3,
            h: 0.9,
            fontSize: 14,
            bold: true,
            color: isDark ? "FFFFFF" : activeTheme.primaryHex,
            valign: "middle",
          });
        }

        // Subtle footer
        slide.addText(`${deck.presentationTitle} • ${subject} (${gradeLevel})`, {
          x: 0.55,
          y: 5.28,
          w: 8.9,
          h: 0.25,
          fontSize: 10,
          color: isDark ? "94A3B8" : "64748B",
        });
      });

      const safeFile = (deck.presentationTitle || "bai-giang")
        .toLowerCase()
        .replace(/[^a-z0-9\u00C0-\u024F\u1E00-\u1EFF]+/gi, "-")
        .replace(/^-+|-+$/g, "");
      await pptx.writeFile({
        fileName: `${safeFile || "bai-giang-ai"}.pptx`,
      });
    } finally {
      setExporting(false);
    }
  }

  const currentSlide = deck?.slides[selectedIdx] ?? null;

  return (
    <div className="space-y-6">
      {/* AI Center Key Status */}
      <div
        className={`rounded-2xl border px-4 py-3 flex items-center gap-3 text-xs sm:text-sm ${
          centerAiReady
            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
            : "bg-amber-50 border-amber-200 text-amber-900"
        }`}
      >
        <Sparkles
          className={`w-4 h-4 shrink-0 ${
            centerAiReady ? "text-emerald-600" : "text-amber-600"
          }`}
        />
        <span>
          {centerAiReady
            ? "Gemini AI Trung tâm đã sẵn sàng — nhập chủ đề để AI tự động thiết kế giáo án Slide PowerPoint."
            : "Trung tâm chưa cấu hình Gemini API Key — bạn vẫn có thể tạo khung Slide mẫu và chỉnh sửa hoặc nhờ Admin cài API Key."}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Generator Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
              <Presentation className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Thiết lập Bài giảng AI
              </h2>
              <p className="text-xs text-slate-500">
                Soạn tự động & xuất file .pptx
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Môn học
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Toán học..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Khối lớp
              </label>
              <select
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 bg-white focus:border-indigo-500 focus:outline-none"
              >
                {Array.from({ length: 12 }, (_, i) => `Lớp ${i + 1}`).map(
                  (g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Chủ đề / Tên bài giảng *
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="VD: Phương trình bậc hai một ẩn & Công thức nghiệm"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Số lượng Slide: <strong className="text-indigo-700">{slideCount} slide</strong>
            </label>
            <input
              type="range"
              min={4}
              max={15}
              value={slideCount}
              onChange={(e) => setSlideCount(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Phong cách màu PowerPoint
            </label>
            <div className="grid grid-cols-2 gap-2">
              {THEME_PRESETS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    themeId === t.id
                      ? "border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-500"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: `#${t.primaryHex}` }}
                  />
                  <span className="truncate">{t.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nội dung / Dàn ý muốn nhấn mạnh (tùy chọn)
            </label>
            <textarea
              rows={3}
              value={lessonNotes}
              onChange={(e) => setLessonNotes(e.target.value)}
              placeholder="VD: Nhấn mạnh điều kiện Δ > 0, thêm 2 ví dụ giải nhanh trắc nghiệm..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {errorMsg ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 text-white text-sm font-bold shadow-xs transition cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>AI đang thiết kế bài giảng...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Tạo bài giảng PowerPoint bằng AI</span>
              </>
            )}
          </button>
        </form>

        {/* Right: Live 16:9 Slide Preview & Editor */}
        <div className="lg:col-span-8 space-y-4">
          {noticeMsg ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{noticeMsg}</span>
            </div>
          ) : null}

          {!deck ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
              <Presentation className="w-12 h-12 text-indigo-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">
                Chưa có bài giảng nào được tạo
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Nhập tên bài học ở cột bên trái và bấm{" "}
                <strong>Tạo bài giảng PowerPoint bằng AI</strong> để xem trước
                từng Slide, chỉnh sửa nhanh và tải file <code>.pptx</code>.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              {/* Top Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {deck.presentationTitle}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {deck.slides.length} slide • {deck.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={addBlankSlide}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm Slide
                  </button>

                  <button
                    type="button"
                    onClick={() => setSlideshowOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Trình chiếu thử
                  </button>

                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExportPptx}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    {exporting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Tải file PowerPoint (.pptx)</span>
                  </button>
                </div>
              </div>

              {/* Slide Strip Thumbnails */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {deck.slides.map((s, idx) => (
                  <button
                    key={`${idx}-${s.title}`}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`shrink-0 w-36 text-left rounded-xl border p-2.5 transition cursor-pointer ${
                      idx === selectedIdx
                        ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/30"
                        : "border-slate-200 bg-slate-50 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                      <span>Slide {idx + 1}</span>
                      <span className="text-indigo-600">
                        {SLIDE_TYPE_LABELS[s.slideType] ?? "Nội dung"}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {s.title}
                    </p>
                  </button>
                ))}
              </div>

              {/* Active 16:9 Slide Visual Preview */}
              {currentSlide ? (
                <div className="space-y-4">
                  <div
                    className={`aspect-video rounded-2xl border overflow-hidden shadow-md flex flex-col justify-between ${
                      activeTheme.id === "slate"
                        ? "bg-slate-900 text-white border-slate-700"
                        : "bg-white text-slate-900 border-slate-200"
                    }`}
                  >
                    {currentSlide.slideType === "title" || selectedIdx === 0 ? (
                      <div
                        className={`flex-1 bg-gradient-to-br ${activeTheme.headerBgClass} p-8 flex flex-col items-center justify-center text-center gap-3`}
                      >
                        <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold uppercase tracking-wider">
                          {deck.subtitle || `${subject} • ${gradeLevel}`}
                        </span>
                        <h4 className="text-2xl sm:text-3xl font-extrabold max-w-2xl leading-snug">
                          {currentSlide.title}
                        </h4>
                        <p className="text-xs sm:text-sm opacity-90">
                          Giáo viên: {teacherName} • Nền tảng Learn AI
                        </p>
                      </div>
                    ) : (
                      <>
                        <div
                          className={`px-6 py-3.5 bg-gradient-to-r ${activeTheme.headerBgClass} flex items-center justify-between gap-3`}
                        >
                          <h4 className="text-base sm:text-lg font-extrabold truncate">
                            {currentSlide.title}
                          </h4>
                          <span className="text-xs font-bold opacity-80 shrink-0">
                            {selectedIdx + 1} / {deck.slides.length}
                          </span>
                        </div>

                        <div className="flex-1 p-6 space-y-4 overflow-y-auto">
                          <ul className="space-y-2.5 text-sm sm:text-base">
                            {currentSlide.bullets.map((b, bIdx) => (
                              <li
                                key={bIdx}
                                className="flex items-start gap-2.5 leading-relaxed"
                              >
                                <span
                                  className="mt-2 w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: `#${activeTheme.accentHex}`,
                                  }}
                                />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>

                          {currentSlide.exampleBox?.trim() ? (
                            <div
                              className={`rounded-xl border-l-4 ${activeTheme.accentBorderClass} p-3.5 text-xs sm:text-sm font-medium ${
                                activeTheme.id === "slate"
                                  ? "bg-slate-800 text-sky-100"
                                  : "bg-slate-50 text-slate-800"
                              }`}
                            >
                              <strong className="block text-xs uppercase tracking-wider mb-1 opacity-75">
                                Ví dụ / Ghi chú nổi bật:
                              </strong>
                              {currentSlide.exampleBox}
                            </div>
                          ) : null}
                        </div>

                        <div className="px-6 py-2 border-t border-slate-200/20 text-[11px] opacity-60 flex justify-between">
                          <span>{deck.presentationTitle}</span>
                          <span>{subject} • {gradeLevel}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Inline Slide Editor */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Chỉnh sửa Slide {selectedIdx + 1}
                      </span>
                      {deck.slides.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => deleteSlide(selectedIdx)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Xóa Slide này
                        </button>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tiêu đề Slide
                        </label>
                        <input
                          type="text"
                          value={currentSlide.title}
                          onChange={(e) =>
                            updateSlide(selectedIdx, { title: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Khung Ví dụ nổi bật (tùy chọn)
                        </label>
                        <input
                          type="text"
                          value={currentSlide.exampleBox ?? ""}
                          onChange={(e) =>
                            updateSlide(selectedIdx, {
                              exampleBox: e.target.value,
                            })
                          }
                          placeholder="VD: Giải x² - 5x + 6 = 0..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Các ý chính (mỗi dòng 1 ý)
                      </label>
                      <textarea
                        rows={3}
                        value={currentSlide.bullets.join("\n")}
                        onChange={(e) =>
                          updateSlide(selectedIdx, {
                            bullets: e.target.value.split("\n"),
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ghi chú lời giảng cho Giáo viên (Speaker Notes)
                      </label>
                      <input
                        type="text"
                        value={currentSlide.speakerNotes}
                        onChange={(e) =>
                          updateSlide(selectedIdx, {
                            speakerNotes: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Slideshow Preview Modal */}
      {slideshowOpen && deck && currentSlide ? (
        <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col p-4 sm:p-6">
          <div className="flex items-center justify-between text-white pb-3">
            <span className="text-xs sm:text-sm font-bold text-slate-300">
              {deck.presentationTitle} — Slide {selectedIdx + 1}/
              {deck.slides.length}
            </span>
            <button
              type="button"
              onClick={() => setSlideshowOpen(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
            >
              <X className="w-4 h-4" />
              Thoát trình chiếu (Esc)
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center min-h-0">
            <div
              className={`w-full max-w-5xl aspect-video rounded-2xl border overflow-hidden shadow-2xl flex flex-col justify-between ${
                activeTheme.id === "slate"
                  ? "bg-slate-900 text-white border-slate-700"
                  : "bg-white text-slate-900 border-slate-200"
              }`}
            >
              {currentSlide.slideType === "title" || selectedIdx === 0 ? (
                <div
                  className={`flex-1 bg-gradient-to-br ${activeTheme.headerBgClass} p-10 flex flex-col items-center justify-center text-center gap-4`}
                >
                  <span className="px-4 py-1 rounded-full bg-white/15 text-sm font-bold uppercase tracking-wider">
                    {deck.subtitle}
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-extrabold max-w-3xl leading-tight">
                    {currentSlide.title}
                  </h2>
                  <p className="text-sm sm:text-base opacity-90">
                    Giáo viên: {teacherName}
                  </p>
                </div>
              ) : (
                <>
                  <div
                    className={`px-8 py-5 bg-gradient-to-r ${activeTheme.headerBgClass} flex items-center justify-between`}
                  >
                    <h2 className="text-xl sm:text-2xl font-extrabold">
                      {currentSlide.title}
                    </h2>
                    <span className="text-sm font-bold opacity-80">
                      {selectedIdx + 1}/{deck.slides.length}
                    </span>
                  </div>
                  <div className="flex-1 p-8 space-y-5 overflow-y-auto">
                    <ul className="space-y-3 text-lg sm:text-xl">
                      {currentSlide.bullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-3">
                          <span
                            className="mt-2.5 w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: `#${activeTheme.accentHex}`,
                            }}
                          />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                    {currentSlide.exampleBox?.trim() ? (
                      <div
                        className={`rounded-xl border-l-4 ${activeTheme.accentBorderClass} p-4 text-base font-medium ${
                          activeTheme.id === "slate"
                            ? "bg-slate-800 text-sky-100"
                            : "bg-slate-50 text-slate-800"
                        }`}
                      >
                        {currentSlide.exampleBox}
                      </div>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-3">
            <button
              type="button"
              disabled={selectedIdx === 0}
              onClick={() => setSelectedIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Slide trước
            </button>
            <button
              type="button"
              disabled={selectedIdx === deck.slides.length - 1}
              onClick={() =>
                setSelectedIdx((i) => Math.min(deck.slides.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
            >
              Slide tiếp
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

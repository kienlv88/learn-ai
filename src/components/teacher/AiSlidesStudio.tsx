"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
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
  SlideLayoutVariant,
} from "@/app/api/ai/generate-slides/route";

type ThemePreset = {
  id: "indigo" | "emerald" | "amber" | "violet" | "rose" | "slate";
  name: string;
  primaryHex: string;
  accentHex: string;
  bgHex: string;
  cardBgHex: string;
  textHex: string;
  headerBgClass: string;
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
    accentBorderClass: "border-indigo-500",
  },
  {
    id: "emerald",
    name: "Xanh Ngọc",
    primaryHex: "065F46",
    accentHex: "10B981",
    bgHex: "F0FDF4",
    cardBgHex: "DCFCE7",
    textHex: "0F172A",
    headerBgClass: "from-emerald-800 to-teal-700 text-white",
    accentBorderClass: "border-emerald-500",
  },
  {
    id: "amber",
    name: "Vàng Cam",
    primaryHex: "B45309",
    accentHex: "F59E0B",
    bgHex: "FFFBEB",
    cardBgHex: "FEF3C7",
    textHex: "1E293B",
    headerBgClass: "from-amber-700 to-orange-600 text-white",
    accentBorderClass: "border-amber-500",
  },
  {
    id: "violet",
    name: "Tím Sáng tạo",
    primaryHex: "6D28D9",
    accentHex: "A855F7",
    bgHex: "FAF5FF",
    cardBgHex: "F3E8FF",
    textHex: "1E1B4B",
    headerBgClass: "from-purple-800 to-fuchsia-700 text-white",
    accentBorderClass: "border-purple-500",
  },
  {
    id: "rose",
    name: "Hồng San hô",
    primaryHex: "BE123C",
    accentHex: "FB7185",
    bgHex: "FFF1F2",
    cardBgHex: "FFE4E6",
    textHex: "1F2937",
    headerBgClass: "from-rose-700 to-pink-600 text-white",
    accentBorderClass: "border-rose-500",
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
    accentBorderClass: "border-sky-500",
  },
];

const SLIDE_TYPE_LABELS: Record<GeneratedSlideItem["slideType"], string> = {
  title: "Trang bìa",
  objectives: "Mục tiêu",
  concept: "Kiến thức",
  example: "Ví dụ",
  activity: "Tương tác",
  summary: "Tổng kết",
};

const LAYOUT_OPTIONS: Array<{ id: SlideLayoutVariant; label: string }> = [
  { id: "cards", label: "Thẻ trực quan" },
  { id: "two_column", label: "Chia 2 cột" },
  { id: "steps", label: "Các bước 1-2-3" },
  { id: "quiz", label: "Câu hỏi tương tác" },
  { id: "summary", label: "Tổng kết" },
];

function resolveSlideLayout(
  slide: GeneratedSlideItem,
  idx: number
): SlideLayoutVariant {
  if (idx === 0 || slide.slideType === "title" || slide.layout === "title") {
    return "title";
  }
  if (slide.layout) return slide.layout;
  if (slide.slideType === "example") return "steps";
  if (slide.slideType === "activity") return "quiz";
  if (slide.slideType === "summary") return "summary";
  return "cards";
}

function SlideVisualStage({
  slide,
  idx,
  total,
  deck,
  theme,
  teacherName,
  subject,
  gradeLevel,
  isFullscreen,
}: {
  slide: GeneratedSlideItem;
  idx: number;
  total: number;
  deck: GeneratedDeckPayload;
  theme: ThemePreset;
  teacherName: string;
  subject: string;
  gradeLevel: string;
  isFullscreen?: boolean;
}) {
  const layout = resolveSlideLayout(slide, idx);
  const isDark = theme.id === "slate";
  const emoji = slide.emoji || (layout === "quiz" ? "⚡" : layout === "steps" ? "🧮" : "📘");

  if (layout === "title") {
    return (
      <div
        className={`relative aspect-video rounded-2xl border overflow-hidden shadow-lg flex flex-col justify-center items-center text-center bg-gradient-to-br ${theme.headerBgClass} ${
          isFullscreen ? "p-10 sm:p-14" : "p-6 sm:p-8"
        }`}
      >
        {/* Decorative background circles */}
        <div className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-white/10 blur-xs" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-white/10 blur-xs" />

        <div className="relative z-10 space-y-3 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-bold uppercase tracking-wider">
            <span>{emoji}</span>
            <span>{deck.subtitle || `${subject} • ${gradeLevel}`}</span>
          </div>

          <h4
            className={`font-extrabold leading-tight ${
              isFullscreen ? "text-3xl sm:text-5xl" : "text-xl sm:text-3xl"
            }`}
          >
            {slide.title}
          </h4>

          {slide.bullets.length > 0 ? (
            <p
              className={`opacity-90 max-w-xl mx-auto ${
                isFullscreen ? "text-base sm:text-lg" : "text-xs sm:text-sm"
              }`}
            >
              {slide.bullets[0]}
            </p>
          ) : null}

          <div className="pt-2">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-black/20 text-xs font-semibold">
              Giáo viên: {teacherName} • Learn AI
            </span>
          </div>
        </div>
      </div>
    );
  }

  const mid = Math.ceil(slide.bullets.length / 2);
  const leftItems = slide.bullets.slice(0, mid);
  const rightItems = slide.bullets.slice(mid);

  return (
    <div
      className={`aspect-video rounded-2xl border overflow-hidden shadow-lg flex flex-col justify-between ${
        isDark
          ? "bg-slate-900 text-white border-slate-700"
          : "bg-white text-slate-900 border-slate-200"
      }`}
    >
      {/* Header Bar */}
      <div
        className={`px-5 py-3 bg-gradient-to-r ${theme.headerBgClass} flex items-center justify-between gap-3 shrink-0`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-base shrink-0">
            {emoji}
          </span>
          <h4
            className={`font-extrabold truncate ${
              isFullscreen ? "text-xl sm:text-2xl" : "text-sm sm:text-lg"
            }`}
          >
            {slide.title}
          </h4>
        </div>
        <span className="px-2.5 py-0.5 rounded-lg bg-black/20 text-xs font-bold shrink-0">
          {idx + 1} / {total}
        </span>
      </div>

      {/* Dynamic Visual Body */}
      <div
        className={`flex-1 overflow-y-auto flex flex-col justify-center ${
          isFullscreen ? "p-7 sm:p-9 gap-5" : "p-4 sm:p-5 gap-3"
        }`}
      >
        {layout === "two_column" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div
              className={`rounded-xl border p-3.5 space-y-2 ${
                isDark
                  ? "bg-slate-800/90 border-slate-700"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div
                className="text-xs font-extrabold uppercase tracking-wider"
                style={{ color: `#${isDark ? "38BDF8" : theme.primaryHex}` }}
              >
                {slide.leftTitle || "Nội dung chính"}
              </div>
              <ul
                className={`space-y-1.5 ${
                  isFullscreen ? "text-base" : "text-xs sm:text-sm"
                }`}
              >
                {leftItems.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: `#${theme.accentHex}` }}
                    />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div
              className={`rounded-xl border p-3.5 space-y-2 ${
                isDark
                  ? "bg-slate-800/90 border-slate-700"
                  : "bg-indigo-50/50 border-indigo-200/70"
              }`}
            >
              <div
                className="text-xs font-extrabold uppercase tracking-wider"
                style={{ color: `#${isDark ? "38BDF8" : theme.primaryHex}` }}
              >
                {slide.rightTitle || "Phân tích & Lưu ý"}
              </div>
              <ul
                className={`space-y-1.5 ${
                  isFullscreen ? "text-base" : "text-xs sm:text-sm"
                }`}
              >
                {(rightItems.length > 0 ? rightItems : leftItems).map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: `#${theme.accentHex}` }}
                    />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : layout === "steps" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {slide.bullets.map((b, i) => (
              <div
                key={i}
                className={`rounded-xl border p-3 flex items-start gap-3 ${
                  isDark
                    ? "bg-slate-800/80 border-slate-700"
                    : "bg-slate-50/90 border-slate-200"
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs"
                  style={{ backgroundColor: `#${theme.primaryHex}` }}
                >
                  {i + 1}
                </span>
                <p
                  className={`leading-snug ${
                    isFullscreen ? "text-base" : "text-xs sm:text-sm"
                  }`}
                >
                  {b}
                </p>
              </div>
            ))}
          </div>
        ) : layout === "quiz" ? (
          <div className="space-y-2.5">
            {slide.bullets[0] ? (
              <div
                className={`rounded-xl border-2 p-3.5 font-bold ${
                  theme.accentBorderClass
                } ${
                  isDark ? "bg-slate-800 text-white" : "bg-amber-50/60 text-slate-900"
                } ${isFullscreen ? "text-lg" : "text-xs sm:text-sm"}`}
              >
                ❓ {slide.bullets[0]}
              </div>
            ) : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {slide.bullets.slice(1).map((opt, i) => (
                <div
                  key={i}
                  className={`rounded-xl border px-3 py-2 font-medium ${
                    isDark
                      ? "bg-slate-800/70 border-slate-700 text-slate-100"
                      : "bg-slate-50 border-slate-200 text-slate-800"
                  } ${isFullscreen ? "text-base" : "text-xs"}`}
                >
                  {opt}
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* cards & summary */
          <div
            className={`grid gap-2.5 ${
              slide.bullets.length >= 3 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {slide.bullets.map((b, i) => (
              <div
                key={i}
                className={`rounded-xl border-t-4 border-x border-b p-3 flex items-start gap-2.5 ${
                  theme.accentBorderClass
                } ${
                  isDark
                    ? "bg-slate-800/80 border-x-slate-700 border-b-slate-700"
                    : "bg-slate-50/80 border-x-slate-200 border-b-slate-200"
                }`}
              >
                <span
                  className="mt-1 w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: `#${theme.accentHex}` }}
                />
                <span
                  className={`leading-snug ${
                    isFullscreen ? "text-base" : "text-xs sm:text-sm"
                  }`}
                >
                  {b}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Highlighted Formula / Example / Answer Callout */}
        {slide.exampleBox?.trim() ? (
          <div
            className={`rounded-xl border-l-4 ${theme.accentBorderClass} px-3.5 py-2.5 font-semibold ${
              isDark
                ? "bg-slate-800 text-sky-100"
                : "bg-indigo-50/70 text-slate-800"
            } ${isFullscreen ? "text-sm sm:text-base" : "text-xs"}`}
          >
            <span className="font-extrabold mr-1.5">💡 Điểm nhấn:</span>
            {slide.exampleBox}
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <div className="px-5 py-1.5 border-t border-slate-200/20 text-[10px] opacity-65 flex justify-between shrink-0">
        <span>{deck.presentationTitle}</span>
        <span>
          {subject} • {gradeLevel}
        </span>
      </div>
    </div>
  );
}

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
          `AI đã thiết kế xong ${json.deck.slides.length} slide sinh động với đa dạng bố cục! Bạn có thể đổi màu, đổi kiểu bố cục từng slide hoặc xuất file .pptx ngay.`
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
      layout: "cards",
      emoji: "💡",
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
        const layout = resolveSlideLayout(s, idx);
        const emoji = s.emoji || "📘";
        slide.background = { color: activeTheme.bgHex };

        if (s.speakerNotes?.trim()) {
          slide.addNotes(s.speakerNotes.trim());
        }

        if (layout === "title") {
          slide.background = { color: activeTheme.primaryHex };
          // Decorative corner shapes
          slide.addShape(pptx.ShapeType.ellipse, {
            x: 8.2,
            y: -0.9,
            w: 2.8,
            h: 2.8,
            fill: { color: activeTheme.accentHex, transparency: 72 },
            line: { color: activeTheme.accentHex, transparency: 100 },
          });
          slide.addShape(pptx.ShapeType.rect, {
            x: 0,
            y: 4.88,
            w: 10,
            h: 0.74,
            fill: { color: activeTheme.accentHex },
            line: { color: activeTheme.accentHex },
          });

          slide.addText(`${emoji}  ${s.title}`, {
            x: 0.7,
            y: 1.4,
            w: 8.6,
            h: 1.6,
            fontSize: 32,
            bold: true,
            color: "FFFFFF",
            align: "center",
            valign: "middle",
          });

          slide.addText(deck.subtitle || `${subject} • ${gradeLevel}`, {
            x: 1.0,
            y: 3.15,
            w: 8.0,
            h: 0.65,
            fontSize: 18,
            color: "E2E8F0",
            align: "center",
          });

          slide.addText(`Giáo viên: ${teacherName}  |  Nền tảng Learn AI`, {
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

        // Header bar
        slide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 10,
          h: 0.92,
          fill: { color: activeTheme.primaryHex },
          line: { color: activeTheme.primaryHex },
        });

        slide.addText(`${emoji}  ${s.title}`, {
          x: 0.5,
          y: 0.12,
          w: 8.3,
          h: 0.68,
          fontSize: 21,
          bold: true,
          color: "FFFFFF",
          valign: "middle",
        });

        slide.addText(`${idx + 1}/${deck.slides.length}`, {
          x: 8.9,
          y: 0.24,
          w: 0.75,
          h: 0.42,
          fontSize: 12,
          bold: true,
          color: "E2E8F0",
          align: "right",
        });

        const hasExample = Boolean(s.exampleBox?.trim());
        const contentBottom = hasExample ? 3.95 : 5.05;

        if (layout === "two_column") {
          const mid = Math.ceil(s.bullets.length / 2);
          const left = s.bullets.slice(0, mid);
          const right = s.bullets.slice(mid);

          // Left Card
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 0.55,
            y: 1.15,
            w: 4.3,
            h: contentBottom - 1.15,
            fill: { color: isDark ? "1E293B" : "FFFFFF" },
            line: { color: activeTheme.accentHex, width: 1.2 },
          });
          slide.addText(s.leftTitle || "Nội dung chính", {
            x: 0.75,
            y: 1.28,
            w: 3.9,
            h: 0.35,
            fontSize: 14,
            bold: true,
            color: isDark ? "38BDF8" : activeTheme.primaryHex,
          });
          slide.addText(
            left.map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true, paraSpaceAfter: 8 },
            })),
            {
              x: 0.75,
              y: 1.7,
              w: 3.9,
              h: contentBottom - 1.85,
              fontSize: 14,
              color: activeTheme.textHex,
              valign: "top",
            }
          );

          // Right Card
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 5.15,
            y: 1.15,
            w: 4.3,
            h: contentBottom - 1.15,
            fill: { color: activeTheme.cardBgHex },
            line: { color: activeTheme.accentHex, width: 1.2 },
          });
          slide.addText(s.rightTitle || "Phân tích & Lưu ý", {
            x: 5.35,
            y: 1.28,
            w: 3.9,
            h: 0.35,
            fontSize: 14,
            bold: true,
            color: isDark ? "38BDF8" : activeTheme.primaryHex,
          });
          slide.addText(
            (right.length > 0 ? right : left).map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true, paraSpaceAfter: 8 },
            })),
            {
              x: 5.35,
              y: 1.7,
              w: 3.9,
              h: contentBottom - 1.85,
              fontSize: 14,
              color: activeTheme.textHex,
              valign: "top",
            }
          );
        } else if (layout === "steps") {
          const items = s.bullets.slice(0, 4);
          items.forEach((b, stepIdx) => {
            const col = stepIdx % 2;
            const row = Math.floor(stepIdx / 2);
            const cardX = 0.55 + col * 4.55;
            const cardY = 1.18 + row * 1.38;
            const cardH = 1.22;

            slide.addShape(pptx.ShapeType.roundRect, {
              x: cardX,
              y: cardY,
              w: 4.35,
              h: cardH,
              fill: { color: isDark ? "1E293B" : "FFFFFF" },
              line: { color: activeTheme.accentHex, width: 1.2 },
            });
            slide.addShape(pptx.ShapeType.ellipse, {
              x: cardX + 0.16,
              y: cardY + 0.36,
              w: 0.48,
              h: 0.48,
              fill: { color: activeTheme.primaryHex },
              line: { color: activeTheme.primaryHex },
            });
            slide.addText(String(stepIdx + 1), {
              x: cardX + 0.16,
              y: cardY + 0.36,
              w: 0.48,
              h: 0.48,
              fontSize: 14,
              bold: true,
              color: "FFFFFF",
              align: "center",
              valign: "middle",
            });
            slide.addText(b, {
              x: cardX + 0.76,
              y: cardY + 0.14,
              w: 3.45,
              h: cardH - 0.28,
              fontSize: 13.5,
              color: activeTheme.textHex,
              valign: "middle",
            });
          });
        } else {
          // cards, quiz, summary
          const items = s.bullets.slice(0, 4);
          items.forEach((b, cIdx) => {
            const col = items.length >= 3 ? cIdx % 2 : 0;
            const row = items.length >= 3 ? Math.floor(cIdx / 2) : cIdx;
            const cardW = items.length >= 3 ? 4.35 : 8.9;
            const cardX = 0.55 + col * 4.55;
            const cardY = 1.18 + row * 1.35;

            slide.addShape(pptx.ShapeType.roundRect, {
              x: cardX,
              y: cardY,
              w: cardW,
              h: 1.2,
              fill: { color: isDark ? "1E293B" : "FFFFFF" },
              line: { color: activeTheme.accentHex, width: 1.2 },
            });
            slide.addShape(pptx.ShapeType.rect, {
              x: cardX,
              y: cardY,
              w: cardW,
              h: 0.08,
              fill: { color: activeTheme.accentHex },
              line: { color: activeTheme.accentHex },
            });
            slide.addText(b, {
              x: cardX + 0.2,
              y: cardY + 0.15,
              w: cardW - 0.4,
              h: 0.95,
              fontSize: 14,
              color: activeTheme.textHex,
              valign: "middle",
            });
          });
        }

        if (hasExample) {
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 0.55,
            y: 4.15,
            w: 8.9,
            h: 0.98,
            fill: { color: activeTheme.cardBgHex },
            line: { color: activeTheme.accentHex, width: 1.5 },
          });

          slide.addText(`💡 Điểm nhấn: ${s.exampleBox}`, {
            x: 0.75,
            y: 4.22,
            w: 8.5,
            h: 0.84,
            fontSize: 13.5,
            bold: true,
            color: isDark ? "FFFFFF" : activeTheme.primaryHex,
            valign: "middle",
          });
        }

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
            ? "Gemini AI Trung tâm đã sẵn sàng — tự động thiết kế Slide đa dạng bố cục (Thẻ trực quan, 2 cột, Các bước 1-2-3, Trắc nghiệm nhanh) và xuất PowerPoint (.pptx)."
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
                Soạn sinh động &amp; xuất file .pptx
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
              Số lượng Slide:{" "}
              <strong className="text-indigo-700">{slideCount} slide</strong>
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
              Phong cách màu PowerPoint (6 mẫu)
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
              placeholder="VD: Nhấn mạnh điều kiện Δ > 0, thêm ví dụ trực quan & câu hỏi tương tác..."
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
                từng Slide, tùy biến bố cục và tải file <code>.pptx</code>.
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
                    className={`shrink-0 w-40 text-left rounded-xl border p-2.5 transition cursor-pointer ${
                      idx === selectedIdx
                        ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/30"
                        : "border-slate-200 bg-slate-50 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                      <span>
                        {s.emoji || "📄"} Slide {idx + 1}
                      </span>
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
                  <SlideVisualStage
                    slide={currentSlide}
                    idx={selectedIdx}
                    total={deck.slides.length}
                    deck={deck}
                    theme={activeTheme}
                    teacherName={teacherName}
                    subject={subject}
                    gradeLevel={gradeLevel}
                  />

                  {/* Inline Slide Editor + Layout Switcher */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <LayoutGrid className="w-3.5 h-3.5 text-indigo-600" />
                        Tùy chỉnh Slide {selectedIdx + 1}
                      </span>

                      <div className="flex items-center gap-2">
                        {selectedIdx > 0 ? (
                          <select
                            value={resolveSlideLayout(currentSlide, selectedIdx)}
                            onChange={(e) =>
                              updateSlide(selectedIdx, {
                                layout: e.target.value as SlideLayoutVariant,
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 focus:outline-none"
                            title="Đổi kiểu bố cục Slide"
                          >
                            {LAYOUT_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                Bố cục: {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : null}

                        {deck.slides.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => deleteSlide(selectedIdx)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Xóa Slide
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Biểu tượng
                        </label>
                        <input
                          type="text"
                          value={currentSlide.emoji ?? "📘"}
                          onChange={(e) =>
                            updateSlide(selectedIdx, { emoji: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-center text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-5">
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

                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Khung Điểm nhấn / Công thức / Đáp án
                        </label>
                        <input
                          type="text"
                          value={currentSlide.exampleBox ?? ""}
                          onChange={(e) =>
                            updateSlide(selectedIdx, {
                              exampleBox: e.target.value,
                            })
                          }
                          placeholder="VD: Δ = b² - 4ac..."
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
            <div className="w-full max-w-5xl">
              <SlideVisualStage
                slide={currentSlide}
                idx={selectedIdx}
                total={deck.slides.length}
                deck={deck}
                theme={activeTheme}
                teacherName={teacherName}
                subject={subject}
                gradeLevel={gradeLevel}
                isFullscreen
              />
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

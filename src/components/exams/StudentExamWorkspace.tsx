"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  HelpCircle,
  ImagePlus,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Timer,
  Trash2,
  WifiOff,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { analyzeAndOptimizeHandwrittenPhoto } from "@/lib/image-quality";
import { MathFormulaToolbar } from "@/components/exams/MathFormulaToolbar";
import { EnglishListeningPlayer } from "@/components/exams/EnglishListeningPlayer";
import {
  saveDraftAnswersAction,
  startOrResumeAttemptAction,
  submitAssignmentAnswersAction,
} from "@/app/actions/exams";
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type StudentAssignmentQuestion,
} from "@/types/exam.types";
import type {
  QuestionGradingStatus,
  SubmissionAiFeedback,
} from "@/types/grading.types";

export type SubmissionSummary = {
  score: number | null;
  submitted_at: string;
  graded_at: string | null;
  duration_seconds: number | null;
  answers: Record<string, string>;
  signedImageUrls: string[];
  aiFeedback: SubmissionAiFeedback | null;
};

type UploadedPhotoItem = {
  storagePath: string;
  previewUrl: string;
  fileName: string;
  qualityWarning?: string | null;
};

type LocalDraftPayload = {
  answers: Record<string, string>;
  pendingAutoSubmit?: boolean;
  updatedAt: number;
};

function getLocalDraftKey(assignmentId: string, studentId: string): string {
  return `learnai_exam_draft_${assignmentId}_${studentId}`;
}

function readLocalDraft(
  assignmentId: string,
  studentId: string
): LocalDraftPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      getLocalDraftKey(assignmentId, studentId)
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalDraftPayload;
    if (parsed && typeof parsed === "object" && parsed.answers) {
      return parsed;
    }
  } catch {
    // Ignore storage parse error
  }
  return null;
}

function writeLocalDraft(
  assignmentId: string,
  studentId: string,
  payload: LocalDraftPayload
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getLocalDraftKey(assignmentId, studentId),
      JSON.stringify(payload)
    );
  } catch {
    // Ignore quota exceeded
  }
}

function clearLocalDraft(assignmentId: string, studentId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(getLocalDraftKey(assignmentId, studentId));
  } catch {
    // Ignore
  }
}

function computeRemainingSeconds(
  startedAtIso: string | null,
  timeLimitMinutes: number | null,
  dueDateIso: string | null
): number | null {
  if (!startedAtIso) return null;

  const deadlines: number[] = [];
  if (timeLimitMinutes && timeLimitMinutes > 0) {
    deadlines.push(
      new Date(startedAtIso).getTime() + timeLimitMinutes * 60 * 1000
    );
  }
  if (dueDateIso) {
    deadlines.push(new Date(dueDateIso).getTime());
  }
  if (deadlines.length === 0) return null;

  const earliestDeadline = Math.min(...deadlines);
  const rawRemaining = Math.max(
    0,
    Math.floor((earliestDeadline - Date.now()) / 1000)
  );
  return timeLimitMinutes && timeLimitMinutes > 0
    ? Math.min(timeLimitMinutes * 60, rawRemaining)
    : rawRemaining;
}

function formatCountdown(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0
    ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
}

function sanitizeImageName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function StudentExamWorkspace({
  assignmentId,
  studentId,
  classId,
  classNameTitle,
  classSubject = "",
  title,
  description,
  timeLimitMinutes,
  dueDateIso,
  totalPoints,
  questions,
  initialStartedAt,
  initialDraftAnswers,
  existingSubmission,
  serverIsPastDue = false,
}: {
  assignmentId: string;
  studentId: string;
  classId: string;
  classNameTitle: string;
  classSubject?: string;
  title: string;
  description: string;
  timeLimitMinutes: number | null;
  dueDateIso: string | null;
  totalPoints: number;
  questions: StudentAssignmentQuestion[];
  initialStartedAt: string | null;
  initialDraftAnswers: Record<string, string>;
  existingSubmission: SubmissionSummary | null;
  serverIsPastDue?: boolean;
}) {
  const router = useRouter();
  const isMathSubject = /toán|math|hình học|đại số|giải tích/i.test(
    classSubject.trim()
  );

  const [startedAt, setStartedAt] = useState<string | null>(initialStartedAt);
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    if (existingSubmission) return initialDraftAnswers;
    const local = readLocalDraft(assignmentId, studentId);
    if (local?.answers && Object.keys(local.answers).length > 0) {
      return { ...initialDraftAnswers, ...local.answers };
    }
    return initialDraftAnswers;
  });
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhotoItem[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingAutoSubmit, setPendingAutoSubmit] = useState<boolean>(() => {
    if (existingSubmission) return false;
    return Boolean(readLocalDraft(assignmentId, studentId)?.pendingAutoSubmit);
  });
  const [autoSaveLabel, setAutoSaveLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submissionDone, setSubmissionDone] =
    useState<SubmissionSummary | null>(existingSubmission);

  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() =>
    computeRemainingSeconds(initialStartedAt, timeLimitMinutes, dueDateIso)
  );

  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const photosRef = useRef(uploadedPhotos);
  useEffect(() => {
    photosRef.current = uploadedPhotos;
  }, [uploadedPhotos]);

  const autoSubmittedRef = useRef(false);
  const submittingRef = useRef(false);
  const saveTimeoutRef = useRef<number | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const mathFieldRefs = useRef<
    Record<string, HTMLTextAreaElement | HTMLInputElement | null>
  >({});

  const isPastDueBeforeStart =
    !startedAt && !submissionDone && serverIsPastDue;

  const performSubmit = useCallback(
    async (isAutoTimeout = false) => {
      if (submittingRef.current) return;

      const currentAnswers = answersRef.current;
      const currentPaths = photosRef.current.map((p) => p.storagePath);

      // Edge Case: Offline when submitting or when timer hits 00:00 -> queue submission safely
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
        setPendingAutoSubmit(true);
        writeLocalDraft(assignmentId, studentId, {
          answers: currentAnswers,
          pendingAutoSubmit: true,
          updatedAt: Date.now(),
        });
        setError(
          isAutoTimeout
            ? "Đã hết giờ làm bài nhưng thiết bị đang mất kết nối mạng. Bài làm đã được khóa tạm an toàn trên máy và sẽ tự động nộp ngay khi có mạng trở lại!"
            : "Thiết bị đang mất kết nối mạng. Bài làm của bạn đã được lưu tạm an toàn trên máy và sẽ tự động nộp ngay khi có mạng trở lại!"
        );
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);
      setError(null);

      try {
        const res = await submitAssignmentAnswersAction(
          assignmentId,
          currentAnswers,
          currentPaths
        );

        if (res.error) {
          setError(res.error);
          return;
        }

        clearLocalDraft(assignmentId, studentId);
        setPendingAutoSubmit(false);
        setSubmissionDone({
          score: res.score ?? 0,
          submitted_at: res.submittedAt ?? new Date().toISOString(),
          graded_at: res.submittedAt ?? new Date().toISOString(),
          duration_seconds: res.aiFeedback?.duration_seconds ?? null,
          answers: currentAnswers,
          signedImageUrls:
            res.signedImageUrls ?? photosRef.current.map((p) => p.previewUrl),
          aiFeedback: res.aiFeedback ?? null,
        });

        if (isAutoTimeout) {
          setAutoSaveLabel(
            "Hết thời gian — Hệ thống đã tự động thu & chấm bài!"
          );
        }
        router.refresh();
      } catch {
        // Network dropped mid-request -> preserve answers & schedule retry on reconnect
        setPendingAutoSubmit(true);
        writeLocalDraft(assignmentId, studentId, {
          answers: currentAnswers,
          pendingAutoSubmit: true,
          updatedAt: Date.now(),
        });
        setError(
          "Mất kết nối trong lúc gửi bài. Toàn bộ đáp án đã được lưu an toàn trên máy — hệ thống sẽ tự nộp lại khi kết nối ổn định hoặc bạn bấm 'Thử nộp lại ngay'."
        );
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [assignmentId, router, studentId]
  );

  // Monitor browser online/offline state & auto-sync/auto-submit on reconnect
  useEffect(() => {
    if (submissionDone) return;

    const handleOffline = () => {
      setIsOnline(false);
      writeLocalDraft(assignmentId, studentId, {
        answers: answersRef.current,
        pendingAutoSubmit,
        updatedAt: Date.now(),
      });
      setAutoSaveLabel("Đang mất mạng — đã lưu nháp cục bộ trên máy");
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (startedAt && !submissionDone) {
        if (pendingAutoSubmit) {
          setAutoSaveLabel("Đã có mạng trở lại — đang tự động nộp bài...");
          performSubmit(true);
        } else {
          saveDraftAnswersAction(assignmentId, answersRef.current)
            .then(() => {
              setAutoSaveLabel(
                `Đã đồng bộ lại nháp lúc ${new Date().toLocaleTimeString("vi-VN")}`
              );
            })
            .catch(() => {});
        }
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (startedAt && !submissionDone) {
        writeLocalDraft(assignmentId, studentId, {
          answers: answersRef.current,
          pendingAutoSubmit,
          updatedAt: Date.now(),
        });
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [
    assignmentId,
    pendingAutoSubmit,
    performSubmit,
    startedAt,
    studentId,
    submissionDone,
  ]);

  useEffect(() => {
    if (!startedAt || submissionDone) return;

    const timerId = window.setInterval(() => {
      const next = computeRemainingSeconds(
        startedAt,
        timeLimitMinutes,
        dueDateIso
      );
      setRemainingSeconds(next);

      if (next !== null && next <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        window.clearInterval(timerId);
        performSubmit(true);
      }
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [dueDateIso, performSubmit, startedAt, submissionDone, timeLimitMinutes]);

  function handleAnswerChange(questionId: string, value: string) {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      // Immediately persist locally so sudden network drop or browser crash never loses work
      writeLocalDraft(assignmentId, studentId, {
        answers: next,
        pendingAutoSubmit,
        updatedAt: Date.now(),
      });

      if (saveTimeoutRef.current !== null) {
        window.clearTimeout(saveTimeoutRef.current);
      }
      saveTimeoutRef.current = window.setTimeout(() => {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          setAutoSaveLabel(
            `Đang mất mạng — đã lưu tạm trên máy lúc ${new Date().toLocaleTimeString("vi-VN")}`
          );
          return;
        }
        saveDraftAnswersAction(assignmentId, next)
          .then(() => {
            setAutoSaveLabel(
              `Đã lưu nháp lúc ${new Date().toLocaleTimeString("vi-VN")}`
            );
          })
          .catch(() => {
            setAutoSaveLabel("Đang lưu tạm trên máy (chờ đồng bộ máy chủ)");
          });
      }, 900);
      return next;
    });
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError(
        "Thiết bị đang mất kết nối mạng nên chưa thể tải ảnh lên. Hãy đợi có mạng rồi tải ảnh lại nhé."
      );
      return;
    }

    if (uploadedPhotos.length + files.length > 5) {
      setError("Bạn chỉ có thể đính kèm tối đa 5 ảnh bài làm viết tay.");
      return;
    }

    setUploadingPhoto(true);
    setError(null);

    try {
      const supabase = createClient();
      const newItems: UploadedPhotoItem[] = [];

      for (const file of files) {
        if (file.size > 20 * 1024 * 1024) {
          setError(`Ảnh "${file.name}" vượt quá giới hạn 20MB.`);
          continue;
        }

        // Edge Case: Check blur/low-res/lighting & compress oversized images for faster AI Vision grading
        const quality = await analyzeAndOptimizeHandwrittenPhoto(file);
        const fileToUpload = quality.optimizedFile;

        const safeName = sanitizeImageName(fileToUpload.name);
        const storagePath = `${assignmentId}/${studentId}/${crypto.randomUUID()}-${safeName}`;

        const { error: uploadErr } = await supabase.storage
          .from("submission-images")
          .upload(storagePath, fileToUpload, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadErr) {
          setError(`Không thể tải ảnh "${file.name}": ${uploadErr.message}`);
          continue;
        }

        newItems.push({
          storagePath,
          previewUrl: URL.createObjectURL(fileToUpload),
          fileName: file.name,
          qualityWarning: quality.warning,
        });
      }

      if (newItems.length > 0) {
        setUploadedPhotos((prev) => [...prev, ...newItems]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi tải ảnh bài làm."
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleRemovePhoto(storagePath: string) {
    setUploadedPhotos((prev) =>
      prev.filter((p) => p.storagePath !== storagePath)
    );
    const supabase = createClient();
    await supabase.storage.from("submission-images").remove([storagePath]);
  }

  async function handleStartExam() {
    setStarting(true);
    setError(null);
    const res = await startOrResumeAttemptAction(assignmentId);
    setStarting(false);

    if (res.error || !res.startedAt) {
      setError(res.error ?? "Không thể bắt đầu bài làm.");
      return;
    }

    setStartedAt(res.startedAt);
    if (res.draftAnswers && Object.keys(res.draftAnswers).length > 0) {
      setAnswers(res.draftAnswers);
    }
    setRemainingSeconds(
      computeRemainingSeconds(res.startedAt, timeLimitMinutes, dueDateIso)
    );
  }

  // =========================================================================
  // 1. GRADED RESULT VIEW (Giai đoạn 4)
  // =========================================================================
  if (submissionDone) {
    const fb = submissionDone.aiFeedback;
    const itemsMap = new Map(
      (fb?.items ?? []).map((item) => [item.question_id, item])
    );

    const correctCount =
      fb?.items.filter((i) => i.status === "correct").length ?? 0;
    const partialCount =
      fb?.items.filter((i) => i.status === "partial").length ?? 0;
    const wrongOrBlankCount =
      questions.length - correctCount - partialCount;

    const statusBadgeConfig: Record<
      QuestionGradingStatus,
      { label: string; style: string; Icon: typeof CheckCircle2 }
    > = {
      correct: {
        label: "Đúng hoàn toàn",
        style: "bg-emerald-100 text-emerald-800 border-emerald-200",
        Icon: CheckCircle2,
      },
      partial: {
        label: "Đạt một phần",
        style: "bg-amber-100 text-amber-800 border-amber-200",
        Icon: HelpCircle,
      },
      incorrect: {
        label: "Chưa chính xác",
        style: "bg-red-100 text-red-800 border-red-200",
        Icon: XCircle,
      },
      unanswered: {
        label: "Bỏ trống",
        style: "bg-slate-100 text-slate-600 border-slate-200",
        Icon: HelpCircle,
      },
    };

    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-16">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/student"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại Bảng điều khiển Học sinh
          </Link>

          <Link
            href={`/student/classes/${classId}`}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
          >
            Về trang lớp {classNameTitle} →
          </Link>
        </div>

        {/* Overall Score & AI Summary Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold">
                  {classNameTitle}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  {fb?.graded_by === "gemini-4-hydrogen"
                    ? "Đã chấm chi tiết bởi Gemini 4 Hydrogen"
                    : "Đã chấm tự động theo Đáp án & Rubric"}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Kết quả: {title}
              </h1>
              <p className="text-xs text-slate-500">
                Nộp lúc{" "}
                {new Date(submissionDone.submitted_at).toLocaleString("vi-VN")}
                {submissionDone.duration_seconds
                  ? ` • Thời gian hoàn thành: ${formatCountdown(
                      submissionDone.duration_seconds
                    )}`
                  : ""}
              </p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white px-7 py-5 text-center shrink-0 shadow-md">
              <span className="text-xs uppercase tracking-wider font-semibold text-emerald-100 flex items-center justify-center gap-1">
                <Award className="w-4 h-4" />
                Tổng điểm đạt được
              </span>
              <p className="text-4xl font-extrabold mt-1">
                {submissionDone.score ?? 0}
                <span className="text-lg font-medium text-emerald-100">
                  /{fb?.max_score ?? totalPoints}
                </span>
              </p>
              {fb ? (
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-semibold">
                  Đạt {fb.percentage}%
                </span>
              ) : null}
            </div>
          </div>

          {/* Breakdown Counters */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-3.5 text-center">
              <span className="text-2xl font-bold text-emerald-700 block">
                {correctCount}
              </span>
              <span className="text-xs font-medium text-emerald-800">
                Câu đúng trọn vẹn
              </span>
            </div>

            <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-3.5 text-center">
              <span className="text-2xl font-bold text-amber-700 block">
                {partialCount}
              </span>
              <span className="text-xs font-medium text-amber-800">
                Đạt điểm từng phần
              </span>
            </div>

            <div className="rounded-xl bg-red-50/70 border border-red-100 p-3.5 text-center">
              <span className="text-2xl font-bold text-red-700 block">
                {wrongOrBlankCount}
              </span>
              <span className="text-xs font-medium text-red-800">
                Chưa đúng / Bỏ trống
              </span>
            </div>
          </div>

          {/* Overall AI Comment */}
          {fb?.overall_comment ? (
            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-4 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-indigo-950 leading-relaxed">
                <strong className="font-bold block mb-0.5">
                  Nhận xét tổng quan từ Trợ giảng AI:
                </strong>
                {fb.overall_comment}
              </div>
            </div>
          ) : null}

          {/* Blurry / Unreadable Handwritten Image Review Banner */}
          {fb?.needs_teacher_review ||
          fb?.image_legibility === "unreadable" ||
          fb?.image_legibility === "partially_readable" ? (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950 leading-relaxed">
                <strong className="font-bold block mb-0.5">
                  {fb.image_legibility === "unreadable"
                    ? "Ảnh bài viết tay quá mờ / khó đọc — Đã chuyển Giáo viên xem trực tiếp"
                    : "Một phần ảnh viết tay chưa rõ nét — Đã gắn cờ để Giáo viên kiểm tra lại"}
                </strong>
                <span>
                  {fb.legibility_note ||
                    "AI không đoán bừa phần chữ bị mờ để đảm bảo công bằng. Giáo viên sẽ xem trực tiếp ảnh gốc của bạn và cập nhật điểm nếu cần."}
                </span>
              </div>
            </div>
          ) : null}

          {/* Uploaded Handwritten Photos Gallery */}
          {submissionDone.signedImageUrls.length > 0 ? (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                Ảnh bài làm viết tay đã nộp ({submissionDone.signedImageUrls.length})
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {submissionDone.signedImageUrls.map((url, idx) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-xl overflow-hidden border border-slate-200 hover:border-indigo-400 transition bg-slate-100 aspect-4/3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Bài làm viết tay trang ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </a>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Per-Question Detailed Solutions & AI Feedback */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Chi tiết chấm điểm & Lời giải từng câu ({questions.length} câu)
          </h2>

          {questions.map((q, idx) => {
            const detail = itemsMap.get(q.id);
            const statusKey: QuestionGradingStatus =
              detail?.status ?? "unanswered";
            const badge = statusBadgeConfig[statusKey];
            const BadgeIcon = badge.Icon;
            const rawStudentAns =
              detail?.student_answer ||
              submissionDone.answers[q.id] ||
              "(Bỏ trống)";

            return (
              <div
                key={q.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                      Câu {idx + 1}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
                      {q.topic || "Tổng hợp"} • {DIFFICULTY_LABELS[q.difficulty]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-bold whitespace-nowrap ${badge.style}`}
                    >
                      <BadgeIcon className="w-3.5 h-3.5 shrink-0" />
                      {badge.label}
                    </span>
                    {detail?.needs_teacher_review ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold whitespace-nowrap">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Cần GV xem lại ảnh
                      </span>
                    ) : null}
                  </div>

                  <span className="px-3 py-1 rounded-xl bg-slate-100 text-slate-900 text-xs font-extrabold">
                    {detail?.earned_points ?? 0} / {detail?.max_points ?? q.points}{" "}
                    điểm
                  </span>
                </div>

                <EnglishListeningPlayer prompt={q.prompt} defaultShowTranscript={false} />

                {q.question_type === "mcq" && q.options ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt) => {
                      const isCorrectOpt =
                        detail?.correct_answer.toUpperCase() === opt.id;
                      const isStudentChoice =
                        rawStudentAns.trim().toUpperCase() === opt.id;

                      return (
                        <div
                          key={opt.id}
                          className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm border ${
                            isCorrectOpt
                              ? "border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold"
                              : isStudentChoice
                                ? "border-red-300 bg-red-50 text-red-900"
                                : "border-slate-200 bg-slate-50/50 text-slate-700"
                          }`}
                        >
                          <strong>{opt.id}.</strong> {opt.text}
                          {isCorrectOpt ? " ✓ (Đáp án đúng)" : ""}
                          {!isCorrectOpt && isStudentChoice ? " ✗ (Bạn chọn)" : ""}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs sm:text-sm space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-600">
                        Bài làm của bạn:{" "}
                      </span>
                      <span className="text-slate-900 font-medium whitespace-pre-line">
                        {rawStudentAns}
                      </span>
                    </div>
                    {detail?.handwritten_transcript ? (
                      <div className="text-indigo-800 bg-indigo-50/70 rounded-lg p-2.5 border border-indigo-100">
                        <strong>AI đọc từ ảnh viết tay:</strong>{" "}
                        {detail.handwritten_transcript}
                      </div>
                    ) : null}
                  </div>
                )}

                {/* Error Explanation (if not fully correct) */}
                {detail?.error_explanation && statusKey !== "correct" ? (
                  <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 text-xs sm:text-sm text-amber-950">
                    <strong className="font-bold">Phân tích lỗi sai: </strong>
                    {detail.error_explanation}
                  </div>
                ) : null}

                {/* Detailed Solution */}
                {detail?.detailed_solution ? (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-xs sm:text-sm text-emerald-950 space-y-1">
                    <p>
                      <strong className="font-bold">Đáp án chuẩn: </strong>
                      {detail.correct_answer}
                    </p>
                    <p className="whitespace-pre-line">
                      <strong className="font-bold">Lời giải chi tiết: </strong>
                      {detail.detailed_solution}
                    </p>
                  </div>
                ) : null}

                {/* AI Individual Comment */}
                {detail?.ai_comment ? (
                  <div className="text-xs text-indigo-700 font-medium flex items-start gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>Nhận xét AI:</strong> {detail.ai_comment}
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. PRE-START BRIEFING SCREEN
  // =========================================================================
  if (!startedAt) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Link
          href="/student"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại Bảng điều khiển Học sinh
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-8 shadow-sm space-y-6">
          <div className="space-y-2">
            <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold">
              {classNameTitle}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {title}
            </h1>
            {description ? (
              <p className="text-sm text-slate-600 leading-relaxed">
                {description}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4">
              <span className="text-xs text-slate-500 font-medium block">
                Số lượng câu hỏi
              </span>
              <span className="text-lg font-bold text-slate-900 mt-1 block">
                {questions.length} câu ({totalPoints} điểm)
              </span>
            </div>

            <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-4">
              <span className="text-xs text-indigo-700 font-medium flex items-center gap-1">
                <Timer className="w-3.5 h-3.5" />
                Thời gian làm bài
              </span>
              <span className="text-lg font-bold text-indigo-950 mt-1 block">
                {timeLimitMinutes ? `${timeLimitMinutes} phút` : "Không giới hạn"}
              </span>
            </div>

            <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-4">
              <span className="text-xs text-amber-800 font-medium flex items-center gap-1">
                <CalendarClock className="w-3.5 h-3.5" />
                Hạn nộp bài
              </span>
              <span className="text-sm font-bold text-amber-950 mt-1 block">
                {dueDateIso
                  ? new Date(dueDateIso).toLocaleString("vi-VN")
                  : "Không giới hạn"}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-4 text-xs text-emerald-900 space-y-1">
            <p className="font-bold">Hỗ trợ Chấm bài AI tức thì:</p>
            <p>
              Bạn có thể chọn đáp án trắc nghiệm, gõ lời giải trực tiếp hoặc{" "}
              <strong>chụp/tải ảnh vở viết tay</strong> — AI sẽ tự động chấm
              điểm và trả lời giải chi tiết ngay sau khi nộp!
            </p>
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : null}

          {isPastDueBeforeStart ? (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700 font-medium">
              Bài tập này đã quá hạn nộp. Vui lòng liên hệ Giáo viên lớp nếu cần
              gia hạn.
            </div>
          ) : (
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Đồng hồ đếm ngược sẽ bắt đầu chạy ngay khi bạn nhấn nút bên cạnh
                và tự động lưu tiến độ nếu tải lại trang.
              </p>

              <button
                type="button"
                disabled={starting}
                onClick={handleStartExam}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold text-sm shadow-sm shrink-0 transition cursor-pointer"
              >
                {starting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang mở đề...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    Bắt đầu làm bài
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. ACTIVE TIMED EXAM WORKSPACE + HANDWRITTEN PHOTO UPLOAD
  // =========================================================================
  const answeredCount = questions.filter((q) =>
    Boolean(answers[q.id]?.trim())
  ).length;

  const isLowTime = remainingSeconds !== null && remainingSeconds <= 300;
  const isCriticalTime = remainingSeconds !== null && remainingSeconds <= 60;

  return (
    <div className="space-y-6 pb-16">
      {/* Sticky Countdown Header */}
      <div className="sticky top-18 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 shadow-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
              {classNameTitle}
            </span>
            {autoSaveLabel ? (
              <span className="text-[11px] text-slate-400">{autoSaveLabel}</span>
            ) : null}
          </div>
          <h1 className="font-bold text-base sm:text-lg text-slate-900 truncate mt-0.5">
            {title}
          </h1>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          {remainingSeconds !== null ? (
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-base sm:text-lg font-extrabold border ${
                isCriticalTime
                  ? "bg-red-600 text-white border-red-600 animate-pulse"
                  : isLowTime
                    ? "bg-amber-50 text-amber-800 border-amber-300"
                    : "bg-slate-900 text-white border-slate-900"
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold">
              Không giới hạn giờ
            </span>
          )}

          <button
            type="button"
            disabled={submitting || uploadingPhoto}
            onClick={() => performSubmit(false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                AI đang chấm bài...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Nộp bài ({answeredCount}/{questions.length})
              </>
            )}
          </button>
        </div>
      </div>

      {!isOnline || pendingAutoSubmit ? (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-amber-950 shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <WifiOff className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {!isOnline
                  ? "Đang mất kết nối Internet — Bài làm vẫn được lưu an toàn trên máy"
                  : "Có bài làm đang chờ đồng bộ lên máy chủ"}
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {pendingAutoSubmit
                  ? "Hệ thống sẽ tự động gửi & chấm bài ngay khi mạng ổn định. Bạn cũng có thể bấm thử nộp lại ngay."
                  : "Bạn vẫn có thể tiếp tục chọn đáp án/gõ lời giải bình thường; hệ thống sẽ tự động đồng bộ khi có mạng trở lại."}
              </p>
            </div>
          </div>

          {pendingAutoSubmit ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => performSubmit(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400 text-white text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${submitting ? "animate-spin" : ""}`}
              />
              <span>{submitting ? "Đang gửi lại..." : "Thử nộp lại ngay"}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Question Navigator + Handwritten Photo Upload Sidebar */}
        <aside className="lg:col-span-1 space-y-4 lg:sticky lg:top-40">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Danh sách câu hỏi
              </h2>
              <span className="text-xs font-semibold text-emerald-700">
                {answeredCount}/{questions.length} đã làm
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const done = Boolean(answers[q.id]?.trim());
                return (
                  <a
                    key={q.id}
                    href={`#q-${q.id}`}
                    className={`h-9 rounded-xl flex items-center justify-center text-xs font-bold border transition ${
                      done
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400"
                    }`}
                  >
                    {idx + 1}
                  </a>
                );
              })}
            </div>
          </div>

          {/* Handwritten Work Upload Box */}
          <div className="bg-white rounded-2xl border border-indigo-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-600 shrink-0" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Ảnh bài làm viết tay ({uploadedPhotos.length}/5)
              </h3>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Chụp hoặc tải ảnh lời giải tự luận / công thức viết tay trên giấy để
              Gemini AI đọc và chấm điểm từng bước.
            </p>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoUpload}
              className="hidden"
            />

            <button
              type="button"
              disabled={uploadingPhoto || uploadedPhotos.length >= 5}
              onClick={() => photoInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 hover:bg-indigo-100/70 text-indigo-700 text-xs font-semibold transition cursor-pointer"
            >
              {uploadingPhoto ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tải ảnh lên...
                </>
              ) : (
                <>
                  <ImagePlus className="w-4 h-4" />
                  Tải ảnh bài giải viết tay
                </>
              )}
            </button>

            {uploadedPhotos.length > 0 ? (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  {uploadedPhotos.map((photo) => (
                    <div
                      key={photo.storagePath}
                      className={`relative group rounded-xl overflow-hidden border aspect-4/3 bg-slate-100 ${
                        photo.qualityWarning
                          ? "border-amber-400 ring-2 ring-amber-300/60"
                          : "border-slate-200"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.previewUrl}
                        alt={photo.fileName}
                        className="w-full h-full object-cover"
                      />
                      {photo.qualityWarning ? (
                        <span
                          title={photo.qualityWarning}
                          className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/95 text-white text-[10px] font-bold shadow-xs"
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Hơi mờ/tối
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(photo.storagePath)}
                        title="Xóa ảnh này"
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-slate-900/80 text-white hover:bg-red-600 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {uploadedPhotos.some((p) => p.qualityWarning) ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 flex items-start gap-1.5 leading-relaxed">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      {
                        uploadedPhotos.find((p) => p.qualityWarning)
                          ?.qualityWarning
                      }
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </aside>

        {/* Questions List */}
        <div className="lg:col-span-3 space-y-5">
          {questions.map((q, idx) => {
            const currentVal = answers[q.id] ?? "";
            return (
              <div
                key={q.id}
                id={`q-${q.id}`}
                className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4 scroll-mt-40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                      Câu {idx + 1}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
                      {QUESTION_TYPE_LABELS[q.question_type]}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                      {DIFFICULTY_LABELS[q.difficulty]}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-700">
                    {q.points} điểm
                  </span>
                </div>

                <EnglishListeningPlayer prompt={q.prompt} defaultShowTranscript={false} />

                {q.question_type === "mcq" && q.options ? (
                  <div className="grid grid-cols-1 gap-2.5 pt-1">
                    {q.options.map((opt) => {
                      const selected = currentVal === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer transition ${
                            selected
                              ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/15"
                              : "border-slate-200 hover:border-slate-300 bg-slate-50/40"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`ans-${q.id}`}
                            value={opt.id}
                            checked={selected}
                            onChange={() => handleAnswerChange(q.id, opt.id)}
                            className="text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="text-xs sm:text-sm text-slate-900">
                            <strong className="mr-1.5">{opt.id}.</strong>
                            {opt.text}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : q.question_type === "fill_blank" ? (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-600">
                      {isMathSubject
                        ? "Nhập từ / số / công thức điền vào chỗ trống:"
                        : "Nhập từ / cụm từ điền vào chỗ trống:"}
                    </label>
                    {isMathSubject && (
                      <MathFormulaToolbar
                        getTarget={() => mathFieldRefs.current[q.id] ?? null}
                        value={currentVal}
                        onChange={(nextVal) => handleAnswerChange(q.id, nextVal)}
                      />
                    )}
                    <input
                      ref={(el) => {
                        mathFieldRefs.current[q.id] = el;
                      }}
                      type="text"
                      value={currentVal}
                      onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                      placeholder="Nhập đáp án của bạn..."
                      className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-600">
                      Trình bày câu trả lời tự luận ngắn (hoặc đính kèm ảnh chụp vở
                      viết tay ở cột trái):
                    </label>
                    {isMathSubject && (
                      <MathFormulaToolbar
                        getTarget={() => mathFieldRefs.current[q.id] ?? null}
                        value={currentVal}
                        onChange={(nextVal) => handleAnswerChange(q.id, nextVal)}
                      />
                    )}
                    <textarea
                      ref={(el) => {
                        mathFieldRefs.current[q.id] = el;
                      }}
                      rows={4}
                      value={currentVal}
                      onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                      placeholder="Nhập lời giải / lập luận của bạn..."
                      className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

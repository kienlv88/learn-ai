import type { QuestionDifficulty, QuestionType } from "./exam.types";

export type QuestionGradingStatus =
  | "correct"
  | "partial"
  | "incorrect"
  | "unanswered";

export type ImageLegibilityStatus =
  | "none"
  | "clear"
  | "partially_readable"
  | "unreadable";

export type QuestionGradingFeedback = {
  question_id: string;
  question_type: QuestionType;
  topic: string;
  difficulty: QuestionDifficulty;
  max_points: number;
  earned_points: number;
  status: QuestionGradingStatus;
  student_answer: string;
  handwritten_transcript: string;
  correct_answer: string;
  error_explanation: string;
  detailed_solution: string;
  ai_comment: string;
  needs_teacher_review?: boolean;
};

export type SubmissionAiFeedback = {
  graded_by: "gemini-4-hydrogen" | "auto_rubric";
  total_score: number;
  max_score: number;
  percentage: number;
  duration_seconds: number | null;
  overall_comment: string;
  handwriting_detected: boolean;
  image_legibility?: ImageLegibilityStatus;
  needs_teacher_review?: boolean;
  legibility_note?: string;
  latency_ms?: number;
  items: QuestionGradingFeedback[];
};

export type WeakTopicInsight = {
  topic: string;
  accuracy_percent: number;
  total_questions: number;
  wrong_or_partial_count: number;
  common_mistakes: string;
  recommended_practice: string;
  severity: "high" | "medium" | "low";
};

export type TopicCompetencyItem = {
  topic: string;
  accuracy_percent: number;
  earned_points: number;
  max_points: number;
  question_count: number;
  status: "strong" | "average" | "weak";
  comment: string;
};

export type SupportAlertLevel = "critical" | "warning" | "stable";

function normalizeLegibility(raw: unknown): ImageLegibilityStatus {
  if (
    raw === "clear" ||
    raw === "partially_readable" ||
    raw === "unreadable" ||
    raw === "none"
  ) {
    return raw;
  }
  return "none";
}

export function safeParseSubmissionFeedback(
  raw: unknown
): SubmissionAiFeedback | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.items)) return null;

  return {
    graded_by:
      obj.graded_by === "gemini-4-hydrogen" ? "gemini-4-hydrogen" : "auto_rubric",
    total_score: typeof obj.total_score === "number" ? obj.total_score : 0,
    max_score: typeof obj.max_score === "number" ? obj.max_score : 10,
    percentage: typeof obj.percentage === "number" ? obj.percentage : 0,
    duration_seconds:
      typeof obj.duration_seconds === "number" ? obj.duration_seconds : null,
    overall_comment:
      typeof obj.overall_comment === "string" ? obj.overall_comment : "",
    handwriting_detected: Boolean(obj.handwriting_detected),
    image_legibility: normalizeLegibility(obj.image_legibility),
    needs_teacher_review: Boolean(obj.needs_teacher_review),
    legibility_note:
      typeof obj.legibility_note === "string" ? obj.legibility_note : "",
    latency_ms:
      typeof obj.latency_ms === "number" ? obj.latency_ms : undefined,
    items: (obj.items as Array<Record<string, unknown>>).map((item) => ({
      question_id: String(item.question_id ?? ""),
      question_type:
        item.question_type === "fill_blank" ||
        item.question_type === "short_answer"
          ? item.question_type
          : "mcq",
      topic: String(item.topic ?? "Tổng hợp"),
      difficulty:
        item.difficulty === "nhan_biet" || item.difficulty === "van_dung"
          ? item.difficulty
          : "thong_hieu",
      max_points: typeof item.max_points === "number" ? item.max_points : 1,
      earned_points:
        typeof item.earned_points === "number" ? item.earned_points : 0,
      status:
        item.status === "correct" ||
        item.status === "partial" ||
        item.status === "incorrect"
          ? item.status
          : "unanswered",
      student_answer: String(item.student_answer ?? ""),
      handwritten_transcript: String(item.handwritten_transcript ?? ""),
      correct_answer: String(item.correct_answer ?? ""),
      error_explanation: String(item.error_explanation ?? ""),
      detailed_solution: String(item.detailed_solution ?? ""),
      ai_comment: String(item.ai_comment ?? ""),
      needs_teacher_review: Boolean(item.needs_teacher_review),
    })),
  };
}

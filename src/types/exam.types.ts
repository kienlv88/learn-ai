export type QuestionType = "mcq" | "fill_blank" | "short_answer";
export type QuestionDifficulty = "nhan_biet" | "thong_hieu" | "van_dung";
export type AssignmentStatus = "draft" | "published";

export const GRADE_LEVEL_GROUPS: ReadonlyArray<{
  label: string;
  grades: ReadonlyArray<{ value: string; label: string }>;
}> = [
  {
    label: "Tiểu học (Lớp 1 – 5)",
    grades: [
      { value: "1", label: "Lớp 1" },
      { value: "2", label: "Lớp 2" },
      { value: "3", label: "Lớp 3" },
      { value: "4", label: "Lớp 4" },
      { value: "5", label: "Lớp 5" },
    ],
  },
  {
    label: "THCS (Lớp 6 – 9)",
    grades: [
      { value: "6", label: "Lớp 6" },
      { value: "7", label: "Lớp 7" },
      { value: "8", label: "Lớp 8" },
      { value: "9", label: "Lớp 9" },
    ],
  },
  {
    label: "THPT (Lớp 10 – 12)",
    grades: [
      { value: "10", label: "Lớp 10" },
      { value: "11", label: "Lớp 11" },
      { value: "12", label: "Lớp 12" },
    ],
  },
  {
    label: "Khác",
    grades: [{ value: "Đại học", label: "Đại học / Khác" }],
  },
];

export type McqOption = {
  id: "A" | "B" | "C" | "D";
  text: string;
};

export type QuestionContentJson = {
  prompt: string;
  options?: McqOption[];
  points: number;
};

export type QuestionAnswerKeyJson = {
  correct_answer: string;
  acceptable_answers?: string[];
  explanation?: string;
  grading_rubric?: string;
};

export type StandardQuestion = {
  id: string;
  subject: string;
  grade_level: string;
  topic: string;
  difficulty: QuestionDifficulty;
  question_type: QuestionType;
  prompt: string;
  options: McqOption[];
  points: number;
  correct_answer: string;
  acceptable_answers: string[];
  explanation: string;
  grading_rubric: string;
};

/**
 * Full question item stored inside `assignments.questions_json` (Teacher/Server side)
 */
export type AssignmentQuestionItem = {
  id: string;
  bank_question_id?: string;
  question_type: QuestionType;
  difficulty: QuestionDifficulty;
  topic: string;
  points: number;
  prompt: string;
  options?: McqOption[];
  answer_key: QuestionAnswerKeyJson;
};

/**
 * Stripped question item sent to Student browser (never exposes `answer_key`)
 */
export type StudentAssignmentQuestion = Omit<
  AssignmentQuestionItem,
  "answer_key"
>;

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  nhan_biet: "Nhận biết",
  thong_hieu: "Thông hiểu",
  van_dung: "Vận dụng",
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: "Trắc nghiệm (4 lựa chọn)",
  fill_blank: "Điền khuyết",
  short_answer: "Tự luận ngắn",
};

export function normalizeDifficulty(raw: string): QuestionDifficulty {
  const lower = raw.toLowerCase().trim();
  if (lower === "nhan_biet" || lower === "easy") return "nhan_biet";
  if (lower === "van_dung" || lower === "hard" || lower === "very_hard") {
    return "van_dung";
  }
  return "thong_hieu";
}

export function normalizeQuestionType(raw: string): QuestionType {
  const lower = raw.toLowerCase().trim();
  if (lower === "fill_blank" || lower === "fill_in_blank") return "fill_blank";
  if (lower === "short_answer" || lower === "essay") return "short_answer";
  return "mcq";
}

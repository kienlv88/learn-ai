import type { QuestionBankRow } from "@/types/database.types";
import {
  normalizeDifficulty,
  normalizeQuestionType,
  type AssignmentQuestionItem,
  type McqOption,
  type StandardQuestion,
  type StudentAssignmentQuestion,
} from "@/types/exam.types";

const DEFAULT_MCQ_OPTIONS: McqOption[] = [
  { id: "A", text: "" },
  { id: "B", text: "" },
  { id: "C", text: "" },
  { id: "D", text: "" },
];

export function mapBankRowToStandardQuestion(
  row: QuestionBankRow
): StandardQuestion {
  const content = (row.content_json ?? {}) as Record<string, unknown>;
  const answerKey = (row.answer_key_json ?? {}) as Record<string, unknown>;

  const rawOptions = Array.isArray(content.options) ? content.options : [];
  const options: McqOption[] =
    rawOptions.length === 4
      ? (["A", "B", "C", "D"] as const).map((id, idx) => {
          const item = rawOptions[idx] as Record<string, unknown> | undefined;
          return {
            id,
            text: typeof item?.text === "string" ? item.text : "",
          };
        })
      : DEFAULT_MCQ_OPTIONS.map((o) => ({ ...o }));

  const points =
    typeof content.points === "number" && content.points > 0
      ? content.points
      : 1;

  const correctAnswer =
    typeof answerKey.correct_answer === "string"
      ? answerKey.correct_answer
      : typeof answerKey.answer === "string"
        ? answerKey.answer
        : "";

  const acceptableAnswers = Array.isArray(answerKey.acceptable_answers)
    ? answerKey.acceptable_answers.filter(
        (v): v is string => typeof v === "string"
      )
    : correctAnswer
      ? [correctAnswer]
      : [];

  return {
    id: row.id,
    subject: row.subject,
    grade_level: row.grade_level,
    topic: row.topic,
    difficulty: normalizeDifficulty(row.difficulty),
    question_type: normalizeQuestionType(row.question_type),
    prompt:
      typeof content.prompt === "string"
        ? content.prompt
        : typeof content.stem === "string"
          ? content.stem
          : "",
    options,
    points,
    correct_answer: correctAnswer,
    acceptable_answers: acceptableAnswers,
    explanation:
      typeof answerKey.explanation === "string" ? answerKey.explanation : "",
    grading_rubric:
      typeof answerKey.grading_rubric === "string"
        ? answerKey.grading_rubric
        : "",
  };
}

export function toAssignmentQuestionItem(
  q: StandardQuestion
): AssignmentQuestionItem {
  return {
    id: crypto.randomUUID(),
    bank_question_id: q.id,
    question_type: q.question_type,
    difficulty: q.difficulty,
    topic: q.topic,
    points: Number(q.points) > 0 ? Number(q.points) : 1,
    prompt: q.prompt,
    options: q.question_type === "mcq" ? q.options : undefined,
    answer_key: {
      correct_answer: q.correct_answer,
      acceptable_answers: q.acceptable_answers,
      explanation: q.explanation,
      grading_rubric: q.grading_rubric,
    },
  };
}

export function parseAssignmentQuestions(
  rawJson: unknown
): AssignmentQuestionItem[] {
  if (!Array.isArray(rawJson)) return [];
  return rawJson
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object")
    )
    .map((item) => {
      const qType = normalizeQuestionType(String(item.question_type ?? "mcq"));
      const rawOpts = Array.isArray(item.options) ? item.options : [];
      const options: McqOption[] | undefined =
        qType === "mcq"
          ? (["A", "B", "C", "D"] as const).map((id, idx) => {
              const opt = rawOpts[idx] as Record<string, unknown> | undefined;
              return {
                id,
                text: typeof opt?.text === "string" ? opt.text : "",
              };
            })
          : undefined;

      const ak = (item.answer_key ?? {}) as Record<string, unknown>;
      return {
        id: typeof item.id === "string" ? item.id : crypto.randomUUID(),
        bank_question_id:
          typeof item.bank_question_id === "string"
            ? item.bank_question_id
            : undefined,
        question_type: qType,
        difficulty: normalizeDifficulty(
          String(item.difficulty ?? "thong_hieu")
        ),
        topic: typeof item.topic === "string" ? item.topic : "",
        points:
          typeof item.points === "number" && item.points > 0 ? item.points : 1,
        prompt: typeof item.prompt === "string" ? item.prompt : "",
        options,
        answer_key: {
          correct_answer:
            typeof ak.correct_answer === "string" ? ak.correct_answer : "",
          acceptable_answers: Array.isArray(ak.acceptable_answers)
            ? ak.acceptable_answers.filter(
                (x): x is string => typeof x === "string"
              )
            : [],
          explanation:
            typeof ak.explanation === "string" ? ak.explanation : "",
          grading_rubric:
            typeof ak.grading_rubric === "string" ? ak.grading_rubric : "",
        },
      };
    });
}

export function stripAnswerKeysForStudent(
  questions: AssignmentQuestionItem[]
): StudentAssignmentQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    bank_question_id: q.bank_question_id,
    question_type: q.question_type,
    difficulty: q.difficulty,
    topic: q.topic,
    points: q.points,
    prompt: q.prompt,
    options: q.options,
  }));
}

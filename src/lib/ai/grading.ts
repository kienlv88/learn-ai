import { runGeminiJsonInteraction } from "@/lib/ai/gemini-client";
import type { AssignmentQuestionItem } from "@/types/exam.types";
import type {
  ImageLegibilityStatus,
  QuestionGradingFeedback,
  QuestionGradingStatus,
  SubmissionAiFeedback,
} from "@/types/grading.types";

export type InlineHandwrittenImage = {
  mimeType: string;
  base64Data: string;
  fileName?: string;
};

const AI_GRADING_JSON_SCHEMA = {
  type: "object",
  properties: {
    overall_comment: {
      type: "string",
      description:
        "Nhận xét tổng quan ngắn gọn (2-3 câu tiếng Việt), khích lệ và nêu hướng cải thiện.",
    },
    handwriting_detected: {
      type: "boolean",
      description: "true nếu phát hiện chữ viết tay hoặc công thức trong ảnh.",
    },
    image_legibility: {
      type: "string",
      enum: ["none", "clear", "partially_readable", "unreadable"],
      description:
        "Đánh giá chất lượng đọc chữ viết tay: none (không có ảnh), clear (rõ nét), partially_readable (mờ/mất nét một phần), unreadable (quá mờ/lóa/tối không đọc được).",
    },
    needs_teacher_review: {
      type: "boolean",
      description:
        "true nếu ảnh quá mờ/khó đọc hoặc cần giáo viên kiểm tra lại điểm bài viết tay.",
    },
    legibility_note: {
      type: "string",
      description:
        "Ghi chú ngắn gọn nếu ảnh bị mờ, tối, lóa hoặc bị cắt chữ (để trống nếu ảnh rõ).",
    },
    graded_items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question_id: { type: "string" },
          earned_points: { type: "number" },
          status: {
            type: "string",
            enum: ["correct", "partial", "incorrect", "unanswered"],
          },
          handwritten_transcript: {
            type: "string",
            description:
              "Nội dung chữ viết tay/công thức đọc được từ ảnh cho câu này (ghi '[Không đọc được do ảnh mờ]' nếu mờ; để trống nếu không có).",
          },
          error_explanation: {
            type: "string",
            description:
              "Lỗi sai hoặc bước biến đổi còn thiếu (để trống nếu đúng hoàn toàn).",
          },
          detailed_solution: {
            type: "string",
            description: "Lời giải ngắn gọn, rõ từng bước.",
          },
          ai_comment: {
            type: "string",
            description: "Nhận xét riêng 1-2 câu cho câu này.",
          },
          needs_teacher_review: {
            type: "boolean",
            description: "true nếu câu này bị ảnh hưởng bởi ảnh mờ/khó đọc.",
          },
        },
        required: [
          "question_id",
          "earned_points",
          "status",
          "handwritten_transcript",
          "error_explanation",
          "detailed_solution",
          "ai_comment",
        ],
      },
    },
  },
  required: [
    "overall_comment",
    "handwriting_detected",
    "image_legibility",
    "needs_teacher_review",
    "legibility_note",
    "graded_items",
  ],
};

function normalizeComparisonToken(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/^y\s*=\s*/, "")
    .replace(/^m\s*=\s*/, "");
}

function gradeObjectiveItemDeterministic(
  q: AssignmentQuestionItem,
  rawStudentAnswer: string
): QuestionGradingFeedback {
  const trimmed = rawStudentAnswer.trim();
  const maxPoints = Number(q.points) > 0 ? Number(q.points) : 1;
  const correctAns = q.answer_key.correct_answer.trim();
  const detailedSolution =
    q.answer_key.explanation?.trim() || `Đáp án chuẩn là: ${correctAns}.`;

  if (!trimmed) {
    return {
      question_id: q.id,
      question_type: q.question_type,
      topic: q.topic || "Tổng hợp",
      difficulty: q.difficulty,
      max_points: maxPoints,
      earned_points: 0,
      status: "unanswered",
      student_answer: "",
      handwritten_transcript: "",
      correct_answer: correctAns,
      error_explanation: "Bạn chưa chọn hoặc điền câu trả lời cho câu hỏi này.",
      detailed_solution: detailedSolution,
      ai_comment:
        "Hãy chú ý phân bổ thời gian để không bỏ trống các câu hỏi khách quan nhé!",
    };
  }

  let isMatch = false;
  if (q.question_type === "mcq") {
    isMatch = trimmed.toUpperCase() === correctAns.toUpperCase();
  } else {
    const candidates = [
      correctAns,
      ...(q.answer_key.acceptable_answers ?? []),
    ]
      .filter(Boolean)
      .map(normalizeComparisonToken);

    const normalizedStudent = normalizeComparisonToken(trimmed);
    isMatch = candidates.some(
      (c) =>
        c === normalizedStudent ||
        c.replace(/\s+/g, "") === normalizedStudent.replace(/\s+/g, "")
    );
  }

  if (isMatch) {
    return {
      question_id: q.id,
      question_type: q.question_type,
      topic: q.topic || "Tổng hợp",
      difficulty: q.difficulty,
      max_points: maxPoints,
      earned_points: maxPoints,
      status: "correct",
      student_answer: trimmed,
      handwritten_transcript: "",
      correct_answer: correctAns,
      error_explanation: "",
      detailed_solution: detailedSolution,
      ai_comment: `Chính xác! Bạn nắm vững kiến thức chuyên đề "${q.topic || "trọng tâm"}".`,
    };
  }

  return {
    question_id: q.id,
    question_type: q.question_type,
    topic: q.topic || "Tổng hợp",
    difficulty: q.difficulty,
    max_points: maxPoints,
    earned_points: 0,
    status: "incorrect",
    student_answer: trimmed,
    handwritten_transcript: "",
    correct_answer: correctAns,
    error_explanation:
      q.question_type === "mcq"
        ? `Phương án ${trimmed.toUpperCase()} chưa chính xác; đáp án đúng là ${correctAns.toUpperCase()}.`
        : `Giá trị "${trimmed}" chưa khớp với đáp án chuẩn "${correctAns}".`,
    detailed_solution: detailedSolution,
    ai_comment: `Cần xem lại lời giải chuẩn của chuyên đề "${q.topic || "này"}" để tránh nhầm lẫn bước biến đổi.`,
  };
}

function gradeShortAnswerFallback(
  q: AssignmentQuestionItem,
  rawStudentAnswer: string,
  hasHandwrittenImages: boolean
): QuestionGradingFeedback {
  const trimmed = rawStudentAnswer.trim();
  const maxPoints = Number(q.points) > 0 ? Number(q.points) : 1;
  const correctAns = q.answer_key.correct_answer.trim();
  const detailedSolution =
    q.answer_key.explanation?.trim() ||
    `Đáp án chuẩn: ${correctAns}. ${q.answer_key.grading_rubric ?? ""}`.trim();

  if (!trimmed && !hasHandwrittenImages) {
    return {
      question_id: q.id,
      question_type: q.question_type,
      topic: q.topic || "Tổng hợp",
      difficulty: q.difficulty,
      max_points: maxPoints,
      earned_points: 0,
      status: "unanswered",
      student_answer: "",
      handwritten_transcript: "",
      correct_answer: correctAns,
      error_explanation:
        "Chưa có nội dung trình bày tự luận hoặc ảnh chụp bài viết tay.",
      detailed_solution: detailedSolution,
      ai_comment:
        "Với câu tự luận ngắn, hãy trình bày ít nhất công thức/hướng giải để được chấm điểm thành phần.",
    };
  }

  // Heuristic rubric matching against correct_answer & acceptable_answers
  const candidates = [correctAns, ...(q.answer_key.acceptable_answers ?? [])]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const lowerAns = trimmed.toLowerCase();
  const exactOrContainsResult =
    trimmed.length > 0 &&
    candidates.some(
      (cand) =>
        lowerAns === cand ||
        lowerAns.includes(cand) ||
        normalizeComparisonToken(lowerAns) === normalizeComparisonToken(cand)
    );

  // Extract keywords (>= 2 chars) from correct_answer + explanation
  const keyTokens = `${correctAns} ${q.answer_key.explanation ?? ""}`
    .toLowerCase()
    .split(/[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ+-=]+/i)
    .filter((t) => t.length >= 2);

  const matchedTokens = keyTokens.filter((tok) => lowerAns.includes(tok));
  const hasReasoningSteps = trimmed.length >= 25 || matchedTokens.length >= 2;

  if (exactOrContainsResult && hasReasoningSteps) {
    return {
      question_id: q.id,
      question_type: q.question_type,
      topic: q.topic || "Tổng hợp",
      difficulty: q.difficulty,
      max_points: maxPoints,
      earned_points: maxPoints,
      status: "correct",
      student_answer: trimmed,
      handwritten_transcript: hasHandwrittenImages
        ? "Đã ghi nhận kèm ảnh bài giải viết tay đính kèm."
        : "",
      correct_answer: correctAns,
      error_explanation: "",
      detailed_solution: detailedSolution,
      ai_comment:
        "Trình bày đầy đủ lập luận và đưa ra kết quả cuối cùng hoàn toàn chính xác!",
    };
  }

  if (exactOrContainsResult) {
    // Got final answer right, but wrote very short answer without full derivation steps
    const partialPts = Number((maxPoints * 0.8).toFixed(2));
    return {
      question_id: q.id,
      question_type: q.question_type,
      topic: q.topic || "Tổng hợp",
      difficulty: q.difficulty,
      max_points: maxPoints,
      earned_points: partialPts,
      status: "partial",
      student_answer: trimmed,
      handwritten_transcript: hasHandwrittenImages
        ? "Đã đối chiếu kèm ảnh chụp bài làm viết tay."
        : "",
      correct_answer: correctAns,
      error_explanation:
        "Kết quả cuối cùng đúng nhưng phần trình bày các bước trung gian và kiểm tra điều kiện còn ngắn gọn.",
      detailed_solution: detailedSolution,
      ai_comment: `Đạt ${partialPts}/${maxPoints} điểm. Hãy trình bày rõ thêm các bước biến đổi và đối chiếu điều kiện theo thang điểm để đạt điểm tối đa!`,
    };
  }

  if (hasHandwrittenImages && !trimmed) {
    const partialPts = Number((maxPoints * 0.5).toFixed(2));
    return {
      question_id: q.id,
      question_type: q.question_type,
      topic: q.topic || "Tổng hợp",
      difficulty: q.difficulty,
      max_points: maxPoints,
      earned_points: partialPts,
      status: "partial",
      student_answer: "(Nộp qua ảnh chụp bài viết tay)",
      handwritten_transcript:
        "Đã đính kèm ảnh chụp bài làm viết tay (cấu hình GEMINI_API_KEY để kích hoạt OCR đọc công thức viết tay chi tiết từ Gemini 4 Hydrogen).",
      correct_answer: correctAns,
      error_explanation:
        "Hãy đối chiếu các bước biến đổi trên giấy nháp với lời giải chuẩn bên dưới.",
      detailed_solution: detailedSolution,
      ai_comment:
        "Hệ thống đã ghi nhận ảnh bài viết tay của bạn và cung cấp đáp án chi tiết từng bước.",
    };
  }

  if (matchedTokens.length >= 1) {
    const partialPts = Number((maxPoints * 0.4).toFixed(2));
    return {
      question_id: q.id,
      question_type: q.question_type,
      topic: q.topic || "Tổng hợp",
      difficulty: q.difficulty,
      max_points: maxPoints,
      earned_points: partialPts,
      status: "partial",
      student_answer: trimmed,
      handwritten_transcript: "",
      correct_answer: correctAns,
      error_explanation: `Hướng tiếp cận có ý đúng nhưng kết quả cuối cùng chưa khớp đáp án chuẩn (${correctAns}).`,
      detailed_solution: detailedSolution,
      ai_comment: `Đạt điểm thành phần (${partialPts}/${maxPoints}đ). Xem kỹ bước kết luận trong lời giải chi tiết nhé!`,
    };
  }

  return {
    question_id: q.id,
    question_type: q.question_type,
    topic: q.topic || "Tổng hợp",
    difficulty: q.difficulty,
    max_points: maxPoints,
    earned_points: 0,
    status: "incorrect",
    student_answer: trimmed,
    handwritten_transcript: "",
    correct_answer: correctAns,
    error_explanation: `Lời giải chưa đúng hướng hoặc kết quả sai lệch so với đáp án chuẩn (${correctAns}).`,
    detailed_solution: detailedSolution,
    ai_comment: `Hãy ôn lại phương pháp giải chuyên đề "${q.topic || "này"}" qua lời giải mẫu bên dưới.`,
  };
}

export async function runSubmissionGradingPipeline(params: {
  assignmentTitle: string;
  questions: AssignmentQuestionItem[];
  answers: Record<string, string>;
  handwrittenImages: InlineHandwrittenImage[];
  durationSeconds: number | null;
  apiKey?: string;
}): Promise<SubmissionAiFeedback> {
  const {
    assignmentTitle,
    questions,
    answers,
    handwrittenImages,
    durationSeconds,
  } = params;

  const activeApiKey = params.apiKey || process.env.GEMINI_API_KEY || "";
  const hasImages = handwrittenImages.length > 0;

  // Step 1: Deterministic baseline for all questions
  const itemMap = new Map<string, QuestionGradingFeedback>();
  const questionsNeedingAi: AssignmentQuestionItem[] = [];

  for (const q of questions) {
    const rawAns = String(answers[q.id] ?? "");
    if (q.question_type === "mcq" || q.question_type === "fill_blank") {
      const graded = gradeObjectiveItemDeterministic(q, rawAns);
      itemMap.set(q.id, graded);
      // If unanswered in text box AND student uploaded handwritten photos, let Gemini check if they answered on paper!
      if (graded.status === "unanswered" && hasImages) {
        questionsNeedingAi.push(q);
      }
    } else {
      itemMap.set(
        q.id,
        gradeShortAnswerFallback(q, rawAns, hasImages)
      );
      questionsNeedingAi.push(q);
    }
  }

  let gradedBy: "gemini-4-hydrogen" | "auto_rubric" = "auto_rubric";
  let overallComment = "";
  let handwritingDetected = hasImages;
  let imageLegibility: ImageLegibilityStatus = hasImages ? "clear" : "none";
  let needsTeacherReview = false;
  let legibilityNote = "";
  let latencyMs: number | undefined = undefined;

  // Step 2: Multimodal Gemini 4 Hydrogen Grading (compact prompt + strict JSON schema + timeout/retry)
  if (activeApiKey && (questionsNeedingAi.length > 0 || hasImages)) {
    const targetSpecs = (
      questionsNeedingAi.length > 0 ? questionsNeedingAi : questions
    ).map((q, idx) => ({
      id: q.id,
      no: idx + 1,
      type: q.question_type,
      topic: q.topic,
      max: q.points,
      prompt: q.prompt,
      key: q.answer_key.correct_answer,
      rubric: q.answer_key.grading_rubric || q.answer_key.explanation || "",
      typed: String(answers[q.id] ?? "").trim(),
    }));

    const gradingPrompt = `Chấm bài kiểm tra "${assignmentTitle}" (tiếng Việt).
${
  hasImages
    ? `Có ${handwrittenImages.length} ảnh viết tay đính kèm. Đọc chữ viết tay/công thức (ghi vào handwritten_transcript) kết hợp typed để đối chiếu key & rubric.
QUY TẮC ẢNH MỜ/KHÓ ĐỌC: Tuyệt đối KHÔNG đoán bừa hoặc bịa lời giải nếu ảnh bị mờ, tối, lóa hoặc mất chữ. Đặt image_legibility="partially_readable" hoặc "unreadable", đặt needs_teacher_review=true (cả tổng thể lẫn câu bị ảnh hưởng) và ghi rõ lý do vào legibility_note.`
    : `Đối chiếu typed với key & rubric để chấm điểm thành phần công bằng. Đặt image_legibility="none".`
}
Quy tắc:
- earned_points thuộc [0, max].
- status: correct (100%), partial (0 < điểm < max), incorrect (0đ có làm), unanswered (bỏ trống cả text & ảnh).
- Trả JSON gọn, chính xác, súc tích.
Câu hỏi: ${JSON.stringify(targetSpecs)}`;

    const inputParts: Array<Record<string, unknown>> = [
      { type: "text", text: gradingPrompt },
      ...handwrittenImages.map((img) => ({
        type: "image",
        data: img.base64Data,
        mime_type: img.mimeType || "image/jpeg",
      })),
    ];

    const result = await runGeminiJsonInteraction<{
      overall_comment?: string;
      handwriting_detected?: boolean;
      image_legibility?: string;
      needs_teacher_review?: boolean;
      legibility_note?: string;
      graded_items?: Array<Record<string, unknown>>;
    }>({
      apiKey: activeApiKey,
      input: inputParts,
      schema: AI_GRADING_JSON_SCHEMA,
      thinkingLevel: hasImages ? "low" : "minimal",
      timeoutMs: hasImages ? 32000 : 20000,
      maxRetries: 1,
    });

    latencyMs = result.latencyMs;
    const parsed = result.data;

    if (parsed && Array.isArray(parsed.graded_items)) {
      gradedBy = "gemini-4-hydrogen";
      if (typeof parsed.overall_comment === "string") {
        overallComment = parsed.overall_comment.trim();
      }
      if (typeof parsed.handwriting_detected === "boolean") {
        handwritingDetected = parsed.handwriting_detected;
      }
      if (
        parsed.image_legibility === "none" ||
        parsed.image_legibility === "clear" ||
        parsed.image_legibility === "partially_readable" ||
        parsed.image_legibility === "unreadable"
      ) {
        imageLegibility = parsed.image_legibility;
      }
      if (typeof parsed.needs_teacher_review === "boolean") {
        needsTeacherReview = parsed.needs_teacher_review;
      }
      if (typeof parsed.legibility_note === "string") {
        legibilityNote = parsed.legibility_note.trim();
      }
      if (
        imageLegibility === "unreadable" ||
        imageLegibility === "partially_readable"
      ) {
        needsTeacherReview = true;
      }

      for (const aiItem of parsed.graded_items) {
        const qId = String(aiItem.question_id ?? "");
        const existing = itemMap.get(qId);
        if (!existing) continue;

        const rawPts = Number(aiItem.earned_points ?? existing.earned_points);
        const clampedPts = Number(
          Math.min(
            existing.max_points,
            Math.max(0, Number.isFinite(rawPts) ? rawPts : 0)
          ).toFixed(2)
        );

        const rawStatus = String(aiItem.status ?? "");
        let finalStatus: QuestionGradingStatus =
          rawStatus === "correct" ||
          rawStatus === "partial" ||
          rawStatus === "incorrect" ||
          rawStatus === "unanswered"
            ? rawStatus
            : clampedPts >= existing.max_points
              ? "correct"
              : clampedPts > 0
                ? "partial"
                : "incorrect";

        if (clampedPts >= existing.max_points) finalStatus = "correct";
        else if (clampedPts > 0 && finalStatus === "incorrect") {
          finalStatus = "partial";
        }

        const transcript = String(aiItem.handwritten_transcript ?? "").trim();
        const itemNeedsReview = Boolean(aiItem.needs_teacher_review);
        if (itemNeedsReview) needsTeacherReview = true;

        itemMap.set(qId, {
          ...existing,
          earned_points: clampedPts,
          status: finalStatus,
          student_answer:
            existing.student_answer ||
            (transcript ? "(Trích xuất từ ảnh bài viết tay)" : ""),
          handwritten_transcript: transcript,
          error_explanation: String(
            aiItem.error_explanation ?? existing.error_explanation
          ).trim(),
          detailed_solution:
            String(aiItem.detailed_solution ?? "").trim() ||
            existing.detailed_solution,
          ai_comment:
            String(aiItem.ai_comment ?? "").trim() || existing.ai_comment,
          needs_teacher_review: itemNeedsReview,
        });
      }
    } else if (hasImages) {
      // AI timed out or unreachable while handwritten images exist -> flag for teacher review
      needsTeacherReview = true;
      imageLegibility = "partially_readable";
      legibilityNote =
        "Hệ thống AI tạm thời phản hồi chậm khi đọc ảnh viết tay; bài làm đã được lưu đầy đủ và gắn cờ để Giáo viên xem lại.";
    }
  } else if (hasImages && !activeApiKey) {
    needsTeacherReview = true;
    imageLegibility = "partially_readable";
    legibilityNote =
      "Chưa cấu hình GEMINI_API_KEY để OCR chữ viết tay; ảnh bài làm đã được lưu an toàn để Giáo viên xem trực tiếp.";
  }

  const finalItems = questions.map((q) => itemMap.get(q.id)!);
  const maxScore = Number(
    finalItems.reduce((sum, item) => sum + item.max_points, 0).toFixed(2)
  );
  const totalScore = Number(
    finalItems.reduce((sum, item) => sum + item.earned_points, 0).toFixed(2)
  );
  const percentage =
    maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;

  if (!overallComment) {
    const correctCount = finalItems.filter(
      (i) => i.status === "correct"
    ).length;
    const weakTopics = Array.from(
      new Set(
        finalItems
          .filter((i) => i.status !== "correct")
          .map((i) => i.topic)
          .filter(Boolean)
      )
    );

    if (percentage >= 85) {
      overallComment = `Xuất sắc! Bạn đạt ${totalScore}/${maxScore} điểm (${percentage}%), làm đúng trọn vẹn ${correctCount}/${finalItems.length} câu.${
        weakTopics.length > 0
          ? ` Chỉ cần rà soát nhẹ thêm phần trình bày ở chuyên đề: ${weakTopics.join(", ")}.`
          : " Phong độ rất vững vàng!"
      }`;
    } else if (percentage >= 60) {
      overallComment = `Khá tốt! Bạn đạt ${totalScore}/${maxScore} điểm (${percentage}%). Hãy xem kỹ giải thích lỗi sai và ôn tập thêm chuyên đề: ${
        weakTopics.join(", ") || "các câu tự luận vận dụng"
      } để bứt phá điểm tối đa.`;
    } else {
      overallComment = `Bạn đạt ${totalScore}/${maxScore} điểm (${percentage}%). Đừng nản lòng nhé — hãy đọc kỹ lời giải chi tiết từng câu bên dưới và ưu tiên củng cố các chuyên đề nền tảng: ${
        weakTopics.join(", ") || "kiến thức trọng tâm của bài"
      }.`;
    }
  }

  return {
    graded_by: gradedBy,
    total_score: totalScore,
    max_score: maxScore,
    percentage,
    duration_seconds: durationSeconds,
    overall_comment: overallComment,
    handwriting_detected: handwritingDetected,
    image_legibility: imageLegibility,
    needs_teacher_review: needsTeacherReview,
    legibility_note: legibilityNote,
    latency_ms: latencyMs,
    items: finalItems,
  };
}

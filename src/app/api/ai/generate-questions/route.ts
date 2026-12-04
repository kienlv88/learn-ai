import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { runGeminiJsonInteraction } from "@/lib/ai/gemini-client";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
import {
  DIFFICULTY_LABELS,
  normalizeDifficulty,
  normalizeQuestionType,
  type McqOption,
  type QuestionDifficulty,
  type QuestionType,
  type StandardQuestion,
} from "@/types/exam.types";

export const maxDuration = 60;

function synthesizeFallbackQuestions(params: {
  subject: string;
  gradeLevel: string;
  topic: string;
  difficulties: QuestionDifficulty[];
  mcqCount: number;
  fillBlankCount: number;
  shortAnswerCount: number;
  lectureExcerpt: string;
}): StandardQuestion[] {
  const {
    subject,
    gradeLevel,
    topic,
    difficulties,
    mcqCount,
    fillBlankCount,
    shortAnswerCount,
    lectureExcerpt,
  } = params;

  const activeDiffs: QuestionDifficulty[] =
    difficulties.length > 0
      ? difficulties
      : ["nhan_biet", "thong_hieu", "van_dung"];

  const sentences = lectureExcerpt
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);

  const results: StandardQuestion[] = [];
  const totalCount = mcqCount + fillBlankCount + shortAnswerCount;
  const rawPoint = totalCount > 0 ? Number((10 / totalCount).toFixed(2)) : 1;

  for (let i = 0; i < mcqCount; i++) {
    const diff = activeDiffs[i % activeDiffs.length];
    const diffLabel = DIFFICULTY_LABELS[diff];
    const refSentence = sentences[i % Math.max(1, sentences.length)];

    const prompt = refSentence
      ? `[${diffLabel}] Dựa trên nội dung bài giảng chủ đề "${topic}" (${subject} Khối ${gradeLevel}): nhận định nào sau đây phản ánh đúng nhất ý chính của mệnh đề "${refSentence.slice(0, 140)}..."?`
      : `[${diffLabel}] Trong chương trình ${subject} Khối ${gradeLevel}, phát biểu nào dưới đây là chính xác nhất khi xét về chủ đề "${topic}" (Câu ${i + 1})?`;

    const options: McqOption[] = [
      {
        id: "A",
        text: `Nắm vững định nghĩa, tính chất cốt lõi và điều kiện áp dụng của "${topic}".`,
      },
      {
        id: "B",
        text: `Áp dụng công thức của "${topic}" mà không cần xét điều kiện xác định.`,
      },
      {
        id: "C",
        text: `Mọi bài toán thuộc "${topic}" đều có duy nhất một nghiệm thực.`,
      },
      {
        id: "D",
        text: `Chủ đề "${topic}" không liên hệ với các kiến thức nền tảng của Khối ${gradeLevel}.`,
      },
    ];

    results.push({
      id: crypto.randomUUID(),
      subject,
      grade_level: gradeLevel,
      topic,
      difficulty: diff,
      question_type: "mcq",
      prompt,
      options,
      points: rawPoint,
      correct_answer: "A",
      acceptable_answers: ["A"],
      explanation: `Đáp án A đúng vì phản ánh chính xác bản chất kiến thức và điều kiện áp dụng của chủ đề "${topic}" (${subject} ${gradeLevel}).`,
      grading_rubric: `Chọn đúng đáp án A đạt ${rawPoint} điểm.`,
    });
  }

  for (let i = 0; i < fillBlankCount; i++) {
    const diff = activeDiffs[(mcqCount + i) % activeDiffs.length];
    const diffLabel = DIFFICULTY_LABELS[diff];

    results.push({
      id: crypto.randomUUID(),
      subject,
      grade_level: gradeLevel,
      topic,
      difficulty: diff,
      question_type: "fill_blank",
      prompt: `[${diffLabel}] Điền cụm từ/khái niệm thích hợp vào chỗ trống: Khi giải quyết bài toán thuộc chủ đề "___" trong môn ${subject} Khối ${gradeLevel}, bước đầu tiên luôn là xác định điều kiện và dữ kiện đề bài.`,
      options: [
        { id: "A", text: "" },
        { id: "B", text: "" },
        { id: "C", text: "" },
        { id: "D", text: "" },
      ],
      points: rawPoint,
      correct_answer: topic,
      acceptable_answers: [topic, topic.toLowerCase()],
      explanation: `Khái niệm trọng tâm cần điền vào chỗ trống chính là "${topic}".`,
      grading_rubric: `Điền đúng "${topic}" (không phân biệt hoa/thường) đạt ${rawPoint} điểm.`,
    });
  }

  for (let i = 0; i < shortAnswerCount; i++) {
    const diff =
      activeDiffs[(mcqCount + fillBlankCount + i) % activeDiffs.length];
    const diffLabel = DIFFICULTY_LABELS[diff];

    results.push({
      id: crypto.randomUUID(),
      subject,
      grade_level: gradeLevel,
      topic,
      difficulty: diff,
      question_type: "short_answer",
      prompt: `[${diffLabel}] Trình bày ngắn gọn quy trình tư duy và nêu 1 ví dụ minh họa thực tế cho chủ đề "${topic}" (${subject} Khối ${gradeLevel}).`,
      options: [
        { id: "A", text: "" },
        { id: "B", text: "" },
        { id: "C", text: "" },
        { id: "D", text: "" },
      ],
      points: rawPoint,
      correct_answer: `Nêu đúng khái niệm trọng tâm của ${topic}, các bước thực hiện chính và lấy được 1 ví dụ minh họa hợp lệ kèm giải thích.`,
      acceptable_answers: [],
      explanation: `Học sinh cần trình bày rõ bản chất lý thuyết của "${topic}" và vận dụng vào một ví dụ cụ thể.`,
      grading_rubric: `- Nêu đúng khái niệm/công thức cốt lõi: ${(rawPoint * 0.5).toFixed(2)} điểm.\n- Lấy ví dụ minh họa đúng và lập luận chặt chẽ: ${(rawPoint * 0.5).toFixed(2)} điểm.`,
    });
  }

  return results;
}

const QUESTION_GENERATION_JSON_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question_type: {
            type: "string",
            enum: ["mcq", "fill_blank", "short_answer"],
          },
          difficulty: {
            type: "string",
            enum: ["nhan_biet", "thong_hieu", "van_dung"],
          },
          topic: { type: "string" },
          points: { type: "number" },
          prompt: { type: "string" },
          options: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                text: { type: "string" },
              },
              required: ["id", "text"],
            },
          },
          correct_answer: { type: "string" },
          acceptable_answers: {
            type: "array",
            items: { type: "string" },
          },
          explanation: { type: "string" },
          grading_rubric: { type: "string" },
        },
        required: [
          "question_type",
          "difficulty",
          "points",
          "prompt",
          "correct_answer",
          "explanation",
          "grading_rubric",
        ],
      },
    },
  },
  required: ["questions"],
};

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile || profile.role !== "teacher") {
      return NextResponse.json(
        { error: "Chỉ tài khoản Giáo viên mới có quyền sử dụng AI Sinh đề." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const subject = String(formData.get("subject") ?? "Toán học").trim();
    const gradeLevel = String(formData.get("grade_level") ?? "12").trim();
    const topic = String(formData.get("topic") ?? "").trim();
    const lectureText = String(formData.get("lecture_text") ?? "").trim();
    const customApiKey = String(formData.get("api_key") ?? "").trim();
    const forceFallback = formData.get("use_fallback") === "true";

    const rawDifficulties = String(
      formData.get("difficulties") ?? "nhan_biet,thong_hieu,van_dung"
    );
    const difficulties = rawDifficulties
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean)
      .map(normalizeDifficulty);

    const mcqCount = Math.min(
      25,
      Math.max(0, Number(formData.get("mcq_count") ?? 4))
    );
    const fillBlankCount = Math.min(
      15,
      Math.max(0, Number(formData.get("fill_blank_count") ?? 1))
    );
    const shortAnswerCount = Math.min(
      10,
      Math.max(0, Number(formData.get("short_answer_count") ?? 1))
    );

    const totalRequested = mcqCount + fillBlankCount + shortAnswerCount;
    if (!topic) {
      return NextResponse.json(
        { error: "Vui lòng nhập Chủ đề bài học để sinh câu hỏi." },
        { status: 400 }
      );
    }
    if (totalRequested <= 0) {
      return NextResponse.json(
        { error: "Tổng số lượng câu hỏi cần sinh phải lớn hơn 0." },
        { status: 400 }
      );
    }

    const uploadedFile = formData.get("lecture_file");
    let extractedText = lectureText;
    let inlinePart:
      | { type: "image"; data: string; mime_type: string }
      | { type: "document"; data: string; mime_type: string }
      | null = null;

    if (uploadedFile instanceof File && uploadedFile.size > 0) {
      if (uploadedFile.size > 15 * 1024 * 1024) {
        return NextResponse.json(
          {
            error:
              "Tệp bài giảng tải lên tối đa 15MB cho một lần phân tích AI.",
          },
          { status: 400 }
        );
      }

      const mime = uploadedFile.type || "text/plain";
      if (
        mime.startsWith("text/") ||
        uploadedFile.name.endsWith(".md") ||
        uploadedFile.name.endsWith(".txt") ||
        uploadedFile.name.endsWith(".csv")
      ) {
        const fileText = await uploadedFile.text();
        extractedText = [extractedText, fileText].filter(Boolean).join("\n\n");
      } else if (mime.startsWith("image/")) {
        const buf = Buffer.from(await uploadedFile.arrayBuffer());
        inlinePart = {
          type: "image",
          data: buf.toString("base64"),
          mime_type: mime,
        };
      } else if (mime === "application/pdf") {
        const buf = Buffer.from(await uploadedFile.arrayBuffer());
        inlinePart = {
          type: "document",
          data: buf.toString("base64"),
          mime_type: "application/pdf",
        };
      }
    }

    const activeApiKey = await resolveGeminiApiKeyForTeacher(
      profile.id,
      customApiKey
    );

    if (!activeApiKey || forceFallback) {
      const questions = synthesizeFallbackQuestions({
        subject,
        gradeLevel,
        topic,
        difficulties,
        mcqCount,
        fillBlankCount,
        shortAnswerCount,
        lectureExcerpt: extractedText,
      });

      return NextResponse.json({
        source: "smart_fallback",
        hasEnvKey: Boolean(process.env.GEMINI_API_KEY),
        notice: activeApiKey
          ? "Đã tạo bộ câu hỏi mẫu để Giáo viên chỉnh sửa."
          : "Chưa cấu hình GEMINI_API_KEY — Hệ thống đã tự động sinh bộ câu hỏi mẫu chuẩn JSON để bạn kiểm thử và chỉnh sửa ngay. Nhập Gemini API Key (hoặc thêm vào .env.local) để gọi trực tiếp mô hình Gemini 4 Hydrogen!",
        questions,
      });
    }

    const difficultySpec = difficulties
      .map((d) => `${d} (${DIFFICULTY_LABELS[d]})`)
      .join(", ");

    const promptText = `Soạn chính xác ${totalRequested} câu hỏi tiếng Việt chuẩn cho:
Môn: ${subject} | Khối: ${gradeLevel} | Chủ đề: ${topic} | Mức độ: ${difficultySpec}.
Cơ cấu:
- ${mcqCount} câu mcq (4 phương án A,B,C,D; correct_answer là A/B/C/D)
- ${fillBlankCount} câu fill_blank (prompt có "___"; correct_answer ngắn gọn + acceptable_answers)
- ${shortAnswerCount} câu short_answer (correct_answer chuẩn + grading_rubric chia điểm rõ)
Tổng điểm các câu = 10. Lời giải ngắn gọn, chính xác.
${extractedText ? `Tài liệu tham chiếu:\n${extractedText.slice(0, 15000)}` : ""}`;

    const inputParts: Array<Record<string, unknown>> = [
      { type: "text", text: promptText },
    ];
    if (inlinePart) {
      inputParts.push(inlinePart);
    }

    const aiResult = await runGeminiJsonInteraction<{
      questions?: Array<Record<string, unknown>>;
    }>({
      apiKey: activeApiKey,
      input: inputParts,
      schema: QUESTION_GENERATION_JSON_SCHEMA,
      timeoutMs: inlinePart ? 40000 : 28000,
      maxRetries: 2,
    });

    const parsed = aiResult.data;
    const items = Array.isArray(parsed?.questions) ? parsed.questions : [];

    // Graceful fallback if Gemini times out or returns empty array so teacher workflow never blocks
    if (items.length === 0) {
      const fallbackQuestions = synthesizeFallbackQuestions({
        subject,
        gradeLevel,
        topic,
        difficulties,
        mcqCount,
        fillBlankCount,
        shortAnswerCount,
        lectureExcerpt: extractedText,
      });

      return NextResponse.json({
        source: "smart_fallback",
        hasEnvKey: Boolean(process.env.GEMINI_API_KEY),
        latencyMs: aiResult.latencyMs,
        notice: `Gemini AI tạm thời phản hồi chậm hoặc gặp lỗi (${aiResult.error || "timeout"}). Hệ thống đã tự động sinh bộ câu hỏi mẫu để bạn chỉnh sửa ngay mà không bị gián đoạn.`,
        questions: fallbackQuestions,
      });
    }
    const formatted: StandardQuestion[] = items.map((q) => {
      const qType: QuestionType = normalizeQuestionType(
        String(q.question_type ?? "mcq")
      );
      const rawOpts = Array.isArray(q.options) ? q.options : [];
      const options: McqOption[] = (["A", "B", "C", "D"] as const).map(
        (id, idx) => {
          const found = rawOpts.find(
            (o) =>
              typeof o === "object" &&
              o !== null &&
              String((o as Record<string, unknown>).id ?? "").toUpperCase() ===
                id
          ) as Record<string, unknown> | undefined;
          const byIndex = rawOpts[idx] as Record<string, unknown> | undefined;
          const textVal = found?.text ?? byIndex?.text ?? "";
          return {
            id,
            text: typeof textVal === "string" ? textVal : String(textVal),
          };
        }
      );

      const correct = String(q.correct_answer ?? "").trim();
      const acceptables = Array.isArray(q.acceptable_answers)
        ? q.acceptable_answers.map((a) => String(a).trim()).filter(Boolean)
        : correct
          ? [correct]
          : [];

      return {
        id: crypto.randomUUID(),
        subject,
        grade_level: gradeLevel,
        topic: String(q.topic ?? topic).trim() || topic,
        difficulty: normalizeDifficulty(String(q.difficulty ?? "thong_hieu")),
        question_type: qType,
        prompt: String(q.prompt ?? "").trim(),
        options,
        points:
          typeof q.points === "number" && q.points > 0
            ? Number(q.points.toFixed(2))
            : 1,
        correct_answer:
          qType === "mcq" ? correct.toUpperCase().slice(0, 1) || "A" : correct,
        acceptable_answers: acceptables,
        explanation: String(q.explanation ?? "").trim(),
        grading_rubric: String(q.grading_rubric ?? "").trim(),
      };
    });

    return NextResponse.json({
      source: "gemini",
      hasEnvKey: Boolean(process.env.GEMINI_API_KEY),
      questions: formatted,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Lỗi khi gọi Gemini API sinh câu hỏi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

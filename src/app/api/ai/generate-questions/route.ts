import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import {
  DEEP_GEMINI_MODEL,
  FAST_MULTIMODAL_MODEL,
  runGeminiJsonInteraction,
} from "@/lib/ai/gemini-client";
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
    analysis_summary: {
      type: "string",
      description:
        "Tóm tắt ngắn gọn (2-3 câu tiếng Việt) kết quả phân tích chuyên sâu yêu cầu hoặc hình ảnh đề bài tải lên (dạng bài, ma trận độ khó, điểm lưu ý sư phạm cho khối lớp).",
    },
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
  required: ["analysis_summary", "questions"],
};

type EnglishSkill = "listening" | "speaking" | "reading" | "writing";

function buildEnglishSkillGuidance(skills: EnglishSkill[]): string {
  if (skills.length === 0) return "";
  const lines: string[] = [
    "CHUYÊN ĐỀ KỸ NĂNG TIẾNG ANH BẮT BUỘC (lồng ghép tự nhiên vào các câu hỏi theo cơ cấu):",
  ];
  if (skills.includes("listening")) {
    lines.push(
      "- Kỹ năng NGHE (Listening): Với câu hỏi nghe, BẮT BUỘC đặt đoạn hội thoại hoặc bài nói tiếng Anh trong cặp thẻ `[Listening Script] ... [/Listening Script]` ở đầu `prompt` (để hệ thống đọc thành tiếng cho học sinh nghe), ngay bên dưới ghi câu hỏi nghe hiểu (mcq hoặc fill_blank)."
    );
  }
  if (skills.includes("speaking")) {
    lines.push(
      "- Kỹ năng NÓI (Speaking): Tạo bài tập thực hành nói (tình huống giao tiếp, Cue Card, phỏng vấn theo chủ đề hoặc nhận diện trọng âm/ngữ điệu); dùng `short_answer` cho bài nói tự do kèm bài nói mẫu trong `correct_answer` và `grading_rubric` chia điểm theo Pronunciation, Fluency, Vocabulary, Grammar."
    );
  }
  if (skills.includes("reading")) {
    lines.push(
      "- Kỹ năng ĐỌC (Reading): Cung cấp đoạn văn tiếng Anh ngắn gọn, phù hợp lứa tuổi đặt trong `[Reading Passage] ... [/Reading Passage]` (hoặc lồng trong `prompt`), kèm câu hỏi đọc hiểu ý chính, chi tiết, từ vựng theo ngữ cảnh hoặc True/False."
    );
  }
  if (skills.includes("writing")) {
    lines.push(
      "- Kỹ năng VIẾT (Writing): Tạo bài tập viết lại câu (fill_blank/short_answer) hoặc viết đoạn văn/email ngắn theo gợi ý số từ; cung cấp bài viết mẫu chuẩn trong `correct_answer` và tiêu chí chấm điểm chi tiết trong `grading_rubric`."
    );
  }
  return lines.join("\n");
}

function getPedagogicalLevelGuidance(gradeLevel: string): string {
  const num = Number(gradeLevel);
  if (Number.isFinite(num) && num >= 1 && num <= 5) {
    return `Cấp Tiểu học (Lớp ${num} - CT GDPT 2018): Dùng ngôn ngữ trong sáng, gần gũi với học sinh nhỏ, số liệu đẹp dễ tính, tránh thuật ngữ trừu tượng vượt cấp.`;
  }
  if (Number.isFinite(num) && num >= 6 && num <= 9) {
    return `Cấp THCS (Lớp ${num} - CT GDPT 2018): Chuẩn kiến thức kỹ năng THCS, kết hợp câu hỏi thực tiễn và lập luận chặt chẽ.`;
  }
  if (Number.isFinite(num) && num >= 10 && num <= 12) {
    return `Cấp THPT (Lớp ${num} - CT GDPT 2018): Chuẩn cấu trúc kiểm tra/ôn thi THPT, công thức và lập luận chính xác.`;
  }
  return `Trình độ ${gradeLevel}: Biên soạn chuẩn xác, khoa học và phù hợp đối tượng người học.`;
}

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
    const generationMode =
      String(formData.get("generation_mode") ?? "prompt") === "image"
        ? "image"
        : "prompt";
    const imageStrategy =
      String(formData.get("image_strategy") ?? "clone_similar") ===
      "digitize_exact"
        ? "digitize_exact"
        : "clone_similar";

    const subject = String(formData.get("subject") ?? "Toán học").trim();
    const gradeLevel = String(formData.get("grade_level") ?? "12").trim();
    const rawTopic = String(formData.get("topic") ?? "").trim();
    const detailedPrompt = String(formData.get("detailed_prompt") ?? "").trim();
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

    const rawEnglishSkills = String(formData.get("english_skills") ?? "").trim();
    const englishSkills = rawEnglishSkills
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is EnglishSkill =>
        ["listening", "speaking", "reading", "writing"].includes(s)
      );
    const englishSkillGuidance = buildEnglishSkillGuidance(englishSkills);

    const totalRequested = mcqCount + fillBlankCount + shortAnswerCount;

    // Collect exam images (up to 4 photos) + optional lecture file
    const rawExamImages = formData.getAll("exam_images");
    const mediaParts: Array<
      | { type: "image"; data: string; mime_type: string }
      | { type: "document"; data: string; mime_type: string }
    > = [];

    for (const entry of rawExamImages.slice(0, 4)) {
      if (entry instanceof File && entry.size > 0) {
        if (entry.size > 15 * 1024 * 1024) {
          return NextResponse.json(
            { error: `Ảnh "${entry.name}" vượt quá giới hạn 15MB.` },
            { status: 400 }
          );
        }
        const buf = Buffer.from(await entry.arrayBuffer());
        mediaParts.push({
          type: "image",
          data: buf.toString("base64"),
          mime_type: entry.type || "image/jpeg",
        });
      }
    }

    const uploadedFile = formData.get("lecture_file");
    let extractedText = lectureText;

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
        mediaParts.push({
          type: "image",
          data: buf.toString("base64"),
          mime_type: mime,
        });
      } else if (mime === "application/pdf") {
        const buf = Buffer.from(await uploadedFile.arrayBuffer());
        mediaParts.push({
          type: "document",
          data: buf.toString("base64"),
          mime_type: "application/pdf",
        });
      }
    }

    if (generationMode === "image" && mediaParts.length === 0) {
      return NextResponse.json(
        {
          error:
            "Vui lòng tải lên ít nhất 1 ảnh chụp đề bài tập để AI phân tích và sinh đề.",
        },
        { status: 400 }
      );
    }

    const topic =
      rawTopic ||
      (detailedPrompt
        ? detailedPrompt.slice(0, 80)
        : generationMode === "image"
          ? "Đề phân tích từ hình ảnh"
          : "");

    if (!topic) {
      return NextResponse.json(
        {
          error:
            "Vui lòng nhập Chủ đề bài học hoặc Mô tả chi tiết yêu cầu để AI sinh đề.",
        },
        { status: 400 }
      );
    }

    if (generationMode !== "image" && totalRequested <= 0) {
      return NextResponse.json(
        { error: "Tổng số lượng câu hỏi cần sinh phải lớn hơn 0." },
        { status: 400 }
      );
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
        mcqCount: totalRequested > 0 ? mcqCount : 4,
        fillBlankCount: totalRequested > 0 ? fillBlankCount : 1,
        shortAnswerCount: totalRequested > 0 ? shortAnswerCount : 1,
        lectureExcerpt: [detailedPrompt, extractedText]
          .filter(Boolean)
          .join("\n"),
      });

      return NextResponse.json({
        source: "smart_fallback",
        hasEnvKey: Boolean(process.env.GEMINI_API_KEY),
        analysisSummary:
          "Đang chạy chế độ đề mẫu ngoại tuyến. Hãy cấu hình Gemini API Key trong mục Cài đặt để AI phân tích chuyên sâu mô tả và hình ảnh đề bài.",
        notice: activeApiKey
          ? "Đã tạo bộ câu hỏi mẫu để Giáo viên chỉnh sửa."
          : "Chưa cấu hình GEMINI_API_KEY — Hệ thống đã tự động sinh bộ câu hỏi mẫu chuẩn JSON để bạn kiểm thử và chỉnh sửa ngay. Vào mục Cài đặt để lưu Gemini API Key của bạn!",
        questions,
      });
    }

    const difficultySpec = difficulties
      .map((d) => `${d} (${DIFFICULTY_LABELS[d]})`)
      .join(", ");
    const levelGuidance = getPedagogicalLevelGuidance(gradeLevel);

    let promptText = "";
    if (generationMode === "image") {
      promptText = `Bạn là chuyên gia sư phạm và khảo thí chương trình phổ thông Việt Nam.
${levelGuidance}
Thông tin ngữ cảnh: Môn ${subject} | Lớp ${gradeLevel}${rawTopic ? ` | Chủ đề: ${rawTopic}` : ""}.
Giáo viên đã tải lên ${mediaParts.length} ảnh chụp đề bài tập / phiếu bài tập.

NHIỆM VỤ BẮT BUỘC (${imageStrategy === "digitize_exact" ? "SỐ HÓA CHÍNH XÁC ĐỀ TRONG ẢNH" : "PHÂN TÍCH HÌNH ẢNH & SINH ĐỀ MỚI TƯƠNG TỰ"}):
${
  imageStrategy === "digitize_exact"
    ? `- Đọc kỹ từng câu hỏi, công thức toán/khoa học và đáp án (nếu có) trong ảnh tải lên.
- Trích xuất & số hóa chính xác tất cả câu hỏi có trong ảnh thành cấu trúc JSON chuẩn (giữ nguyên nội dung câu hỏi trong ảnh, phân loại đúng mcq / fill_blank / short_answer, viết đầy đủ đáp án chuẩn, giải thích chi tiết và thang điểm).`
    : `- Bước 1: Phân tích sâu từng câu hỏi trong ảnh (dạng bài, kỹ năng kiểm tra, mức độ nhận thức, cách ra đề).
- Bước 2: Sinh một bộ đề MỚI tương đương cấu trúc & dạng bài trong ảnh (thay đổi số liệu, tên nhân vật, ngữ cảnh mới để học sinh luyện tập thêm mà không học vẹt).
- Nếu giáo viên yêu cầu cơ cấu số lượng (${totalRequested > 0 ? `${mcqCount} mcq, ${fillBlankCount} fill_blank, ${shortAnswerCount} short_answer` : "giữ nguyên số lượng câu như ảnh"}), hãy bám sát cơ cấu đó.`
}
- Tổng điểm toàn bộ các câu hỏi cộng lại bằng đúng 10 điểm.
- Viết explanation và analysis_summary súc tích (1-2 câu) để phản hồi nhanh.
${englishSkillGuidance ? `\n${englishSkillGuidance}` : ""}
${detailedPrompt ? `\nYêu cầu bổ sung của giáo viên:\n${detailedPrompt}` : ""}
${extractedText ? `\nTài liệu bổ sung:\n${extractedText.slice(0, 12000)}` : ""}`;
    } else {
      promptText = `Bạn là chuyên gia sư phạm và biên soạn đề kiểm tra chương trình phổ thông Việt Nam.
${levelGuidance}
Hãy phân tích chuyên sâu yêu cầu dưới đây và biên soạn chính xác ${totalRequested} câu hỏi tiếng Việt chất lượng cao:
- Môn học: ${subject} | Lớp: ${gradeLevel} | Chủ đề: ${topic}
- Mức độ nhận thức: ${difficultySpec}
- Cơ cấu bắt buộc:
  + ${mcqCount} câu mcq (đủ 4 phương án A, B, C, D; correct_answer là A/B/C/D)
  + ${fillBlankCount} câu fill_blank (prompt có "___"; correct_answer ngắn gọn + acceptable_answers)
  + ${shortAnswerCount} câu short_answer (correct_answer chuẩn + grading_rubric chia điểm rõ từng bước)
- Tổng điểm toàn bộ ${totalRequested} câu cộng lại bằng đúng 10 điểm.
- Viết explanation và analysis_summary súc tích (1-2 câu) để phản hồi nhanh.
${englishSkillGuidance ? `\n${englishSkillGuidance}` : ""}
${detailedPrompt ? `\nMÔ TẢ CHI TIẾT YÊU CẦU CỦA GIÁO VIÊN (phân tích kỹ và tuân thủ nghiêm ngặt):\n${detailedPrompt}` : ""}
${extractedText ? `\nNội dung bài giảng / tài liệu tham chiếu:\n${extractedText.slice(0, 10000)}` : ""}`;
    }

    const inputParts: Array<Record<string, unknown>> = [
      { type: "text", text: promptText },
      ...mediaParts,
    ];

    const primaryModel =
      mediaParts.length > 0 ? FAST_MULTIMODAL_MODEL : DEEP_GEMINI_MODEL;

    let aiResult = await runGeminiJsonInteraction<{
      analysis_summary?: string;
      questions?: Array<Record<string, unknown>>;
    }>({
      apiKey: activeApiKey,
      input: inputParts,
      schema: QUESTION_GENERATION_JSON_SCHEMA,
      model: primaryModel,
      thinkingLevel: primaryModel === FAST_MULTIMODAL_MODEL ? "minimal" : "low",
      timeoutMs: mediaParts.length > 0 ? 50000 : 28000,
      maxRetries: 0,
      cacheTtlMs: 5 * 60 * 1000,
    });

    // If deep model timed out or returned empty on text-only prompt, fall back to fast Flash model
    if (
      (!aiResult.data ||
        !Array.isArray(aiResult.data.questions) ||
        aiResult.data.questions.length === 0) &&
      primaryModel !== FAST_MULTIMODAL_MODEL
    ) {
      aiResult = await runGeminiJsonInteraction<{
        analysis_summary?: string;
        questions?: Array<Record<string, unknown>>;
      }>({
        apiKey: activeApiKey,
        input: inputParts,
        schema: QUESTION_GENERATION_JSON_SCHEMA,
        model: FAST_MULTIMODAL_MODEL,
        thinkingLevel: "minimal",
        timeoutMs: 24000,
        maxRetries: 0,
        cacheTtlMs: 5 * 60 * 1000,
      });
    }

    const parsed = aiResult.data;
    const items = Array.isArray(parsed?.questions) ? parsed.questions : [];
    const analysisSummary =
      typeof parsed?.analysis_summary === "string"
        ? parsed.analysis_summary.trim()
        : "";

    // Graceful fallback if Gemini times out or returns empty array so teacher workflow never blocks
    if (items.length === 0) {
      const fallbackQuestions = synthesizeFallbackQuestions({
        subject,
        gradeLevel,
        topic,
        difficulties,
        mcqCount: totalRequested > 0 ? mcqCount : 4,
        fillBlankCount: totalRequested > 0 ? fillBlankCount : 1,
        shortAnswerCount: totalRequested > 0 ? shortAnswerCount : 1,
        lectureExcerpt: [detailedPrompt, extractedText]
          .filter(Boolean)
          .join("\n"),
      });

      return NextResponse.json({
        source: "smart_fallback",
        hasEnvKey: Boolean(process.env.GEMINI_API_KEY),
        latencyMs: aiResult.latencyMs,
        notice: `Gemini AI chưa trả về bộ câu hỏi (${aiResult.error || "phản hồi rỗng"}). Hệ thống đã tự động sinh bộ câu hỏi mẫu để bạn chỉnh sửa ngay mà không bị gián đoạn.`,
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
      latencyMs: aiResult.latencyMs,
      analysisSummary,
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

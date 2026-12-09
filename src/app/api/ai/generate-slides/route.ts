import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { runGeminiJsonInteraction } from "@/lib/ai/gemini-client";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";

export const maxDuration = 60;

export type GeneratedSlideItem = {
  slideType: "title" | "objectives" | "concept" | "example" | "activity" | "summary";
  title: string;
  bullets: string[];
  exampleBox?: string;
  speakerNotes: string;
};

export type GeneratedDeckPayload = {
  presentationTitle: string;
  subtitle: string;
  slides: GeneratedSlideItem[];
};

function buildFallbackDeck(params: {
  subject: string;
  gradeLevel: string;
  topic: string;
  slideCount: number;
  lessonNotes: string;
}): GeneratedDeckPayload {
  const { subject, gradeLevel, topic, slideCount, lessonNotes } = params;
  const total = Math.min(15, Math.max(4, slideCount));

  const baseSlides: GeneratedSlideItem[] = [
    {
      slideType: "title",
      title: topic,
      bullets: [
        `Môn học: ${subject} — ${gradeLevel}`,
        "Bài giảng điện tử hỗ trợ giảng dạy trực tiếp & trực tuyến",
      ],
      speakerNotes: `Chào mừng các em đến với bài học "${topic}".`,
    },
    {
      slideType: "objectives",
      title: "Mục tiêu bài học",
      bullets: [
        `Hiểu rõ khái niệm, bản chất và ý nghĩa của ${topic}.`,
        "Nắm vững công thức, quy tắc và điều kiện áp dụng trọng tâm.",
        "Vận dụng giải quyết bài tập từ cơ bản đến nâng cao.",
      ],
      speakerNotes: "Giới thiệu 3 mục tiêu chính học sinh cần đạt sau tiết học.",
    },
    {
      slideType: "concept",
      title: `Kiến thức trọng tâm: ${topic}`,
      bullets: lessonNotes
        ? lessonNotes
            .split(/\n+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 4)
        : [
            `Định nghĩa và tính chất cốt lõi của ${topic}.`,
            "Mối liên hệ với các kiến thức đã học ở các tiết trước.",
            "Những lưu ý quan trọng để tránh sai sót khi làm bài.",
          ],
      speakerNotes: "Giảng chậm phần khái niệm và đặt câu hỏi gợi mở cho lớp.",
    },
    {
      slideType: "example",
      title: "Ví dụ minh họa & Lời giải mẫu",
      bullets: [
        "Bước 1: Đọc kỹ đề bài, xác định giả thiết và điều kiện.",
        "Bước 2: Áp dụng định lý / công thức phù hợp.",
        "Bước 3: Kiểm tra lại kết quả và kết luận.",
      ],
      exampleBox: `Bài toán mẫu về ${topic}: Phân tích dữ kiện đề bài và trình bày từng bước rõ ràng trên bảng.`,
      speakerNotes: "Gọi 1 học sinh xung phong phân tích hướng làm trước khi chiếu lời giải.",
    },
    {
      slideType: "activity",
      title: "Hoạt động luyện tập nhanh tại lớp",
      bullets: [
        "Thời gian thực hiện: 5 phút làm việc cá nhân hoặc theo cặp.",
        "Chụp ảnh bài làm trên giấy gửi lên Bảng lớp để thầy/cô chữa trực tiếp.",
        "Thảo luận các cách giải khác nhau (nếu có).",
      ],
      speakerNotes: "Khuyến khích học sinh giơ tay nhanh nhất để nhận sao tích cực.",
    },
    {
      slideType: "summary",
      title: "Tổng kết & Dặn dò về nhà",
      bullets: [
        `Hệ thống lại 3 ý chính của bài "${topic}".`,
        "Hoàn thành bài tập về nhà được giao trên hệ thống Learn AI.",
        "Chuẩn bị trước nội dung cho tiết học tiếp theo.",
      ],
      speakerNotes: "Chốt lại bài học và nhắc hạn nộp bài tập về nhà.",
    },
  ];

  const slides: GeneratedSlideItem[] = [];
  for (let i = 0; i < total; i++) {
    if (i < baseSlides.length) {
      slides.push(baseSlides[i]);
    } else {
      slides.push({
        slideType: i % 2 === 0 ? "concept" : "example",
        title: `${topic} — Nội dung mở rộng ${i - baseSlides.length + 1}`,
        bullets: [
          "Phân tích trường hợp đặc biệt và dạng bài thường gặp trong đề kiểm tra.",
          "So sánh phương pháp giải nhanh và phương pháp tự luận chuẩn.",
          "Thực hành củng cố ngay tại lớp.",
        ],
        speakerNotes: "Mở rộng thêm ví dụ thực tế để học sinh hiểu sâu hơn.",
      });
    }
  }

  return {
    presentationTitle: topic,
    subtitle: `${subject} • ${gradeLevel}`,
    slides,
  };
}

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "teacher") {
    return NextResponse.json(
      { error: "Chỉ tài khoản Giáo viên mới có quyền tạo bài giảng PowerPoint." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu yêu cầu không hợp lệ." },
      { status: 400 }
    );
  }

  const subject = String(body.subject ?? "Toán học").trim() || "Toán học";
  const gradeLevel = String(body.gradeLevel ?? "Lớp 9").trim() || "Lớp 9";
  const topic = String(body.topic ?? "").trim();
  const lessonNotes = String(body.lessonNotes ?? "").trim();
  const slideCount = Math.min(15, Math.max(4, Number(body.slideCount ?? 7)));

  if (!topic || topic.length < 3) {
    return NextResponse.json(
      { error: "Vui lòng nhập Chủ đề / Tên bài giảng (tối thiểu 3 ký tự)." },
      { status: 400 }
    );
  }

  const apiKey = await resolveGeminiApiKeyForTeacher(profile.id);
  if (!apiKey) {
    return NextResponse.json({
      deck: buildFallbackDeck({
        subject,
        gradeLevel,
        topic,
        slideCount,
        lessonNotes,
      }),
      source: "fallback",
      notice:
        "Trung tâm chưa cấu hình Gemini API Key nên hệ thống tạo bộ khung Slide mẫu. Admin có thể cài API Key tại trang Quản trị để AI soạn nội dung chuyên sâu.",
    });
  }

  const prompt = `Bạn là chuyên gia sư phạm và thiết kế bài giảng PowerPoint tại Việt Nam.
Hãy soạn một bộ bài giảng PowerPoint hoàn chỉnh bằng tiếng Việt cho:
- Môn học: ${subject}
- Khối lớp: ${gradeLevel}
- Chủ đề bài giảng: "${topic}"
- Số lượng slide chính xác: ${slideCount} slide
${lessonNotes ? `- Ghi chú / yêu cầu thêm từ giáo viên:\n${lessonNotes}` : ""}

Yêu cầu cấu trúc chuẩn sư phạm:
1. Slide 1 là slide Tiêu đề ("title").
2. Slide 2 là Mục tiêu bài học ("objectives").
3. Các slide giữa xen kẽ Kiến thức trọng tâm ("concept"), Ví dụ minh họa kèm công thức/bài mẫu trong exampleBox ("example"), và Hoạt động tương tác lớp ("activity").
4. Slide cuối cùng là Tổng kết & Dặn dò ("summary").
5. Mỗi slide có tiêu đề súc tích, 3–5 gạch đầu dòng ngắn gọn (dễ đọc trên máy chiếu, không viết thành đoạn văn dài), ký hiệu toán/lý/hóa rõ ràng (² ³ √ π ≤ ≥ ≠ ⇒), và có ghi chú lời giảng (speakerNotes) cho giáo viên.`;

  const schema = {
    type: "object",
    properties: {
      presentationTitle: { type: "string" },
      subtitle: { type: "string" },
      slides: {
        type: "array",
        items: {
          type: "object",
          properties: {
            slideType: {
              type: "string",
              enum: [
                "title",
                "objectives",
                "concept",
                "example",
                "activity",
                "summary",
              ],
            },
            title: { type: "string" },
            bullets: {
              type: "array",
              items: { type: "string" },
            },
            exampleBox: { type: "string" },
            speakerNotes: { type: "string" },
          },
          required: ["slideType", "title", "bullets", "speakerNotes"],
        },
      },
    },
    required: ["presentationTitle", "subtitle", "slides"],
  };

  const aiResult = await runGeminiJsonInteraction<GeneratedDeckPayload>({
    apiKey,
    input: prompt,
    schema,
    thinkingLevel: "low",
    timeoutMs: 45000,
    maxRetries: 1,
  });

  if (
    aiResult.data &&
    Array.isArray(aiResult.data.slides) &&
    aiResult.data.slides.length > 0
  ) {
    return NextResponse.json({
      deck: aiResult.data,
      source: "ai",
    });
  }

  return NextResponse.json({
    deck: buildFallbackDeck({
      subject,
      gradeLevel,
      topic,
      slideCount,
      lessonNotes,
    }),
    source: "fallback",
    notice: `AI tạm thời quá tải (${aiResult.error || "lỗi kết nối"}), hệ thống đã tạo sẵn bộ khung Slide để bạn chỉnh sửa nhanh.`,
  });
}

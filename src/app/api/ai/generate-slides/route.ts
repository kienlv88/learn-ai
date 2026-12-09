import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { runGeminiJsonInteraction } from "@/lib/ai/gemini-client";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";

export const maxDuration = 60;

export type SlideLayoutVariant =
  | "title"
  | "cards"
  | "steps"
  | "two_column"
  | "quiz"
  | "summary";

export type GeneratedSlideItem = {
  slideType: "title" | "objectives" | "concept" | "example" | "activity" | "summary";
  layout?: SlideLayoutVariant;
  emoji?: string;
  title: string;
  bullets: string[];
  leftTitle?: string;
  rightTitle?: string;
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
      layout: "title",
      emoji: "🎓",
      title: topic,
      bullets: [
        `Môn học: ${subject} — ${gradeLevel}`,
        "Bài giảng điện tử tương tác hỗ trợ dạy học trực tuyến",
      ],
      speakerNotes: `Chào mừng các em đến với bài học "${topic}".`,
    },
    {
      slideType: "objectives",
      layout: "cards",
      emoji: "🎯",
      title: "Mục tiêu bài học",
      bullets: [
        `Hiểu rõ bản chất, định nghĩa và ý nghĩa của ${topic}.`,
        "Nắm vững công thức, quy tắc và điều kiện áp dụng.",
        "Vận dụng thành thạo vào bài tập thực tế và đề kiểm tra.",
      ],
      speakerNotes: "Giới thiệu 3 mục tiêu trọng tâm của tiết học hôm nay.",
    },
    {
      slideType: "concept",
      layout: "two_column",
      emoji: "📘",
      title: `Kiến thức trọng tâm: ${topic}`,
      leftTitle: "Khái niệm & Công thức",
      rightTitle: "Lưu ý quan trọng",
      bullets: lessonNotes
        ? lessonNotes
            .split(/\n+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 4)
        : [
            `Định nghĩa cốt lõi của ${topic}.`,
            "Công thức tổng quát và các đại lượng liên quan.",
            "Kiểm tra điều kiện xác định trước khi biến đổi.",
            "Tránh nhầm lẫn dấu và đơn vị tính.",
          ],
      exampleBox: `Ghi nhớ nhanh: Luôn đối chiếu điều kiện của bài toán "${topic}" trước khi kết luận.`,
      speakerNotes: "Phân tích song song phần lý thuyết và các lỗi học sinh hay mắc.",
    },
    {
      slideType: "example",
      layout: "steps",
      emoji: "🧮",
      title: "Phương pháp giải từng bước",
      bullets: [
        "Đọc kỹ đề, tóm tắt giả thiết và đặt điều kiện.",
        "Lựa chọn công thức hoặc định lý phù hợp.",
        "Thực hiện tính toán cẩn thận từng bước.",
        "Thử lại kết quả và viết kết luận hoàn chỉnh.",
      ],
      exampleBox: `Ví dụ mẫu về ${topic}: Áp dụng đúng 4 bước trên để trình bày sạch đẹp trên giấy.`,
      speakerNotes: "Hướng dẫn học sinh quy trình 4 bước chuẩn khi làm bài tự luận.",
    },
    {
      slideType: "activity",
      layout: "quiz",
      emoji: "⚡",
      title: "Thử thách nhanh tại lớp",
      bullets: [
        `Câu hỏi nhanh: Nêu điều kiện áp dụng quan trọng nhất của ${topic}?`,
        "A. Chỉ cần nhớ kết quả cuối cùng",
        "B. Xác định đúng giả thiết & điều kiện bài toán",
        "C. Bỏ qua bước kiểm tra nghiệm / đơn vị",
      ],
      exampleBox: "Đáp án gợi ý: B — Giơ tay nhanh nhất (⚡#1) để nhận ngay +1 Sao tích cực!",
      speakerNotes: "Cho học sinh bấm nút Giơ tay nhanh nhất để trả lời và cộng sao.",
    },
    {
      slideType: "summary",
      layout: "summary",
      emoji: "🏆",
      title: "Tổng kết & Dặn dò",
      bullets: [
        `Hệ thống lại kiến thức cốt lõi về "${topic}".`,
        "Hoàn thành bài tập trên Learn AI và chụp ảnh vở nộp nếu có câu tự luận.",
        "Chuẩn bị trước câu hỏi cho buổi học tiếp theo.",
      ],
      speakerNotes: "Chốt lại kiến thức và nhắc hạn nộp bài tập.",
    },
  ];

  const slides: GeneratedSlideItem[] = [];
  for (let i = 0; i < total; i++) {
    if (i < baseSlides.length) {
      slides.push(baseSlides[i]);
    } else {
      slides.push({
        slideType: i % 2 === 0 ? "concept" : "example",
        layout: i % 2 === 0 ? "cards" : "steps",
        emoji: i % 2 === 0 ? "💡" : "✍️",
        title: `${topic} — Chuyên đề mở rộng ${i - baseSlides.length + 1}`,
        bullets: [
          "Phân tích dạng bài nâng cao thường xuất hiện trong đề thi.",
          "Mẹo nhận diện nhanh hướng giải trong 30 giây.",
          "Thực hành ví dụ và chữa bài trực tiếp trên bảng lớp.",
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

  const prompt = `Bạn là chuyên gia sư phạm và thiết kế bài giảng PowerPoint sinh động tại Việt Nam.
Hãy soạn một bộ bài giảng PowerPoint hoàn chỉnh bằng tiếng Việt cho:
- Môn học: ${subject}
- Khối lớp: ${gradeLevel}
- Chủ đề bài giảng: "${topic}"
- Số lượng slide chính xác: ${slideCount} slide
${lessonNotes ? `- Ghi chú / yêu cầu thêm từ giáo viên:\n${lessonNotes}` : ""}

Yêu cầu thiết kế sinh động, đa dạng bố cục (layout):
1. Slide 1: slideType="title", layout="title".
2. Slide 2: slideType="objectives", layout="cards", 3–4 ý mục tiêu súc tích.
3. Các slide nội dung giữa: hãy luân phiên sử dụng đa dạng layout:
   - "cards": trình bày các thẻ ý chính trực quan.
   - "two_column": chia 2 cột so sánh/đối chiếu (ghi rõ leftTitle và rightTitle, bullets có 4 ý chia đều 2 ý trái + 2 ý phải).
   - "steps": quy trình giải/thực hành 3–4 bước rõ ràng.
   - "quiz": câu hỏi trắc nghiệm / hoạt động tương tác lớp kèm gợi ý đáp án trong exampleBox.
4. Slide cuối: slideType="summary", layout="summary".
5. Mỗi slide có emoji phù hợp (🎯, 📘, 🧮, 💡, ⚡, 🏆, 🔬, 🌍...), tiêu đề ngắn gọn, 3–4 ý súc tích dễ nhìn trên máy chiếu, ký hiệu toán/lý/hóa rõ ràng (² ³ √ π ≤ ≥ ≠ ⇒), exampleBox (công thức/ví dụ/đáp án nổi bật nếu phù hợp), và speakerNotes (lời giảng gợi ý cho giáo viên).`;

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
            layout: {
              type: "string",
              enum: ["title", "cards", "steps", "two_column", "quiz", "summary"],
            },
            emoji: { type: "string" },
            title: { type: "string" },
            bullets: {
              type: "array",
              items: { type: "string" },
            },
            leftTitle: { type: "string" },
            rightTitle: { type: "string" },
            exampleBox: { type: "string" },
            speakerNotes: { type: "string" },
          },
          required: ["slideType", "layout", "emoji", "title", "bullets", "speakerNotes"],
        },
      },
    },
    required: ["presentationTitle", "subtitle", "slides"],
  };

  const aiResult = await runGeminiJsonInteraction<GeneratedDeckPayload>({
    apiKey,
    input: prompt,
    schema,
    thinkingLevel: "minimal",
    timeoutMs: 45000,
    maxRetries: 1,
    cacheTtlMs: 5 * 60 * 1000,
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

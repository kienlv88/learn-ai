import { createClient } from "@/lib/supabase/server";
import { parseAssignmentQuestions } from "@/lib/questions";
import {
  DEEP_GEMINI_MODEL,
  runGeminiJsonInteraction,
} from "@/lib/ai/gemini-client";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
import {
  safeParseSubmissionFeedback,
  type TopicCompetencyItem,
  type WeakTopicInsight,
} from "@/types/grading.types";
import type { Json } from "@/types/database.types";

const STUDENT_ANALYTICS_SCHEMA = {
  type: "object",
  properties: {
    trend_summary: {
      type: "string",
      description:
        "Báo cáo tổng hợp 3-4 câu tiếng Việt: xu hướng điểm, tốc độ, điểm mạnh, lỗ hổng và hướng ôn tập.",
    },
    weak_topics: {
      type: "array",
      items: {
        type: "object",
        properties: {
          topic: { type: "string" },
          common_mistakes: { type: "string" },
          recommended_practice: { type: "string" },
          severity: {
            type: "string",
            enum: ["high", "medium", "low"],
          },
        },
        required: [
          "topic",
          "common_mistakes",
          "recommended_practice",
          "severity",
        ],
      },
    },
  },
  required: ["trend_summary", "weak_topics"],
};

export async function generateAndSaveStudentAnalytics(params: {
  studentId: string;
  classId: string;
  apiKey?: string;
}): Promise<{
  weakTopics: WeakTopicInsight[];
  strengths: TopicCompetencyItem[];
  trendSummary: string;
}> {
  const supabase = await createClient();
  const engineSecret = process.env.GRADING_ENGINE_SECRET ?? "";

  // Fetch student profile, published assignments in this class, and all submissions by this student
  const [studentRes, classRes, assignmentsRes] = await Promise.all([
    supabase
      .from("users")
      .select("full_name, email")
      .eq("id", params.studentId)
      .maybeSingle(),
    supabase
      .from("classes")
      .select("name, subject, grade_level, teacher_id")
      .eq("id", params.classId)
      .maybeSingle(),
    supabase
      .from("assignments")
      .select("id, title, total_points, time_limit_minutes, questions_json, created_at")
      .eq("class_id", params.classId)
      .eq("status", "published")
      .order("created_at", { ascending: true }),
  ]);

  const activeApiKey = await resolveGeminiApiKeyForTeacher(
    classRes.data?.teacher_id ?? null,
    params.apiKey
  );

  const assignments = assignmentsRes.data ?? [];
  const assignmentIds = assignments.map((a) => a.id);

  const submissionsRes =
    assignmentIds.length > 0
      ? await supabase
          .from("submissions")
          .select("*")
          .eq("student_id", params.studentId)
          .in("assignment_id", assignmentIds)
          .order("submitted_at", { ascending: true })
      : { data: [] };

  const submissions = submissionsRes.data ?? [];
  const assignmentMap = new Map(assignments.map((a) => [a.id, a]));

  // Aggregate per-topic statistics across all submissions
  const topicAgg = new Map<
    string,
    {
      topic: string;
      earned: number;
      max: number;
      totalQuestions: number;
      wrongOrPartial: number;
      mistakes: string[];
    }
  >();

  const scoreSeries: Array<{
    title: string;
    score10: number;
    durationSeconds: number | null;
    timeLimitMinutes: number | null;
  }> = [];

  for (const sub of submissions) {
    const assign = assignmentMap.get(sub.assignment_id);
    if (!assign) continue;

    const maxPts = Number(assign.total_points) || 10;
    const rawScore = Number(sub.score ?? 0);
    const normalized10 =
      maxPts > 0 ? Number(((rawScore / maxPts) * 10).toFixed(2)) : rawScore;

    scoreSeries.push({
      title: assign.title,
      score10: normalized10,
      durationSeconds: sub.duration_seconds,
      timeLimitMinutes: assign.time_limit_minutes,
    });

    const parsedFeedback = safeParseSubmissionFeedback(sub.ai_feedback_json);
    if (parsedFeedback) {
      for (const item of parsedFeedback.items) {
        const topicKey = item.topic.trim() || "Kiến thức chung";
        const entry = topicAgg.get(topicKey) ?? {
          topic: topicKey,
          earned: 0,
          max: 0,
          totalQuestions: 0,
          wrongOrPartial: 0,
          mistakes: [],
        };
        entry.earned += item.earned_points;
        entry.max += item.max_points;
        entry.totalQuestions += 1;
        if (item.status !== "correct") {
          entry.wrongOrPartial += 1;
          if (item.error_explanation) {
            entry.mistakes.push(item.error_explanation);
          }
        }
        topicAgg.set(topicKey, entry);
      }
    } else {
      // Fallback if submission predated detailed ai_feedback_json
      const qList = parseAssignmentQuestions(assign.questions_json);
      const ansObj = (sub.answers_json ?? {}) as Record<string, string>;
      for (const q of qList) {
        const topicKey = q.topic.trim() || "Kiến thức chung";
        const entry = topicAgg.get(topicKey) ?? {
          topic: topicKey,
          earned: 0,
          max: 0,
          totalQuestions: 0,
          wrongOrPartial: 0,
          mistakes: [],
        };
        const ans = String(ansObj[q.id] ?? "").trim();
        const isCorrect =
          ans.toUpperCase() === q.answer_key.correct_answer.trim().toUpperCase();
        entry.earned += isCorrect ? q.points : 0;
        entry.max += q.points;
        entry.totalQuestions += 1;
        if (!isCorrect) {
          entry.wrongOrPartial += 1;
        }
        topicAgg.set(topicKey, entry);
      }
    }
  }

  const competencies: TopicCompetencyItem[] = Array.from(topicAgg.values())
    .map((t) => {
      const acc = t.max > 0 ? Math.round((t.earned / t.max) * 100) : 0;
      const status: "strong" | "average" | "weak" =
        acc >= 80 ? "strong" : acc >= 55 ? "average" : "weak";
      const comment =
        status === "strong"
          ? `Nắm vững chuyên đề "${t.topic}" (${acc}% điểm tối đa).`
          : status === "average"
            ? `Cần rèn thêm câu hỏi Thông hiểu & Vận dụng ở "${t.topic}" (${acc}%).`
            : `Chuyên đề "${t.topic}" đang bị hổng (${acc}%), cần ôn lại lý thuyết & dạng bài cơ bản.`;

      return {
        topic: t.topic,
        accuracy_percent: acc,
        earned_points: Number(t.earned.toFixed(2)),
        max_points: Number(t.max.toFixed(2)),
        question_count: t.totalQuestions,
        status,
        comment,
      };
    })
    .sort((a, b) => b.accuracy_percent - a.accuracy_percent);

  // Build baseline weakTopics (< 80% accuracy)
  let weakTopics: WeakTopicInsight[] = Array.from(topicAgg.values())
    .filter((t) => (t.max > 0 ? (t.earned / t.max) * 100 : 0) < 80)
    .map((t) => {
      const acc = t.max > 0 ? Math.round((t.earned / t.max) * 100) : 0;
      const severity: "high" | "medium" | "low" =
        acc < 50 ? "high" : acc < 70 ? "medium" : "low";

      return {
        topic: t.topic,
        accuracy_percent: acc,
        total_questions: t.totalQuestions,
        wrong_or_partial_count: t.wrongOrPartial,
        common_mistakes:
          t.mistakes[0] ??
          `Còn nhầm lẫn công thức hoặc thiếu bước lập luận ở chuyên đề "${t.topic}".`,
        recommended_practice: `Ôn lại định nghĩa, công thức trọng tâm và luyện 5–10 câu trắc nghiệm + tự luận ngắn chuyên đề "${t.topic}" từ mức Nhận biết lên Thông hiểu.`,
        severity,
      };
    })
    .sort((a, b) => a.accuracy_percent - b.accuracy_percent);

  // Compute speed & score trend metrics
  const avgScore =
    scoreSeries.length > 0
      ? Number(
          (
            scoreSeries.reduce((s, x) => s + x.score10, 0) / scoreSeries.length
          ).toFixed(2)
        )
      : 0;

  const timedEntries = scoreSeries.filter(
    (s) => s.durationSeconds !== null && s.durationSeconds > 0
  );
  const avgDurationMin =
    timedEntries.length > 0
      ? Number(
          (
            timedEntries.reduce((s, x) => s + (x.durationSeconds ?? 0), 0) /
            timedEntries.length /
            60
          ).toFixed(1)
        )
      : null;

  let trendDirection = "mới có dữ liệu khởi đầu";
  if (scoreSeries.length >= 2) {
    const delta =
      scoreSeries[scoreSeries.length - 1].score10 - scoreSeries[0].score10;
    if (delta >= 0.75) trendDirection = "đang tiến bộ tích cực qua các lần làm bài";
    else if (delta <= -0.75) trendDirection = "có dấu hiệu chững lại / giảm điểm gần đây";
    else trendDirection = "duy trì phong độ ổn định";
  }

  const studentName = studentRes.data?.full_name ?? "Học sinh";
  const subjectName = classRes.data?.subject ?? "môn học";

  let trendSummary =
    submissions.length === 0
      ? `${studentName} hiện chưa nộp bài kiểm tra nào trong lớp (${assignments.length} bài đã giao). Giáo viên nên nhắc nhở học sinh hoàn thành bài tập đúng hạn để hệ thống đánh giá năng lực chi tiết.`
      : `Qua ${submissions.length}/${assignments.length} bài đã nộp môn ${subjectName}, điểm trung bình của ${studentName} đạt ${avgScore}/10 (${trendDirection})${
          avgDurationMin !== null
            ? `, tốc độ hoàn thành trung bình ${avgDurationMin} phút/bài`
            : ""
        }. ${
          competencies.filter((c) => c.status === "strong").length > 0
            ? `Điểm mạnh nổi bật: ${competencies
                .filter((c) => c.status === "strong")
                .map((c) => c.topic)
                .join(", ")}. `
            : ""
        }${
          weakTopics.length > 0
            ? `Cần ưu tiên bồi dưỡng chuyên đề còn yếu: ${weakTopics
                .map((w) => `${w.topic} (${w.accuracy_percent}%)`)
                .join(", ")}.`
            : "Học sinh nắm rất chắc toàn bộ các chuyên đề đã kiểm tra, có thể giao thêm bài tập Vận dụng cao!"
        }`;

  // Optional AI enrichment via Gemini 4 Hydrogen with compact payload + timeout/retry
  if (activeApiKey && submissions.length > 0) {
    const compactTopics = Array.from(topicAgg.values()).map((t) => ({
      topic: t.topic,
      acc: t.max > 0 ? Math.round((t.earned / t.max) * 100) : 0,
      wrong: t.wrongOrPartial,
      total: t.totalQuestions,
      mistakes: t.mistakes.slice(0, 3),
    }));

    const analyticsPrompt = `Phân tích hồ sơ học tập của "${studentName}" (${subjectName} Khối ${classRes.data?.grade_level ?? ""}).
Điểm & thời gian: ${JSON.stringify(scoreSeries)}
Chuyên đề: ${JSON.stringify(compactTopics)}
Trả JSON súc tích bằng tiếng Việt: trend_summary (3-4 câu) và weak_topics (các chuyên đề acc < 80%, nêu rõ common_mistakes & recommended_practice cụ thể).`;

    const result = await runGeminiJsonInteraction<{
      trend_summary?: string;
      weak_topics?: Array<Record<string, unknown>>;
    }>({
      apiKey: activeApiKey,
      input: analyticsPrompt,
      schema: STUDENT_ANALYTICS_SCHEMA,
      model: DEEP_GEMINI_MODEL,
      thinkingLevel: "medium",
      timeoutMs: 22000,
      maxRetries: 0,
      cacheTtlMs: 10 * 60 * 1000,
    });

    const parsed = result.data;
    if (parsed) {
      if (
        typeof parsed.trend_summary === "string" &&
        parsed.trend_summary.trim()
      ) {
        trendSummary = parsed.trend_summary.trim();
      }
      if (Array.isArray(parsed.weak_topics) && parsed.weak_topics.length > 0) {
        const aiWeakMap = new Map(
          parsed.weak_topics.map((w) => [
            String(w.topic ?? "").trim().toLowerCase(),
            w,
          ])
        );
        weakTopics = weakTopics.map((wt) => {
          const matched = aiWeakMap.get(wt.topic.toLowerCase());
          if (!matched) return wt;
          const sev = String(matched.severity ?? wt.severity);
          return {
            ...wt,
            common_mistakes:
              String(matched.common_mistakes ?? "").trim() ||
              wt.common_mistakes,
            recommended_practice:
              String(matched.recommended_practice ?? "").trim() ||
              wt.recommended_practice,
            severity:
              sev === "high" || sev === "medium" || sev === "low"
                ? sev
                : wt.severity,
          };
        });
      }
    }
  }

  await supabase.rpc("record_student_analytics", {
    p_engine_secret: engineSecret,
    p_student_id: params.studentId,
    p_class_id: params.classId,
    p_weak_topics_json: weakTopics as unknown as Json,
    p_strengths_json: competencies as unknown as Json,
    p_trend_summary: trendSummary,
  });

  return {
    weakTopics,
    strengths: competencies,
    trendSummary,
  };
}

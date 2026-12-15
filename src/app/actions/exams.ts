"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import {
  parseAssignmentQuestions,
  toAssignmentQuestionItem,
} from "@/lib/questions";
import {
  runSubmissionGradingPipeline,
  type InlineHandwrittenImage,
} from "@/lib/ai/grading";
import { generateAndSaveStudentAnalytics } from "@/lib/ai/analytics";
import { resolveGeminiApiKeyForTeacher } from "@/lib/ai/teacher-key";
import type {
  AssignmentStatus,
  QuestionAnswerKeyJson,
  QuestionContentJson,
  StandardQuestion,
} from "@/types/exam.types";
import type { SubmissionAiFeedback } from "@/types/grading.types";
import type { Json } from "@/types/database.types";

export async function saveQuestionsToBankAction(
  questions: StandardQuestion[]
): Promise<{ error?: string; savedIds?: string[] }> {
  const teacher = await requireRole("teacher");

  if (!Array.isArray(questions) || questions.length === 0) {
    return { error: "Danh sách câu hỏi trống." };
  }

  const rows = questions.map((q) => {
    const contentJson: QuestionContentJson = {
      prompt: q.prompt.trim(),
      options: q.question_type === "mcq" ? q.options : undefined,
      points: Number(q.points) > 0 ? Number(q.points) : 1,
    };

    const answerKeyJson: QuestionAnswerKeyJson = {
      correct_answer: q.correct_answer.trim(),
      acceptable_answers: q.acceptable_answers,
      explanation: q.explanation.trim(),
      grading_rubric: q.grading_rubric.trim(),
    };

    return {
      teacher_id: teacher.id,
      subject: q.subject.trim() || "Tổng hợp",
      grade_level: q.grade_level.trim() || "12",
      topic: q.topic.trim() || "Chung",
      difficulty: q.difficulty,
      question_type: q.question_type,
      content_json: contentJson as unknown as NonNullable<Json>,
      answer_key_json: answerKeyJson as unknown as NonNullable<Json>,
    };
  });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("question_bank")
    .insert(rows)
    .select("id");

  if (error) {
    return { error: `Không thể lưu vào thư viện câu hỏi: ${error.message}` };
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/question-bank");

  return {
    savedIds: (data ?? []).map((r) => r.id),
  };
}

export async function upsertSingleQuestionAction(
  question: StandardQuestion,
  existingId?: string
): Promise<{ error?: string; id?: string }> {
  const teacher = await requireRole("teacher");

  if (!question.prompt.trim()) {
    return { error: "Vui lòng nhập nội dung câu hỏi." };
  }
  if (!question.correct_answer.trim()) {
    return { error: "Vui lòng nhập đáp án đúng / hướng dẫn chấm." };
  }

  const contentJson: QuestionContentJson = {
    prompt: question.prompt.trim(),
    options: question.question_type === "mcq" ? question.options : undefined,
    points: Number(question.points) > 0 ? Number(question.points) : 1,
  };

  const answerKeyJson: QuestionAnswerKeyJson = {
    correct_answer: question.correct_answer.trim(),
    acceptable_answers:
      question.acceptable_answers.length > 0
        ? question.acceptable_answers
        : [question.correct_answer.trim()],
    explanation: question.explanation.trim(),
    grading_rubric: question.grading_rubric.trim(),
  };

  const supabase = await createClient();

  if (existingId) {
    const { error } = await supabase
      .from("question_bank")
      .update({
        subject: question.subject.trim(),
        grade_level: question.grade_level.trim(),
        topic: question.topic.trim(),
        difficulty: question.difficulty,
        question_type: question.question_type,
        content_json: contentJson as unknown as NonNullable<Json>,
        answer_key_json: answerKeyJson as unknown as NonNullable<Json>,
      })
      .eq("id", existingId)
      .eq("teacher_id", teacher.id);

    if (error) {
      return { error: `Không thể cập nhật câu hỏi: ${error.message}` };
    }

    revalidatePath("/teacher/question-bank");
    return { id: existingId };
  }

  const { data, error } = await supabase
    .from("question_bank")
    .insert({
      teacher_id: teacher.id,
      subject: question.subject.trim(),
      grade_level: question.grade_level.trim(),
      topic: question.topic.trim(),
      difficulty: question.difficulty,
      question_type: question.question_type,
      content_json: contentJson as unknown as NonNullable<Json>,
      answer_key_json: answerKeyJson as unknown as NonNullable<Json>,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: `Không thể thêm câu hỏi: ${error?.message ?? "Lỗi"}` };
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/question-bank");
  return { id: data.id };
}

export async function deleteBankQuestionAction(
  questionId: string
): Promise<void> {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  await supabase
    .from("question_bank")
    .delete()
    .eq("id", questionId)
    .eq("teacher_id", teacher.id);

  revalidatePath("/teacher");
  revalidatePath("/teacher/question-bank");
}

export async function deleteAllBankQuestionsAction(): Promise<{
  error?: string;
}> {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const { error } = await supabase
    .from("question_bank")
    .delete()
    .eq("teacher_id", teacher.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/question-bank");
  return {};
}

export async function createAssignmentAction(input: {
  classIds: string[];
  title: string;
  description: string;
  timeLimitMinutes: number | null;
  dueDateIso: string | null;
  status: AssignmentStatus;
  questions: StandardQuestion[];
}): Promise<{ error?: string; createdCount?: number }> {
  const teacher = await requireRole("teacher");

  if (!input.classIds.length) {
    return { error: "Vui lòng chọn ít nhất 1 lớp học để giao bài." };
  }
  if (!input.title.trim()) {
    return { error: "Vui lòng nhập tiêu đề bài tập / đề kiểm tra." };
  }
  if (!input.questions.length) {
    return { error: "Đề bài cần có ít nhất 1 câu hỏi." };
  }

  const supabase = await createClient();

  const { data: ownedClasses } = await supabase
    .from("classes")
    .select("id")
    .eq("teacher_id", teacher.id)
    .in("id", input.classIds);

  const validClassIds = (ownedClasses ?? []).map((c) => c.id);
  if (validClassIds.length === 0) {
    return {
      error: "Không tìm thấy lớp học hợp lệ thuộc quyền quản lý của bạn.",
    };
  }

  const assignmentQuestions = input.questions.map(toAssignmentQuestionItem);
  const totalPoints = Number(
    assignmentQuestions.reduce((sum, q) => sum + q.points, 0).toFixed(2)
  );

  const rows = validClassIds.map((cid) => ({
    class_id: cid,
    title: input.title.trim(),
    description: input.description.trim(),
    due_date: input.dueDateIso || null,
    time_limit_minutes:
      input.timeLimitMinutes && input.timeLimitMinutes > 0
        ? Math.round(input.timeLimitMinutes)
        : null,
    questions_json: assignmentQuestions as unknown as NonNullable<Json>,
    status: input.status,
    total_points: totalPoints > 0 ? totalPoints : 10,
  }));

  const { error } = await supabase.from("assignments").insert(rows);

  if (error) {
    return { error: `Không thể tạo bài tập: ${error.message}` };
  }

  revalidatePath("/teacher");
  revalidatePath("/teacher/assignments");
  revalidatePath("/teacher/analytics");
  validClassIds.forEach((cid) => {
    revalidatePath(`/teacher/classes/${cid}`);
    revalidatePath(`/student/classes/${cid}`);
  });
  revalidatePath("/student");

  return { createdCount: validClassIds.length };
}

export async function toggleAssignmentStatusAction(
  assignmentId: string,
  nextStatus: AssignmentStatus
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  await supabase
    .from("assignments")
    .update({ status: nextStatus })
    .eq("id", assignmentId);

  revalidatePath("/teacher");
  revalidatePath("/teacher/assignments");
  revalidatePath("/teacher/analytics");
  revalidatePath("/student");
}

export async function deleteAssignmentAction(
  assignmentId: string
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  await supabase.from("assignments").delete().eq("id", assignmentId);

  revalidatePath("/teacher");
  revalidatePath("/teacher/assignments");
  revalidatePath("/teacher/analytics");
  revalidatePath("/student");
}

export async function startOrResumeAttemptAction(assignmentId: string): Promise<{
  error?: string;
  startedAt?: string;
  draftAnswers?: Record<string, string>;
}> {
  const student = await requireRole("student");
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("assignment_attempts")
    .select("*")
    .eq("assignment_id", assignmentId)
    .eq("student_id", student.id)
    .maybeSingle();

  if (existing) {
    return {
      startedAt: existing.started_at,
      draftAnswers: (existing.draft_answers_json ?? {}) as Record<
        string,
        string
      >,
    };
  }

  const { data: created, error } = await supabase
    .from("assignment_attempts")
    .insert({
      assignment_id: assignmentId,
      student_id: student.id,
    })
    .select("*")
    .single();

  if (error || !created) {
    return {
      error: error?.message ?? "Không thể bắt đầu tính giờ làm bài.",
    };
  }

  return {
    startedAt: created.started_at,
    draftAnswers: {},
  };
}

export async function saveDraftAnswersAction(
  assignmentId: string,
  answers: Record<string, string>
): Promise<void> {
  const student = await requireRole("student");
  const supabase = await createClient();

  await supabase
    .from("assignment_attempts")
    .update({
      draft_answers_json: answers as unknown as NonNullable<Json>,
    })
    .eq("assignment_id", assignmentId)
    .eq("student_id", student.id)
    .is("submitted_at", null);
}

export async function submitAssignmentAnswersAction(
  assignmentId: string,
  answers: Record<string, string>,
  imageStoragePaths: string[] = []
): Promise<{
  error?: string;
  score?: number;
  aiFeedback?: SubmissionAiFeedback;
  signedImageUrls?: string[];
  submittedAt?: string;
}> {
  const student = await requireRole("student");
  const supabase = await createClient();
  const engineSecret = process.env.GRADING_ENGINE_SECRET ?? "";

  if (!engineSecret) {
    return {
      error:
        "Thiếu biến môi trường GRADING_ENGINE_SECRET trong .env.local. Vui lòng khởi động lại server.",
    };
  }

  const [assignRes, attemptRes] = await Promise.all([
    supabase
      .from("assignments")
      .select("id, class_id, title, questions_json, status, classes:class_id(teacher_id)")
      .eq("id", assignmentId)
      .maybeSingle(),
    supabase
      .from("assignment_attempts")
      .select("started_at")
      .eq("assignment_id", assignmentId)
      .eq("student_id", student.id)
      .maybeSingle(),
  ]);

  const assignment = assignRes.data;
  if (assignRes.error || !assignment || assignment.status !== "published") {
    return { error: "Không tìm thấy bài tập hợp lệ để nộp." };
  }

  const { data: membership } = await supabase
    .from("class_members")
    .select("status")
    .eq("class_id", assignment.class_id)
    .eq("student_id", student.id)
    .maybeSingle();

  if (!membership || membership.status !== "approved") {
    return {
      error:
        "Tài khoản của bạn chưa được Giáo viên duyệt vào lớp học này nên chưa thể nộp bài.",
    };
  }

  const durationSeconds = attemptRes.data?.started_at
    ? Math.max(
        1,
        Math.round(
          (Date.now() - new Date(attemptRes.data.started_at).getTime()) / 1000
        )
      )
    : null;

  // Download handwritten images from private bucket `submission-images` in parallel for faster AI grading
  const cleanPaths = imageStoragePaths
    .map((p) => p.trim())
    .filter((p) => p.startsWith(`${assignmentId}/${student.id}/`))
    .slice(0, 5);

  const downloadedImages = await Promise.all(
    cleanPaths.map(async (path): Promise<InlineHandwrittenImage | null> => {
      const { data: blob } = await supabase.storage
        .from("submission-images")
        .download(path);
      if (!blob) return null;
      const buf = Buffer.from(await blob.arrayBuffer());
      return {
        mimeType: blob.type || "image/jpeg",
        base64Data: buf.toString("base64"),
        fileName: path.split("/").pop(),
      };
    })
  );

  const inlineImages: InlineHandwrittenImage[] = downloadedImages.filter(
    (img): img is InlineHandwrittenImage => img !== null
  );

  const questions = parseAssignmentQuestions(assignment.questions_json);
  const clsMeta = Array.isArray(assignment.classes)
    ? assignment.classes[0]
    : assignment.classes;
  const teacherApiKey = await resolveGeminiApiKeyForTeacher(
    clsMeta?.teacher_id ?? null
  );

  // Run Phase 4 AI Grading Pipeline
  const aiFeedback = await runSubmissionGradingPipeline({
    assignmentTitle: assignment.title,
    questions,
    answers,
    handwrittenImages: inlineImages,
    durationSeconds,
    apiKey: teacherApiKey,
  });

  // Save graded submission via server-verified RPC
  const { error: saveErr } = await supabase.rpc("record_graded_submission", {
    p_engine_secret: engineSecret,
    p_assignment_id: assignmentId,
    p_student_id: student.id,
    p_answers_json: answers as unknown as Json,
    p_image_urls: cleanPaths,
    p_score: aiFeedback.total_score,
    p_ai_feedback_json: aiFeedback as unknown as Json,
    p_duration_seconds: durationSeconds,
  });

  if (saveErr) {
    return { error: `Lỗi lưu kết quả chấm điểm: ${saveErr.message}` };
  }

  // Trigger Phase 5 Student Analytics Engine automatically after grading
  await generateAndSaveStudentAnalytics({
    studentId: student.id,
    classId: assignment.class_id,
  }).catch(() => {});

  // Create signed URLs for immediate display on Student Result view
  let signedImageUrls: string[] = [];
  if (cleanPaths.length > 0) {
    const { data: signed } = await supabase.storage
      .from("submission-images")
      .createSignedUrls(cleanPaths, 60 * 60 * 2);
    signedImageUrls = (signed ?? [])
      .map((s) => s.signedUrl)
      .filter((u): u is string => Boolean(u));
  }

  const nowIso = new Date().toISOString();

  revalidatePath("/student");
  revalidatePath(`/student/assignments/${assignmentId}`);
  revalidatePath("/teacher");
  revalidatePath("/teacher/assignments");
  revalidatePath("/teacher/analytics");
  revalidatePath(`/teacher/classes/${assignment.class_id}`);
  revalidatePath(
    `/teacher/classes/${assignment.class_id}/students/${student.id}`
  );

  return {
    score: aiFeedback.total_score,
    aiFeedback,
    signedImageUrls,
    submittedAt: nowIso,
  };
}

export async function refreshStudentAnalyticsAction(
  studentId: string,
  classId: string
): Promise<void> {
  await requireRole("teacher");
  await generateAndSaveStudentAnalytics({ studentId, classId });
  revalidatePath("/teacher/analytics");
  revalidatePath(`/teacher/classes/${classId}/students/${studentId}`);
}

export async function refreshClassAnalyticsAction(
  classId: string
): Promise<void> {
  await requireRole("teacher");
  const supabase = await createClient();

  const { data: members } = await supabase
    .from("class_members")
    .select("student_id")
    .eq("class_id", classId)
    .eq("status", "approved");

  const studentIds = (members ?? []).map((m) => m.student_id);
  const BATCH_SIZE = 3;
  for (let i = 0; i < studentIds.length; i += BATCH_SIZE) {
    const batch = studentIds.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(
      batch.map((studentId) =>
        generateAndSaveStudentAnalytics({
          studentId,
          classId,
        })
      )
    );
  }

  revalidatePath("/teacher/analytics");
  revalidatePath(`/teacher/classes/${classId}`);
}

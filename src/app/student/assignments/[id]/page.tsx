import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  parseAssignmentQuestions,
  stripAnswerKeysForStudent,
} from "@/lib/questions";
import { runSubmissionGradingPipeline } from "@/lib/ai/grading";
import { safeParseSubmissionFeedback } from "@/types/grading.types";
import type { Json } from "@/types/database.types";
import {
  StudentExamWorkspace,
  type SubmissionSummary,
} from "@/components/exams/StudentExamWorkspace";
import { PendingApprovalNotice } from "@/components/classroom/PendingApprovalNotice";

export const maxDuration = 60;

export default async function StudentAssignmentExamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const student = await requireRole("student");
  const { id } = await params;
  const supabase = await createClient();

  const { data: assignment } = await supabase
    .from("assignments")
    .select("*, classes:class_id(id, name, subject, grade_level)")
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();

  if (!assignment) {
    // Check if student has any pending membership to show a clear message instead of silent redirect
    const { data: pendingList } = await supabase
      .from("class_members")
      .select("id")
      .eq("student_id", student.id)
      .eq("status", "pending")
      .limit(1);

    return (
      <PendingApprovalNotice
        mode={pendingList && pendingList.length > 0 ? "pending" : "not_member"}
        studentName={student.full_name}
        targetLabel="bài tập này"
      />
    );
  }

  const { data: membership } = await supabase
    .from("class_members")
    .select("status")
    .eq("class_id", assignment.class_id)
    .eq("student_id", student.id)
    .maybeSingle();

  if (!membership || membership.status !== "approved") {
    return (
      <PendingApprovalNotice
        mode={membership?.status === "pending" ? "pending" : "not_member"}
        studentName={student.full_name}
        targetLabel="bài tập của lớp này"
      />
    );
  }

  const [attemptRes, submissionRes] = await Promise.all([
    supabase
      .from("assignment_attempts")
      .select("*")
      .eq("assignment_id", assignment.id)
      .eq("student_id", student.id)
      .maybeSingle(),
    supabase
      .from("submissions")
      .select("*")
      .eq("assignment_id", assignment.id)
      .eq("student_id", student.id)
      .maybeSingle(),
  ]);

  const cls = Array.isArray(assignment.classes)
    ? assignment.classes[0]
    : assignment.classes;

  const fullQuestions = parseAssignmentQuestions(assignment.questions_json);
  const safeStudentQuestions = stripAnswerKeysForStudent(fullQuestions);

  let existingSub: SubmissionSummary | null = null;
  if (submissionRes.data) {
    const subData = submissionRes.data;
    const rawPaths = Array.isArray(subData.image_urls)
      ? subData.image_urls
      : [];

    let signedUrls: string[] = [];
    if (rawPaths.length > 0) {
      const { data: signed } = await supabase.storage
        .from("submission-images")
        .createSignedUrls(rawPaths, 60 * 60 * 2);
      signedUrls = (signed ?? [])
        .map((s) => s.signedUrl)
        .filter((u): u is string => Boolean(u));
    }

    const studentAnswers = (subData.answers_json ?? {}) as Record<
      string,
      string
    >;
    let parsedFb = safeParseSubmissionFeedback(subData.ai_feedback_json);
    let finalScore = subData.score;

    // Auto-backfill legacy pre-Phase-4 submissions that lacked ai_feedback_json
    if (!parsedFb || subData.score === null) {
      parsedFb = await runSubmissionGradingPipeline({
        assignmentTitle: assignment.title,
        questions: fullQuestions,
        answers: studentAnswers,
        handwrittenImages: [],
        durationSeconds: subData.duration_seconds,
      });
      finalScore = parsedFb.total_score;
      const secret = process.env.GRADING_ENGINE_SECRET ?? "";
      if (secret) {
        await supabase.rpc("record_graded_submission", {
          p_engine_secret: secret,
          p_assignment_id: assignment.id,
          p_student_id: student.id,
          p_answers_json: studentAnswers as unknown as Json,
          p_image_urls: rawPaths,
          p_score: finalScore,
          p_ai_feedback_json: parsedFb as unknown as Json,
          p_duration_seconds: subData.duration_seconds,
        });
      }
    }

    existingSub = {
      score: finalScore,
      submitted_at: subData.submitted_at,
      graded_at: subData.graded_at ?? subData.submitted_at,
      duration_seconds: subData.duration_seconds,
      answers: studentAnswers,
      signedImageUrls: signedUrls,
      aiFeedback: parsedFb,
    };
  }

  const serverIsPastDue = Boolean(
    assignment.due_date &&
      new Date(assignment.due_date).getTime() < new Date().getTime()
  );

  return (
    <StudentExamWorkspace
      assignmentId={assignment.id}
      studentId={student.id}
      classId={assignment.class_id}
      classNameTitle={cls?.name ?? "Lớp học"}
      classSubject={cls?.subject ?? ""}
      title={assignment.title}
      description={assignment.description}
      timeLimitMinutes={assignment.time_limit_minutes}
      dueDateIso={assignment.due_date}
      totalPoints={Number(assignment.total_points) || 10}
      questions={safeStudentQuestions}
      initialStartedAt={attemptRes.data?.started_at ?? null}
      initialDraftAnswers={
        (attemptRes.data?.draft_answers_json ?? {}) as Record<string, string>
      }
      existingSubmission={existingSub}
      serverIsPastDue={serverIsPastDue}
    />
  );
}

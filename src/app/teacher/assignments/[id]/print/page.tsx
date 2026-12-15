import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseAssignmentQuestions } from "@/lib/questions";
import { PrintExamSheet } from "@/components/exams/PrintExamSheet";

export default async function TeacherPrintAssignmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const teacher = await requireRole("teacher");
  const { id } = await params;
  const supabase = await createClient();

  const { data: assignment } = await supabase
    .from("assignments")
    .select("*, classes:class_id(id, name, subject, grade_level, teacher_id)")
    .eq("id", id)
    .maybeSingle();

  if (!assignment) {
    notFound();
  }

  const cls = assignment.classes as unknown as {
    id: string;
    name: string;
    subject: string;
    grade_level: string;
    teacher_id: string;
  } | null;

  if (!cls || cls.teacher_id !== teacher.id) {
    notFound();
  }

  const questions = parseAssignmentQuestions(assignment.questions_json);

  return (
    <PrintExamSheet
      assignmentTitle={assignment.title}
      description={assignment.description}
      classNameTitle={cls.name}
      subject={cls.subject}
      gradeLevel={cls.grade_level}
      teacherName={teacher.full_name}
      timeLimitMinutes={assignment.time_limit_minutes}
      totalPoints={Number(assignment.total_points) || 10}
      questions={questions}
    />
  );
}

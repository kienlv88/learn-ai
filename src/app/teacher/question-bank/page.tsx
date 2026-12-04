import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mapBankRowToStandardQuestion } from "@/lib/questions";
import { QuestionBankManager } from "@/components/exams/QuestionBankManager";

export default async function TeacherQuestionBankPage() {
  const teacher = await requireRole("teacher");
  const supabase = await createClient();

  const [questionsRes, classesRes] = await Promise.all([
    supabase
      .from("question_bank")
      .select("*")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("classes")
      .select("id, name, subject, grade_level, class_code")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false }),
  ]);

  const mappedQuestions = (questionsRes.data ?? []).map(
    mapBankRowToStandardQuestion
  );

  return (
    <QuestionBankManager
      initialQuestions={mappedQuestions}
      classes={classesRes.data ?? []}
    />
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckSquare,
  Database,
  Edit3,
  Filter,
  Loader2,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteAllBankQuestionsAction,
  deleteBankQuestionAction,
  upsertSingleQuestionAction,
} from "@/app/actions/exams";
import { AssignModal } from "./AssignModal";
import {
  DIFFICULTY_LABELS,
  GRADE_LEVEL_GROUPS,
  QUESTION_TYPE_LABELS,
  type QuestionDifficulty,
  type QuestionType,
  type StandardQuestion,
} from "@/types/exam.types";

type SimpleClassOption = {
  id: string;
  name: string;
  subject: string;
  grade_level: string;
  class_code: string;
};

function createEmptyQuestion(): StandardQuestion {
  return {
    id: crypto.randomUUID(),
    subject: "Toán học",
    grade_level: "12",
    topic: "",
    difficulty: "thong_hieu",
    question_type: "mcq",
    prompt: "",
    options: [
      { id: "A", text: "" },
      { id: "B", text: "" },
      { id: "C", text: "" },
      { id: "D", text: "" },
    ],
    points: 1,
    correct_answer: "A",
    acceptable_answers: ["A"],
    explanation: "",
    grading_rubric: "",
  };
}

export function QuestionBankManager({
  initialQuestions,
  classes,
}: {
  initialQuestions: StandardQuestion[];
  classes: SimpleClassOption[];
}) {
  const router = useRouter();

  // Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  // Selection states
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  // Add / Edit Question Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingExistingId, setEditingExistingId] = useState<
    string | undefined
  >(undefined);
  const [draftQuestion, setDraftQuestion] = useState<StandardQuestion>(
    createEmptyQuestion()
  );
  const [savingEditor, setSavingEditor] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [confirmDeleteAllOpen, setConfirmDeleteAllOpen] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  const uniqueSubjects = useMemo(
    () => Array.from(new Set(initialQuestions.map((q) => q.subject))),
    [initialQuestions]
  );

  const uniqueTopics = useMemo(
    () =>
      Array.from(
        new Set(
          initialQuestions
            .filter(
              (q) => subjectFilter === "ALL" || q.subject === subjectFilter
            )
            .map((q) => q.topic)
        )
      ),
    [initialQuestions, subjectFilter]
  );

  const filteredQuestions = useMemo(() => {
    return initialQuestions.filter((q) => {
      if (subjectFilter !== "ALL" && q.subject !== subjectFilter) return false;
      if (topicFilter !== "ALL" && q.topic !== topicFilter) return false;
      if (difficultyFilter !== "ALL" && q.difficulty !== difficultyFilter) {
        return false;
      }
      if (typeFilter !== "ALL" && q.question_type !== typeFilter) return false;
      if (searchQuery.trim()) {
        const kw = searchQuery.toLowerCase();
        return (
          q.prompt.toLowerCase().includes(kw) ||
          q.topic.toLowerCase().includes(kw) ||
          q.subject.toLowerCase().includes(kw)
        );
      }
      return true;
    });
  }, [
    difficultyFilter,
    initialQuestions,
    searchQuery,
    subjectFilter,
    topicFilter,
    typeFilter,
  ]);

  const selectedQuestions = useMemo(
    () => initialQuestions.filter((q) => selectedIds.includes(q.id)),
    [initialQuestions, selectedIds]
  );

  const selectedTotalPoints = useMemo(
    () =>
      Number(
        selectedQuestions
          .reduce((sum, q) => sum + (Number(q.points) || 0), 0)
          .toFixed(2)
      ),
    [selectedQuestions]
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleSelectAllFiltered() {
    const filteredIds = filteredQuestions.map((q) => q.id);
    const allSelected =
      filteredIds.length > 0 &&
      filteredIds.every((id) => selectedIds.includes(id));

    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  }

  function openNewModal() {
    setEditingExistingId(undefined);
    setDraftQuestion(createEmptyQuestion());
    setEditorError(null);
    setEditorOpen(true);
  }

  function openEditModal(q: StandardQuestion) {
    setEditingExistingId(q.id);
    setDraftQuestion({
      ...q,
      options: q.options.map((o) => ({ ...o })),
    });
    setEditorError(null);
    setEditorOpen(true);
  }

  async function handleSaveSingleQuestion(e: React.FormEvent) {
    e.preventDefault();
    setEditorError(null);
    setSavingEditor(true);

    const res = await upsertSingleQuestionAction(
      draftQuestion,
      editingExistingId
    );
    setSavingEditor(false);

    if (res.error) {
      setEditorError(res.error);
      return;
    }

    setEditorOpen(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    await deleteBankQuestionAction(id);
    router.refresh();
  }

  async function handleDeleteAll() {
    setDeletingAll(true);
    const res = await deleteAllBankQuestionsAction();
    setDeletingAll(false);
    if (!res.error) {
      setSelectedIds([]);
      setConfirmDeleteAllOpen(false);
      router.refresh();
    } else {
      setEditorError(res.error);
      setConfirmDeleteAllOpen(false);
    }
  }

  const difficultyBadgeColor: Record<QuestionDifficulty, string> = {
    nhan_biet: "bg-emerald-100 text-emerald-700",
    thong_hieu: "bg-sky-100 text-sky-700",
    van_dung: "bg-amber-100 text-amber-800",
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Thư viện Câu hỏi ({initialQuestions.length})
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Quản lý ngân hàng câu hỏi theo môn, chủ đề, độ khó và tích chọn
            nhiều câu để đóng gói thành đề giao cho lớp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {initialQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmDeleteAllOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Xóa tất cả
            </button>
          )}

          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4 text-indigo-600" />
            Thêm câu hỏi mới
          </button>

          <Link
            href="/teacher/questions/ai"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
          >
            <Sparkles className="w-4 h-4" />
            Sinh câu hỏi bằng AI
          </Link>
        </div>
      </div>

      {/* Confirm Delete All Modal */}
      {confirmDeleteAllOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Xóa toàn bộ bài tập trong Thư viện?
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Hành động này sẽ xóa vĩnh viễn{" "}
                  <strong className="text-rose-700">
                    {initialQuestions.length} câu hỏi / bài tập
                  </strong>{" "}
                  hiện có trong Thư viện của bạn và không thể khôi phục.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingAll}
                onClick={() => setConfirmDeleteAllOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={deletingAll}
                onClick={handleDeleteAll}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {deletingAll ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Đang xóa...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Xác nhận xóa tất cả
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Filter className="w-3.5 h-3.5 text-indigo-600" />
          Bộ lọc ngân hàng câu hỏi
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nội dung câu hỏi..."
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setTopicFilter("ALL");
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800"
          >
            <option value="ALL">Tất cả môn học</option>
            {uniqueSubjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800"
          >
            <option value="ALL">Tất cả chủ đề</option>
            {uniqueTopics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800"
          >
            <option value="ALL">Mọi mức độ</option>
            <option value="nhan_biet">Nhận biết</option>
            <option value="thong_hieu">Thông hiểu</option>
            <option value="van_dung">Vận dụng</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800"
          >
            <option value="ALL">Mọi dạng câu hỏi</option>
            <option value="mcq">Trắc nghiệm</option>
            <option value="fill_blank">Điền khuyết</option>
            <option value="short_answer">Tự luận ngắn</option>
          </select>
        </div>

        {filteredQuestions.length > 0 ? (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleSelectAllFiltered}
              className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              <CheckSquare className="w-4 h-4" />
              Chọn / Bỏ chọn tất cả {filteredQuestions.length} câu đang hiển thị
            </button>
            <span className="text-slate-500">
              Đang hiển thị {filteredQuestions.length} /{" "}
              {initialQuestions.length} câu
            </span>
          </div>
        ) : null}
      </div>

      {/* Question List */}
      {filteredQuestions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <Database className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <p className="font-semibold text-slate-700">
            Chưa có câu hỏi nào phù hợp bộ lọc
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Hãy thêm câu hỏi thủ công hoặc sử dụng AI Sinh đề để làm giàu ngân
            hàng câu hỏi của bạn.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredQuestions.map((q) => {
            const isSelected = selectedIds.includes(q.id);
            return (
              <div
                key={q.id}
                className={`bg-white rounded-2xl border p-5 transition shadow-2xs ${
                  isSelected
                    ? "border-indigo-500 ring-2 ring-indigo-500/15 bg-indigo-50/20"
                    : "border-slate-200/90 hover:border-slate-300"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(q.id)}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {q.subject} • Khối {q.grade_level}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                          {q.topic}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            difficultyBadgeColor[q.difficulty]
                          }`}
                        >
                          {DIFFICULTY_LABELS[q.difficulty]}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 text-[11px] font-semibold">
                          {QUESTION_TYPE_LABELS[q.question_type]}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold">
                          {q.points} điểm
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(q)}
                          title="Chỉnh sửa câu hỏi"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(q.id)}
                          title="Xóa câu hỏi"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                      {q.prompt}
                    </p>

                    {q.question_type === "mcq" ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {q.options.map((opt) => {
                          const isAns =
                            q.correct_answer.toUpperCase() === opt.id;
                          return (
                            <div
                              key={opt.id}
                              className={`rounded-xl px-3 py-2 text-xs border ${
                                isAns
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold"
                                  : "border-slate-100 bg-slate-50 text-slate-600"
                              }`}
                            >
                              <strong>{opt.id}.</strong> {opt.text}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                        <strong>Đáp án chuẩn:</strong> {q.correct_answer}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Bottom Selection Bar */}
      {selectedQuestions.length > 0 ? (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl rounded-2xl bg-slate-900 text-white px-5 py-3.5 shadow-2xl border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm">
            Đã chọn{" "}
            <strong className="text-indigo-300">
              {selectedQuestions.length} câu hỏi
            </strong>{" "}
            • Tổng thang điểm:{" "}
            <strong className="text-emerald-300">
              {selectedTotalPoints} điểm
            </strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              Bỏ chọn
            </button>
            <button
              type="button"
              onClick={() => setAssignModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Đưa vào Đề giao bài tập
            </button>
          </div>
        </div>
      ) : null}

      {/* Assign Modal */}
      {assignModalOpen ? (
        <AssignModal
          open={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          classes={classes}
          initialQuestions={selectedQuestions}
        />
      ) : null}

      {/* Add / Edit Single Question Modal */}
      {editorOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setEditorOpen(false)}
        >
          <form
            onSubmit={handleSaveSingleQuestion}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingExistingId
                  ? "Chỉnh sửa câu hỏi"
                  : "Thêm câu hỏi mới vào Thư viện"}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editorError ? (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editorError}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Môn học
                </label>
                <input
                  type="text"
                  required
                  value={draftQuestion.subject}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({ ...p, subject: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Khối lớp
                </label>
                <select
                  value={draftQuestion.grade_level}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({
                      ...p,
                      grade_level: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {GRADE_LEVEL_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.grades.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chủ đề
                </label>
                <input
                  type="text"
                  required
                  value={draftQuestion.topic}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({ ...p, topic: e.target.value }))
                  }
                  placeholder="VD: Hàm số lũy thừa"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Loại câu hỏi
                </label>
                <select
                  value={draftQuestion.question_type}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({
                      ...p,
                      question_type: e.target.value as QuestionType,
                      correct_answer:
                        e.target.value === "mcq" ? "A" : p.correct_answer,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.entries(QUESTION_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Độ khó
                </label>
                <select
                  value={draftQuestion.difficulty}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({
                      ...p,
                      difficulty: e.target.value as QuestionDifficulty,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.entries(DIFFICULTY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thang điểm
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={draftQuestion.points}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({
                      ...p,
                      points: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nội dung câu hỏi
              </label>
              <textarea
                rows={3}
                required
                value={draftQuestion.prompt}
                onChange={(e) =>
                  setDraftQuestion((p) => ({ ...p, prompt: e.target.value }))
                }
                placeholder={
                  draftQuestion.question_type === "fill_blank"
                    ? "Nhập câu hỏi có chứa ký hiệu ___ ở vị trí cần điền..."
                    : "Nhập đề bài câu hỏi..."
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>

            {draftQuestion.question_type === "mcq" ? (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Các phương án (Tích chọn đáp án đúng)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {draftQuestion.options.map((opt, idx) => {
                    const checked =
                      draftQuestion.correct_answer.toUpperCase() === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center gap-2 rounded-xl border p-2.5 ${
                          checked
                            ? "border-emerald-500 bg-emerald-50/50"
                            : "border-slate-200"
                        }`}
                      >
                        <input
                          type="radio"
                          name="modal_correct_opt"
                          checked={checked}
                          onChange={() =>
                            setDraftQuestion((p) => ({
                              ...p,
                              correct_answer: opt.id,
                              acceptable_answers: [opt.id],
                            }))
                          }
                          className="text-emerald-600 cursor-pointer"
                        />
                        <span className="font-bold text-xs">{opt.id}.</span>
                        <input
                          type="text"
                          required
                          value={opt.text}
                          onChange={(e) =>
                            setDraftQuestion((p) => ({
                              ...p,
                              options: p.options.map((o, i) =>
                                i === idx ? { ...o, text: e.target.value } : o
                              ),
                            }))
                          }
                          placeholder={`Đáp án ${opt.id}`}
                          className="flex-1 bg-transparent text-xs sm:text-sm focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1">
                  Đáp án đúng / Hướng dẫn chấm chuẩn
                </label>
                <input
                  type="text"
                  required
                  value={draftQuestion.correct_answer}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({
                      ...p,
                      correct_answer: e.target.value,
                      acceptable_answers: [e.target.value],
                    }))
                  }
                  className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Giải thích chi tiết (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={draftQuestion.explanation}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({
                      ...p,
                      explanation: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Biểu điểm / Rubric chấm (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={draftQuestion.grading_rubric}
                  onChange={(e) =>
                    setDraftQuestion((p) => ({
                      ...p,
                      grading_rubric: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingEditor}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {savingEditor ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : null}
                Lưu vào Thư viện
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

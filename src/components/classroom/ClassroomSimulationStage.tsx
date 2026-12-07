"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Hand,
  ImagePlus,
  Loader2,
  MessageSquareQuote,
  Mic,
  MicOff,
  MonitorPlay,
  Send,
  Shuffle,
  Sparkles,
  Star,
  UserCheck,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  SharedPaperBoardCanvas,
  type BoardAnnotationItem,
  type BoardViewportState,
} from "./SharedPaperBoardCanvas";
import type { UserProfile, UserRole } from "@/types/database.types";
import type { RealtimeChannel } from "@supabase/supabase-js";

export type RosterStudent = {
  id: string;
  full_name: string;
  email: string;
};

export type AttendanceRecord = {
  student_id: string;
  status: "present" | "late" | "absent";
  stars: number;
  checked_in_at: string;
};

export type SharedWorkItem = {
  id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  caption: string;
  storage_path: string;
  imageUrl: string;
  is_pinned_on_board: boolean;
  teacher_comment: string;
  approval_status: "pending" | "approved" | "rejected";
  annotations?: BoardAnnotationItem[];
  created_at: string;
};

type SpotlightState = {
  studentId: string;
  studentName: string;
  questionPrompt: string;
  studentAnswerText: string;
};

function getInitials(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(-2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "HS"
  );
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function playHandRaiseChime(isFastest: boolean) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = isFastest ? [587.33, 783.99, 1046.5] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.085;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore Web Audio autoplay/device errors
  }
}

export function ClassroomSimulationStage({
  classId,
  classNameTitle,
  teacherInfo,
  profile,
  roster,
  webrtcOnlineUserIds,
  webrtcMicOnUserIds = [],
  initialAttendance,
  initialSharedWorks,
  micOn,
  onEnableMic,
  onDisableMic,
  permittedStudents,
  onBroadcastMicPermission,
}: {
  classId: string;
  classNameTitle: string;
  teacherInfo: { id: string; full_name: string; email: string };
  profile: UserProfile;
  roster: RosterStudent[];
  webrtcOnlineUserIds: string[];
  webrtcMicOnUserIds?: string[];
  initialAttendance: AttendanceRecord[];
  initialSharedWorks: SharedWorkItem[];
  micOn: boolean;
  onEnableMic: () => void;
  onDisableMic?: () => void;
  permittedStudents?: Record<string, boolean>;
  onBroadcastMicPermission?: (
    studentId: string | "ALL",
    allowed: boolean
  ) => void;
}) {
  const isTeacher = profile.role === "teacher";
  const supabase = useMemo(() => createClient(), []);
  const simChannelRef = useRef<RealtimeChannel | null>(null);

  // Presence & interactive classroom states
  const [simOnlineUserIds, setSimOnlineUserIds] = useState<string[]>([]);
  const [raisedHands, setRaisedHands] = useState<Record<string, boolean>>({});
  const [raisedHandQueue, setRaisedHandQueue] = useState<
    Array<{ studentId: string; studentName: string; raisedAt: number }>
  >([]);
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, AttendanceRecord>
  >(() => {
    const map: Record<string, AttendanceRecord> = {};
    initialAttendance.forEach((a) => {
      map[a.student_id] = a;
    });
    return map;
  });

  // Board & Q&A Spotlight states
  const [boardNote, setBoardNote] = useState<string>(
    `Chào mừng lớp ${classNameTitle}! Các em ổn định chỗ ngồi, điểm danh và chuẩn bị bài tập nhé.`
  );
  const [editingBoardNote, setEditingBoardNote] = useState(false);
  const [draftBoardNote, setDraftBoardNote] = useState(boardNote);

  const [rollCallActive, setRollCallActive] = useState(false);
  const [spotlight, setSpotlight] = useState<SpotlightState | null>(null);
  const [selectedSeatStudent, setSelectedSeatStudent] =
    useState<RosterStudent | null>(null);
  const [callModalStudent, setCallModalStudent] =
    useState<RosterStudent | null>(null);
  const [callQuestionInput, setCallQuestionInput] = useState(
    "Em hãy trình bày hướng giải và kết quả câu vừa làm nhé!"
  );
  const [studentReplyInput, setStudentReplyInput] = useState("");

  // Shared exercise photos states
  const [sharedWorks, setSharedWorks] =
    useState<SharedWorkItem[]>(initialSharedWorks);
  const [pinnedWorkId, setPinnedWorkId] = useState<string | null>(() => {
    const pinned = initialSharedWorks.find(
      (w) => w.is_pinned_on_board && w.approval_status === "approved"
    );
    return pinned?.id ?? null;
  });
  const [syncedViewport, setSyncedViewport] =
    useState<BoardViewportState | null>(null);
  const [liveStroke, setLiveStroke] = useState<BoardAnnotationItem | null>(
    null
  );
  const [teacherCommentDraft, setTeacherCommentDraft] = useState("");
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCaption, setShareCaption] = useState("");
  const [shareFile, setShareFile] = useState<File | null>(null);
  const [sharePreview, setSharePreview] = useState<string | null>(null);
  const [uploadingShare, setUploadingShare] = useState(false);
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [toastBanner, setToastBanner] = useState<string | null>(null);

  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const shareInputRef = useRef<HTMLInputElement | null>(null);
  const onEnableMicRef = useRef(onEnableMic);
  const onDisableMicRef = useRef(onDisableMic);
  const [permittedMicMap, setPermittedMicMap] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    onEnableMicRef.current = onEnableMic;
  }, [onEnableMic]);

  useEffect(() => {
    onDisableMicRef.current = onDisableMic;
  }, [onDisableMic]);

  const onlineSet = useMemo(
    () =>
      new Set<string>([
        profile.id,
        ...webrtcOnlineUserIds,
        ...simOnlineUserIds,
      ]),
    [profile.id, simOnlineUserIds, webrtcOnlineUserIds]
  );

  const showToast = useCallback((msg: string) => {
    setToastBanner(msg);
    window.setTimeout(() => {
      setToastBanner((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  // Connect dedicated Classroom Simulation Realtime Channel
  useEffect(() => {
    const channel = supabase.channel(`classroom-sim:${classId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: profile.id },
      },
    });
    simChannelRef.current = channel;

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<{
        userId: string;
        handRaised?: boolean;
      }>();
      const ids: string[] = [];
      const hands: Record<string, boolean> = {};
      Object.entries(state).forEach(([uid, list]) => {
        ids.push(uid);
        const latest = list[list.length - 1];
        if (latest?.handRaised) {
          hands[uid] = true;
        }
      });
      setSimOnlineUserIds(ids);
      setRaisedHands((prev) => ({ ...prev, ...hands }));
    });

    channel.on("broadcast", { event: "roll-call" }, ({ payload }) => {
      const active = Boolean(payload?.active);
      setRollCallActive(active);
      if (active && !isTeacher) {
        showToast(
          "🔔 Cô giáo đang điểm danh đầu giờ! Hãy nhấn nút 'Em có mặt ạ!' để xác nhận."
        );
      }
    });

    channel.on("broadcast", { event: "attendance-updated" }, ({ payload }) => {
      const rec = payload?.record as AttendanceRecord | undefined;
      if (!rec) return;
      setAttendanceMap((prev) => ({ ...prev, [rec.student_id]: rec }));
    });

    channel.on("broadcast", { event: "hand-toggle" }, ({ payload }) => {
      const uid = String(payload?.studentId ?? "");
      const raised = Boolean(payload?.raised);
      const sName = String(payload?.studentName ?? "Học sinh");
      const raisedAt = Number(payload?.raisedAt ?? Date.now());
      if (!uid) return;
      setRaisedHands((prev) => ({ ...prev, [uid]: raised }));

      if (raised) {
        let isFastestNow = false;
        setRaisedHandQueue((prev) => {
          const filtered = prev.filter((item) => item.studentId !== uid);
          const nextQueue = [
            ...filtered,
            { studentId: uid, studentName: sName, raisedAt },
          ].sort((a, b) => a.raisedAt - b.raisedAt);
          isFastestNow = nextQueue[0]?.studentId === uid;
          return nextQueue;
        });

        playHandRaiseChime(isFastestNow);
        if (isTeacher) {
          showToast(
            isFastestNow
              ? `⚡✋ ${sName} giơ tay NHANH NHẤT (#1)!`
              : `✋ ${sName} vừa giơ tay xin trả lời bài!`
          );
        }
      } else {
        setRaisedHandQueue((prev) =>
          prev.filter((item) => item.studentId !== uid)
        );
      }
    });

    channel.on("broadcast", { event: "clear-all-hands" }, () => {
      setRaisedHands({});
      setRaisedHandQueue([]);
    });

    channel.on("broadcast", { event: "board-note" }, ({ payload }) => {
      if (typeof payload?.note === "string") {
        setBoardNote(payload.note);
      }
    });

    channel.on("broadcast", { event: "spotlight-update" }, ({ payload }) => {
      const next = (payload?.spotlight ?? null) as SpotlightState | null;
      setSpotlight(next);
      if (next) {
        setPinnedWorkId(null);
        setPermittedMicMap((prev) => ({ ...prev, [next.studentId]: true }));
        if (next.studentId === profile.id) {
          onEnableMicRef.current();
          showToast(
            `🎤 Giáo viên vừa mời bạn trả lời — Mic đã được tự động bật để bạn phát biểu!`
          );
        }
      } else {
        setPermittedMicMap({});
      }
    });

    channel.on("broadcast", { event: "mic-permission" }, ({ payload }) => {
      const targetId = String(payload?.studentId ?? "");
      const allowed = Boolean(payload?.allowed);
      if (!targetId) return;

      if (targetId === "ALL") {
        setPermittedMicMap({});
        if (!isTeacher) {
          if (allowed) {
            onEnableMicRef.current();
            showToast("🎤 Giáo viên đã cho phép bạn bật Mic!");
          } else {
            onDisableMicRef.current?.();
            showToast("🔇 Giáo viên đã tắt & khóa Mic cả lớp.");
          }
        }
        return;
      }

      setPermittedMicMap((prev) => ({ ...prev, [targetId]: allowed }));
      if (!isTeacher && targetId === profile.id) {
        if (allowed) {
          onEnableMicRef.current();
          showToast("🎤 Giáo viên đã cho phép bạn bật Mic để phát biểu!");
        } else {
          onDisableMicRef.current?.();
          showToast("🔇 Giáo viên đã tắt quyền bật Mic của bạn.");
        }
      }
    });

    channel.on("broadcast", { event: "shared-work-added" }, async ({ payload }) => {
      const rawWork = payload?.work as
        | (Omit<SharedWorkItem, "imageUrl" | "annotations"> & {
            annotations?: BoardAnnotationItem[];
          })
        | undefined;
      if (!rawWork) return;

      // Students must not see unapproved submissions from other students
      if (
        !isTeacher &&
        rawWork.approval_status !== "approved" &&
        rawWork.author_id !== profile.id
      ) {
        return;
      }

      const { data: signed } = await supabase.storage
        .from("classroom-shares")
        .createSignedUrl(rawWork.storage_path, 60 * 60 * 2);

      const fullItem: SharedWorkItem = {
        ...rawWork,
        approval_status: rawWork.approval_status ?? "approved",
        annotations: Array.isArray(rawWork.annotations)
          ? rawWork.annotations
          : [],
        imageUrl: signed?.signedUrl ?? "",
      };

      setSharedWorks((prev) =>
        prev.some((w) => w.id === fullItem.id) ? prev : [fullItem, ...prev]
      );

      if (rawWork.is_pinned_on_board && fullItem.approval_status === "approved") {
        setPinnedWorkId(fullItem.id);
        setSpotlight(null);
      }

      if (isTeacher && fullItem.approval_status === "pending") {
        showToast(
          `📩 ${rawWork.author_name} vừa gửi ảnh bài làm chờ Thầy/Cô duyệt!`
        );
      } else if (fullItem.approval_status === "approved") {
        showToast(
          `📸 ${rawWork.author_name} vừa chia sẻ ảnh bài tập lên lớp!`
        );
      }
    });

    channel.on(
      "broadcast",
      { event: "shared-work-moderated" },
      async ({ payload }) => {
        const workId = String(payload?.workId ?? "");
        const status = payload?.status as
          | "pending"
          | "approved"
          | "rejected"
          | undefined;
        const rawWork = payload?.work as
          | Omit<SharedWorkItem, "imageUrl">
          | undefined;
        if (!workId || !status) return;

        if (status === "approved" && rawWork) {
          const { data: signed } = await supabase.storage
            .from("classroom-shares")
            .createSignedUrl(rawWork.storage_path, 60 * 60 * 2);

          const fullItem: SharedWorkItem = {
            ...rawWork,
            approval_status: "approved",
            annotations: Array.isArray(rawWork.annotations)
              ? rawWork.annotations
              : [],
            imageUrl: signed?.signedUrl ?? "",
          };

          setSharedWorks((prev) => {
            const exists = prev.some((w) => w.id === workId);
            if (exists) {
              return prev.map((w) =>
                w.id === workId
                  ? { ...w, ...fullItem, imageUrl: w.imageUrl || fullItem.imageUrl }
                  : w
              );
            }
            return [fullItem, ...prev];
          });

          if (rawWork.author_id === profile.id) {
            showToast("✅ Giáo viên đã duyệt ảnh bài làm của bạn!");
          }
        } else {
          setSharedWorks((prev) =>
            prev.map((w) =>
              w.id === workId ? { ...w, approval_status: status } : w
            )
          );
          if (
            status === "rejected" &&
            rawWork?.author_id === profile.id
          ) {
            showToast("❌ Giáo viên chưa duyệt chiếu ảnh bài làm vừa gửi.");
          }
        }
      }
    );

    channel.on("broadcast", { event: "pin-shared-work" }, ({ payload }) => {
      const workId = (payload?.workId ?? null) as string | null;
      setPinnedWorkId(workId);
      if (workId) {
        setSpotlight(null);
      }
    });

    channel.on("broadcast", { event: "shared-work-comment" }, ({ payload }) => {
      const workId = String(payload?.workId ?? "");
      const comment = String(payload?.comment ?? "");
      setSharedWorks((prev) =>
        prev.map((w) =>
          w.id === workId ? { ...w, teacher_comment: comment } : w
        )
      );
    });

    channel.on("broadcast", { event: "board-annotation" }, ({ payload }) => {
      const workId = String(payload?.workId ?? "");
      const annotations = Array.isArray(payload?.annotations)
        ? (payload.annotations as BoardAnnotationItem[])
        : [];
      if (!workId) return;
      setLiveStroke(null);
      setSharedWorks((prev) =>
        prev.map((w) => (w.id === workId ? { ...w, annotations } : w))
      );
    });

    channel.on("broadcast", { event: "board-annotation-live" }, ({ payload }) => {
      const workId = String(payload?.workId ?? "");
      if (!workId) return;
      const stroke = (payload?.stroke ?? null) as BoardAnnotationItem | null;
      setLiveStroke(stroke);
    });

    channel.on("broadcast", { event: "board-viewport" }, ({ payload }) => {
      const viewport = payload?.viewport as BoardViewportState | undefined;
      if (!viewport) return;
      setSyncedViewport(viewport);
    });

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({
          userId: profile.id,
          handRaised: false,
        });
      }
    });

    return () => {
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      supabase.removeChannel(channel);
      simChannelRef.current = null;
    };
  }, [classId, isTeacher, profile.id, showToast, supabase]);

  // =========================================================================
  // 1. Attendance / Roll Call Handlers
  // =========================================================================
  async function handleStartRollCall() {
    const next = !rollCallActive;
    setRollCallActive(next);
    simChannelRef.current?.send({
      type: "broadcast",
      event: "roll-call",
      payload: { active: next },
    });
    if (next) {
      showToast("Đã phát chuông điểm danh tới toàn bộ học sinh trong phòng!");
    }
  }

  async function handleMarkAttendance(
    studentId: string,
    status: "present" | "late" | "absent"
  ) {
    const existing = attendanceMap[studentId];
    const nextStars = existing?.stars ?? 0;
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);

    const optimistic: AttendanceRecord = {
      student_id: studentId,
      status,
      stars: nextStars,
      checked_in_at: nowIso,
    };

    setAttendanceMap((prev) => ({ ...prev, [studentId]: optimistic }));

    await supabase.from("class_attendance").upsert(
      {
        class_id: classId,
        student_id: studentId,
        session_date: todayStr,
        status,
        stars: nextStars,
        checked_in_at: nowIso,
      },
      { onConflict: "class_id,student_id,session_date" }
    );

    simChannelRef.current?.send({
      type: "broadcast",
      event: "attendance-updated",
      payload: { record: optimistic },
    });

    if (!isTeacher && studentId === profile.id) {
      setRollCallActive(false);
      showToast("✅ Bạn đã điểm danh Có mặt thành công!");
    }
  }

  async function handleGiveStar(student: RosterStudent) {
    if (!isTeacher) return;
    const existing = attendanceMap[student.id];
    const nextStars = (existing?.stars ?? 0) + 1;
    const nextStatus = existing?.status ?? "present";
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);

    const updated: AttendanceRecord = {
      student_id: student.id,
      status: nextStatus,
      stars: nextStars,
      checked_in_at: existing?.checked_in_at ?? nowIso,
    };

    setAttendanceMap((prev) => ({ ...prev, [student.id]: updated }));

    await supabase.from("class_attendance").upsert(
      {
        class_id: classId,
        student_id: student.id,
        session_date: todayStr,
        status: nextStatus,
        stars: nextStars,
        checked_in_at: updated.checked_in_at,
      },
      { onConflict: "class_id,student_id,session_date" }
    );

    simChannelRef.current?.send({
      type: "broadcast",
      event: "attendance-updated",
      payload: { record: updated },
    });
    showToast(`🌟 Đã tặng +1 Sao tích cực cho ${student.full_name}!`);
  }

  // =========================================================================
  // 2. Hand Raise & Call-On Student Q&A Spotlight Handlers
  // =========================================================================
  async function handleToggleHand() {
    const next = !raisedHands[profile.id];
    const now = Date.now();
    setRaisedHands((prev) => ({ ...prev, [profile.id]: next }));
    if (next) {
      let isFastestSelf = false;
      setRaisedHandQueue((prev) => {
        const filtered = prev.filter((item) => item.studentId !== profile.id);
        const nextQueue = [
          ...filtered,
          { studentId: profile.id, studentName: profile.full_name, raisedAt: now },
        ].sort((a, b) => a.raisedAt - b.raisedAt);
        isFastestSelf = nextQueue[0]?.studentId === profile.id;
        return nextQueue;
      });
      playHandRaiseChime(isFastestSelf);
    } else {
      setRaisedHandQueue((prev) =>
        prev.filter((item) => item.studentId !== profile.id)
      );
    }

    await simChannelRef.current?.track({
      userId: profile.id,
      handRaised: next,
    });
    simChannelRef.current?.send({
      type: "broadcast",
      event: "hand-toggle",
      payload: {
        studentId: profile.id,
        studentName: profile.full_name,
        raised: next,
        raisedAt: now,
      },
    });
  }

  function handleClearAllHands() {
    if (!isTeacher) return;
    setRaisedHands({});
    setRaisedHandQueue([]);
    simChannelRef.current?.send({
      type: "broadcast",
      event: "clear-all-hands",
      payload: {},
    });
    showToast("✋ Đã hạ tất cả tay giơ — sẵn sàng cho câu hỏi tiếp theo!");
  }

  function handleConfirmCallOnStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!callModalStudent) return;

    const nextSpot: SpotlightState = {
      studentId: callModalStudent.id,
      studentName: callModalStudent.full_name,
      questionPrompt:
        callQuestionInput.trim() ||
        "Em hãy trình bày câu trả lời của mình cho cả lớp cùng nghe nhé!",
      studentAnswerText: "",
    };

    setSpotlight(nextSpot);
    setPinnedWorkId(null);
    setRaisedHands((prev) => ({ ...prev, [callModalStudent.id]: false }));
    setRaisedHandQueue((prev) =>
      prev.filter((item) => item.studentId !== callModalStudent.id)
    );
    setCallModalStudent(null);

    simChannelRef.current?.send({
      type: "broadcast",
      event: "spotlight-update",
      payload: { spotlight: nextSpot },
    });
    onBroadcastMicPermission?.(callModalStudent.id, true);
  }

  function handleRandomCallStudent() {
    if (roster.length === 0) return;
    const onlineStudents = roster.filter((s) => onlineSet.has(s.id));
    const raisedStudents = roster.filter((s) => raisedHands[s.id]);
    const pool =
      raisedStudents.length > 0
        ? raisedStudents
        : onlineStudents.length > 0
          ? onlineStudents
          : roster;

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setCallModalStudent(chosen);
  }

  function handleClearSpotlight() {
    setSpotlight(null);
    setPermittedMicMap({});
    simChannelRef.current?.send({
      type: "broadcast",
      event: "spotlight-update",
      payload: { spotlight: null },
    });
  }

  function handleToggleStudentMicPermission(
    student: RosterStudent,
    allowed: boolean
  ) {
    if (!isTeacher) return;
    setPermittedMicMap((prev) => ({ ...prev, [student.id]: allowed }));
    simChannelRef.current?.send({
      type: "broadcast",
      event: "mic-permission",
      payload: { studentId: student.id, allowed },
    });
    onBroadcastMicPermission?.(student.id, allowed);
    showToast(
      allowed
        ? `🎤 Đã bật Mic cho ${student.full_name}.`
        : `🔇 Đã tắt Mic của ${student.full_name}.`
    );
  }

  function handleStudentSubmitBoardAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!spotlight || !studentReplyInput.trim()) return;
    const updated: SpotlightState = {
      ...spotlight,
      studentAnswerText: studentReplyInput.trim(),
    };
    setSpotlight(updated);
    setStudentReplyInput("");
    simChannelRef.current?.send({
      type: "broadcast",
      event: "spotlight-update",
      payload: { spotlight: updated },
    });
    showToast("Đã gửi câu trả lời của bạn lên Bảng Lớp Thông Minh!");
  }

  function handleSaveBoardNote(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = draftBoardNote.trim();
    if (!cleaned) return;
    setBoardNote(cleaned);
    setEditingBoardNote(false);
    simChannelRef.current?.send({
      type: "broadcast",
      event: "board-note",
      payload: { note: cleaned },
    });
  }

  // =========================================================================
  // 3. Capture / Upload & Project Exercise Photo onto Smartboard
  // =========================================================================
  async function startWebcamCapture() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 } },
        audio: false,
      });
      webcamStreamRef.current = stream;
      setWebcamOpen(true);
      requestAnimationFrame(() => {
        if (webcamVideoRef.current) {
          webcamVideoRef.current.srcObject = stream;
          webcamVideoRef.current.play().catch(() => {});
        }
      });
    } catch {
      showToast(
        "Camera đang bận ở luồng gọi video hoặc chưa cấp quyền — vui lòng chọn ảnh từ máy!"
      );
    }
  }

  function stopWebcamCapture() {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
    }
    setWebcamOpen(false);
  }

  function snapPhotoFromWebcam() {
    const video = webcamVideoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const snappedFile = new File([blob], `bai-tap-${Date.now()}.jpg`, {
        type: "image/jpeg",
      });
      setShareFile(snappedFile);
      setSharePreview(URL.createObjectURL(blob));
      stopWebcamCapture();
    }, "image/jpeg");
  }

  async function handleUploadAndShareWork(
    e: React.FormEvent,
    pinImmediately: boolean
  ) {
    e.preventDefault();
    if (!shareFile) return;

    setUploadingShare(true);
    try {
      const safeName = sanitizeFileName(shareFile.name);
      const storagePath = `${classId}/${profile.id}/${crypto.randomUUID()}-${safeName}`;

      const { error: upErr } = await supabase.storage
        .from("classroom-shares")
        .upload(storagePath, shareFile, {
          cacheControl: "3600",
          upsert: false,
        });

      if (upErr) {
        showToast(`Lỗi tải ảnh bài tập: ${upErr.message}`);
        setUploadingShare(false);
        return;
      }

      const captionText =
        shareCaption.trim() ||
        `Bài tập của ${profile.full_name} (${new Date().toLocaleTimeString(
          "vi-VN"
        )})`;

      const shouldPinNow = isTeacher && pinImmediately;
      const approvalStatus: "pending" | "approved" = isTeacher
        ? "approved"
        : "pending";

      const { data: inserted, error: dbErr } = await supabase
        .from("classroom_shared_works")
        .insert({
          class_id: classId,
          author_id: profile.id,
          author_name: profile.full_name,
          author_role: profile.role,
          caption: captionText,
          storage_path: storagePath,
          is_pinned_on_board: shouldPinNow,
          approval_status: approvalStatus,
        })
        .select("*")
        .single();

      if (dbErr || !inserted) {
        showToast(`Không thể lưu bài chia sẻ: ${dbErr?.message ?? "Lỗi"}`);
        setUploadingShare(false);
        return;
      }

      const { data: signed } = await supabase.storage
        .from("classroom-shares")
        .createSignedUrl(storagePath, 60 * 60 * 2);

      const newWork: SharedWorkItem = {
        ...inserted,
        approval_status: inserted.approval_status ?? approvalStatus,
        annotations: Array.isArray(inserted.annotations)
          ? (inserted.annotations as unknown as BoardAnnotationItem[])
          : [],
        imageUrl: signed?.signedUrl ?? sharePreview ?? "",
      };

      setSharedWorks((prev) => [newWork, ...prev]);
      if (shouldPinNow) {
        setPinnedWorkId(newWork.id);
        setSpotlight(null);
        const resetVp: BoardViewportState = {
          zoom: 1,
          pan: { x: 0, y: 0 },
          rotationDeg: 0,
        };
        setSyncedViewport(resetVp);
      }

      simChannelRef.current?.send({
        type: "broadcast",
        event: "shared-work-added",
        payload: { work: inserted },
      });

      stopWebcamCapture();
      setShareModalOpen(false);
      setShareFile(null);
      setSharePreview(null);
      setShareCaption("");
      showToast(
        isTeacher
          ? "Đã tải ảnh và chiếu lên Bảng lớp thành công!"
          : "Đã gửi ảnh bài làm tới Giáo viên chờ duyệt chiếu lên bảng!"
      );
    } finally {
      setUploadingShare(false);
    }
  }

  async function handlePinWorkToBoard(workId: string | null) {
    if (!isTeacher) return;
    setPinnedWorkId(workId);
    setLiveStroke(null);
    const resetVp: BoardViewportState = {
      zoom: 1,
      pan: { x: 0, y: 0 },
      rotationDeg: 0,
    };
    setSyncedViewport(resetVp);

    if (workId) {
      setSpotlight(null);
      const found = sharedWorks.find((w) => w.id === workId);
      setTeacherCommentDraft(found?.teacher_comment ?? "");
    }

    simChannelRef.current?.send({
      type: "broadcast",
      event: "pin-shared-work",
      payload: { workId },
    });
    simChannelRef.current?.send({
      type: "broadcast",
      event: "board-viewport",
      payload: { viewport: resetVp },
    });

    await supabase
      .from("classroom_shared_works")
      .update({ is_pinned_on_board: false })
      .eq("class_id", classId);

    if (workId) {
      await supabase
        .from("classroom_shared_works")
        .update({ is_pinned_on_board: true })
        .eq("id", workId);
    }
  }

  async function handleModerateSharedWork(
    work: SharedWorkItem,
    status: "approved" | "rejected",
    pinAfterApprove = false
  ) {
    if (!isTeacher) return;

    setSharedWorks((prev) =>
      prev.map((w) =>
        w.id === work.id ? { ...w, approval_status: status } : w
      )
    );

    await supabase
      .from("classroom_shared_works")
      .update({
        approval_status: status,
        ...(status === "rejected" ? { is_pinned_on_board: false } : {}),
      })
      .eq("id", work.id);

    simChannelRef.current?.send({
      type: "broadcast",
      event: "shared-work-moderated",
      payload: {
        workId: work.id,
        status,
        work: {
          ...work,
          approval_status: status,
        },
      },
    });

    if (status === "approved" && pinAfterApprove) {
      await handlePinWorkToBoard(work.id);
      showToast(`Đã duyệt và chiếu bài làm của ${work.author_name} lên bảng!`);
    } else if (status === "approved") {
      showToast(`Đã duyệt bài làm của ${work.author_name} vào thư viện lớp.`);
    } else {
      if (pinnedWorkId === work.id) {
        await handlePinWorkToBoard(null);
      }
      showToast(`Đã từ chối chiếu bài làm của ${work.author_name}.`);
    }
  }

  function handleTeacherLiveStroke(
    workId: string,
    stroke: BoardAnnotationItem | null
  ) {
    if (!isTeacher) return;
    simChannelRef.current?.send({
      type: "broadcast",
      event: "board-annotation-live",
      payload: { workId, stroke },
    });
  }

  function handleTeacherViewportChange(viewport: BoardViewportState) {
    if (!isTeacher) return;
    setSyncedViewport(viewport);
    simChannelRef.current?.send({
      type: "broadcast",
      event: "board-viewport",
      payload: { viewport },
    });
  }

  async function handleSaveTeacherWorkComment(workId: string) {
    const comment = teacherCommentDraft.trim();
    setSharedWorks((prev) =>
      prev.map((w) =>
        w.id === workId ? { ...w, teacher_comment: comment } : w
      )
    );
    await supabase
      .from("classroom_shared_works")
      .update({ teacher_comment: comment })
      .eq("id", workId);

    simChannelRef.current?.send({
      type: "broadcast",
      event: "shared-work-comment",
      payload: { workId, comment },
    });
    showToast("Đã gắn nhận xét của Giáo viên lên bài làm trên bảng!");
  }

  async function handleChangeWorkAnnotations(
    workId: string,
    nextAnnotations: BoardAnnotationItem[]
  ) {
    setSharedWorks((prev) =>
      prev.map((w) =>
        w.id === workId ? { ...w, annotations: nextAnnotations } : w
      )
    );

    simChannelRef.current?.send({
      type: "broadcast",
      event: "board-annotation",
      payload: { workId, annotations: nextAnnotations },
    });

    if (isTeacher) {
      await supabase
        .from("classroom_shared_works")
        .update({
          annotations: nextAnnotations as unknown as Record<string, unknown>[],
        })
        .eq("id", workId);
    }
  }

  // Computed stats
  const presentCount = Object.values(attendanceMap).filter(
    (a) => a.status === "present" || a.status === "late"
  ).length;
  const raisedHandCount = Object.values(raisedHands).filter(Boolean).length;
  const pinnedWork = sharedWorks.find((w) => w.id === pinnedWorkId) ?? null;
  const myAttendance = attendanceMap[profile.id];
  const isCalledOnMe = spotlight?.studentId === profile.id;

  return (
    <div className="lg:h-full lg:flex lg:flex-col lg:min-h-0 space-y-3 lg:space-y-2.5">
      {/* Live Toast Notification */}
      {toastBanner ? (
        <div className="rounded-2xl bg-indigo-600 text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold animate-fade-in">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0 text-amber-300" />
            <span>{toastBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastBanner(null)}
            className="text-indigo-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Student Roll-Call Urgent Prompt */}
      {!isTeacher && rollCallActive && myAttendance?.status !== "present" ? (
        <div className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-slate-950 p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/90 text-amber-600 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <p className="font-extrabold text-sm sm:text-base text-white">
                Cô giáo {teacherInfo.full_name} đang điểm danh lớp học!
              </p>
              <p className="text-xs text-amber-100">
                Nhấn xác nhận để bàn học của bạn chuyển sang trạng thái Có mặt.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleMarkAttendance(profile.id, "present")}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 font-extrabold text-xs sm:text-sm shadow-sm shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            Em có mặt ạ!
          </button>
        </div>
      ) : null}

      {/* Student Called-On Urgent Prompt */}
      {isCalledOnMe && spotlight ? (
        <div className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-5 shadow-xl space-y-3 border border-emerald-400">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <Volume2 className="w-6 h-6 text-amber-300 animate-pulse" />
              </div>
              <div>
                <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-200">
                  Cô giáo mời em phát biểu trả lời bài
                </span>
                <p className="font-bold text-sm sm:text-base mt-0.5">
                  Câu hỏi: &ldquo;{spotlight.questionPrompt}&rdquo;
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!micOn ? (
                <button
                  type="button"
                  onClick={onEnableMic}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  Bật Mic nói ngay
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/20 text-xs font-semibold">
                  <Mic className="w-3.5 h-3.5 text-emerald-300" />
                  Mic đang bật
                </span>
              )}

              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Chiếu ảnh vở
              </button>
            </div>
          </div>

          <form
            onSubmit={handleStudentSubmitBoardAnswer}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={studentReplyInput}
              onChange={(e) => setStudentReplyInput(e.target.value)}
              placeholder="Hoặc gõ câu trả lời/đáp số của em để hiện trực tiếp lên Bảng lớp..."
              className="flex-1 rounded-xl bg-slate-950/40 border border-emerald-400/50 px-3.5 py-2 text-xs sm:text-sm text-white placeholder:text-emerald-200/70 focus:outline-none focus:border-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-emerald-800 font-bold text-xs sm:text-sm cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi lên bảng
            </button>
          </form>
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* VIEWPORT-FIT 2-COLUMN WORKSPACE: SMARTBOARD + PODIUM | SEATS + SHARE */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:flex-1 lg:min-h-0">
        {/* LEFT COLUMN: SMARTBOARD + PODIUM CONTROLS */}
        <div
          className={`${
            isTeacher ? "lg:col-span-7" : "lg:col-span-12"
          } flex flex-col gap-2.5 min-h-0`}
        >
          {/* Interactive Smartboard */}
          <div className="rounded-3xl bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 border-[4px] border-amber-800/80 shadow-2xl p-3.5 sm:p-4 flex flex-col justify-between flex-1 min-h-0 relative overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-800/50 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
                <MonitorPlay className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-300 block">
                  Bảng Lớp Thông Minh — {classNameTitle}
                </span>
                <span className="text-[11px] text-emerald-200/70">
                  Giáo viên: {teacherInfo.full_name} • {onlineSet.size} thành viên đang trực tuyến
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isTeacher && !pinnedWork && !spotlight ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftBoardNote(boardNote);
                    setEditingBoardNote(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-700/60 text-emerald-100 text-xs font-semibold cursor-pointer"
                >
                  <MessageSquareQuote className="w-3.5 h-3.5 text-emerald-300" />
                  Viết lên bảng
                </button>
              ) : null}

              {pinnedWork ? (
                <>
                  {isTeacher ? (
                    <button
                      type="button"
                      onClick={() => handlePinWorkToBoard(null)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Tắt chiếu bài
                    </button>
                  ) : null}
                </>
              ) : spotlight && isTeacher ? (
                <button
                  type="button"
                  onClick={handleClearSpotlight}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Kết thúc lượt trả lời
                </button>
              ) : null}
            </div>
          </div>

          {/* Board Mode A: Projecting a Portrait Paper Photo with Teacher Annotations */}
          {pinnedWork ? (
            <div className="py-2 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start flex-1 min-h-0">
              <div className={isTeacher ? "lg:col-span-8" : "lg:col-span-12"}>
                <SharedPaperBoardCanvas
                  imageUrl={pinnedWork.imageUrl}
                  caption={pinnedWork.caption}
                  annotations={pinnedWork.annotations ?? []}
                  isTeacher={isTeacher}
                  syncedViewport={syncedViewport}
                  liveStroke={liveStroke}
                  onChangeAnnotations={(next) =>
                    handleChangeWorkAnnotations(pinnedWork.id, next)
                  }
                  onLiveStroke={(stroke) =>
                    handleTeacherLiveStroke(pinnedWork.id, stroke)
                  }
                  onChangeViewport={handleTeacherViewportChange}
                />
              </div>

              {isTeacher ? (
                <div className="lg:col-span-4 space-y-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-400/20 text-amber-300 text-[11px] font-bold">
                    Đang chiếu bài làm của {pinnedWork.author_name}
                  </span>
                  <p className="text-sm sm:text-base font-semibold text-white mt-1.5">
                    {pinnedWork.caption}
                  </p>
                  <p className="text-[11px] text-emerald-200/80 mt-1">
                    Ảnh chia sẻ sẽ tự động được xóa sạch khi Giáo viên bấm Kết
                    thúc lớp học.
                  </p>
                </div>

                {pinnedWork.teacher_comment ? (
                  <div className="rounded-xl bg-emerald-900/50 border border-emerald-600/50 p-3 text-xs text-emerald-100">
                    <strong className="text-amber-300 block mb-0.5">
                      Nhận xét của Giáo viên:
                    </strong>
                    {pinnedWork.teacher_comment}
                  </div>
                ) : null}

                {isTeacher ? (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={teacherCommentDraft}
                      onChange={(e) => setTeacherCommentDraft(e.target.value)}
                      placeholder="Ghi nhận xét trực tiếp lên bài làm..."
                      className="w-full rounded-xl bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveTeacherWorkComment(pinnedWork.id)
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Gắn nhận xét lên bảng
                      </button>

                      {pinnedWork.author_role === "student" ? (
                        <button
                          type="button"
                          onClick={() => {
                            const target = roster.find(
                              (s) => s.id === pinnedWork.author_id
                            );
                            if (target) handleGiveStar(target);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 fill-slate-950" />
                          Khen +1 Sao
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
              ) : null}
            </div>
          ) : spotlight ? (
            /* Board Mode B: Student Q&A Spotlight */
            <div className="py-5 space-y-4 flex-1 flex flex-col justify-center">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400 text-slate-950 font-extrabold text-base flex items-center justify-center shadow-md">
                    {getInitials(spotlight.studentName)}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                      🎤 Đang đứng phát biểu trả lời bài
                    </span>
                    <h3 className="text-lg sm:text-xl font-extrabold text-white">
                      {spotlight.studentName}
                    </h3>
                  </div>
                </div>

                {isTeacher ? (
                  <button
                    type="button"
                    onClick={() => {
                      const st = roster.find(
                        (r) => r.id === spotlight.studentId
                      );
                      if (st) handleGiveStar(st);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    Tuyên dương (+1 Sao)
                  </button>
                ) : null}
              </div>

              <div className="rounded-xl bg-slate-950/60 border border-emerald-700/50 p-4 text-sm text-emerald-100">
                <strong className="text-emerald-400">Câu hỏi của Giáo viên: </strong>
                {spotlight.questionPrompt}
              </div>

              <div className="rounded-xl bg-white/10 border border-white/15 p-4 text-sm text-white">
                <strong className="text-amber-300">
                  Trả lời trên bảng của {spotlight.studentName}:{" "}
                </strong>
                {spotlight.studentAnswerText ? (
                  <span>{spotlight.studentAnswerText}</span>
                ) : (
                  <span className="italic text-slate-400">
                    Đang suy nghĩ / trả lời trực tiếp qua Mic...
                  </span>
                )}
              </div>
            </div>
          ) : editingBoardNote && isTeacher ? (
            /* Board Mode C1: Editing Chalkboard Note */
            <form onSubmit={handleSaveBoardNote} className="py-4 space-y-3">
              <textarea
                rows={4}
                value={draftBoardNote}
                onChange={(e) => setDraftBoardNote(e.target.value)}
                placeholder="Nhập nội dung bài giảng / đề bài / câu hỏi thảo luận lên bảng cho cả lớp..."
                className="w-full rounded-xl bg-slate-950/70 border border-emerald-500/60 p-3.5 text-sm sm:text-base text-white focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBoardNote(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Cập nhật lên Bảng lớp
                </button>
              </div>
            </form>
          ) : (
            /* Board Mode C2: Default Chalkboard Display */
            <div className="py-4 px-2 flex-1 flex flex-col justify-center items-center text-center">
              <p className="text-base sm:text-xl font-semibold text-emerald-50 leading-relaxed whitespace-pre-line max-w-3xl">
                {boardNote}
              </p>
            </div>
          )}

          {/* Chalk tray */}
          <div className="pt-2.5 border-t border-emerald-900/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-300/80">
            <span>
              Điểm danh hôm nay: <strong className="text-white">{presentCount}/{roster.length}</strong> học sinh
            </span>
            <span>
              Giơ tay phát biểu: <strong className="text-amber-300">{raisedHandCount}</strong> • Ảnh bài làm chia sẻ: <strong className="text-white">{sharedWorks.length}</strong>
            </span>
          </div>
        </div>

        {/* Teacher Podium Strip & Class Quick Controls */}
        <div className="rounded-2xl bg-slate-900/95 border border-indigo-500/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-md shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-extrabold text-sm flex items-center justify-center shadow-md ring-2 ring-indigo-400/50">
                {getInitials(teacherInfo.full_name)}
              </div>
              <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-md bg-amber-400 text-slate-950 text-[9px] font-extrabold">
                GV
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  Bục giảng
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    onlineSet.has(teacherInfo.id)
                      ? "text-emerald-400"
                      : "text-slate-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      onlineSet.has(teacherInfo.id)
                        ? "bg-emerald-400 animate-pulse"
                        : "bg-slate-500"
                    }`}
                  />
                  {onlineSet.has(teacherInfo.id) ? "Đang đứng lớp" : "Chưa vào bục"}
                </span>
              </div>
              <p className="font-bold text-white text-sm sm:text-base truncate">
                {teacherInfo.full_name}
              </p>
            </div>
          </div>

          {isTeacher ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleStartRollCall}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  rollCallActive
                    ? "bg-amber-400 text-slate-950"
                    : "bg-indigo-600 hover:bg-indigo-500 text-white"
                }`}
              >
                <BellRing className="w-3.5 h-3.5" />
                {rollCallActive ? "Đang điểm danh..." : "Điểm danh lớp"}
              </button>

              <button
                type="button"
                onClick={handleRandomCallStudent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap transition cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Gọi ngẫu nhiên
              </button>

              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
                Chiếu ảnh đề/giải
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleMarkAttendance(profile.id, "present")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  myAttendance?.status === "present"
                    ? "bg-emerald-600/30 border border-emerald-500/50 text-emerald-300"
                    : "bg-emerald-600 hover:bg-emerald-500 text-white"
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                {myAttendance?.status === "present"
                  ? "Đã điểm danh ✓"
                  : "Báo Có mặt"}
              </button>

              <button
                type="button"
                onClick={handleToggleHand}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  raisedHands[profile.id]
                    ? "bg-amber-400 text-slate-950"
                    : "bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white"
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                {raisedHands[profile.id] ? "Hạ tay xuống" : "Giơ tay phát biểu"}
              </button>

              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Chụp / Chia sẻ bài tập
              </button>
            </div>
          )}
        </div>
      </div>

        {/* RIGHT COLUMN (Teacher only): SEATING CHART + SHARED PHOTOS */}
        {isTeacher ? (
        <div className="lg:col-span-5 flex flex-col gap-2.5 min-h-0">
      {/* =================================================================== */}
      {/* CLASSROOM FLOOR: COMPACT SEATING GRID & INTERACTIVE DESK CLICK      */}
      {/* =================================================================== */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 space-y-3 flex-1 min-h-0 flex flex-col overflow-y-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              Sơ đồ Chỗ ngồi Lớp học ({roster.length} bàn học)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isTeacher
                ? "Bấm trực tiếp vào chỗ ngồi của từng học sinh để mở bảng tương tác (Điểm danh, Mời trả lời, Tặng sao, Xem ảnh bài làm)."
                : "Các bàn học hướng về phía Bảng lớp. Bấm vào chỗ ngồi của em để điểm danh, giơ tay hoặc gửi ảnh bài tập."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              Đang ngồi tại bàn
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              Giơ tay / Đang trả lời
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
              Chưa vào lớp
            </span>
          </div>
        </div>

        {raisedHandQueue.length > 0 ? (
          <div className="rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-slate-900 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pulse shadow-lg shadow-amber-500/15">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center justify-center shrink-0 shadow">
                ⚡#1
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    Giơ tay nhanh nhất:
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-white truncate">
                    {raisedHandQueue[0].studentName}
                  </span>
                </div>
                {raisedHandQueue.length > 1 ? (
                  <p className="text-[11px] text-amber-200/80 truncate mt-0.5">
                    Tiếp theo:{" "}
                    {raisedHandQueue
                      .slice(1, 5)
                      .map((entry, idx) => `#${idx + 2} ${entry.studentName}`)
                      .join(" • ")}
                  </p>
                ) : null}
              </div>
            </div>

            {isTeacher ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const st = roster.find(
                      (r) => r.id === raisedHandQueue[0].studentId
                    );
                    if (st) setCallModalStudent(st);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Mời #1 trả lời
                </button>
                <button
                  type="button"
                  onClick={handleClearAllHands}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Hạ tất cả tay
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {roster.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-xs text-slate-400">
            Lớp học chưa có học sinh đã duyệt nào để xếp bàn học.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Group students into realistic classroom rows of 4 seats (2 left + aisle + 2 right) */}
            {Array.from({ length: Math.ceil(roster.length / 4) }).map(
              (_, rowIdx) => {
                const rowStudents = roster.slice(rowIdx * 4, rowIdx * 4 + 4);
                return (
                  <div key={rowIdx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                      <span>Dãy bàn {rowIdx + 1}</span>
                      <span className="hidden lg:inline">Lối đi giữa lớp</span>
                      <span className="hidden lg:inline">Dãy bàn {rowIdx + 1} (Phải)</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 items-stretch">
                      {rowStudents.map((student, seatOffset) => {
                        const seatNumber = rowIdx * 4 + seatOffset + 1;
                        const isOnline = onlineSet.has(student.id);
                        const isMe = student.id === profile.id;
                        const handUp = Boolean(raisedHands[student.id]);
                        const handRank = raisedHandQueue.findIndex(
                          (item) => item.studentId === student.id
                        );
                        const isFastestHand = handRank === 0;
                        const isSpotlit = spotlight?.studentId === student.id;
                        const att = attendanceMap[student.id];
                        const studentWorks = sharedWorks.filter(
                          (w) => w.author_id === student.id
                        );
                        const isSelected =
                          selectedSeatStudent?.id === student.id;

                        const seatCard = (
                          <button
                            key={student.id}
                            type="button"
                            onClick={() => setSelectedSeatStudent(student)}
                            className={`group relative text-left rounded-2xl transition-all overflow-hidden border cursor-pointer focus:outline-none ${
                              isSelected
                                ? "bg-indigo-950/80 border-indigo-400 ring-2 ring-indigo-400/50 -translate-y-0.5 shadow-lg"
                                : isSpotlit
                                  ? "bg-amber-950/40 border-amber-400 ring-2 ring-amber-400/35"
                                  : isFastestHand
                                    ? "bg-amber-500/20 border-amber-300 ring-2 ring-amber-400 animate-pulse shadow-lg shadow-amber-500/25 -translate-y-0.5"
                                    : handUp
                                      ? "bg-indigo-950/50 border-amber-400/80 hover:border-amber-300"
                                      : isOnline
                                        ? "bg-slate-800/85 border-emerald-500/40 hover:border-emerald-400 hover:-translate-y-0.5"
                                        : "bg-slate-900/65 border-slate-800 hover:border-slate-600 opacity-85"
                            }`}
                          >
                            {/* Realistic Wooden Desk Top Strip */}
                            <div className="h-3 bg-gradient-to-r from-amber-800 via-amber-600 to-amber-800 border-b border-amber-950/70 flex items-center justify-between px-2.5">
                              <span className="text-[9px] font-mono font-bold text-amber-100/90">
                                Bàn {seatNumber}
                              </span>
                              {studentWorks.length > 0 ? (
                                <span className="text-[9px] font-bold text-amber-100 bg-black/25 px-1.5 rounded">
                                  📷 {studentWorks.length}
                                </span>
                              ) : null}
                            </div>

                            <div className="p-3.5 flex flex-col items-center text-center gap-2">
                              {/* Student Avatar seated behind desk */}
                              <div className="relative">
                                <div
                                  className={`w-12 h-12 rounded-2xl font-extrabold text-sm flex items-center justify-center text-white shadow-md transition group-hover:scale-105 ${
                                    isSpotlit
                                      ? "bg-amber-500 text-slate-950"
                                      : isOnline
                                        ? "bg-gradient-to-br from-emerald-500 to-teal-600"
                                        : "bg-slate-700"
                                  }`}
                                >
                                  {getInitials(student.full_name)}
                                </div>

                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-slate-900 ${
                                    isOnline ? "bg-emerald-400" : "bg-slate-500"
                                  }`}
                                />

                                {isSpotlit ? (
                                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center text-xs shadow animate-pulse">
                                    🎤
                                  </span>
                                ) : isFastestHand ? (
                                  <span
                                    className="absolute -top-2 -right-3 px-1.5 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center text-[10px] font-extrabold shadow animate-bounce"
                                    title="Giơ tay nhanh nhất!"
                                  >
                                    ⚡#1
                                  </span>
                                ) : handUp ? (
                                  <span className="absolute -top-2 -right-2 px-1.5 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center text-[10px] font-bold shadow animate-bounce">
                                    {handRank > 0 ? `#${handRank + 1}` : "✋"}
                                  </span>
                                ) : null}
                              </div>

                              <div className="w-full min-w-0">
                                <p className="font-bold text-xs sm:text-sm text-white truncate">
                                  {student.full_name}
                                  {isMe ? " (Em)" : ""}
                                </p>

                                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1 text-[10px]">
                                  {att?.status === "present" ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                                      <CheckCircle2 className="w-2.5 h-2.5" />
                                      Có mặt
                                    </span>
                                  ) : att?.status === "late" ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                                      <Clock className="w-2.5 h-2.5" />
                                      Muộn
                                    </span>
                                  ) : att?.status === "absent" ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">
                                      <XCircle className="w-2.5 h-2.5" />
                                      Vắng
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">
                                      Chưa điểm danh
                                    </span>
                                  )}

                                  {att && att.stars > 0 ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold">
                                      ⭐ {att.stars}
                                    </span>
                                  ) : null}

                                  {(isMe ? micOn : webrtcMicOnUserIds.includes(student.id)) ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 font-bold">
                                      <Mic className="w-2.5 h-2.5" />
                                      Mic bật
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              {/* Chair backrest hint at bottom */}
                              <div className="w-16 h-1.5 rounded-full bg-slate-700/70 group-hover:bg-indigo-400/60 transition mt-0.5" />
                            </div>
                          </button>
                        );

                        return seatCard;
                      })}
                    </div>
                  </div>
                );
              }
            )}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* CLICKED SEAT INTERACTION MODAL (Tương tác khi click vào chỗ ngồi)   */}
      {/* =================================================================== */}
      {selectedSeatStudent ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          onClick={() => setSelectedSeatStudent(null)}
        >
          {(() => {
            const seatIdx = roster.findIndex(
              (r) => r.id === selectedSeatStudent.id
            );
            const att = attendanceMap[selectedSeatStudent.id];
            const isOnline = onlineSet.has(selectedSeatStudent.id);
            const handUp = Boolean(raisedHands[selectedSeatStudent.id]);
            const isMe = selectedSeatStudent.id === profile.id;
            const studentWorks = sharedWorks.filter(
              (w) => w.author_id === selectedSeatStudent.id
            );

            return (
              <div
                className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white font-extrabold text-base flex items-center justify-center shrink-0">
                      {getInitials(selectedSeatStudent.full_name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                          Bàn {seatIdx + 1}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isOnline ? "text-emerald-400" : "text-slate-400"
                          }`}
                        >
                          {isOnline ? "● Đang ngồi học" : "○ Chưa vào lớp"}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white truncate mt-0.5">
                        {selectedSeatStudent.full_name}
                      </h3>
                      <p className="text-xs text-slate-400 truncate">
                        {selectedSeatStudent.email} • ⭐ {att?.stars ?? 0} sao
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedSeatStudent(null)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {isTeacher ? (
                  <div className="space-y-4">
                    {/* 1. Điểm danh tại chỗ */}
                    <div>
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Điểm danh chỗ ngồi
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleMarkAttendance(
                              selectedSeatStudent.id,
                              "present"
                            )
                          }
                          className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            att?.status === "present"
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-800 hover:bg-emerald-600/30 text-slate-200 border border-slate-700"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 inline mr-1" />
                          Có mặt
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleMarkAttendance(selectedSeatStudent.id, "late")
                          }
                          className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            att?.status === "late"
                              ? "bg-amber-500 text-slate-950"
                              : "bg-slate-800 hover:bg-amber-500/30 text-slate-200 border border-slate-700"
                          }`}
                        >
                          Đi muộn
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleMarkAttendance(
                              selectedSeatStudent.id,
                              "absent"
                            )
                          }
                          className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            att?.status === "absent"
                              ? "bg-rose-600 text-white"
                              : "bg-slate-800 hover:bg-rose-600/30 text-slate-200 border border-slate-700"
                          }`}
                        >
                          Vắng mặt
                        </button>
                      </div>
                    </div>

                    {/* 2. Gọi phát biểu & Tặng sao */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const st = selectedSeatStudent;
                          setSelectedSeatStudent(null);
                          setCallModalStudent(st);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        Mời trả lời bài
                      </button>

                      <button
                        type="button"
                        onClick={() => handleGiveStar(selectedSeatStudent)}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                      >
                        <Star className="w-4 h-4 fill-slate-950" />
                        Tặng +1 Sao
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const currentlyPermitted = Boolean(
                            permittedStudents?.[selectedSeatStudent.id] ||
                              permittedMicMap[selectedSeatStudent.id] ||
                              webrtcMicOnUserIds.includes(
                                selectedSeatStudent.id
                              )
                          );
                          handleToggleStudentMicPermission(
                            selectedSeatStudent,
                            !currentlyPermitted
                          );
                        }}
                        className={`col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer ${
                          permittedStudents?.[selectedSeatStudent.id] ||
                          permittedMicMap[selectedSeatStudent.id] ||
                          webrtcMicOnUserIds.includes(selectedSeatStudent.id)
                            ? "bg-rose-600/90 hover:bg-rose-600 text-white"
                            : "bg-emerald-600/90 hover:bg-emerald-600 text-white"
                        }`}
                      >
                        {permittedStudents?.[selectedSeatStudent.id] ||
                        permittedMicMap[selectedSeatStudent.id] ||
                        webrtcMicOnUserIds.includes(selectedSeatStudent.id) ? (
                          <>
                            <MicOff className="w-4 h-4" />
                            Tắt & Khóa Mic của học sinh này
                          </>
                        ) : (
                          <>
                            <Mic className="w-4 h-4" />
                            Cho phép & Bật Mic cho học sinh này
                          </>
                        )}
                      </button>
                    </div>

                    {/* 3. Bài tập đã chụp của học sinh này */}
                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Ảnh bài tập đã gửi ({studentWorks.length})
                      </span>
                      {studentWorks.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Học sinh này chưa chụp/chia sẻ ảnh bài tập nào trong
                          buổi học.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-40 overflow-y-auto">
                          {studentWorks.map((w) => (
                            <div
                              key={w.id}
                              className="flex items-center justify-between gap-2 rounded-xl bg-slate-800/80 border border-slate-700 p-2.5"
                            >
                              <span className="text-xs text-slate-200 truncate">
                                {w.caption}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  handlePinWorkToBoard(w.id);
                                  setSelectedSeatStudent(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                              >
                                <MonitorPlay className="w-3 h-3" />
                                Chiếu lên bảng
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {isMe ? (
                      <div className="grid grid-cols-1 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            handleMarkAttendance(profile.id, "present");
                            setSelectedSeatStudent(null);
                          }}
                          className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                          Xác nhận Có mặt tại bàn
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleToggleHand();
                            setSelectedSeatStudent(null);
                          }}
                          className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          <Hand className="w-4 h-4" />
                          {handUp ? "Hạ tay xuống" : "Giơ tay phát biểu"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSeatStudent(null);
                            setShareModalOpen(true);
                          }}
                          className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          Chụp & Chia sẻ ảnh bài tập lên bảng
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Bạn cùng lớp đang ngồi tại <strong>Bàn {seatIdx + 1}</strong>.
                        {studentWorks.length > 0
                          ? ` Đã chia sẻ ${studentWorks.length} ảnh bài tập.`
                          : ""}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* SHARED STUDENT EXERCISE PHOTOS GALLERY + TEACHER APPROVAL QUEUE     */}
      {/* =================================================================== */}
      {(() => {
        const pendingWorks = sharedWorks.filter(
          (w) => w.approval_status === "pending"
        );
        const visibleGalleryWorks = sharedWorks.filter((w) =>
          isTeacher
            ? w.approval_status !== "pending"
            : w.approval_status === "approved" || w.author_id === profile.id
        );

        return (
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-3 lg:max-h-[44%] min-h-0 flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-400" />
                  Ảnh bài tập chia sẻ trong lớp ({visibleGalleryWorks.length})
                </h3>
                <p className="text-xs text-slate-400">
                  {isTeacher
                    ? "Ảnh do Học sinh gửi lên sẽ chuyển về đây để Thầy/Cô xem và duyệt trước khi chiếu lên Bảng lớp."
                    : "Chụp ảnh bài làm trên giấy để gửi Giáo viên xem và duyệt chiếu lên Bảng lớp."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {isTeacher ? "Tải ảnh chiếu lên bảng" : "Gửi ảnh cho Giáo viên"}
              </button>
            </div>

            {/* Teacher-only Pending Approval Queue */}
            {isTeacher && pendingWorks.length > 0 ? (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-950/25 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-amber-300 flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-amber-400 animate-pulse" />
                    Ảnh Học sinh gửi chờ duyệt chiếu lên bảng ({pendingWorks.length})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {pendingWorks.map((work) => (
                    <div
                      key={work.id}
                      className="rounded-xl border border-amber-500/30 bg-slate-950/85 overflow-hidden flex flex-col justify-between"
                    >
                      <div className="aspect-4/3 bg-black relative overflow-hidden">
                        {work.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={work.imageUrl}
                            alt={work.caption}
                            className="w-full h-full object-contain"
                          />
                        ) : null}
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                          Chờ duyệt
                        </span>
                      </div>

                      <div className="p-3 space-y-2.5">
                        <div>
                          <p className="text-xs font-bold text-white truncate">
                            {work.author_name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {work.caption}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleModerateSharedWork(work, "approved", true)
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Duyệt & Chiếu bảng
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleModerateSharedWork(work, "approved", false)
                            }
                            className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                            title="Duyệt lưu thư viện, chưa chiếu ngay"
                          >
                            Duyệt
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleModerateSharedWork(work, "rejected", false)
                            }
                            className="py-1.5 px-2 rounded-lg bg-rose-900/70 hover:bg-rose-800 text-rose-200 text-[11px] font-semibold cursor-pointer"
                            title="Không cho phép chiếu"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {visibleGalleryWorks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                {isTeacher
                  ? "Chưa có ảnh bài tập nào được duyệt trong tiết học này."
                  : "Chưa có ảnh bài tập nào được chia sẻ. Hãy nhấn \"Gửi ảnh cho Giáo viên\" để chụp hoặc tải ảnh vở làm bài!"}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {visibleGalleryWorks.map((work) => {
                  const isPinned = pinnedWorkId === work.id;
                  return (
                    <div
                      key={work.id}
                      className={`rounded-xl overflow-hidden border bg-slate-950/70 flex flex-col justify-between ${
                        isPinned
                          ? "border-amber-400 ring-2 ring-amber-400/30"
                          : "border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      <div className="aspect-4/3 bg-black relative overflow-hidden">
                        {work.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={work.imageUrl}
                            alt={work.caption}
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                        {isPinned ? (
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                            Đang chiếu
                          </span>
                        ) : work.approval_status === "pending" ? (
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-amber-500/90 text-slate-950 text-[10px] font-extrabold">
                            Chờ GV duyệt
                          </span>
                        ) : work.approval_status === "rejected" ? (
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold">
                            Không duyệt
                          </span>
                        ) : null}
                      </div>

                      <div className="p-2.5 space-y-2">
                        <div>
                          <p className="text-xs font-bold text-white truncate">
                            {work.author_name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {work.caption}
                          </p>
                        </div>

                        {isTeacher ? (
                          work.approval_status === "approved" ? (
                            <button
                              type="button"
                              onClick={() => handlePinWorkToBoard(work.id)}
                              className="w-full py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white text-[11px] font-semibold transition cursor-pointer"
                            >
                              {isPinned ? "Đang chiếu trên Bảng" : "Chiếu lên Bảng lớp"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleModerateSharedWork(work, "approved", true)
                              }
                              className="w-full py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-[11px] font-semibold transition cursor-pointer"
                            >
                              Duyệt lại & Chiếu
                            </button>
                          )
                        ) : (
                          <div className="w-full py-1.5 rounded-lg bg-slate-800/80 text-center text-[11px] font-semibold text-slate-300">
                            {isPinned
                              ? "Đang chiếu trên Bảng"
                              : work.approval_status === "pending"
                                ? "Đang chờ Giáo viên duyệt"
                                : work.approval_status === "rejected"
                                  ? "Giáo viên chưa duyệt"
                                  : "Đã được Giáo viên duyệt"}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
        </div>
        ) : null}
      </div>

      {/* =================================================================== */}
      {/* MODAL: TEACHER CALLS ON STUDENT WITH QUESTION                       */}
      {/* =================================================================== */}
      {callModalStudent ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          onClick={() => setCallModalStudent(null)}
        >
          <form
            onSubmit={handleConfirmCallOnStudent}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Tương tác Bục giảng
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  Mời {callModalStudent.full_name} trả lời bài
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCallModalStudent(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Câu hỏi hoặc yêu cầu dành cho học sinh:
              </label>
              <textarea
                rows={3}
                required
                value={callQuestionInput}
                onChange={(e) => setCallQuestionInput(e.target.value)}
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCallModalStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                Gọi tên & Đưa lên Bảng lớp
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* MODAL: CAPTURE WEBCAM OR UPLOAD EXERCISE PHOTO                      */}
      {/* =================================================================== */}
      {shareModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          onClick={() => {
            stopWebcamCapture();
            setShareModalOpen(false);
          }}
        >
          <form
            onSubmit={(e) => handleUploadAndShareWork(e, true)}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Chia sẻ bài làm trực tiếp
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  Chụp hoặc Tải ảnh bài tập lên Bảng lớp
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopWebcamCapture();
                  setShareModalOpen(false);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={webcamOpen ? stopWebcamCapture : startWebcamCapture}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Camera className="w-4 h-4 text-emerald-400" />
                {webcamOpen ? "Đóng Camera chụp" : "Chụp bằng Camera"}
              </button>

              <button
                type="button"
                onClick={() => shareInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/45 border border-indigo-500/40 text-indigo-200 text-xs font-semibold cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                Chọn ảnh từ thiết bị
              </button>

              <input
                ref={shareInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setShareFile(f);
                    setSharePreview(URL.createObjectURL(f));
                    stopWebcamCapture();
                  }
                  e.target.value = "";
                }}
                className="hidden"
              />
            </div>

            {webcamOpen ? (
              <div className="space-y-2">
                <div className="rounded-xl overflow-hidden bg-black aspect-video border border-emerald-500/50">
                  <video
                    ref={webcamVideoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                </div>
                <button
                  type="button"
                  onClick={snapPhotoFromWebcam}
                  className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                >
                  📸 Chụp khung hình này
                </button>
              </div>
            ) : null}

            {sharePreview ? (
              <div className="rounded-xl overflow-hidden bg-black border border-slate-700 max-h-56 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sharePreview}
                  alt="Xem trước ảnh bài tập"
                  className="max-h-52 object-contain"
                />
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Ghi chú bài làm (tuỳ chọn):
              </label>
              <input
                type="text"
                value={shareCaption}
                onChange={(e) => setShareCaption(e.target.value)}
                placeholder="VD: Lời giải câu 4 trên vở của em ạ!"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="submit"
                disabled={!shareFile || uploadingShare}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                {uploadingShare ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isTeacher
                      ? "Đang tải & chiếu lên bảng..."
                      : "Đang gửi tới Giáo viên..."}
                  </>
                ) : (
                  <>
                    <MonitorPlay className="w-4 h-4" />
                    {isTeacher
                      ? "Chia sẻ & Chiếu lên Bảng lớp"
                      : "Gửi Giáo viên duyệt"}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

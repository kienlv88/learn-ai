"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CircleDot,
  Download,
  Link2,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  MonitorX,
  PhoneOff,
  Send,
  Sparkles,
  Square,
  Upload,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  createMaterialLinkAction,
  registerUploadedMaterialAction,
  setClassLiveStatusAction,
} from "@/app/actions/classroom";
import {
  ClassroomSimulationStage,
  type AttendanceRecord,
  type RosterStudent,
  type SharedWorkItem,
} from "./ClassroomSimulationStage";
import { BrandLogo } from "@/components/brand/BrandLogo";
import type {
  ClassMessageRow,
  UserProfile,
  UserRole,
} from "@/types/database.types";
import type { RealtimeChannel } from "@supabase/supabase-js";

type PeerPresence = {
  peerId: string;
  userId: string;
  fullName: string;
  role: UserRole;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
};

type RemotePeerMedia = {
  peerId: string;
  stream: MediaStream;
};

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun3.l.google.com:19302" },
];

const VOICE_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
  sampleRate: 48000,
};

function optimizeSenderParams(sender: RTCPeerConnection extends never ? never : RTCRtpSender) {
  try {
    const kind = sender.track?.kind;
    if (!kind || typeof sender.getParameters !== "function") return;
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    if (kind === "audio") {
      params.encodings[0].maxBitrate = 48_000;
      (params.encodings[0] as RTCRtpEncodingParameters & { priority?: string }).priority = "high";
    } else if (kind === "video") {
      params.encodings[0].maxBitrate = 1_500_000;
      params.encodings[0].maxFramerate = 24;
      params.degradationPreference = "maintain-framerate";
    }
    sender.setParameters(params).catch(() => {});
  } catch {
    // Ignore unsupported browser encoding parameters
  }
}

function createSyntheticVideoTrack(
  fullName: string,
  role: UserRole
): { track: MediaStreamTrack; stopAnimation: () => void } {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");

  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  let frame = 0;
  const draw = () => {
    if (!ctx) return;
    frame += 1;
    ctx.fillStyle = role === "teacher" ? "#1e1b4b" : "#064e3b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle pulse ring
    const pulse = 56 + Math.sin(frame * 0.15) * 4;
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2 - 14, pulse, 0, Math.PI * 2);
    ctx.fillStyle =
      role === "teacher"
        ? "rgba(99, 102, 241, 0.28)"
        : "rgba(16, 185, 129, 0.28)";
    ctx.fill();

    // Avatar circle
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2 - 14, 46, 0, Math.PI * 2);
    ctx.fillStyle = role === "teacher" ? "#4f46e5" : "#059669";
    ctx.fill();

    // Initials
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials || "TV", canvas.width / 2, canvas.height / 2 - 14);

    // Name label
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 18px sans-serif";
    ctx.fillText(fullName, canvas.width / 2, canvas.height / 2 + 58);
  };

  draw();
  const intervalId = window.setInterval(draw, 200);
  const stream = canvas.captureStream(10);
  const track = stream.getVideoTracks()[0];

  return {
    track,
    stopAnimation: () => window.clearInterval(intervalId),
  };
}

function createScreenWithCameraPipTrack(
  displayStream: MediaStream,
  cameraTrack: MediaStreamTrack | null
): { track: MediaStreamTrack; cleanup: () => void } {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");

  const hostEl = document.createElement("div");
  hostEl.style.position = "fixed";
  hostEl.style.left = "-9999px";
  hostEl.style.top = "-9999px";
  hostEl.style.width = "2px";
  hostEl.style.height = "2px";
  hostEl.style.opacity = "0";
  hostEl.style.pointerEvents = "none";
  document.body.appendChild(hostEl);

  const screenVideo = document.createElement("video");
  screenVideo.srcObject = displayStream;
  screenVideo.autoplay = true;
  screenVideo.muted = true;
  screenVideo.playsInline = true;
  hostEl.appendChild(screenVideo);
  screenVideo.play().catch(() => {});

  const camVideo = document.createElement("video");
  camVideo.autoplay = true;
  camVideo.muted = true;
  camVideo.playsInline = true;
  hostEl.appendChild(camVideo);
  if (cameraTrack && cameraTrack.readyState === "live") {
    camVideo.srcObject = new MediaStream([cameraTrack]);
    camVideo.play().catch(() => {});
  }

  const drawFrame = () => {
    if (!ctx) return;

    const sw = screenVideo.videoWidth || 1280;
    const sh = screenVideo.videoHeight || 720;
    if (sw > 0 && sh > 0) {
      const targetW = Math.min(1280, sw);
      const targetH = Math.round((targetW * sh) / sw);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    }

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (screenVideo.readyState >= 2) {
      ctx.drawImage(screenVideo, 0, 0, canvas.width, canvas.height);
    }

    // Shrink teacher's camera into the bottom-right corner of the shared screen
    if (
      cameraTrack &&
      cameraTrack.enabled &&
      cameraTrack.readyState === "live" &&
      camVideo.readyState >= 2
    ) {
      const pipW = Math.max(180, Math.round(canvas.width * 0.2));
      const pipH = Math.round((pipW * 9) / 16);
      const margin = Math.max(14, Math.round(canvas.width * 0.015));
      const x = canvas.width - pipW - margin;
      const y = canvas.height - pipH - margin;
      const radius = 12;

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.roundRect(x, y, pipW, pipH, radius);
      ctx.fillStyle = "#020617";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, pipW, pipH, radius);
      ctx.clip();
      ctx.drawImage(camVideo, x, y, pipW, pipH);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, pipW, pipH, radius);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.stroke();
      ctx.restore();
    }
  };

  const intervalId = window.setInterval(drawFrame, 42);
  const outStream = canvas.captureStream(24);
  const track = outStream.getVideoTracks()[0];
  if (track && "contentHint" in track) {
    track.contentHint = "detail";
  }

  return {
    track,
    cleanup: () => {
      window.clearInterval(intervalId);
      screenVideo.srcObject = null;
      camVideo.srcObject = null;
      hostEl.remove();
      track.stop();
    },
  };
}

function createSilentAudioTrack(): {
  track: MediaStreamTrack;
  cleanup: () => void;
} {
  const audioCtx = new AudioContext();
  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  gain.gain.value = 0;
  const dst = audioCtx.createMediaStreamDestination();
  oscillator.connect(gain);
  gain.connect(dst);
  oscillator.start();
  const track = dst.stream.getAudioTracks()[0];
  track.enabled = false;
  return {
    track,
    cleanup: () => {
      try {
        oscillator.stop();
        audioCtx.close().catch(() => {});
      } catch {
        // Ignore already closed
      }
    },
  };
}

function VideoTile({
  stream,
  muted,
  fullName,
  role,
  isSelf,
  micOn,
  camOn,
  screenSharing,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  fullName: string;
  role: UserRole;
  isSelf?: boolean;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isTileFullscreen, setIsTileFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsTileFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === containerRef.current) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen permission error
    }
  }

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.play().catch(() => {});
    }
  }, [stream]);

  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  const showPlaceholder = !stream || (!camOn && !screenSharing);

  return (
    <div
      ref={containerRef}
      className={`relative rounded-2xl overflow-hidden bg-slate-950 border ${
        screenSharing
          ? "border-amber-400/80 ring-2 ring-amber-400/25"
          : role === "teacher"
            ? "border-indigo-500/40 ring-1 ring-white/10"
            : "border-slate-700"
      } w-full flex-1 min-h-0 flex items-center justify-center shadow-2xl`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`w-full h-full object-contain bg-black ${
          showPlaceholder ? "opacity-0" : "opacity-100"
        }`}
      />

      {showPlaceholder ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900">
          <div
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-white font-bold text-xl sm:text-2xl shadow-md ${
              role === "teacher" ? "bg-indigo-600" : "bg-emerald-600"
            }`}
          >
            {initials || "U"}
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-200">
            {fullName}
          </p>
          <span className="text-xs text-slate-400 mt-0.5">
            Camera đang tắt
          </span>
        </div>
      ) : null}

      {/* Top badges & fullscreen action */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold backdrop-blur-md ${
              role === "teacher"
                ? "bg-indigo-600/90 text-white"
                : "bg-emerald-600/90 text-white"
            }`}
          >
            {role === "teacher" ? "Giáo viên" : "Học sinh"}
          </span>
          {screenSharing ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" />
              Đang chia sẻ màn hình
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 backdrop-blur-md border border-white/15 text-white text-[11px] font-semibold transition cursor-pointer"
          title={isTileFullscreen ? "Thu gọn" : "Phóng toàn màn hình"}
        >
          {isTileFullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Thu gọn</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Toàn màn hình</span>
            </>
          )}
        </button>
      </div>

      {/* Bottom name & mic status */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-xs text-white text-xs font-medium truncate">
          {fullName} {isSelf ? "(Bạn)" : ""}
        </span>

        <div
          className={`p-1.5 rounded-lg backdrop-blur-xs ${
            micOn
              ? "bg-slate-950/70 text-emerald-400"
              : "bg-red-600/90 text-white"
          }`}
        >
          {micOn ? (
            <Mic className="w-3.5 h-3.5" />
          ) : (
            <MicOff className="w-3.5 h-3.5" />
          )}
        </div>
      </div>
    </div>
  );
}

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (
      domain: string,
      options: Record<string, unknown>
    ) => {
      dispose: () => void;
    };
  }
}

function RemoteAudioSink({
  stream,
  onAutoplayBlocked,
}: {
  stream: MediaStream | null;
  onAutoplayBlocked?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (!stream) return;

    el.muted = false;
    el.volume = 1;

    const tryPlay = () => {
      el.play().catch(() => {
        onAutoplayBlocked?.();
      });
    };

    el.play().catch(() => {
      onAutoplayBlocked?.();
      // Retry playback on the next user gesture if browser autoplay policy blocked it
      window.addEventListener("pointerdown", tryPlay, { once: true });
      window.addEventListener("keydown", tryPlay, { once: true });
    });

    stream.addEventListener("addtrack", tryPlay);

    return () => {
      stream.removeEventListener("addtrack", tryPlay);
      window.removeEventListener("pointerdown", tryPlay);
      window.removeEventListener("keydown", tryPlay);
    };
  }, [onAutoplayBlocked, stream]);
  return (
    <audio
      ref={audioRef}
      data-remote-audio="true"
      autoPlay
      playsInline
      className="sr-only"
    />
  );
}

export function VirtualClassroom({
  classId,
  classNameTitle,
  classCode,
  roomKey,
  teacherInfo,
  roster,
  initialAttendance,
  initialSharedWorks,
  profile,
  initialMessages,
  backHref,
}: {
  classId: string;
  classNameTitle: string;
  classCode: string;
  roomKey: string;
  teacherInfo: { id: string; full_name: string; email: string };
  roster: RosterStudent[];
  initialAttendance: AttendanceRecord[];
  initialSharedWorks: SharedWorkItem[];
  profile: UserProfile;
  initialMessages: ClassMessageRow[];
  backHref: string;
}) {
  const isTeacher = profile.role === "teacher";
  const peerId = useMemo(() => crypto.randomUUID(), []);
  const supabase = useMemo(() => createClient(), []);

  const [engineMode, setEngineMode] = useState<
    "simulation" | "webrtc" | "jitsi"
  >("simulation");
  const isWebRtcActive = engineMode !== "jitsi";
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [audioAutoplayBlocked, setAudioAutoplayBlocked] = useState(false);
  const [micSpeaking, setMicSpeaking] = useState(false);

  // Local media controls state
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(isTeacher);
  const [permittedStudents, setPermittedStudents] = useState<
    Record<string, boolean>
  >({});
  const [camOn, setCamOn] = useState(isTeacher);
  const [screenSharing, setScreenSharing] = useState(false);
  const [usingSyntheticVideo, setUsingSyntheticVideo] = useState(false);
  const usingSyntheticAudioRef = useRef(false);
  const camOnRef = useRef(camOn);
  const screenSharingRef = useRef(screenSharing);
  const handleEnableMicRef = useRef<() => Promise<void>>(async () => {});
  const handleRevokeMicRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    camOnRef.current = camOn;
  }, [camOn]);

  useEffect(() => {
    screenSharingRef.current = screenSharing;
  }, [screenSharing]);

  // Presence & remote streams
  const [peers, setPeers] = useState<Record<string, PeerPresence>>({});
  const [remoteStreams, setRemoteStreams] = useState<
    Record<string, RemotePeerMedia>
  >({});

  // Chat state
  const [chatOpen, setChatOpen] = useState(true);
  const [messages, setMessages] = useState<ClassMessageRow[]>(initialMessages);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatOpenRef = useRef(chatOpen);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
  }, [chatOpen]);

  // Live microphone input level indicator when micOn is true
  useEffect(() => {
    if (!micOn || !localStream || usingSyntheticAudioRef.current) {
      return;
    }
    const audioTrack = localStream.getAudioTracks()[0];
    if (!audioTrack || audioTrack.readyState !== "live") {
      return;
    }

    let audioCtx: AudioContext | null = null;
    let intervalId: number | null = null;

    try {
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(
        new MediaStream([audioTrack])
      );
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      intervalId = window.setInterval(() => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        setMicSpeaking(avg > 6);
      }, 120);
    } catch {
      // Ignore Web Audio API errors
    }

    return () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      audioCtx?.close().catch(() => {});
      setMicSpeaking(false);
    };
  }, [localStream, micOn]);

  // Recording & Save Link Modals (Teacher)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordingTitle, setRecordingTitle] = useState("");
  const [savingRecording, setSavingRecording] = useState(false);
  const [recordingNotice, setRecordingNotice] = useState<string | null>(null);
  const [showSaveLinkModal, setShowSaveLinkModal] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [savingLink, setSavingLink] = useState(false);

  // Mutable refs for WebRTC lifecycle
  const channelRef = useRef<RealtimeChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenPipCleanupRef = useRef<(() => void) | null>(null);
  const syntheticCleanupRef = useRef<(() => void)[]>([]);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStreamCleanupRef = useRef<(() => void) | null>(null);

  // Jitsi container ref
  const jitsiContainerRef = useRef<HTMLDivElement | null>(null);

  // Scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatOpen]);

  // Mark class as live when teacher enters
  useEffect(() => {
    if (!isTeacher) return;
    setClassLiveStatusAction(classId, true).catch(() => {});
  }, [classId, isTeacher]);

  const broadcastPresenceState = useCallback(
    async (next: {
      micOn: boolean;
      camOn: boolean;
      screenSharing: boolean;
    }) => {
      if (!channelRef.current) return;
      try {
        await channelRef.current.track({
          peerId,
          userId: profile.id,
          fullName: profile.full_name,
          role: profile.role,
          micOn: next.micOn,
          camOn: next.camOn,
          screenSharing: next.screenSharing,
        } satisfies PeerPresence);
      } catch {
        // Ignore transient presence error
      }
    },
    [peerId, profile.full_name, profile.id, profile.role]
  );

  const closePeerConnection = useCallback((remotePeerId: string) => {
    const pc = pcsRef.current.get(remotePeerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onnegotiationneeded = null;
      pc.close();
      pcsRef.current.delete(remotePeerId);
    }
    makingOfferRef.current.delete(remotePeerId);
    pendingIceRef.current.delete(remotePeerId);
    setRemoteStreams((prev) => {
      if (!prev[remotePeerId]) return prev;
      const copy = { ...prev };
      delete copy[remotePeerId];
      return copy;
    });
  }, []);

  const getOrCreatePeerConnection = useCallback(
    (remotePeerId: string, shouldInitiateOffer: boolean): RTCPeerConnection => {
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: ICE_SERVERS,
        bundlePolicy: "max-bundle",
        iceCandidatePoolSize: 4,
      });
      pcsRef.current.set(remotePeerId, pc);

      // Attach local audio & video tracks with low-latency encoding params
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          const sender = pc.addTrack(track, stream);
          optimizeSenderParams(sender);
        });
      }

      pc.ontrack = (event) => {
        try {
          const receiver = event.receiver as RTCRtpReceiver & {
            playoutDelayHint?: number;
          };
          if (receiver && "playoutDelayHint" in receiver) {
            receiver.playoutDelayHint = 0.05;
          }
        } catch {
          // Ignore unsupported playoutDelayHint
        }
        const [inboundStream] = event.streams;
        if (inboundStream) {
          setRemoteStreams((prev) => ({
            ...prev,
            [remotePeerId]: { peerId: remotePeerId, stream: inboundStream },
          }));
        } else {
          setRemoteStreams((prev) => {
            const current = prev[remotePeerId]?.stream ?? new MediaStream();
            current.addTrack(event.track);
            return {
              ...prev,
              [remotePeerId]: { peerId: remotePeerId, stream: current },
            };
          });
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && channelRef.current) {
          channelRef.current.send({
            type: "broadcast",
            event: "webrtc-ice",
            payload: {
              from: peerId,
              to: remotePeerId,
              candidate: event.candidate.toJSON(),
            },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") {
          setMediaNotice(
            "Kết nối âm thanh trực tiếp (WebRTC P2P) bị mạng/firewall chặn — bạn có thể chuyển sang tab Jitsi Meet ở góc trên để nói chuyện ổn định."
          );
          closePeerConnection(remotePeerId);
        } else if (pc.connectionState === "closed") {
          closePeerConnection(remotePeerId);
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === "failed" && typeof pc.restartIce === "function") {
          pc.restartIce();
        }
      };

      pc.onnegotiationneeded = async () => {
        if (!channelRef.current || makingOfferRef.current.get(remotePeerId)) {
          return;
        }
        try {
          makingOfferRef.current.set(remotePeerId, true);
          const offer = await pc.createOffer();
          if (pc.signalingState !== "stable") return;
          await pc.setLocalDescription(offer);
          channelRef.current.send({
            type: "broadcast",
            event: "webrtc-sdp",
            payload: {
              from: peerId,
              to: remotePeerId,
              description: pc.localDescription,
            },
          });
        } catch {
          // Ignore transient negotiation race
        } finally {
          makingOfferRef.current.set(remotePeerId, false);
        }
      };

      const sendInitialOffer = async () => {
        if (!channelRef.current) return;
        try {
          makingOfferRef.current.set(remotePeerId, true);
          const offer = await pc.createOffer();
          if (pc.signalingState !== "stable") return;
          await pc.setLocalDescription(offer);
          channelRef.current.send({
            type: "broadcast",
            event: "webrtc-sdp",
            payload: {
              from: peerId,
              to: remotePeerId,
              description: pc.localDescription,
            },
          });
        } catch {
          // Ignore transient negotiation race
        } finally {
          makingOfferRef.current.set(remotePeerId, false);
        }
      };

      if (shouldInitiateOffer) {
        sendInitialOffer();
      }

      return pc;
    },
    [closePeerConnection, peerId]
  );

  // Initialize WebRTC + Supabase Realtime Room
  useEffect(() => {
    if (!isWebRtcActive) return;

    let cancelled = false;

    async function initRoom() {
      let videoTrack: MediaStreamTrack | null = null;
      let audioTrack: MediaStreamTrack | null = null;
      let initialCamOn = isTeacher;
      let initialMicOn = isTeacher;
      let syntheticVideo = false;
      let syntheticAudio = false;

      if (isTeacher) {
        // Teacher: Try camera + voice-optimized mic
        try {
          const media = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: VOICE_AUDIO_CONSTRAINTS,
          });
          videoTrack = media.getVideoTracks()[0] ?? null;
          audioTrack = media.getAudioTracks()[0] ?? null;
          cameraTrackRef.current = videoTrack;
        } catch {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: VOICE_AUDIO_CONSTRAINTS,
            });
            audioTrack = audioOnly.getAudioTracks()[0] ?? null;
            setMediaNotice(
              "Camera đang được dùng bởi ứng dụng khác hoặc chưa sẵn sàng — đã vào phòng ở chế độ Âm thanh + Chia sẻ màn hình."
            );
          } catch {
            setMediaNotice(
              "Không tìm thấy Camera/Mic khả dụng — đã vào phòng ở chế độ Xem, Chat & Chia sẻ màn hình."
            );
          }
        }
      } else {
        // Student: Audio-only (no camera requested or shared)
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: VOICE_AUDIO_CONSTRAINTS,
          });
          audioTrack = audioOnly.getAudioTracks()[0] ?? null;
        } catch {
          // Student can still listen, view board, and chat without mic permission
        }
      }

      if (cancelled) {
        videoTrack?.stop();
        audioTrack?.stop();
        return;
      }

      if (!videoTrack) {
        const synth = createSyntheticVideoTrack(
          profile.full_name,
          profile.role
        );
        videoTrack = synth.track;
        syntheticCleanupRef.current.push(synth.stopAnimation);
        initialCamOn = false;
        syntheticVideo = true;
      }

      if (!audioTrack) {
        const silent = createSilentAudioTrack();
        audioTrack = silent.track;
        syntheticCleanupRef.current.push(silent.cleanup);
        initialMicOn = false;
        syntheticAudio = true;
      } else {
        if ("contentHint" in audioTrack) {
          audioTrack.contentHint = "speech";
        }
        audioTrack.enabled = initialMicOn;
      }

      usingSyntheticAudioRef.current = syntheticAudio;
      const combinedStream = new MediaStream([videoTrack, audioTrack]);
      localStreamRef.current = combinedStream;
      setLocalStream(combinedStream);
      setCamOn(initialCamOn);
      setMicOn(initialMicOn);
      setUsingSyntheticVideo(syntheticVideo);

      // Step 3: Connect to Supabase Realtime Channel
      const channel = supabase.channel(`classroom-rtc:${classId}`, {
        config: {
          broadcast: { self: false },
          presence: { key: peerId },
        },
      });
      channelRef.current = channel;

      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<PeerPresence>();
        const nextPeers: Record<string, PeerPresence> = {};

        Object.entries(state).forEach(([key, presences]) => {
          const latest = presences[presences.length - 1];
          if (latest && key !== peerId) {
            nextPeers[key] = latest;
          }
        });

        setPeers(nextPeers);

        // Clean up departed peers
        Array.from(pcsRef.current.keys()).forEach((existingId) => {
          if (!nextPeers[existingId]) {
            closePeerConnection(existingId);
          }
        });

        // Deterministic offer initiation: peer with lexicographically greater peerId initiates
        Object.keys(nextPeers).forEach((remoteId) => {
          if (!pcsRef.current.has(remoteId) && peerId > remoteId) {
            getOrCreatePeerConnection(remoteId, true);
          }
        });
      });

      channel.on("broadcast", { event: "webrtc-sdp" }, async ({ payload }) => {
        if (!payload || payload.to !== peerId) return;
        const remoteId = String(payload.from);
        const description = payload.description as RTCSessionDescriptionInit;
        if (!description) return;

        const pc = getOrCreatePeerConnection(remoteId, false);
        const polite = peerId < remoteId;
        const offerCollision =
          description.type === "offer" &&
          (makingOfferRef.current.get(remoteId) ||
            pc.signalingState !== "stable");

        if (offerCollision && !polite) {
          return;
        }

        try {
          await pc.setRemoteDescription(new RTCSessionDescription(description));

          // Flush queued ICE candidates
          const queued = pendingIceRef.current.get(remoteId) ?? [];
          pendingIceRef.current.delete(remoteId);
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }

          if (description.type === "offer") {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            channel.send({
              type: "broadcast",
              event: "webrtc-sdp",
              payload: {
                from: peerId,
                to: remoteId,
                description: pc.localDescription,
              },
            });
          }
        } catch {
          // Ignore transient SDP error
        }
      });

      channel.on("broadcast", { event: "webrtc-ice" }, async ({ payload }) => {
        if (!payload || payload.to !== peerId || !payload.candidate) return;
        const remoteId = String(payload.from);
        const pc = pcsRef.current.get(remoteId);

        if (!pc || !pc.remoteDescription) {
          const existingQueue = pendingIceRef.current.get(remoteId) ?? [];
          existingQueue.push(payload.candidate as RTCIceCandidateInit);
          pendingIceRef.current.set(remoteId, existingQueue);
          return;
        }

        try {
          await pc.addIceCandidate(
            new RTCIceCandidate(payload.candidate as RTCIceCandidateInit)
          );
        } catch {
          // Ignore late ICE candidate
        }
      });

      channel.on("broadcast", { event: "chat-message" }, ({ payload }) => {
        const incoming = payload?.message as ClassMessageRow | undefined;
        if (!incoming) return;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [...prev, incoming];
        });
        if (!chatOpenRef.current) {
          setUnreadCount((c) => c + 1);
        }
      });

      channel.on("broadcast", { event: "mic-permission" }, ({ payload }) => {
        const targetId = String(payload?.studentId ?? "");
        const allowed = Boolean(payload?.allowed);
        if (!targetId) return;

        if (targetId === "ALL") {
          setPermittedStudents({});
          if (!isTeacher) {
            if (allowed) {
              handleEnableMicRef.current();
              setMediaNotice("🎤 Giáo viên đã bật Mic cho bạn!");
            } else {
              handleRevokeMicRef.current();
              setMediaNotice("🔇 Giáo viên đã tắt & khóa Mic cả lớp.");
            }
          }
          return;
        }

        setPermittedStudents((prev) => ({ ...prev, [targetId]: allowed }));
        if (!isTeacher && targetId === profile.id) {
          if (allowed) {
            handleEnableMicRef.current();
            setMediaNotice(
              "🎤 Giáo viên đã cho phép & bật Mic của bạn — bạn có thể nói ngay!"
            );
          } else {
            handleRevokeMicRef.current();
            setMediaNotice("🔇 Giáo viên đã tắt & khóa Mic của bạn.");
          }
        }
      });

      channel.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            peerId,
            userId: profile.id,
            fullName: profile.full_name,
            role: profile.role,
            micOn: initialMicOn,
            camOn: initialCamOn,
            screenSharing: false,
          } satisfies PeerPresence);
        }
      });
    }

    const activePcs = pcsRef.current;
    const activeMakingOffer = makingOfferRef.current;
    const activePendingIce = pendingIceRef.current;

    initRoom();

    return () => {
      cancelled = true;
      activePcs.forEach((pc) => pc.close());
      activePcs.clear();
      activeMakingOffer.clear();
      activePendingIce.clear();
      setRemoteStreams({});
      setPeers({});

      if (screenPipCleanupRef.current) {
        screenPipCleanupRef.current();
        screenPipCleanupRef.current = null;
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      cameraTrackRef.current?.stop();
      cameraTrackRef.current = null;

      syntheticCleanupRef.current.forEach((fn) => fn());
      syntheticCleanupRef.current = [];

      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [
    classId,
    closePeerConnection,
    isTeacher,
    isWebRtcActive,
    getOrCreatePeerConnection,
    peerId,
    profile.full_name,
    profile.id,
    profile.role,
    supabase,
  ]);

  // Jitsi Meet API mode loader
  useEffect(() => {
    if (engineMode !== "jitsi") return;

    let apiInstance: { dispose: () => void } | null = null;
    let cancelled = false;

    const mountJitsi = () => {
      if (
        cancelled ||
        !jitsiContainerRef.current ||
        !window.JitsiMeetExternalAPI
      ) {
        return;
      }
      jitsiContainerRef.current.innerHTML = "";
      apiInstance = new window.JitsiMeetExternalAPI("meet.jit.si", {
        roomName: `LearnAI_${classCode}_${roomKey}`,
        parentNode: jitsiContainerRef.current,
        width: "100%",
        height: "100%",
        userInfo: {
          displayName: `${profile.full_name} (${
            isTeacher ? "Giáo viên" : "Học sinh"
          })`,
          email: profile.email,
        },
        configOverwrite: {
          prejoinPageEnabled: false,
          startWithAudioMuted: !isTeacher,
          startWithVideoMuted: !isTeacher,
          disableDeepLinking: true,
        },
      });
    };

    if (window.JitsiMeetExternalAPI) {
      mountJitsi();
    } else {
      const script = document.createElement("script");
      script.src = "https://meet.jit.si/external_api.js";
      script.async = true;
      script.onload = mountJitsi;
      document.body.appendChild(script);
    }

    return () => {
      cancelled = true;
      apiInstance?.dispose();
    };
  }, [
    classCode,
    engineMode,
    isTeacher,
    profile.email,
    profile.full_name,
    roomKey,
  ]);

  // Toggle Microphone (students start muted by default and can unmute anytime to speak)
  async function handleToggleMic() {
    const stream = localStreamRef.current;
    if (!stream) return;

    const nextMic = !micOn;
    if (nextMic) {
      await handleEnableMic();
      return;
    }

    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = false;
    }
    setMicOn(false);
    await broadcastPresenceState({
      micOn: false,
      camOn,
      screenSharing,
    });
  }

  // Automatically enable Microphone when teacher permits / student unmutes
  async function handleEnableMic() {
    const stream = localStreamRef.current;
    if (!stream) return;

    let audioTrack = stream.getAudioTracks()[0];
    if (
      (!audioTrack ||
        usingSyntheticAudioRef.current ||
        audioTrack.readyState === "ended") &&
      typeof navigator !== "undefined" &&
      navigator.mediaDevices
    ) {
      try {
        const audioMedia = await navigator.mediaDevices.getUserMedia({
          audio: VOICE_AUDIO_CONSTRAINTS,
        });
        const acquired = audioMedia.getAudioTracks()[0];
        if (acquired) {
          if ("contentHint" in acquired) {
            acquired.contentHint = "speech";
          }
          const oldAudio = stream.getAudioTracks()[0];
          if (oldAudio) {
            stream.removeTrack(oldAudio);
            oldAudio.stop();
          }
          stream.addTrack(acquired);
          audioTrack = acquired;
          usingSyntheticAudioRef.current = false;

          for (const pc of pcsRef.current.values()) {
            const audioSender =
              pc.getSenders().find((s) => s.track?.kind === "audio") ??
              pc
                .getTransceivers()
                .find(
                  (t) =>
                    t.sender.track?.kind === "audio" ||
                    t.receiver.track?.kind === "audio"
                )?.sender;
            if (audioSender) {
              await audioSender.replaceTrack(acquired).catch(() => {});
            } else {
              pc.addTrack(acquired, stream);
            }
          }
        }
      } catch {
        setMediaNotice(
          "Không thể truy cập Micro. Hãy cấp quyền Micro cho trình duyệt (biểu tượng ổ khóa trên thanh địa chỉ) rồi bấm Bật Mic lại."
        );
      }
    }

    if (audioTrack && !usingSyntheticAudioRef.current) {
      audioTrack.enabled = true;
      setMicOn(true);
      await broadcastPresenceState({
        micOn: true,
        camOn: camOnRef.current,
        screenSharing: screenSharingRef.current,
      });
    } else {
      setMicOn(false);
    }
  }

  // Mute student mic when teacher explicitly toggles it off
  async function handleRevokeMic() {
    if (isTeacher) return;
    const stream = localStreamRef.current;
    const audioTrack = stream?.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = false;
    }
    setMicOn(false);
    await broadcastPresenceState({
      micOn: false,
      camOn: camOnRef.current,
      screenSharing: screenSharingRef.current,
    });
  }

  useEffect(() => {
    handleEnableMicRef.current = handleEnableMic;
    handleRevokeMicRef.current = handleRevokeMic;
  });

  function broadcastMicPermission(
    studentId: string | "ALL",
    allowed: boolean
  ) {
    if (!isTeacher) return;
    if (studentId === "ALL") {
      setPermittedStudents({});
    } else {
      setPermittedStudents((prev) => ({ ...prev, [studentId]: allowed }));
    }
    channelRef.current?.send({
      type: "broadcast",
      event: "mic-permission",
      payload: { studentId, allowed },
    });
  }

  // Toggle Camera (Teacher only)
  async function handleToggleCam() {
    if (!isTeacher) return;
    const stream = localStreamRef.current;
    if (!stream) return;

    // If started with synthetic canvas video, try acquiring real webcam now
    if (usingSyntheticVideo && !camOn) {
      try {
        const camMedia = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const realTrack = camMedia.getVideoTracks()[0];
        if (realTrack) {
          cameraTrackRef.current = realTrack;
          const oldVideo = stream.getVideoTracks()[0];
          if (oldVideo) {
            stream.removeTrack(oldVideo);
            oldVideo.stop();
          }
          stream.addTrack(realTrack);
          pcsRef.current.forEach((pc) => {
            const sender = pc
              .getSenders()
              .find((s) => s.track?.kind === "video");
            sender?.replaceTrack(realTrack).catch(() => {});
          });
          setUsingSyntheticVideo(false);
          setCamOn(true);
          setLocalStream(new MediaStream(stream.getTracks()));
          await broadcastPresenceState({
            micOn,
            camOn: true,
            screenSharing,
          });
          return;
        }
      } catch {
        setMediaNotice(
          "Không thể bật Camera (thiết bị đang được cửa sổ khác sử dụng hoặc chưa cấp quyền)."
        );
        return;
      }
    }

    const nextCam = !camOn;
    if (screenSharing && cameraTrackRef.current) {
      cameraTrackRef.current.enabled = nextCam;
      setCamOn(nextCam);
      await broadcastPresenceState({
        micOn,
        camOn: nextCam,
        screenSharing,
      });
      return;
    }

    const tracks = stream.getVideoTracks();
    if (tracks.length === 0) return;
    tracks.forEach((t) => {
      t.enabled = nextCam;
    });
    setCamOn(nextCam);
    await broadcastPresenceState({
      micOn,
      camOn: nextCam,
      screenSharing,
    });
  }

  // Toggle Screen Share (Teacher camera automatically shrinks into corner of shared screen)
  const stopScreenShare = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream) return;

    if (screenPipCleanupRef.current) {
      screenPipCleanupRef.current();
      screenPipCleanupRef.current = null;
    }

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }

    let fallbackVideoTrack = cameraTrackRef.current;
    if (!fallbackVideoTrack || fallbackVideoTrack.readyState === "ended") {
      const synth = createSyntheticVideoTrack(profile.full_name, profile.role);
      fallbackVideoTrack = synth.track;
      syntheticCleanupRef.current.push(synth.stopAnimation);
    }

    stream.getVideoTracks().forEach((t) => stream.removeTrack(t));
    stream.addTrack(fallbackVideoTrack);

    pcsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      sender?.replaceTrack(fallbackVideoTrack!).catch(() => {});
    });

    setScreenSharing(false);
    setLocalStream(new MediaStream(stream.getTracks()));
    await broadcastPresenceState({
      micOn,
      camOn,
      screenSharing: false,
    });
  }, [broadcastPresenceState, camOn, micOn, profile.full_name, profile.role]);

  async function handleToggleScreenShare() {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      const rawScreenTrack = displayStream.getVideoTracks()[0];
      if (!rawScreenTrack || !localStreamRef.current) return;
      if ("contentHint" in rawScreenTrack) {
        rawScreenTrack.contentHint = "detail";
      }

      screenStreamRef.current = displayStream;
      rawScreenTrack.onended = () => {
        stopScreenShare();
      };

      const hasLiveCam =
        isTeacher &&
        Boolean(cameraTrackRef.current) &&
        cameraTrackRef.current?.enabled &&
        cameraTrackRef.current?.readyState === "live";

      let outgoingTrack: MediaStreamTrack = rawScreenTrack;
      if (hasLiveCam) {
        const pip = createScreenWithCameraPipTrack(
          displayStream,
          cameraTrackRef.current
        );
        screenPipCleanupRef.current = pip.cleanup;
        outgoingTrack = pip.track;
      }

      const stream = localStreamRef.current;
      stream.getVideoTracks().forEach((t) => stream.removeTrack(t));
      stream.addTrack(outgoingTrack);

      pcsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          sender
            .replaceTrack(outgoingTrack)
            .then(() => optimizeSenderParams(sender))
            .catch(() => {});
        }
      });

      setScreenSharing(true);
      setLocalStream(new MediaStream(stream.getTracks()));
      await broadcastPresenceState({
        micOn,
        camOn,
        screenSharing: true,
      });
    } catch {
      // User cancelled screen picker
    }
  }

  // Start / Stop Recording (Teacher)
  async function handleStartRecording() {
    setRecordingNotice(null);
    try {
      // Capture screen/tab or fallback to current local stream
      let captureStream: MediaStream;
      let ownsDisplayTracks = false;

      if (screenPipCleanupRef.current) {
        screenPipCleanupRef.current();
        screenPipCleanupRef.current = null;
      }
      if (screenStreamRef.current) {
        captureStream = new MediaStream([
          ...screenStreamRef.current.getVideoTracks(),
          ...(localStreamRef.current?.getAudioTracks() ?? []),
        ]);
      } else {
        try {
          const display = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          ownsDisplayTracks = true;
          const tracks = [
            ...display.getVideoTracks(),
            ...display.getAudioTracks(),
          ];
          const micTrack = localStreamRef.current?.getAudioTracks()[0];
          if (micTrack && display.getAudioTracks().length === 0) {
            tracks.push(micTrack);
          }
          captureStream = new MediaStream(tracks);
          display.getVideoTracks()[0].onended = () => {
            if (recorderRef.current?.state === "recording") {
              recorderRef.current.stop();
            }
          };
          recordStreamCleanupRef.current = () => {
            display.getTracks().forEach((t) => t.stop());
          };
        } catch {
          if (!localStreamRef.current) return;
          captureStream = localStreamRef.current;
        }
      }

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";

      const recorder = new MediaRecorder(captureStream, { mimeType });
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (recordTimerRef.current !== null) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        if (ownsDisplayTracks && recordStreamCleanupRef.current) {
          recordStreamCleanupRef.current();
          recordStreamCleanupRef.current = null;
        }
        setIsRecording(false);
        const blob = new Blob(recordedChunksRef.current, {
          type: "video/webm",
        });
        if (blob.size > 0) {
          setRecordedBlob(blob);
          setRecordingTitle(
            `Bản ghi buổi học ${classNameTitle} — ${new Date().toLocaleDateString(
              "vi-VN"
            )}`
          );
        }
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMediaNotice("Không thể khởi tạo ghi hình buổi học trên trình duyệt này.");
    }
  }

  function handleStopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }

  async function handleUploadRecording() {
    if (!recordedBlob || !recordingTitle.trim()) return;
    setSavingRecording(true);
    setRecordingNotice(null);

    try {
      const fileName = `recording-${Date.now()}.webm`;
      const storagePath = `${classId}/${crypto.randomUUID()}-${fileName}`;

      const { error: uploadErr } = await supabase.storage
        .from("class-materials")
        .upload(storagePath, recordedBlob, {
          contentType: "video/webm",
          upsert: false,
        });

      if (uploadErr) {
        setRecordingNotice(`Lỗi tải bản ghi: ${uploadErr.message}`);
        setSavingRecording(false);
        return;
      }

      const res = await registerUploadedMaterialAction({
        classId,
        title: recordingTitle.trim(),
        description: "Bản ghi tự động từ Phòng học trực tuyến",
        materialType: "recording",
        storagePath,
        fileName,
        fileSize: recordedBlob.size,
      });

      if (res.error) {
        setRecordingNotice(res.error);
      } else {
        setRecordedBlob(null);
        setMediaNotice(
          "Đã lưu bản ghi buổi học vào Kho tài liệu lớp! Học sinh có thể xem lại ngay."
        );
      }
    } catch (err) {
      setRecordingNotice(
        err instanceof Error ? err.message : "Không thể lưu bản ghi."
      );
    } finally {
      setSavingRecording(false);
    }
  }

  async function handleSaveExternalRecordingLink(e: React.FormEvent) {
    e.preventDefault();
    if (!linkTitle.trim() || !linkUrl.trim()) return;
    setSavingLink(true);

    const fd = new FormData();
    fd.set("class_id", classId);
    fd.set("title", linkTitle.trim());
    fd.set("file_url", linkUrl.trim());
    fd.set("material_type", "recording");
    fd.set("description", "Link bản ghi buổi học trực tuyến");

    const res = await createMaterialLinkAction({}, fd);
    setSavingLink(false);

    if (res.error) {
      setRecordingNotice(res.error);
    } else {
      setShowSaveLinkModal(false);
      setLinkTitle("");
      setLinkUrl("");
      setMediaNotice(
        "Đã lưu link bản ghi buổi học vào Kho tài liệu lớp thành công!"
      );
    }
  }

  // Send In-Class Chat Message
  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const content = chatInput.trim();
    if (!content || sendingChat) return;

    setSendingChat(true);
    setChatInput("");

    const { data, error } = await supabase
      .from("class_messages")
      .insert({
        class_id: classId,
        sender_id: profile.id,
        sender_name: profile.full_name,
        sender_role: profile.role,
        content,
      })
      .select("*")
      .single();

    setSendingChat(false);

    if (!error && data) {
      setMessages((prev) =>
        prev.some((m) => m.id === data.id) ? prev : [...prev, data]
      );
      channelRef.current?.send({
        type: "broadcast",
        event: "chat-message",
        payload: { message: data },
      });
    }
  }

  async function handleEndClassForAll() {
    if (isTeacher) {
      await setClassLiveStatusAction(classId, false);
    }
    window.location.href = backHref;
  }

  const peerList = Object.values(peers);
  const totalParticipants = 1 + peerList.length;

  const formatDuration = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <div className="h-dvh overflow-hidden bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Room Header */}
      <header className="h-14 px-3 sm:px-5 border-b border-slate-800 bg-slate-900/90 backdrop-blur-md flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={backHref}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition shrink-0"
            title="Quay lại trang lớp học"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="hidden xl:flex items-center pr-3 border-r border-slate-800 shrink-0">
            <BrandLogo href="/gioi-thieu" size="sm" theme="dark" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[11px] font-semibold whitespace-nowrap shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                TRỰC TUYẾN
              </span>
              <h1 className="font-bold text-sm sm:text-base text-white truncate">
                {classNameTitle}
              </h1>
            </div>
            <p className="text-xs text-slate-400 truncate">
              Mã lớp: <span className="font-mono text-slate-300">{classCode}</span>{" "}
              • {totalParticipants} người trong phòng
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Engine Mode Switcher */}
          <div className="inline-flex rounded-xl bg-slate-800 p-1 border border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setEngineMode("simulation")}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                engineMode === "simulation"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Mô phỏng Lớp học
            </button>
            <button
              type="button"
              onClick={() => setEngineMode("webrtc")}
              className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                engineMode === "webrtc"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Video WebRTC
            </button>
            <button
              type="button"
              onClick={() => setEngineMode("jitsi")}
              className={`hidden sm:inline-block px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                engineMode === "jitsi"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Jitsi Meet
            </button>
          </div>

          {isTeacher ? (
            <button
              type="button"
              onClick={() => setShowSaveLinkModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Lưu link bản ghi</span>
            </button>
          ) : null}

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0">
            <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{totalParticipants}</span>
          </div>
        </div>
      </header>

      {audioAutoplayBlocked ? (
        <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-between gap-3">
          <span>
            🔊 Trình duyệt đang tạm chặn phát âm thanh từ lớp học — hãy bấm nút bên phải để nghe tiếng nói qua Mic!
          </span>
          <button
            type="button"
            onClick={() => {
              document
                .querySelectorAll<HTMLAudioElement>('audio[data-remote-audio="true"]')
                .forEach((el) => {
                  el.muted = false;
                  el.volume = 1;
                  el.play().catch(() => {});
                });
              setAudioAutoplayBlocked(false);
            }}
            className="px-3 py-1 rounded-lg bg-slate-950 text-white text-xs font-extrabold cursor-pointer shrink-0"
          >
            Bật loa lớp học ngay
          </button>
        </div>
      ) : null}

      {mediaNotice ? (
        <div className="bg-indigo-950/90 border-b border-indigo-800/70 px-4 py-2 text-xs text-indigo-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>{mediaNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setMediaNotice(null)}
            className="text-indigo-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Main Stage + Chat Sidebar */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-h-0 flex flex-col p-2.5 sm:p-3 overflow-y-auto lg:overflow-hidden">
          {engineMode === "simulation" ? (
            <>
              {/* Keep remote WebRTC voice audio playing in Classroom Simulation mode */}
              {peerList.map((peer) => (
                <RemoteAudioSink
                  key={peer.peerId}
                  stream={remoteStreams[peer.peerId]?.stream ?? null}
                  onAutoplayBlocked={() => setAudioAutoplayBlocked(true)}
                />
              ))}

              <ClassroomSimulationStage
                classId={classId}
                classNameTitle={classNameTitle}
                teacherInfo={teacherInfo}
                profile={profile}
                roster={roster}
                webrtcOnlineUserIds={peerList.map((p) => p.userId)}
                webrtcMicOnUserIds={peerList
                  .filter((p) => p.micOn)
                  .map((p) => p.userId)}
                initialAttendance={initialAttendance}
                initialSharedWorks={initialSharedWorks}
                micOn={micOn}
                onEnableMic={handleEnableMic}
                onDisableMic={handleRevokeMic}
                permittedStudents={permittedStudents}
                onBroadcastMicPermission={broadcastMicPermission}
              />
            </>
          ) : engineMode === "webrtc" ? (
            <div className="flex-1 min-h-0 flex flex-col w-full gap-2.5">
              {/* Keep remote WebRTC voice audio playing for all participants (students have no camera tile) */}
              {peerList.map((peer) => (
                <RemoteAudioSink
                  key={peer.peerId}
                  stream={remoteStreams[peer.peerId]?.stream ?? null}
                  onAutoplayBlocked={() => setAudioAutoplayBlocked(true)}
                />
              ))}

              {/* Teacher quick student mic control bar in Video WebRTC mode */}
              {isTeacher ? (
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                      Mic Học sinh:
                    </span>
                    {roster.map((st) => {
                      const peer = peerList.find((p) => p.userId === st.id);
                      const isAllowed = Boolean(permittedStudents[st.id]);
                      const isLiveMicOn = Boolean(peer?.micOn);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() =>
                            broadcastMicPermission(st.id, !isAllowed)
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            isLiveMicOn || isAllowed
                              ? "bg-emerald-600/90 hover:bg-emerald-500 text-white"
                              : "bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                          }`}
                          title={
                            isAllowed
                              ? "Bấm để tắt & khóa Mic học sinh này"
                              : "Bấm để cho phép & bật Mic học sinh này"
                          }
                        >
                          {isLiveMicOn || isAllowed ? (
                            <Mic className="w-3 h-3" />
                          ) : (
                            <MicOff className="w-3 h-3 text-slate-400" />
                          )}
                          <span>{st.full_name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Only show Teacher's Camera / Shared Screen (no student camera tiles) */}
              {isTeacher ? (
                <VideoTile
                  stream={localStream}
                  muted
                  fullName={profile.full_name}
                  role="teacher"
                  isSelf
                  micOn={micOn}
                  camOn={camOn}
                  screenSharing={screenSharing}
                />
              ) : (() => {
                const remoteTeachers = peerList.filter(
                  (p) => p.role === "teacher"
                );
                if (remoteTeachers.length === 0) {
                  return (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-12 text-center space-y-2">
                      <VideoOff className="w-8 h-8 text-slate-500 mx-auto" />
                      <p className="text-sm font-semibold text-slate-300">
                        Đang chờ Giáo viên ({teacherInfo.full_name}) bật Camera hoặc chia sẻ màn hình...
                      </p>
                      <p className="text-xs text-slate-500">
                        Khung hình lớp học chỉ hiển thị Camera của Giáo viên.
                      </p>
                    </div>
                  );
                }
                return remoteTeachers.map((teacherPeer) => (
                  <VideoTile
                    key={teacherPeer.peerId}
                    stream={remoteStreams[teacherPeer.peerId]?.stream ?? null}
                    fullName={teacherPeer.fullName}
                    role="teacher"
                    micOn={teacherPeer.micOn}
                    camOn={teacherPeer.camOn}
                    screenSharing={teacherPeer.screenSharing}
                  />
                ));
              })()}
            </div>
          ) : (
            <div className="flex-1 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 min-h-[480px]">
              <div ref={jitsiContainerRef} className="w-full h-full min-h-[480px]" />
            </div>
          )}
        </div>

        {/* In-Class Chat Drawer */}
        {chatOpen ? (
          <aside className="w-72 xl:w-80 border-l border-slate-800 bg-slate-900 flex flex-col shrink-0">
            <div className="h-12 px-4 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-400" />
                Chat trong lớp ({messages.length})
              </span>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-8">
                  Chưa có tin nhắn nào. Hãy gửi lời chào tới lớp học!
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.sender_id === profile.id;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[11px] font-semibold text-slate-400">
                          {msg.sender_name}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                            msg.sender_role === "teacher"
                              ? "bg-indigo-500/20 text-indigo-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {msg.sender_role === "teacher" ? "GV" : "HS"}
                        </span>
                      </div>

                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          isMine
                            ? "bg-indigo-600 text-white rounded-br-sm"
                            : "bg-slate-800 text-slate-100 rounded-bl-sm"
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-3 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Nhập tin nhắn trao đổi..."
                maxLength={1000}
                className="flex-1 rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-800 disabled:text-slate-600 text-white transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </aside>
        ) : null}
      </div>

      {/* Bottom Controls Bar */}
      <footer className="h-14 sm:h-16 px-3 sm:px-4 border-t border-slate-800 bg-slate-900/95 flex items-center justify-center gap-2 sm:gap-3 flex-wrap shrink-0">
        {isWebRtcActive ? (
          <>
            <button
              type="button"
              onClick={handleToggleMic}
              title={micOn ? "Tắt Mic" : "Bật Mic để nói cho cả lớp nghe"}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                micOn
                  ? "bg-slate-800 hover:bg-slate-700 text-white"
                  : "bg-red-600 hover:bg-red-700 text-white"
              }`}
            >
              {micOn ? (
                <Mic
                  className={`w-4 h-4 ${
                    micSpeaking ? "text-emerald-400" : ""
                  }`}
                />
              ) : (
                <MicOff className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {micOn ? "Tắt Mic" : "Bật Mic"}
              </span>
            </button>

            {isTeacher ? (
              <button
                type="button"
                onClick={handleToggleCam}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  camOn
                    ? "bg-slate-800 hover:bg-slate-700 text-white"
                    : "bg-red-600 hover:bg-red-700 text-white"
                }`}
              >
                {camOn ? (
                  <Video className="w-4 h-4" />
                ) : (
                  <VideoOff className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">
                  {camOn ? "Tắt Camera" : "Bật Camera"}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleToggleScreenShare}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                screenSharing
                  ? "bg-amber-500 hover:bg-amber-600 text-slate-950"
                  : "bg-slate-800 hover:bg-slate-700 text-white"
              }`}
            >
              {screenSharing ? (
                <MonitorX className="w-4 h-4" />
              ) : (
                <MonitorUp className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {screenSharing ? "Dừng chia sẻ" : "Chia sẻ màn hình"}
              </span>
            </button>
          </>
        ) : null}

        {isTeacher ? (
          isRecording ? (
            <button
              type="button"
              onClick={handleStopRecording}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-white" />
              <span>Dừng ghi ({formatDuration(recordingSeconds)})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartRecording}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-rose-500/40 text-rose-300 text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              <CircleDot className="w-4 h-4 text-rose-500" />
              <span className="hidden sm:inline">Ghi hình buổi học</span>
            </button>
          )
        ) : null}

        <button
          type="button"
          onClick={() => {
            setChatOpen((prev) => {
              const next = !prev;
              if (next) setUnreadCount(0);
              return next;
            });
          }}
          className={`relative inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
            chatOpen
              ? "bg-indigo-600 text-white"
              : "bg-slate-800 hover:bg-slate-700 text-white"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Chat lớp</span>
          {unreadCount > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
              {unreadCount}
            </span>
          ) : null}
        </button>

        {isTeacher ? (
          <button
            type="button"
            onClick={handleEndClassForAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Kết thúc buổi học</span>
          </button>
        ) : (
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold transition"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Rời phòng</span>
          </Link>
        )}
      </footer>

      {/* Save Recorded Blob Modal */}
      {recordedBlob ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                  Đã hoàn tất ghi hình
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  Lưu bản ghi vào Kho tài liệu lớp
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRecordedBlob(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {recordingNotice ? (
              <div className="flex items-start gap-2 rounded-xl bg-red-950/70 border border-red-800 p-3 text-xs text-red-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{recordingNotice}</span>
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Tiêu đề bản ghi buổi học
              </label>
              <input
                type="text"
                value={recordingTitle}
                onChange={(e) => setRecordingTitle(e.target.value)}
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                disabled={savingRecording}
                onClick={handleUploadRecording}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold py-2.5 px-4 text-xs sm:text-sm transition cursor-pointer"
              >
                {savingRecording ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang tải lên lớp...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    Lưu lên Tài liệu lớp
                  </>
                )}
              </button>

              <a
                href={URL.createObjectURL(recordedBlob)}
                download={`${recordingTitle || "ban-ghi-buoi-hoc"}.webm`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 font-semibold py-2.5 px-4 text-xs sm:text-sm transition"
              >
                <Download className="w-4 h-4" />
                Tải về máy
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {/* Save External Recording Link Modal */}
      {showSaveLinkModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveExternalRecordingLink}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                  Kho tài liệu lớp
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  Lưu link bản ghi buổi học
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSaveLinkModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Tiêu đề bản ghi
              </label>
              <input
                type="text"
                required
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder={`Bản ghi buổi học ${classNameTitle}`}
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Đường dẫn bản ghi (Google Drive, YouTube, Jitsi Recording...)
              </label>
              <input
                type="url"
                required
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={savingLink}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold py-2.5 px-4 text-sm transition cursor-pointer"
            >
              {savingLink ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang lưu...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Lưu vào mục Tài liệu lớp
                </>
              )}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

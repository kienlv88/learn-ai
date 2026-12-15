"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, Pause, Play, Square, Volume2 } from "lucide-react";

const CLOSED_SCRIPT_REGEX =
  /\[(Listening Script|Audio Script|Transcript)\]([\s\S]*?)\[\/\1\]/i;

const OPEN_TAG_SCRIPT_REGEX =
  /\[(Listening Script|Audio Script|Transcript)\]\s*([\s\S]*?)(?=\n\s*(?:\d+[\.\)]|Câu\s+\d+|Question\s+\d+)|$)/i;

const LABEL_SCRIPT_REGEX =
  /(?:^|\n)\s*\*{0,2}(?:Listening Script|Audio Script|Transcript)\*{0,2}\s*:\s*\n?([\s\S]*?)(?=\n\s*(?:\d+[\.\)]|Câu\s+\d+|Question\s+\d+)|$)/i;

type NeuralVoiceKey = "jenny" | "andrew" | "sonia" | "ryan";

const VOICE_OPTIONS: ReadonlyArray<{ key: NeuralVoiceKey; label: string }> = [
  { key: "jenny", label: "Nữ Mỹ (Jenny)" },
  { key: "andrew", label: "Nam Mỹ (Andrew)" },
  { key: "sonia", label: "Nữ Anh (Sonia)" },
  { key: "ryan", label: "Nam Anh (Ryan)" },
];

export function extractListeningScript(prompt: string): {
  script: string | null;
  cleanedPrompt: string;
} {
  const closedMatch = prompt.match(CLOSED_SCRIPT_REGEX);
  if (closedMatch) {
    const script = closedMatch[2].trim();
    const cleanedPrompt = prompt.replace(CLOSED_SCRIPT_REGEX, "").trim();
    return { script: script || null, cleanedPrompt };
  }

  const openMatch = prompt.match(OPEN_TAG_SCRIPT_REGEX);
  if (openMatch && openMatch[2].trim().length > 10) {
    const script = openMatch[2].trim();
    const cleanedPrompt = prompt.replace(OPEN_TAG_SCRIPT_REGEX, "").trim();
    return { script, cleanedPrompt };
  }

  const labelMatch = prompt.match(LABEL_SCRIPT_REGEX);
  if (labelMatch && labelMatch[1].trim().length > 10) {
    const script = labelMatch[1].trim();
    const cleanedPrompt = prompt.replace(LABEL_SCRIPT_REGEX, "").trim();
    return { script, cleanedPrompt };
  }

  return { script: null, cleanedPrompt: prompt };
}

export function EnglishListeningPlayer({
  prompt,
  defaultShowTranscript = false,
}: {
  prompt: string;
  defaultShowTranscript?: boolean;
}) {
  const { script, cleanedPrompt } = useMemo(
    () => extractListeningScript(prompt),
    [prompt]
  );

  const [voice, setVoice] = useState<NeuralVoiceKey>("jenny");
  const [speed, setSpeed] = useState<"slow" | "normal">("slow");
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [showTranscript, setShowTranscript] = useState(defaultShowTranscript);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cachedUrlsRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const urls = cachedUrlsRef.current;
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  if (!script) {
    return (
      <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
        {prompt}
      </p>
    );
  }

  function stopCurrentAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlaying(false);
    setPaused(false);
  }

  async function handlePlayOrResume() {
    setAudioError(null);
    if (!script) return;

    const currentAudio = audioRef.current;
    if (paused && currentAudio && activeAudioUrl) {
      try {
        await currentAudio.play();
        setPaused(false);
        setPlaying(true);
        return;
      } catch {
        // Re-fetch if playback failed
      }
    }

    stopCurrentAudio();
    const cacheKey = `${voice}|${speed}|${script}`;
    let objectUrl = cachedUrlsRef.current.get(cacheKey);

    if (!objectUrl) {
      setLoadingAudio(true);
      try {
        const res = await fetch("/api/ai/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: script, voice, speed }),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          setAudioError(
            errJson?.error ?? "Không thể tải giọng đọc người thật."
          );
          setLoadingAudio(false);
          return;
        }

        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        cachedUrlsRef.current.set(cacheKey, objectUrl);
      } catch {
        setAudioError("Lỗi kết nối khi tạo giọng đọc tiếng Anh.");
        setLoadingAudio(false);
        return;
      } finally {
        setLoadingAudio(false);
      }
    }

    setActiveAudioUrl(objectUrl);
    window.setTimeout(async () => {
      try {
        if (audioRef.current) {
          await audioRef.current.play();
          setPlaying(true);
          setPaused(false);
        }
      } catch {
        setAudioError(
          "Trình duyệt chặn phát âm thanh, vui lòng bấm lại nút Nghe."
        );
      }
    }, 30);
  }

  function handlePause() {
    if (audioRef.current) {
      audioRef.current.pause();
      setPaused(true);
      setPlaying(false);
    }
  }

  return (
    <div className="space-y-3">
      <audio
        ref={audioRef}
        src={activeAudioUrl ?? undefined}
        className="hidden"
        onEnded={() => {
          setPlaying(false);
          setPaused(false);
        }}
        onError={() => {
          setPlaying(false);
          setPaused(false);
          setAudioError("Không phát được file âm thanh trên trình duyệt này.");
        }}
      />
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
            <Volume2 className="w-4 h-4 text-sky-600" />
            <span>Audio bài nghe Tiếng Anh (Giọng người thực)</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={voice}
              onChange={(e) => {
                stopCurrentAudio();
                setVoice(e.target.value as NeuralVoiceKey);
              }}
              className="rounded-lg bg-white border border-sky-200 text-sky-900 text-xs font-semibold px-2 py-1.5 focus:outline-none"
              title="Chọn giọng người bản xứ"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label}
                </option>
              ))}
            </select>

            {!playing ? (
              <button
                type="button"
                disabled={loadingAudio}
                onClick={handlePlayOrResume}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
              >
                {loadingAudio ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Đang tạo giọng...
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    {paused ? "Tiếp tục" : "Nghe Audio"}
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Tạm dừng
              </button>
            )}

            {(playing || paused) && (
              <button
                type="button"
                onClick={stopCurrentAudio}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Dừng
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopCurrentAudio();
                setSpeed((s) => (s === "slow" ? "normal" : "slow"));
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 text-sky-800 text-xs font-semibold hover:bg-sky-100 transition cursor-pointer"
              title="Đổi tốc độ đọc"
            >
              {speed === "slow" ? "0.85x (Chậm)" : "1.0x (Chuẩn)"}
            </button>

            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 text-sky-800 text-xs font-semibold hover:bg-sky-100 transition cursor-pointer"
            >
              {showTranscript ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  Ẩn lời thoại
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Xem lời thoại
                </>
              )}
            </button>
          </div>
        </div>

        {audioError && (
          <p className="text-xs font-medium text-red-600">{audioError}</p>
        )}

        {showTranscript && (
          <div className="rounded-lg bg-white border border-sky-100 p-3 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
            {script}
          </div>
        )}
      </div>

      {cleanedPrompt && (
        <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
          {cleanedPrompt}
        </p>
      )}
    </div>
  );
}

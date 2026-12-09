"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Pause, Play, Square, Volume2 } from "lucide-react";

const CLOSED_SCRIPT_REGEX =
  /\[(Listening Script|Audio Script|Transcript)\]([\s\S]*?)\[\/\1\]/i;

const OPEN_TAG_SCRIPT_REGEX =
  /\[(Listening Script|Audio Script|Transcript)\]\s*([\s\S]*?)(?=\n\s*(?:\d+[\.\)]|Câu\s+\d+|Question\s+\d+)|$)/i;

const LABEL_SCRIPT_REGEX =
  /(?:^|\n)\s*\*{0,2}(?:Listening Script|Audio Script|Transcript)\*{0,2}\s*:\s*\n?([\s\S]*?)(?=\n\s*(?:\d+[\.\)]|Câu\s+\d+|Question\s+\d+)|$)/i;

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

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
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
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [rate, setRate] = useState<0.85 | 1>(0.85);
  const [showTranscript, setShowTranscript] = useState(defaultShowTranscript);
  const [audioError, setAudioError] = useState<string | null>(null);
  const speakTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    // Preload voices list on Chrome/Edge
    window.speechSynthesis.getVoices();
    const onVoicesChanged = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.addEventListener?.("voiceschanged", onVoicesChanged);

    return () => {
      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
      }
      window.speechSynthesis.removeEventListener?.(
        "voiceschanged",
        onVoicesChanged
      );
      window.speechSynthesis.cancel();
    };
  }, []);

  if (!script) {
    return (
      <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
        {prompt}
      </p>
    );
  }

  function handlePlayOrResume() {
    setAudioError(null);
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setAudioError(
        "Trình duyệt này chưa hỗ trợ phát giọng nói. Hãy mở bằng Chrome hoặc Edge."
      );
      return;
    }

    const synth = window.speechSynthesis;
    if (paused && synth.paused) {
      synth.resume();
      setPaused(false);
      setSpeaking(true);
      return;
    }

    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
    }
    synth.cancel();

    const spokenText = cleanTextForSpeech(script ?? "");
    if (!spokenText) {
      setAudioError("Không có nội dung lời thoại tiếng Anh để phát.");
      return;
    }

    // Small delay after synth.cancel() avoids Chrome/Edge silent-speak bug
    speakTimerRef.current = window.setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = "en-US";
      utterance.rate = rate;
      utterance.volume = 1;

      const voices = synth.getVoices();
      const enVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith("en-us")) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en-gb")) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (enVoice) {
        utterance.voice = enVoice;
      }

      utterance.onstart = () => {
        setSpeaking(true);
        setPaused(false);
      };
      utterance.onend = () => {
        setSpeaking(false);
        setPaused(false);
      };
      utterance.onerror = (ev) => {
        setSpeaking(false);
        setPaused(false);
        if (ev.error !== "interrupted" && ev.error !== "canceled") {
          setAudioError(
            "Không thể phát âm thanh trên trình duyệt này. Vui lòng bật loa hoặc bấm 'Xem lời thoại'."
          );
        }
      };

      setSpeaking(true);
      setPaused(false);
      synth.resume();
      synth.speak(utterance);
    }, 60);
  }

  function handlePause() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.pause();
    setPaused(true);
    setSpeaking(false);
  }

  function handleStop() {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
            <Volume2 className="w-4 h-4 text-sky-600" />
            <span>Audio bài nghe Tiếng Anh</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!speaking ? (
              <button
                type="button"
                onClick={handlePlayOrResume}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {paused ? "Tiếp tục" : "Nghe Audio"}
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

            {(speaking || paused) && (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Dừng
              </button>
            )}

            <button
              type="button"
              onClick={() => setRate((r) => (r === 0.85 ? 1 : 0.85))}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 text-sky-800 text-xs font-semibold hover:bg-sky-100 transition cursor-pointer"
              title="Đổi tốc độ đọc"
            >
              {rate === 0.85 ? "0.85x (Chậm)" : "1.0x (Chuẩn)"}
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

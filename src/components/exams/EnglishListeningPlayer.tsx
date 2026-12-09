"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Pause, Play, Square, Volume2 } from "lucide-react";

const SCRIPT_REGEX =
  /\[(Listening Script|Audio Script)\]([\s\S]*?)\[\/\1\]/i;

export function extractListeningScript(prompt: string): {
  script: string | null;
  cleanedPrompt: string;
} {
  const match = prompt.match(SCRIPT_REGEX);
  if (!match) {
    return { script: null, cleanedPrompt: prompt };
  }
  const script = match[2].trim();
  const cleanedPrompt = prompt.replace(SCRIPT_REGEX, "").trim();
  return { script: script || null, cleanedPrompt };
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

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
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
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    const synth = window.speechSynthesis;
    if (paused) {
      synth.resume();
      setPaused(false);
      setSpeaking(true);
      return;
    }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(script ?? "");
    utterance.lang = "en-US";
    utterance.rate = rate;
    const voices = synth.getVoices();
    const enVoice =
      voices.find((v) => v.lang.startsWith("en-US")) ??
      voices.find((v) => v.lang.startsWith("en"));
    if (enVoice) utterance.voice = enVoice;

    utterance.onend = () => {
      setSpeaking(false);
      setPaused(false);
    };
    utterance.onerror = () => {
      setSpeaking(false);
      setPaused(false);
    };
    setSpeaking(true);
    setPaused(false);
    synth.speak(utterance);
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

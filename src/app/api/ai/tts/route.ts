import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { getCurrentProfile } from "@/lib/auth";

export const maxDuration = 30;

const VOICE_MAP: Record<string, string> = {
  jenny: "en-US-JennyNeural",
  andrew: "en-US-AndrewMultilingualNeural",
  sonia: "en-GB-SoniaNeural",
  ryan: "en-GB-RyanNeural",
};

const MAX_AUDIO_CACHE = 40;
const audioCache = new Map<string, { buffer: Buffer; expiresAt: number }>();

function sanitizeTtsText(raw: string): string {
  return raw
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/`/g, "")
    .replace(/[<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);
}

async function synthesizeEdgeTtsMp3(
  text: string,
  voiceName: string,
  rateStr: string
): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 10000,
    synthesisTimeoutMs: 20000,
  });
  try {
    await tts.setMetadata(
      voiceName,
      OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3
    );
    const { audioStream } = tts.toStream(text, { rate: rateStr });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  } finally {
    tts.close();
  }
}

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để sử dụng âm thanh bài nghe." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      text?: string;
      voice?: string;
      speed?: "slow" | "normal";
    } | null;

    const cleanText = sanitizeTtsText(String(body?.text ?? ""));
    if (!cleanText) {
      return NextResponse.json(
        { error: "Không có nội dung tiếng Anh để tạo giọng đọc." },
        { status: 400 }
      );
    }

    const voiceKey = String(body?.voice ?? "jenny").toLowerCase();
    const voiceName = VOICE_MAP[voiceKey] ?? VOICE_MAP.jenny;
    const rateStr = body?.speed === "slow" ? "-15%" : "+0%";

    const cacheKey = `${voiceName}|${rateStr}|${cleanText}`;
    const cached = audioCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return new NextResponse(new Uint8Array(cached.buffer), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "private, max-age=1800",
        },
      });
    }
    if (cached) audioCache.delete(cacheKey);

    const mp3Buffer = await synthesizeEdgeTtsMp3(cleanText, voiceName, rateStr);
    if (mp3Buffer.length === 0) {
      return NextResponse.json(
        { error: "Không tạo được dữ liệu âm thanh bài nghe." },
        { status: 502 }
      );
    }

    if (audioCache.size >= MAX_AUDIO_CACHE) {
      const oldest = audioCache.keys().next().value;
      if (oldest) audioCache.delete(oldest);
    }
    audioCache.set(cacheKey, {
      buffer: mp3Buffer,
      expiresAt: Date.now() + 30 * 60 * 1000,
    });

    return new NextResponse(new Uint8Array(mp3Buffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=1800",
      },
    });
  } catch (err) {
    console.error("TTS API error:", err);
    return NextResponse.json(
      {
        error:
          "Không thể tạo giọng đọc tự nhiên lúc này. Vui lòng thử lại sau vài giây.",
      },
      { status: 500 }
    );
  }
}

"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImageUp,
  KeyRound,
  Loader2,
  QrCode,
  X,
} from "lucide-react";
import {
  joinClassByCodeAction,
  type ClassroomActionState,
} from "@/app/actions/classroom";

const initialState: ClassroomActionState = {};

function extractCodeFromQrPayload(raw: string): string {
  const trimmed = raw.trim();
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const parsed = new URL(trimmed);
      const fromQuery =
        parsed.searchParams.get("join") ?? parsed.searchParams.get("code");
      if (fromQuery) {
        return fromQuery.trim().toUpperCase();
      }
    }
  } catch {
    // Not a URL; use raw string
  }
  return trimmed.toUpperCase();
}

export function JoinClassForm({ initialCode }: { initialCode?: string }) {
  const [state, formAction, isPending] = useActionState(
    joinClassByCodeAction,
    initialState
  );

  const [codeValue, setCodeValue] = useState(
    initialCode ? initialCode.trim().toUpperCase() : ""
  );
  const [qrHint, setQrHint] = useState<string | null>(
    initialCode
      ? `Đã nhận mã lớp "${initialCode.trim().toUpperCase()}" từ liên kết QR. Nhấn "Gửi yêu cầu tham gia" để hoàn tất!`
      : null
  );
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  async function startCameraScan() {
    setScanError(null);
    setQrHint(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        "Trình duyệt không hỗ trợ mở Camera. Bạn có thể chọn 'Tải ảnh QR' để quét trực tiếp từ tệp ảnh."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.play().catch(() => {});

        const tick = () => {
          if (!videoRef.current || !streamRef.current) return;
          const v = videoRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            const canvas =
              canvasRef.current ?? document.createElement("canvas");
            canvasRef.current = canvas;
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(
                0,
                0,
                canvas.width,
                canvas.height
              );
              const qr = jsQR(
                imageData.data,
                imageData.width,
                imageData.height
              );
              if (qr?.data) {
                const extracted = extractCodeFromQrPayload(qr.data);
                setCodeValue(extracted);
                setQrHint(
                  `Đã quét thành công mã QR: ${extracted}. Nhấn "Gửi yêu cầu tham gia"!`
                );
                stopCamera();
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      });
    } catch {
      setScanError(
        "Không thể truy cập Camera (có thể đang bận hoặc chưa cấp quyền). Bạn hãy dùng nút 'Tải ảnh QR' bên cạnh nhé!"
      );
      stopCamera();
    }
  }

  function handleQrImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    setScanError(null);
    setQrHint(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imageData.data, imageData.width, imageData.height);
        if (qr?.data) {
          const extracted = extractCodeFromQrPayload(qr.data);
          setCodeValue(extracted);
          setQrHint(
            `Đã đọc mã lớp "${extracted}" từ ảnh QR! Nhấn "Gửi yêu cầu tham gia" bên dưới.`
          );
        } else {
          setScanError(
            "Không tìm thấy mã QR hợp lệ trong ảnh đã chọn. Vui lòng thử ảnh rõ nét hơn."
          );
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-emerald-600" />
          Tham gia lớp học
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Nhập mã lớp 6 ký tự hoặc quét mã QR mời từ Giáo viên.
        </p>
      </div>

      {/* QR Scan Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        {cameraActive ? (
          <button
            type="button"
            onClick={stopCamera}
            className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition cursor-pointer"
          >
            <X className="w-4 h-4" />
            Tắt Camera quét QR
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={startCameraScan}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition cursor-pointer"
            >
              <Camera className="w-4 h-4 text-emerald-600" />
              Quét bằng Camera
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <ImageUp className="w-4 h-4 text-slate-600" />
              Tải ảnh QR
            </button>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleQrImageUpload}
          className="hidden"
        />
      </div>

      {/* Live Camera Viewfinder */}
      {cameraActive ? (
        <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video border border-emerald-400">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-40 h-40 rounded-2xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
          </div>
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[11px] font-medium flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-emerald-400" />
            Đưa mã QR vào khung hình...
          </span>
        </div>
      ) : null}

      {scanError ? (
        <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{scanError}</span>
        </div>
      ) : null}

      {qrHint && !state.success ? (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{qrHint}</span>
        </div>
      ) : null}

      <form action={formAction} className="space-y-3">
        {state.error ? (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{state.error}</span>
          </div>
        ) : null}

        {state.success ? (
          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{state.success}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="class_code" className="sr-only">
            Mã lớp học
          </label>
          <input
            id="class_code"
            name="class_code"
            type="text"
            required
            value={codeValue}
            onChange={(e) => setCodeValue(e.target.value.toUpperCase())}
            placeholder="Nhập mã lớp (VD: A8K2P9)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-semibold py-2.5 px-4 text-sm transition cursor-pointer"
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang kiểm tra mã lớp...
            </>
          ) : (
            "Gửi yêu cầu tham gia"
          )}
        </button>
      </form>
    </div>
  );
}

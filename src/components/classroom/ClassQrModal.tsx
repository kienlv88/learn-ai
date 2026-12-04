"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, Link2, QrCode, X } from "lucide-react";

export function ClassQrModal({
  classNameTitle,
  classCode,
  compact = false,
}: {
  classNameTitle: string;
  classCode: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [inviteUrl, setInviteUrl] = useState<string>("");
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);

  useEffect(() => {
    if (!open) return;
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:3000";
    const url = `${origin}/student?join=${encodeURIComponent(classCode)}`;

    QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((dataUrl) => {
        setInviteUrl(url);
        setQrDataUrl(dataUrl);
      })
      .catch(() => {
        setInviteUrl(url);
        setQrDataUrl("");
      });
  }, [open, classCode]);

  async function handleCopy(text: string, type: "code" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          compact
            ? "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
            : "inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
        }
      >
        <QrCode className={compact ? "w-3.5 h-3.5" : "w-4 h-4"} />
        <span>Mã QR mời</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  Mời học sinh vào lớp
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  {classNameTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col items-center rounded-2xl bg-slate-50 border border-slate-200/80 p-5">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt={`Mã QR lớp ${classCode}`}
                  className="w-52 h-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
                />
              ) : (
                <div className="w-52 h-52 rounded-xl bg-slate-100 animate-pulse" />
              )}

              <p className="mt-3 text-xs text-slate-500">Mã tham gia lớp học</p>
              <div className="mt-1 inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-slate-900 text-white font-mono text-lg font-bold tracking-widest">
                {classCode}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleCopy(classCode, "code")}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                {copiedType === "code" ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">Đã chép mã!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-500" />
                    <span>Sao chép mã</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleCopy(inviteUrl, "link")}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                {copiedType === "link" ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">Đã chép link!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4 text-slate-500" />
                    <span>Chép link mời</span>
                  </>
                )}
              </button>
            </div>

            {qrDataUrl ? (
              <a
                href={qrDataUrl}
                download={`QR-Lop-${classCode}.png`}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
              >
                <Download className="w-4 h-4" />
                Tải ảnh mã QR (.png)
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Eraser,
  Highlighter,
  Maximize2,
  MousePointer,
  PenTool,
  RotateCw,
  Type,
  Undo2,
  X,
} from "lucide-react";

export type BoardAnnotationItem =
  | {
      id: string;
      kind: "stroke";
      color: string;
      width: number;
      opacity?: number;
      points: Array<{ x: number; y: number }>;
    }
  | {
      id: string;
      kind: "text";
      color: string;
      x: number;
      y: number;
      text: string;
    };

type DrawTool = "view" | "pen" | "highlighter" | "text";

const COLOR_OPTIONS = [
  { label: "Đỏ chấm bài", value: "#ef4444" },
  { label: "Xanh dương", value: "#2563eb" },
  { label: "Vàng nổi bật", value: "#eab308" },
  { label: "Xanh lá", value: "#16a34a" },
  { label: "Đen", value: "#0f172a" },
  { label: "Trắng", value: "#ffffff" },
];

function drawAnnotationsOnCanvas(
  canvas: HTMLCanvasElement,
  annotations: BoardAnnotationItem[],
  activeStroke: BoardAnnotationItem | null
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(1, Math.round(rect.width * dpr));
  const targetH = Math.max(1, Math.round(rect.height * dpr));

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);

  const items = activeStroke ? [...annotations, activeStroke] : annotations;

  for (const item of items) {
    if (item.kind === "stroke") {
      if (item.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = item.color;
      ctx.globalAlpha = item.opacity ?? 1;
      ctx.lineWidth = item.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.beginPath();
      const first = item.points[0];
      ctx.moveTo(first.x * rect.width, first.y * rect.height);
      if (item.points.length === 1) {
        ctx.lineTo(first.x * rect.width + 0.1, first.y * rect.height + 0.1);
      } else {
        for (let i = 1; i < item.points.length; i++) {
          const pt = item.points[i];
          ctx.lineTo(pt.x * rect.width, pt.y * rect.height);
        }
      }
      ctx.stroke();
      ctx.restore();
    } else if (item.kind === "text") {
      ctx.save();
      const fontSize = Math.max(13, Math.round(rect.width * 0.036));
      ctx.font = `700 ${fontSize}px sans-serif`;
      const x = item.x * rect.width;
      const y = item.y * rect.height;
      const lines = item.text.split("\n");
      const lineHeight = fontSize * 1.28;
      const maxLineW = Math.max(
        ...lines.map((l) => ctx.measureText(l).width),
        24
      );
      const padX = 8;
      const padY = 5;
      const boxW = maxLineW + padX * 2;
      const boxH = lines.length * lineHeight + padY * 2;

      // Crisp translucent backing pill so text is readable over any paper color
      ctx.fillStyle =
        item.color.toLowerCase() === "#ffffff"
          ? "rgba(15, 23, 42, 0.82)"
          : "rgba(255, 255, 255, 0.9)";
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x - padX, y - fontSize - padY + 2, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = item.color;
      ctx.textBaseline = "alphabetic";
      lines.forEach((line, idx) => {
        ctx.fillText(line, x, y + idx * lineHeight);
      });
      ctx.restore();
    }
  }

  ctx.restore();
}

export function SharedPaperBoardCanvas({
  imageUrl,
  caption,
  annotations,
  isTeacher,
  onChangeAnnotations,
}: {
  imageUrl: string;
  caption: string;
  annotations: BoardAnnotationItem[];
  isTeacher: boolean;
  onChangeAnnotations: (next: BoardAnnotationItem[]) => void;
}) {
  const [tool, setTool] = useState<DrawTool>(isTeacher ? "pen" : "view");
  const [color, setColor] = useState<string>("#ef4444");
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [zoomOpen, setZoomOpen] = useState(false);

  const [pendingTextPos, setPendingTextPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [pendingTextValue, setPendingTextValue] = useState("");

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<BoardAnnotationItem | null>(null);
  const isDrawingRef = useRef(false);

  const redrawAll = useCallback(() => {
    if (stageCanvasRef.current) {
      drawAnnotationsOnCanvas(
        stageCanvasRef.current,
        annotations,
        activeStrokeRef.current
      );
    }
    if (zoomCanvasRef.current) {
      drawAnnotationsOnCanvas(
        zoomCanvasRef.current,
        annotations,
        activeStrokeRef.current
      );
    }
  }, [annotations]);

  useEffect(() => {
    redrawAll();
  }, [redrawAll, zoomOpen, rotationDeg]);

  useEffect(() => {
    const observers: ResizeObserver[] = [];
    [stageCanvasRef.current, zoomCanvasRef.current].forEach((el) => {
      if (!el) return;
      const obs = new ResizeObserver(() => redrawAll());
      obs.observe(el);
      observers.push(obs);
    });
    return () => observers.forEach((o) => o.disconnect());
  }, [redrawAll, zoomOpen]);

  function getNormalizedPoint(
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { x, y };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isTeacher || tool === "view") return;

    const pt = getNormalizedPoint(e);

    if (tool === "text") {
      setPendingTextPos(pt);
      setPendingTextValue("");
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    activeStrokeRef.current = {
      id: crypto.randomUUID(),
      kind: "stroke",
      color: tool === "highlighter" ? "#facc15" : color,
      width: tool === "highlighter" ? 16 : strokeWidth,
      opacity: tool === "highlighter" ? 0.42 : 1,
      points: [pt],
    };
    redrawAll();
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    if (activeStrokeRef.current.kind !== "stroke") return;

    const pt = getNormalizedPoint(e);
    activeStrokeRef.current.points.push(pt);
    redrawAll();
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    onChangeAnnotations([...annotations, finished]);
  }

  function handleCommitText(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingTextPos) return;
    const text = pendingTextValue.trim();
    if (!text) {
      setPendingTextPos(null);
      return;
    }
    const nextItem: BoardAnnotationItem = {
      id: crypto.randomUUID(),
      kind: "text",
      color,
      x: pendingTextPos.x,
      y: pendingTextPos.y,
      text,
    };
    setPendingTextPos(null);
    setPendingTextValue("");
    onChangeAnnotations([...annotations, nextItem]);
  }

  function handleUndo() {
    if (annotations.length === 0) return;
    onChangeAnnotations(annotations.slice(0, -1));
  }

  function handleClear() {
    if (annotations.length === 0) return;
    onChangeAnnotations([]);
  }

  const renderPaperStage = (isFullscreen: boolean) => (
    <div
      className={`relative flex items-center justify-center w-full overflow-auto rounded-2xl bg-slate-950/90 border border-emerald-700/50 p-2 sm:p-3 ${
        isFullscreen
          ? "h-[82vh] max-w-4xl mx-auto"
          : "min-h-[460px] sm:min-h-[580px] max-h-[74vh]"
      }`}
    >
      {imageUrl ? (
        <div
          className="relative inline-block shadow-2xl rounded-lg overflow-hidden bg-white transition-transform duration-200"
          style={{
            transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={caption}
            onLoad={redrawAll}
            draggable={false}
            className={`block w-auto max-w-full object-contain select-none ${
              isFullscreen
                ? "max-h-[78vh]"
                : "max-h-[440px] sm:max-h-[560px] lg:max-h-[620px]"
            }`}
          />

          <canvas
            ref={isFullscreen ? zoomCanvasRef : stageCanvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`absolute inset-0 w-full h-full touch-none ${
              isTeacher && tool !== "view"
                ? tool === "text"
                  ? "cursor-text"
                  : "cursor-crosshair"
                : "pointer-events-none"
            }`}
          />

          {isTeacher && pendingTextPos && !isFullscreen ? (
            <form
              onSubmit={handleCommitText}
              style={{
                left: `${Math.min(72, Math.max(4, pendingTextPos.x * 100))}%`,
                top: `${Math.min(82, Math.max(4, pendingTextPos.y * 100))}%`,
              }}
              className="absolute z-20 bg-white rounded-xl shadow-xl border-2 border-indigo-500 p-2 flex items-center gap-1.5 min-w-[200px]"
            >
              <input
                type="text"
                autoFocus
                value={pendingTextValue}
                onChange={(e) => setPendingTextValue(e.target.value)}
                placeholder="Nhập ghi chú..."
                className="flex-1 text-xs text-slate-900 px-2 py-1 rounded border border-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
              >
                Gắn
              </button>
              <button
                type="button"
                onClick={() => setPendingTextPos(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : null}
        </div>
      ) : (
        <span className="text-xs text-slate-400 py-16">
          Đang tải tờ bài làm...
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Teacher Annotation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/75 border border-emerald-800/60 px-3 py-2">
        {isTeacher ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool("pen")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                tool === "pen"
                  ? "bg-rose-500 text-white shadow-xs"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
              title="Viết / khoanh trực tiếp lên ảnh"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Bút viết</span>
            </button>

            <button
              type="button"
              onClick={() => setTool("highlighter")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                tool === "highlighter"
                  ? "bg-amber-400 text-slate-950 shadow-xs"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
              title="Đánh dấu nổi bật (Highlight)"
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span>Dạ quang</span>
            </button>

            <button
              type="button"
              onClick={() => setTool("text")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                tool === "text"
                  ? "bg-indigo-500 text-white shadow-xs"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
              title="Chạm vào ảnh để ghi chú chữ"
            >
              <Type className="w-3.5 h-3.5" />
              <span>Ghi chú chữ</span>
            </button>

            <button
              type="button"
              onClick={() => setTool("view")}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tool === "view"
                  ? "bg-slate-600 text-white"
                  : "bg-slate-800 text-slate-400 hover:bg-slate-700"
              }`}
              title="Chế độ chỉ xem"
            >
              <MousePointer className="w-3.5 h-3.5" />
            </button>

            <span className="h-4 w-px bg-slate-700 mx-0.5" />

            {/* Color Palette */}
            <div className="flex items-center gap-1">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  title={c.label}
                  className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                    color === c.value
                      ? "border-white scale-110 ring-2 ring-emerald-400"
                      : "border-slate-600"
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>

            <span className="h-4 w-px bg-slate-700 mx-0.5" />

            {/* Stroke Width */}
            <select
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="rounded-lg bg-slate-800 border border-slate-700 text-[11px] text-slate-200 px-2 py-1 focus:outline-none"
              title="Độ dày nét bút"
            >
              <option value={2}>Nét mảnh</option>
              <option value={3}>Nét vừa</option>
              <option value={6}>Nét đậm</option>
            </select>

            <button
              type="button"
              onClick={handleUndo}
              disabled={annotations.length === 0}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold cursor-pointer"
              title="Hoàn tác nét vừa vẽ"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleClear}
              disabled={annotations.length === 0}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-900/60 hover:bg-rose-800 disabled:opacity-40 text-rose-200 text-xs font-semibold cursor-pointer"
              title="Xóa toàn bộ nét vẽ trên ảnh"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-semibold text-emerald-300">
            📄 Đang hiển thị tờ bài làm (Giáo viên có thể viết/ghi chú trực tiếp lên ảnh)
          </span>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRotationDeg((d) => (d + 90) % 360)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            title="Xoay tờ giấy 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Xoay</span>
          </button>

          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700/80 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Phóng to</span>
          </button>
        </div>
      </div>

      {renderPaperStage(false)}

      {/* Fullscreen Zoom Modal with live annotations */}
      {zoomOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col p-4">
          <div className="flex items-center justify-between max-w-4xl w-full mx-auto pb-3">
            <p className="text-sm font-bold text-white truncate">{caption}</p>
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              <X className="w-4 h-4" />
              Đóng
            </button>
          </div>
          {renderPaperStage(true)}
        </div>
      ) : null}
    </div>
  );
}

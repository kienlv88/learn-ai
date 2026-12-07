"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Eraser,
  Hand,
  Highlighter,
  PenTool,
  Radio,
  RotateCw,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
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

export type BoardViewportState = {
  zoom: number;
  pan: { x: number; y: number };
  rotationDeg: number;
};

type BoardTool = "pan" | "pen" | "highlighter" | "text";

const COLOR_OPTIONS = [
  { label: "Đỏ chấm bài", value: "#ef4444" },
  { label: "Xanh dương", value: "#2563eb" },
  { label: "Vàng nổi bật", value: "#eab308" },
  { label: "Xanh lá", value: "#16a34a" },
  { label: "Đen", value: "#0f172a" },
  { label: "Trắng", value: "#ffffff" },
];

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;
const ZOOM_STEP = 0.25;

function drawAnnotationsOnCanvas(
  canvas: HTMLCanvasElement,
  annotations: BoardAnnotationItem[],
  activeStroke: BoardAnnotationItem | null
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w === 0 || h === 0) return;

  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(1, Math.round(w * dpr));
  const targetH = Math.max(1, Math.round(h * dpr));

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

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
      ctx.moveTo(first.x * w, first.y * h);
      if (item.points.length === 1) {
        ctx.lineTo(first.x * w + 0.1, first.y * h + 0.1);
      } else {
        for (let i = 1; i < item.points.length; i++) {
          const pt = item.points[i];
          ctx.lineTo(pt.x * w, pt.y * h);
        }
      }
      ctx.stroke();
      ctx.restore();
    } else if (item.kind === "text") {
      ctx.save();
      const fontSize = Math.max(13, Math.round(w * 0.036));
      ctx.font = `700 ${fontSize}px sans-serif`;
      const x = item.x * w;
      const y = item.y * h;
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
  syncedViewport,
  liveStroke,
  onChangeAnnotations,
  onLiveStroke,
  onChangeViewport,
}: {
  imageUrl: string;
  caption: string;
  annotations: BoardAnnotationItem[];
  isTeacher: boolean;
  syncedViewport?: BoardViewportState | null;
  liveStroke?: BoardAnnotationItem | null;
  onChangeAnnotations: (next: BoardAnnotationItem[]) => void;
  onLiveStroke?: (stroke: BoardAnnotationItem | null) => void;
  onChangeViewport?: (viewport: BoardViewportState) => void;
}) {
  const [tool, setTool] = useState<BoardTool>(isTeacher ? "pen" : "pan");
  const [color, setColor] = useState<string>("#ef4444");
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [rotationDeg, setRotationDeg] = useState<number>(0);

  // Inline Zoom & Pan states directly on the board
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [followTeacher, setFollowTeacher] = useState<boolean>(true);

  const [pendingTextPos, setPendingTextPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [pendingTextValue, setPendingTextValue] = useState("");

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<BoardAnnotationItem | null>(null);
  const isDrawingRef = useRef(false);
  const lastViewportEmitRef = useRef<number>(0);
  const lastStrokeEmitRef = useRef<number>(0);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const effectiveZoom =
    !isTeacher && followTeacher && syncedViewport ? syncedViewport.zoom : zoom;
  const effectivePan =
    !isTeacher && followTeacher && syncedViewport ? syncedViewport.pan : pan;
  const effectiveRotation =
    !isTeacher && followTeacher && syncedViewport
      ? syncedViewport.rotationDeg
      : rotationDeg;

  const redrawAll = useCallback(() => {
    if (stageCanvasRef.current) {
      drawAnnotationsOnCanvas(
        stageCanvasRef.current,
        annotations,
        isTeacher ? activeStrokeRef.current : (liveStroke ?? null)
      );
    }
  }, [annotations, isTeacher, liveStroke]);

  useEffect(() => {
    redrawAll();
  }, [redrawAll, effectiveRotation, effectiveZoom]);

  useEffect(() => {
    const el = stageCanvasRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => redrawAll());
    obs.observe(el);
    return () => obs.disconnect();
  }, [redrawAll]);

  const emitViewport = useCallback(
    (next: BoardViewportState, forceImmediate = false) => {
      if (!isTeacher || !onChangeViewport) return;
      const now = Date.now();
      if (!forceImmediate && now - lastViewportEmitRef.current < 55) {
        return;
      }
      lastViewportEmitRef.current = now;
      onChangeViewport(next);
    },
    [isTeacher, onChangeViewport]
  );

  const applyZoom = useCallback(
    (next: number) => {
      if (!isTeacher && followTeacher) setFollowTeacher(false);
      const clamped = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, Math.round(next * 100) / 100)
      );
      const nextPan = clamped <= 1 ? { x: 0, y: 0 } : pan;
      setZoom(clamped);
      if (clamped <= 1) {
        setPan({ x: 0, y: 0 });
      }
      emitViewport(
        { zoom: clamped, pan: nextPan, rotationDeg },
        true
      );
    },
    [emitViewport, followTeacher, isTeacher, pan, rotationDeg]
  );

  useEffect(() => {
    const container = stageContainerRef.current;
    if (!container) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      applyZoom(effectiveZoom + delta);
    };

    container.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => container.removeEventListener("wheel", onNativeWheel);
  }, [applyZoom, effectiveZoom]);

  function handleResetView() {
    if (!isTeacher) {
      setFollowTeacher(true);
      if (syncedViewport) {
        setZoom(syncedViewport.zoom);
        setPan(syncedViewport.pan);
        setRotationDeg(syncedViewport.rotationDeg);
      } else {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setRotationDeg(0);
      }
      return;
    }
    setZoom(1);
    setPan({ x: 0, y: 0 });
    emitViewport({ zoom: 1, pan: { x: 0, y: 0 }, rotationDeg }, true);
  }

  function handleRotate() {
    if (!isTeacher && followTeacher) setFollowTeacher(false);
    const nextRot = (rotationDeg + 90) % 360;
    setRotationDeg(nextRot);
    emitViewport({ zoom, pan, rotationDeg: nextRot }, true);
  }

  function getNormalizedPoint(
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const v = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    if (effectiveRotation === 90) return { x: v, y: 1 - u };
    if (effectiveRotation === 180) return { x: 1 - u, y: 1 - v };
    if (effectiveRotation === 270) return { x: 1 - v, y: u };
    return { x: u, y: v };
  }

  function handleStagePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (tool !== "pan" && e.button !== 1) return;
    if (!isTeacher && followTeacher) {
      setFollowTeacher(false);
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    const basePan = !isTeacher && followTeacher && syncedViewport ? syncedViewport.pan : pan;
    panStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      origX: basePan.x,
      origY: basePan.y,
    };
  }

  function handleStagePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.clientX;
    const dy = e.clientY - panStartRef.current.clientY;
    const nextPan = {
      x: panStartRef.current.origX + dx,
      y: panStartRef.current.origY + dy,
    };
    setPan(nextPan);
    emitViewport({ zoom, pan: nextPan, rotationDeg }, false);
  }

  function handleStagePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!panStartRef.current) return;
    panStartRef.current = null;
    setIsPanning(false);
    emitViewport({ zoom, pan, rotationDeg }, true);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function handleCanvasPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isTeacher || tool === "pan" || e.button === 1) return;

    e.stopPropagation();
    const pt = getNormalizedPoint(e);

    if (tool === "text") {
      setPendingTextPos(pt);
      setPendingTextValue("");
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const stroke: BoardAnnotationItem = {
      id: crypto.randomUUID(),
      kind: "stroke",
      color: tool === "highlighter" ? "#facc15" : color,
      width: tool === "highlighter" ? 16 : strokeWidth,
      opacity: tool === "highlighter" ? 0.42 : 1,
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    redrawAll();
    onLiveStroke?.(stroke);
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    if (activeStrokeRef.current.kind !== "stroke") return;

    const pt = getNormalizedPoint(e);
    activeStrokeRef.current.points.push(pt);
    redrawAll();

    const now = Date.now();
    if (onLiveStroke && now - lastStrokeEmitRef.current >= 55) {
      lastStrokeEmitRef.current = now;
      onLiveStroke({
        ...activeStrokeRef.current,
        points: [...activeStrokeRef.current.points],
      });
    }
  }

  function handleCanvasPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    onLiveStroke?.(null);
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

  return (
    <div className="space-y-3">
      {/* Toolbar: Teacher Drawing Tools + Inline Zoom & Pan */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/75 border border-emerald-800/60 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {isTeacher ? (
            <>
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
            </>
          ) : (
            <button
              type="button"
              onClick={() => setFollowTeacher((f) => !f)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                followTeacher
                  ? "bg-emerald-500/20 border border-emerald-400/50 text-emerald-200"
                  : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  followTeacher ? "text-emerald-400 animate-pulse" : ""
                }`}
              />
              <span>
                {followTeacher
                  ? "Đang đồng bộ theo Giáo viên"
                  : "Bấm để theo dõi lại Giáo viên"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setTool("pan")}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              tool === "pan"
                ? "bg-emerald-500 text-slate-950 shadow-xs"
                : "bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
            title="Chế độ kéo (Pan) để di chuyển ảnh khi phóng to"
          >
            <Hand className="w-3.5 h-3.5" />
            <span>Kéo ảnh (Pan)</span>
          </button>

          {isTeacher ? (
            <>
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
            </>
          ) : null}
        </div>

        {/* Inline Zoom & Rotate Controls (directly on board, no new tab) */}
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => applyZoom(effectiveZoom - ZOOM_STEP)}
              disabled={effectiveZoom <= MIN_ZOOM}
              className="px-2 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              title="Thu nhỏ ảnh"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleResetView}
              className="px-2 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-slate-800 min-w-[48px] text-center cursor-pointer"
              title={
                isTeacher
                  ? "Đặt lại 100% & căn giữa"
                  : "Đồng bộ lại góc nhìn Giáo viên"
              }
            >
              {Math.round(effectiveZoom * 100)}%
            </button>

            <button
              type="button"
              onClick={() => applyZoom(effectiveZoom + ZOOM_STEP)}
              disabled={effectiveZoom >= MAX_ZOOM}
              className="px-2 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              title="Phóng to trực tiếp trên bảng"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRotate}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            title="Xoay tờ giấy 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Xoay</span>
          </button>
        </div>
      </div>

      {/* Portrait Paper Board Stage with Inline Zoom & Pan */}
      <div
        ref={stageContainerRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        className={`relative flex items-center justify-center w-full overflow-hidden rounded-2xl bg-slate-950/90 border border-emerald-700/50 p-2 min-h-[240px] sm:min-h-[300px] lg:h-[calc(100vh-19rem)] max-h-[62vh] select-none ${
          tool === "pan"
            ? isPanning
              ? "cursor-grabbing"
              : "cursor-grab"
            : ""
        }`}
      >
        {imageUrl ? (
          <div
            className="relative inline-block shadow-2xl rounded-lg overflow-hidden bg-white origin-center"
            style={{
              transform: `translate(${effectivePan.x}px, ${effectivePan.y}px) scale(${effectiveZoom}) rotate(${effectiveRotation}deg)`,
              transition: isPanning ? "none" : "transform 110ms ease-out",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={caption}
              onLoad={redrawAll}
              draggable={false}
              className="block w-auto max-w-full object-contain select-none max-h-[220px] sm:max-h-[280px] lg:max-h-[calc(100vh-21rem)]"
            />

            <canvas
              ref={stageCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className={`absolute inset-0 w-full h-full touch-none ${
                tool === "pan" || !isTeacher
                  ? "pointer-events-none"
                  : tool === "text"
                    ? "cursor-text"
                    : "cursor-crosshair"
              }`}
            />

            {isTeacher && pendingTextPos ? (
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

        {/* Subtle zoom/pan hint badge */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700/70 text-[10px] text-slate-300">
          {isTeacher
            ? "Mọi thao tác phóng to, kéo ảnh & viết/ghi chú đều tự động đồng bộ tới màn hình Học sinh"
            : followTeacher
              ? "Đang tự động theo dõi mọi thao tác phóng to, kéo ảnh & viết bài của Giáo viên"
              : "Đang tự xem độc lập • Bấm 'Đang đồng bộ theo Giáo viên' hoặc nút % để theo dõi lại"}
        </div>
      </div>
    </div>
  );
}

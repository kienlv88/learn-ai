"use client";

import { useState } from "react";
import {
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Link2,
  Play,
  Radio,
  Trash2,
} from "lucide-react";
import { deleteMaterialAction } from "@/app/actions/classroom";
import type { ClassMaterialType } from "@/types/database.types";

export type EnrichedMaterialItem = {
  id: string;
  class_id: string;
  title: string;
  description: string;
  material_type: ClassMaterialType;
  resolvedUrl: string;
  storage_path: string | null;
  file_name: string | null;
  file_size: number | null;
  created_at: string;
};

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname.includes("youtube.com") &&
      parsed.searchParams.get("v")
    ) {
      return `https://www.youtube.com/embed/${parsed.searchParams.get("v")}`;
    }
    if (parsed.hostname === "youtu.be" && parsed.pathname.length > 1) {
      return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
    }
  } catch {
    // Ignore invalid URLs
  }
  return null;
}

function isPlayableVideoFile(item: EnrichedMaterialItem): boolean {
  const target = (item.file_name ?? item.resolvedUrl).toLowerCase();
  if (
    target.includes(".mp4") ||
    target.includes(".webm") ||
    target.includes(".ogg") ||
    target.includes(".mov")
  ) {
    return true;
  }
  return Boolean(item.storage_path && item.material_type === "recording");
}

export function MaterialsLibrary({
  classId,
  materials,
  canManage,
}: {
  classId: string;
  materials: EnrichedMaterialItem[];
  canManage: boolean;
}) {
  const [filter, setFilter] = useState<"all" | "recording" | "video" | "doc">(
    "all"
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = materials.filter((m) => {
    if (filter === "all") return true;
    if (filter === "recording") return m.material_type === "recording";
    if (filter === "video") return m.material_type === "video";
    return m.material_type === "document" || m.material_type === "link";
  });

  const badgeMeta: Record<
    ClassMaterialType,
    { label: string; color: string; Icon: typeof FileText }
  > = {
    recording: {
      label: "Bản ghi buổi học",
      color: "bg-rose-100 text-rose-700",
      Icon: Radio,
    },
    video: {
      label: "Video bài giảng",
      color: "bg-violet-100 text-violet-700",
      Icon: Film,
    },
    document: {
      label: "Tài liệu học tập",
      color: "bg-indigo-100 text-indigo-700",
      Icon: FileText,
    },
    link: {
      label: "Liên kết tham khảo",
      color: "bg-sky-100 text-sky-700",
      Icon: Link2,
    },
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Kho Tài liệu & Bản ghi buổi học ({materials.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tài liệu bài giảng, đề cương và video ghi hình các buổi học trực
            tuyến.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "Tất cả" },
            { id: "recording", label: "Bản ghi buổi học" },
            { id: "video", label: "Video bài giảng" },
            { id: "doc", label: "Tài liệu" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setFilter(tab.id as "all" | "recording" | "video" | "doc")
              }
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                filter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-12 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
          <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
          <p className="text-sm font-medium text-slate-700">
            Chưa có tài liệu hoặc bản ghi nào trong mục này
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {canManage
              ? "Tải lên slide, video bài giảng hoặc ghi hình trực tiếp từ Phòng học ảo."
              : "Tài liệu và bản ghi buổi học do Giáo viên đăng tải sẽ xuất hiện tại đây."}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((item) => {
            const meta = badgeMeta[item.material_type] ?? badgeMeta.document;
            const Icon = meta.Icon;
            const ytEmbed = getYouTubeEmbedUrl(item.resolvedUrl);
            const canPlayInline = Boolean(
              item.resolvedUrl && (ytEmbed || isPlayableVideoFile(item))
            );
            const isExpanded = expandedId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 p-4 bg-slate-50/40 hover:border-slate-300 transition space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.color}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.color}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-xs text-slate-400">
                          {new Date(item.created_at).toLocaleString("vi-VN")}
                        </span>
                        {item.file_size ? (
                          <span className="text-xs text-slate-400">
                            • {formatBytes(item.file_size)}
                          </span>
                        ) : null}
                      </div>

                      <h4 className="font-bold text-slate-900 text-sm sm:text-base mt-1">
                        {item.title}
                      </h4>

                      {item.description ? (
                        <p className="text-xs text-slate-600 mt-1">
                          {item.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                    {canPlayInline ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : item.id)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {isExpanded ? "Đóng trình phát" : "Xem phát lại"}
                      </button>
                    ) : null}

                    {item.resolvedUrl ? (
                      <a
                        href={item.resolvedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Mở / Tải về
                      </a>
                    ) : null}

                    {canManage ? (
                      <form
                        action={deleteMaterialAction.bind(
                          null,
                          item.id,
                          classId,
                          item.storage_path
                        )}
                      >
                        <button
                          type="submit"
                          title="Xóa tài liệu"
                          className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-600 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>

                {isExpanded && item.resolvedUrl ? (
                  <div className="pt-2">
                    {ytEmbed ? (
                      <div className="aspect-video w-full rounded-xl overflow-hidden bg-black">
                        <iframe
                          src={ytEmbed}
                          title={item.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      </div>
                    ) : (
                      <video
                        controls
                        autoPlay
                        playsInline
                        src={item.resolvedUrl}
                        className="w-full max-h-[460px] rounded-xl bg-slate-950"
                      />
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

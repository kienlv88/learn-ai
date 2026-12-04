"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Link2,
  Loader2,
  Upload,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  createMaterialLinkAction,
  registerUploadedMaterialAction,
  type ClassroomActionState,
} from "@/app/actions/classroom";
import type { ClassMaterialType } from "@/types/database.types";

const initialState: ClassroomActionState = {};

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function UploadMaterialPanel({ classId }: { classId: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"upload" | "link">("upload");

  // Upload mode state
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadDesc, setUploadDesc] = useState("");
  const [uploadType, setUploadType] = useState<ClassMaterialType>("document");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Link mode state
  const [linkState, linkAction, linkPending] = useActionState(
    createMaterialLinkAction,
    initialState
  );

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    setUploadSuccess(null);
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (file) {
      if (!uploadTitle.trim()) {
        const baseName = file.name.replace(/\.[^/.]+$/, "");
        setUploadTitle(baseName);
      }
      if (file.type.startsWith("video/")) {
        setUploadType("video");
      } else {
        setUploadType("document");
      }
    }
  }

  async function handleFileUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!selectedFile) {
      setUploadError("Vui lòng chọn tệp tài liệu hoặc video để tải lên.");
      return;
    }
    if (!uploadTitle.trim()) {
      setUploadError("Vui lòng nhập tiêu đề tài liệu.");
      return;
    }
    if (selectedFile.size > 100 * 1024 * 1024) {
      setUploadError("Kích thước tệp vượt quá giới hạn 100MB.");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const safeName = sanitizeFileName(selectedFile.name);
      const storagePath = `${classId}/${crypto.randomUUID()}-${safeName}`;

      const { error: storageErr } = await supabase.storage
        .from("class-materials")
        .upload(storagePath, selectedFile, {
          cacheControl: "3600",
          upsert: false,
        });

      if (storageErr) {
        setUploadError(`Lỗi tải tệp lên Supabase Storage: ${storageErr.message}`);
        setUploading(false);
        return;
      }

      const res = await registerUploadedMaterialAction({
        classId,
        title: uploadTitle.trim(),
        description: uploadDesc.trim(),
        materialType: uploadType,
        storagePath,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
      });

      if (res.error) {
        setUploadError(res.error);
      } else {
        setUploadSuccess(res.success ?? "Đã tải tài liệu lên thành công!");
        setUploadTitle("");
        setUploadDesc("");
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        router.refresh();
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi tải tệp lên."
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Đăng Tài liệu / Video bài giảng / Bản ghi
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tất cả học sinh đã được duyệt trong lớp đều có thể xem và phát lại.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === "upload"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            Tải tệp lên
          </button>
          <button
            type="button"
            onClick={() => setMode("link")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === "link"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Đính kèm Link
          </button>
        </div>
      </div>

      {mode === "upload" ? (
        <form onSubmit={handleFileUploadSubmit} className="space-y-3.5">
          {uploadError ? (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          ) : null}

          {uploadSuccess ? (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadSuccess}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tiêu đề tài liệu / bài giảng
              </label>
              <input
                type="text"
                required
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="VD: Chuyên đề 1 — Khảo sát hàm số (Slide + Bài tập)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phân loại
              </label>
              <select
                value={uploadType}
                onChange={(e) =>
                  setUploadType(e.target.value as ClassMaterialType)
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="document">Tài liệu / Đề cương</option>
                <option value="video">Video bài giảng</option>
                <option value="recording">Bản ghi buổi học</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Chọn tệp từ máy tính (PDF, Word, Slide, MP4, WebM — tối đa 100MB)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer border border-dashed border-slate-300 rounded-xl p-2"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ghi chú cho học sinh (tuỳ chọn)
            </label>
            <input
              type="text"
              value={uploadDesc}
              onChange={(e) => setUploadDesc(e.target.value)}
              placeholder="VD: Các em đọc trước trang 1–10 trước buổi học tối thứ 5 nhé"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold py-2.5 px-5 text-sm transition cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang tải tệp lên Supabase Storage...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Đăng lên Kho tài liệu lớp
              </>
            )}
          </button>
        </form>
      ) : (
        <form action={linkAction} className="space-y-3.5">
          <input type="hidden" name="class_id" value={classId} />

          {linkState.error ? (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{linkState.error}</span>
            </div>
          ) : null}

          {linkState.success ? (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{linkState.success}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tiêu đề
              </label>
              <input
                name="title"
                type="text"
                required
                placeholder="VD: Bản ghi buổi học Ngày 02/12 — Hàm số mũ & Logarit"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phân loại
              </label>
              <select
                name="material_type"
                defaultValue="recording"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="recording">Bản ghi buổi học</option>
                <option value="video">Video bài giảng (YouTube/Drive)</option>
                <option value="document">Tài liệu (Drive/PDF Link)</option>
                <option value="link">Liên kết tham khảo</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Đường dẫn URL (YouTube, Google Drive, OneDrive, Jitsi Recording...)
            </label>
            <input
              name="file_url"
              type="url"
              required
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Mô tả / Ghi chú (tuỳ chọn)
            </label>
            <input
              name="description"
              type="text"
              placeholder="VD: Xem lại phần chữa câu vận dụng cao từ phút 25:00"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={linkPending}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold py-2.5 px-5 text-sm transition cursor-pointer"
          >
            {linkPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang lưu đường dẫn...
              </>
            ) : (
              <>
                <Link2 className="w-4 h-4" />
                Lưu vào Kho tài liệu lớp
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}

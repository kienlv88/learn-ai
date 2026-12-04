/**
 * Client-side handwritten photo quality analyzer & optimizer.
 * Detects low-resolution, blurry (low Laplacian variance), too-dark, or overexposed photos,
 * and compresses oversized photos (max 1600px JPEG) to speed up upload & Gemini Vision grading.
 */
export type ImageQualityAssessment = {
  isBlurry: boolean;
  isLowRes: boolean;
  isPoorLighting: boolean;
  sharpnessScore: number;
  width: number;
  height: number;
  warning: string | null;
  optimizedFile: File;
};

const MAX_DIMENSION = 1600;
const ANALYSIS_SIZE = 256;

export async function analyzeAndOptimizeHandwrittenPhoto(
  file: File
): Promise<ImageQualityAssessment> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return {
      isBlurry: false,
      isLowRes: false,
      isPoorLighting: false,
      sharpnessScore: 100,
      width: 0,
      height: 0,
      warning: null,
      optimizedFile: file,
    };
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể đọc dữ liệu ảnh."));
      el.src = objectUrl;
    });

    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;
    const isLowRes = origW < 420 || origH < 320;

    // 1. Compute brightness & Laplacian sharpness variance on a 256px grayscale sample
    const sampleCanvas = document.createElement("canvas");
    const scale = Math.min(1, ANALYSIS_SIZE / Math.max(origW, origH, 1));
    const sw = Math.max(32, Math.round(origW * scale));
    const sh = Math.max(32, Math.round(origH * scale));
    sampleCanvas.width = sw;
    sampleCanvas.height = sh;

    const sCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
    let sharpnessScore = 100;
    let avgBrightness = 140;

    if (sCtx) {
      sCtx.drawImage(img, 0, 0, sw, sh);
      const { data } = sCtx.getImageData(0, 0, sw, sh);
      const gray = new Float32Array(sw * sh);

      let sumBright = 0;
      for (let i = 0; i < sw * sh; i++) {
        const lum =
          0.299 * data[i * 4] +
          0.587 * data[i * 4 + 1] +
          0.114 * data[i * 4 + 2];
        gray[i] = lum;
        sumBright += lum;
      }
      avgBrightness = sumBright / (sw * sh);

      // Discrete 4-neighbor Laplacian variance
      let lapSum = 0;
      let lapSqSum = 0;
      let count = 0;

      for (let y = 1; y < sh - 1; y++) {
        for (let x = 1; x < sw - 1; x++) {
          const idx = y * sw + x;
          const lap =
            gray[idx - 1] +
            gray[idx + 1] +
            gray[idx - sw] +
            gray[idx + sw] -
            4 * gray[idx];
          lapSum += lap;
          lapSqSum += lap * lap;
          count++;
        }
      }

      if (count > 0) {
        const mean = lapSum / count;
        sharpnessScore = Math.round(lapSqSum / count - mean * mean);
      }
    }

    const isPoorLighting = avgBrightness < 45 || avgBrightness > 242;
    const isBlurry = sharpnessScore < 42;

    const warnings: string[] = [];
    if (isLowRes) {
      warnings.push("độ phân giải thấp");
    }
    if (isBlurry) {
      warnings.push("có dấu hiệu bị mờ / mất nét");
    }
    if (isPoorLighting) {
      warnings.push(avgBrightness < 45 ? "hơi tối" : "bị lóa sáng");
    }

    const warning =
      warnings.length > 0
        ? `Ảnh ${warnings.join(", ")} — bạn nên chụp rõ nét hơn để AI đọc chữ viết tay chính xác (hoặc vẫn có thể nộp để Giáo viên xem lại).`
        : null;

    // 2. Optimize large photos (resize to max 1600px JPEG 0.85) to speed up upload & AI latency
    let optimizedFile = file;
    if (
      origW > MAX_DIMENSION ||
      origH > MAX_DIMENSION ||
      file.size > 1.8 * 1024 * 1024
    ) {
      const resizeScale = Math.min(1, MAX_DIMENSION / Math.max(origW, origH));
      const targetW = Math.round(origW * resizeScale);
      const targetH = Math.round(origH * resizeScale);

      const outCanvas = document.createElement("canvas");
      outCanvas.width = targetW;
      outCanvas.height = targetH;
      const oCtx = outCanvas.getContext("2d");

      if (oCtx) {
        oCtx.fillStyle = "#ffffff";
        oCtx.fillRect(0, 0, targetW, targetH);
        oCtx.drawImage(img, 0, 0, targetW, targetH);

        const blob = await new Promise<Blob | null>((resolve) =>
          outCanvas.toBlob(resolve, "image/jpeg", 0.85)
        );
        if (blob && blob.size < file.size) {
          const baseName = file.name.replace(/\.[^.]+$/, "");
          optimizedFile = new File([blob], `${baseName}.jpg`, {
            type: "image/jpeg",
            lastModified: Date.now(),
          });
        }
      }
    }

    return {
      isBlurry,
      isLowRes,
      isPoorLighting,
      sharpnessScore,
      width: origW,
      height: origH,
      warning,
      optimizedFile,
    };
  } catch {
    return {
      isBlurry: false,
      isLowRes: false,
      isPoorLighting: false,
      sharpnessScore: 100,
      width: 0,
      height: 0,
      warning: null,
      optimizedFile: file,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

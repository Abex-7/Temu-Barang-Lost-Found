import { Platform } from "react-native";
import { BoundingBox, RedactionResult } from "../types/privacy";
import { getPrivacyBridge } from "./privacyBridge";

function validateBoxes(boxes: BoundingBox[]): BoundingBox[] {
  return boxes.filter(
    (b) =>
      Number.isFinite(b.x0) &&
      Number.isFinite(b.y0) &&
      Number.isFinite(b.x1) &&
      Number.isFinite(b.y1) &&
      b.x1 > b.x0 &&
      b.y1 > b.y0
  );
}

async function runWebSelectiveRedaction(
  imageUri: string,
  boxes: BoundingBox[]
): Promise<RedactionResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error("Gagal memuat gambar untuk proses selective redaction."));
    el.src = imageUri;
  });

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  if (!width || !height) {
    throw new Error("Dimensi gambar tidak valid untuk selective redaction.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia.");
  }

  // 1. Gambar foto asli secara penuh agar bagian non-sensitif tetap tajam & terbaca
  ctx.drawImage(img, 0, 0, width, height);

  // 2. Terapkan blur & pikselasi selektif HANYA pada bounding box PII
  const validBoxes = validateBoxes(boxes);
  for (const box of validBoxes) {
    const x = Math.max(0, Math.floor(box.x0));
    const y = Math.max(0, Math.floor(box.y0));
    const w = Math.min(width - x, Math.ceil(box.x1 - box.x0));
    const h = Math.min(height - y, Math.ceil(box.y1 - box.y0));

    if (w <= 0 || h <= 0) continue;

    // Offscreen downsample -> upsample (pixelate) + Gaussian blur agar tidak bisa direkonstruksi
    const smallCanvas = document.createElement("canvas");
    const scale = 0.08;
    smallCanvas.width = Math.max(2, Math.floor(w * scale));
    smallCanvas.height = Math.max(2, Math.floor(h * scale));
    const sCtx = smallCanvas.getContext("2d");

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    if (sCtx) {
      sCtx.drawImage(canvas, x, y, w, h, 0, 0, smallCanvas.width, smallCanvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        smallCanvas,
        0,
        0,
        smallCanvas.width,
        smallCanvas.height,
        x,
        y,
        w,
        h
      );
      ctx.imageSmoothingEnabled = true;
    }

    if ("filter" in ctx) {
      ctx.filter = "blur(10px)";
      ctx.drawImage(canvas, x, y, w, h, x, y, w, h);
      ctx.filter = "none";
    }

    // Lapisan semi-transparan tipis sebagai penanda area disamarkan
    ctx.fillStyle = "rgba(30, 41, 59, 0.28)";
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  const redactedUri = canvas.toDataURL("image/jpeg", 0.88);
  return {
    redactedUri,
    width,
    height,
    redactionCount: validBoxes.length,
  };
}

/**
 * Menerapkan selective redaction (blur + pikselasi) HANYA pada area bounding box PII.
 * Bagian dokumen yang tidak sensitif tetap dipertahankan agar dapat dibaca.
 */
export async function samarkanAreaSensitif(
  imageUri: string,
  boxes: BoundingBox[]
): Promise<RedactionResult> {
  const trimmed = imageUri.trim();
  if (!trimmed) {
    throw new Error("URI gambar kosong, proses penyamaran tidak dapat dijalankan.");
  }

  const validBoxes = validateBoxes(boxes);

  if (Platform.OS === "web") {
    return runWebSelectiveRedaction(trimmed, validBoxes);
  }

  const bridge = getPrivacyBridge();
  if (!bridge) {
    throw new Error(
      "Engine pemrosesan gambar perangkat belum siap. Pastikan PrivacyImageProcessor terpasang."
    );
  }

  return bridge.runRedaction(trimmed, validBoxes);
}

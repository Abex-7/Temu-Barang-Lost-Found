import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform, Image as RNImage } from "react-native";

// ============================================================================
// KONFIGURASI OPTIMASI GAMBAR (Ubah konstanta ini untuk pengujian A/B)
// ============================================================================
export const ENABLE_COMPRESSION = true;
export const MAX_WIDTH = 1080;
export const COMPRESS_QUALITY = 0.75;
export const OUTPUT_FORMAT: SaveFormat = SaveFormat.JPEG;

export interface ImageSizeInfo {
  bytes: number;
  kb: number;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface OptimizedImageResult {
  uri: string;
  contentType: string;
  extension: string;
  originalSizeBytes: number;
  originalSizeKB: number;
  compressedSizeBytes: number;
  compressedSizeKB: number;
  reductionPercent: number;
  compressionTimeMs: number;
  originalDimensions: ImageDimensions | null;
  finalDimensions: ImageDimensions | null;
}

function formatKB(bytes: number): number {
  return Number((bytes / 1024).toFixed(2));
}

function getContentTypeForFormat(format: SaveFormat): {
  contentType: string;
  extension: string;
} {
  if (format === SaveFormat.WEBP) {
    return { contentType: "image/webp", extension: "webp" };
  }
  if (format === SaveFormat.PNG) {
    return { contentType: "image/png", extension: "png" };
  }
  return { contentType: "image/jpeg", extension: "jpg" };
}

/**
 * Membaca ukuran file lokal dalam bytes dan KB menggunakan API expo-file-system SDK 58 (`File`),
 * dengan fallback `fetch().arrayBuffer()` jika URI berupa blob/content/web.
 */
export async function getLocalFileSize(uri: string): Promise<ImageSizeInfo> {
  if (Platform.OS !== "web") {
    try {
      const file = new File(uri);
      const size = file.size;
      if (typeof size === "number" && size > 0) {
        return { bytes: size, kb: formatKB(size) };
      }
    } catch {
      // Lanjut ke fallback fetch
    }
  }

  try {
    const res = await fetch(uri);
    const buf = await res.arrayBuffer();
    return { bytes: buf.byteLength, kb: formatKB(buf.byteLength) };
  } catch {
    return { bytes: 0, kb: 0 };
  }
}

/**
 * Membaca resolusi asli gambar (width x height) tanpa melakukan decode penuh berulang.
 */
export function getImageDimensions(
  uri: string,
): Promise<ImageDimensions | null> {
  return new Promise((resolve) => {
    RNImage.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve(null),
    );
  });
}

/**
 * Melakukan resize proporsional (hanya jika lebar > MAX_WIDTH) dan kompresi JPEG
 * sebelum gambar diunggah ke Supabase Storage bucket `barang-images`.
 */
// [Modul 5] Resize Proporsional (<= 1080px) & Kompresi JPEG (0.75)
export async function optimizeImageForUpload(
  uri: string,
): Promise<OptimizedImageResult> {
  const startMs = Date.now();
  const [originalSize, originalDimensions] = await Promise.all([
    getLocalFileSize(uri),
    getImageDimensions(uri),
  ]);

  const { contentType, extension } = getContentTypeForFormat(OUTPUT_FORMAT);

  if (!ENABLE_COMPRESSION || Platform.OS === "web") {
    const elapsed = Date.now() - startMs;
    return {
      uri,
      contentType,
      extension,
      originalSizeBytes: originalSize.bytes,
      originalSizeKB: originalSize.kb,
      compressedSizeBytes: originalSize.bytes,
      compressedSizeKB: originalSize.kb,
      reductionPercent: 0,
      compressionTimeMs: elapsed,
      originalDimensions,
      finalDimensions: originalDimensions,
    };
  }

  // Gunakan API ImageManipulator SDK 58 (chainable context + renderAsync + saveAsync)
  const context = ImageManipulator.manipulate(uri);
  if (originalDimensions && originalDimensions.width > MAX_WIDTH) {
    context.resize({ width: MAX_WIDTH });
  }

  const renderedRef = await context.renderAsync();
  const saved = await renderedRef.saveAsync({
    compress: COMPRESS_QUALITY,
    format: OUTPUT_FORMAT,
  });

  // Bebaskan native ImageRef memory segera setelah disimpan
  renderedRef.release?.();

  const compressedSize = await getLocalFileSize(saved.uri);
  const compressionTimeMs = Date.now() - startMs;

  const reductionPercent =
    originalSize.bytes > 0
      ? Number(
          (
            ((originalSize.bytes - compressedSize.bytes) / originalSize.bytes) *
            100
          ).toFixed(1),
        )
      : 0;

  return {
    uri: saved.uri,
    contentType,
    extension,
    originalSizeBytes: originalSize.bytes,
    originalSizeKB: originalSize.kb,
    compressedSizeBytes: compressedSize.bytes,
    compressedSizeKB: compressedSize.kb,
    reductionPercent,
    compressionTimeMs,
    originalDimensions,
    finalDimensions: { width: saved.width, height: saved.height },
  };
}

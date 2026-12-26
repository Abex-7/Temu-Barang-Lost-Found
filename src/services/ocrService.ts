import { Platform } from "react-native";
import { OcrResult, OcrWord } from "../types/privacy";
import { getPrivacyBridge } from "./privacyBridge";

/**
 * Mengekstrak kata dan koordinat bounding box dari hasil Tesseract.js (mendukung v5 & v7).
 */
export function parseTesseractWords(data: unknown): OcrWord[] {
  const words: OcrWord[] = [];
  if (!data || typeof data !== "object") return words;

  const d = data as {
    blocks?: Array<{
      paragraphs?: Array<{
        lines?: Array<{
          words?: Array<{
            text?: string;
            confidence?: number;
            bbox?: { x0: number; y0: number; x1: number; y1: number };
          }>;
        }>;
      }>;
    }>;
    words?: Array<{
      text?: string;
      confidence?: number;
      bbox?: { x0: number; y0: number; x1: number; y1: number };
    }>;
  };

  if (Array.isArray(d.blocks)) {
    let lineIndex = 0;
    for (const block of d.blocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          for (const w of line.words ?? []) {
            if (w.text && w.bbox) {
              words.push({
                text: w.text,
                confidence: w.confidence,
                bbox: {
                  x0: w.bbox.x0,
                  y0: w.bbox.y0,
                  x1: w.bbox.x1,
                  y1: w.bbox.y1,
                },
                lineIndex,
              });
            }
          }
          lineIndex++;
        }
      }
    }
    if (words.length > 0) return words;
  }

  if (Array.isArray(d.words)) {
    for (const w of d.words) {
      if (w.text && w.bbox) {
        words.push({
          text: w.text,
          confidence: w.confidence,
          bbox: {
            x0: w.bbox.x0,
            y0: w.bbox.y0,
            x1: w.bbox.x1,
            y1: w.bbox.y1,
          },
        });
      }
    }
  }

  return words;
}

async function getWebImageDimensions(
  imageUri: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () =>
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    img.onerror = () =>
      reject(new Error("Gagal memuat gambar untuk membaca dimensi OCR."));
    img.src = imageUri;
  });
}

async function runWebOcr(imageUri: string): Promise<OcrResult> {
  const Tesseract = await import("tesseract.js");
  const { width, height } = await getWebImageDimensions(imageUri);

  const worker = await Tesseract.createWorker("eng");
  try {
    const result = await worker.recognize(
      imageUri,
      {},
      { blocks: true, text: true }
    );
    const words = parseTesseractWords(result.data);
    return {
      text: result.data?.text ?? "",
      words,
      imageWidth: width,
      imageHeight: height,
      engine: "tesseract.js-web",
    };
  } finally {
    await worker.terminate();
  }
}

/**
 * Menjalankan OCR pada foto dokumen untuk mendapatkan teks dan bounding box tiap kata.
 * Tidak menggunakan API berbayar atau API key eksternal.
 */
export async function ekstrakTeksDenganOcr(
  imageUri: string
): Promise<OcrResult> {
  const trimmed = imageUri.trim();
  if (!trimmed) {
    throw new Error("URI gambar kosong, proses OCR tidak dapat dijalankan.");
  }

  if (Platform.OS === "web") {
    return runWebOcr(trimmed);
  }

  const bridge = getPrivacyBridge();
  if (!bridge) {
    throw new Error(
      "Engine OCR perangkat belum siap. Pastikan komponen PrivacyImageProcessor terpasang."
    );
  }

  return bridge.runOcr(trimmed);
}

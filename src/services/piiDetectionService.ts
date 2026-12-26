import {
  BoundingBox,
  OcrResult,
  OcrWord,
  PiiDetectionResult,
  PiiMatch,
  PiiType,
} from "../types/privacy";

const LABEL_MAP: Record<PiiType, string> = {
  NIK: "NIK",
  NIM: "NIM",
  TELEPON: "Nomor Telepon",
  EMAIL: "Email",
  NPWP: "NPWP",
  BPJS: "Nomor BPJS/KIS",
  NO_IDENTITAS: "Nomor Identitas",
  TANGGAL_LAHIR: "Tanggal Lahir",
  ALAMAT: "Alamat",
};

const PII_LABELS_NIK = /^(nik|no\.?\s*nik|ktp)$/i;
const PII_LABELS_NIM = /^(nim|npm|nrp|pokok)$/i;
const PII_LABELS_TELEPON = /^(hp|telp|telepon|wa|whatsapp|no\.?\s*hp|kontak|phone)$/i;
const PII_LABELS_BPJS = /^(bpjs|kis|jkn)$/i;
const PII_LABELS_NPWP = /^(npwp)$/i;
const PII_LABELS_IDENTITAS = /^(sim|paspor|passport|kk|identitas|registrasi|reg)$/i;
const PII_LABELS_TTL = /^(ttl|lahir)$/i;
const PII_LABELS_ALAMAT = /^(alamat|address)$/i;

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^(?:\+?62|0)8[1-9][0-9\-.\s]{6,13}$/;
const DATE_REGEX = /^(?:\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4})$/;
const NPWP_REGEX = /^\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}$/;

/**
 * Menyamarkan nilai PII untuk log/metadata agar nilai asli tidak pernah tersimpan di log.
 */
export function maskPiiValue(value: string): string {
  const clean = value.trim();
  if (clean.length <= 4) return "****";
  return `${clean.slice(0, 2)}${"*".repeat(Math.max(4, clean.length - 4))}${clean.slice(-2)}`;
}

function cleanToken(text: string): string {
  return text.replace(/^[:;,.\-()\[\]"']+|[:;,.\-()\[\]"']+$/g, "").trim();
}

function digitsOnly(text: string): string {
  return text.replace(/\D/g, "");
}

function mergeBoundingBoxes(boxes: BoundingBox[]): BoundingBox {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

export function expandBoundingBox(
  box: BoundingBox,
  imageWidth: number,
  imageHeight: number
): BoundingBox {
  const boxHeight = Math.max(8, box.y1 - box.y0);
  const padX = Math.max(6, Math.round(boxHeight * 0.25));
  const padY = Math.max(4, Math.round(boxHeight * 0.2));

  return {
    x0: Math.max(0, Math.floor(box.x0 - padX)),
    y0: Math.max(0, Math.floor(box.y0 - padY)),
    x1: imageWidth > 0 ? Math.min(imageWidth, Math.ceil(box.x1 + padX)) : Math.ceil(box.x1 + padX),
    y1: imageHeight > 0 ? Math.min(imageHeight, Math.ceil(box.y1 + padY)) : Math.ceil(box.y1 + padY),
  };
}

/**
 * Mengelompokkan kata-kata OCR menjadi baris berdasarkan lineIndex atau kedekatan koordinat Y.
 */
function groupWordsByLine(words: OcrWord[]): OcrWord[][] {
  if (words.length === 0) return [];

  const hasExplicitLines = words.every((w) => typeof w.lineIndex === "number");
  if (hasExplicitLines) {
    const map = new Map<number, OcrWord[]>();
    for (const w of words) {
      const idx = w.lineIndex ?? 0;
      const arr = map.get(idx) ?? [];
      arr.push(w);
      map.set(idx, arr);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, arr]) => arr.sort((a, b) => a.bbox.x0 - b.bbox.x0));
  }

  const sorted = [...words].sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const lines: OcrWord[][] = [];

  for (const word of sorted) {
    const midY = (word.bbox.y0 + word.bbox.y1) / 2;
    const h = Math.max(10, word.bbox.y1 - word.bbox.y0);

    const targetLine = lines.find((line) => {
      const ref = line[0];
      const refMidY = (ref.bbox.y0 + ref.bbox.y1) / 2;
      return Math.abs(midY - refMidY) <= h * 0.65;
    });

    if (targetLine) {
      targetLine.push(word);
    } else {
      lines.push([word]);
    }
  }

  return lines.map((line) => line.sort((a, b) => a.bbox.x0 - b.bbox.x0));
}

function isValidBox(box: BoundingBox): boolean {
  return (
    Number.isFinite(box.x0) &&
    Number.isFinite(box.y0) &&
    Number.isFinite(box.x1) &&
    Number.isFinite(box.y1) &&
    box.x1 > box.x0 &&
    box.y1 > box.y0
  );
}

/**
 * Mendeteksi PII dari hasil OCR (kata + bounding box) tanpa menganggap seluruh teks sebagai sensitif.
 * Label seperti "NIK:", "NIM:", "KARTU TANDA PENDUDUK", "UMM" tetap dipertahankan agar dokumen tetap terbaca.
 */
export function deteksiPiiDariOcr(ocr: OcrResult): PiiDetectionResult {
  const validWords = (ocr.words ?? []).filter(
    (w) => w.text && w.text.trim().length > 0 && isValidBox(w.bbox)
  );

  const matches: PiiMatch[] = [];
  const lines = groupWordsByLine(validWords);

  const pushMatch = (
    type: PiiType,
    rawValue: string,
    boxes: BoundingBox[],
    confidence?: number
  ) => {
    if (boxes.length === 0) return;
    const merged = mergeBoundingBoxes(boxes);
    const expanded = expandBoundingBox(merged, ocr.imageWidth, ocr.imageHeight);
    matches.push({
      type,
      label: LABEL_MAP[type],
      maskedValue: maskPiiValue(rawValue),
      bbox: expanded,
      confidence,
    });
  };

  for (const line of lines) {
    const usedIndices = new Set<number>();

    for (let i = 0; i < line.length; i++) {
      if (usedIndices.has(i)) continue;

      const word = line[i];
      const cleaned = cleanToken(word.text);
      const digits = digitsOnly(cleaned);

      // 1. Cek label konteks pada baris yang sama (misal "NIK : 3507...", "NIM : 2021...")
      if (PII_LABELS_NIK.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "-") continue;
          if (/^\d[\d\s\-]{3,}$/.test(nextClean) || digitsOnly(nextClean).length >= 4) {
            valueWords.push(line[j]);
            usedIndices.add(j);
          } else {
            break;
          }
        }
        if (valueWords.length > 0) {
          pushMatch(
            "NIK",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      if (PII_LABELS_NIM.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "-") continue;
          if (digitsOnly(nextClean).length >= 4) {
            valueWords.push(line[j]);
            usedIndices.add(j);
          } else {
            break;
          }
        }
        if (valueWords.length > 0) {
          pushMatch(
            "NIM",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      if (PII_LABELS_TELEPON.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "-") continue;
          if (digitsOnly(nextClean).length >= 3 || /^\+?\d+$/.test(nextClean)) {
            valueWords.push(line[j]);
            usedIndices.add(j);
          } else {
            break;
          }
        }
        if (valueWords.length > 0) {
          pushMatch(
            "TELEPON",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      if (PII_LABELS_BPJS.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "-") continue;
          if (digitsOnly(nextClean).length >= 4) {
            valueWords.push(line[j]);
            usedIndices.add(j);
          } else {
            break;
          }
        }
        if (valueWords.length > 0) {
          pushMatch(
            "BPJS",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      if (PII_LABELS_NPWP.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "-") continue;
          if (digitsOnly(nextClean).length >= 2 || NPWP_REGEX.test(nextClean)) {
            valueWords.push(line[j]);
            usedIndices.add(j);
          } else {
            break;
          }
        }
        if (valueWords.length > 0) {
          pushMatch(
            "NPWP",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      if (PII_LABELS_IDENTITAS.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "-") continue;
          if (/^[A-Z0-9\-.]{4,}$/i.test(nextClean) && /\d/.test(nextClean)) {
            valueWords.push(line[j]);
            usedIndices.add(j);
          } else {
            break;
          }
        }
        if (valueWords.length > 0) {
          pushMatch(
            "NO_IDENTITAS",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      if (PII_LABELS_TTL.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "/") continue;
          if (DATE_REGEX.test(nextClean) || /\d{2,4}/.test(nextClean)) {
            valueWords.push(line[j]);
            usedIndices.add(j);
          }
        }
        if (valueWords.length > 0) {
          pushMatch(
            "TANGGAL_LAHIR",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      if (PII_LABELS_ALAMAT.test(cleaned)) {
        const valueWords: OcrWord[] = [];
        for (let j = i + 1; j < line.length; j++) {
          const nextClean = cleanToken(line[j].text);
          if (nextClean === ":" || nextClean === "-") continue;
          valueWords.push(line[j]);
          usedIndices.add(j);
        }
        if (valueWords.length > 0) {
          pushMatch(
            "ALAMAT",
            valueWords.map((w) => w.text).join(" "),
            valueWords.map((w) => w.bbox),
            word.confidence
          );
          continue;
        }
      }

      // 2. Deteksi berbasis pola mandiri (tanpa label di sebelahnya)
      if (EMAIL_REGEX.test(cleaned)) {
        usedIndices.add(i);
        pushMatch("EMAIL", cleaned, [word.bbox], word.confidence);
        continue;
      }

      if (NPWP_REGEX.test(cleaned)) {
        usedIndices.add(i);
        pushMatch("NPWP", cleaned, [word.bbox], word.confidence);
        continue;
      }

      if (PHONE_REGEX.test(cleaned) && digits.length >= 10 && digits.length <= 14) {
        usedIndices.add(i);
        pushMatch("TELEPON", cleaned, [word.bbox], word.confidence);
        continue;
      }

      // NIK 16 digit berdiri sendiri
      if (/^\d{16}$/.test(digits)) {
        usedIndices.add(i);
        pushMatch("NIK", digits, [word.bbox], word.confidence);
        continue;
      }

      // NIM UMM 15 digit berdiri sendiri (misal 202110370311001)
      if (/^(19|20)\d{13}$/.test(digits)) {
        usedIndices.add(i);
        pushMatch("NIM", digits, [word.bbox], word.confidence);
        continue;
      }

      // Nomor BPJS 13 digit berdiri sendiri (diawali 000)
      if (/^000\d{10}$/.test(digits)) {
        usedIndices.add(i);
        pushMatch("BPJS", digits, [word.bbox], word.confidence);
        continue;
      }
    }
  }

  const detectedTypes = Array.from(new Set(matches.map((m) => m.type)));
  const redactionBoxes = matches.map((m) => m.bbox);

  return {
    hasPii: matches.length > 0,
    matches,
    detectedTypes,
    redactionBoxes,
  };
}

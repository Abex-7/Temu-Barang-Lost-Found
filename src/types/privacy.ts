export interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrWord {
  text: string;
  bbox: BoundingBox;
  confidence?: number;
  lineIndex?: number;
}

export interface OcrResult {
  text: string;
  words: OcrWord[];
  imageWidth: number;
  imageHeight: number;
  engine: string;
}

export type PiiType =
  | "NIK"
  | "NIM"
  | "TELEPON"
  | "EMAIL"
  | "NPWP"
  | "BPJS"
  | "NO_IDENTITAS"
  | "TANGGAL_LAHIR"
  | "ALAMAT";

export interface PiiMatch {
  type: PiiType;
  label: string;
  maskedValue: string;
  bbox: BoundingBox;
  confidence?: number;
}

export interface PiiDetectionResult {
  hasPii: boolean;
  matches: PiiMatch[];
  detectedTypes: PiiType[];
  redactionBoxes: BoundingBox[];
}

export interface RedactionResult {
  redactedUri: string;
  width: number;
  height: number;
  redactionCount: number;
}

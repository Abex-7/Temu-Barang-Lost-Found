import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { Barang, PrivacyStatus } from "../types/barang";
import { PiiType } from "../types/privacy";
import { ekstrakTeksDenganOcr } from "./ocrService";
import { deteksiPiiDariOcr } from "./piiDetectionService";
import { samarkanAreaSensitif } from "./imageRedactionService";

export const PRIVATE_STORAGE_BUCKET = "barang-private";
export const PUBLIC_STORAGE_BUCKET = "barang-images";
export const PUBLIC_REDACTED_FOLDER = "redacted";

export interface PrivacyUploadOutcome {
  success: boolean;
  privateImagePath: string;
  previewImageUrl: string | null;
  privacyStatus: Extract<PrivacyStatus, "protected" | "failed">;
  detectedPiiTypes: PiiType[];
  redactionCount: number;
  error?: string;
}

function getExtensionAndMime(uri: string): { ext: string; contentType: string } {
  const lower = uri.toLowerCase();
  if (lower.includes("image/png") || lower.includes(".png")) {
    return { ext: "png", contentType: "image/png" };
  }
  if (lower.includes("image/webp") || lower.includes(".webp")) {
    return { ext: "webp", contentType: "image/webp" };
  }
  return { ext: "jpg", contentType: "image/jpeg" };
}

async function readUriAsArrayBuffer(uri: string): Promise<ArrayBuffer> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error("Gagal membaca file foto untuk diunggah.");
  }
  return response.arrayBuffer();
}

/**
 * Mengunggah foto asli ke bucket privat 'barang-private'.
 * Path selalu diawali userId agar sesuai dengan kebijakan RLS storage.objects.
 */
export async function uploadFotoAsliPrivat(
  uri: string,
  userId: string
): Promise<string> {
  const trimmed = uri.trim();
  if (!trimmed) {
    throw new Error("URI foto privat tidak boleh kosong.");
  }
  if (!userId) {
    throw new Error("Pengguna harus login untuk mengunggah foto privat.");
  }

  const { ext, contentType } = getExtensionAndMime(trimmed);
  const filePath = `${userId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  if (!isSupabaseConfigured) {
    return filePath;
  }

  const arrayBuffer = await readUriAsArrayBuffer(trimmed);
  const { error } = await supabase.storage
    .from(PRIVATE_STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Gagal mengunggah foto asli ke penyimpanan privat (${error.message}). Pastikan migrasi 04_privacy_document_protection.sql sudah dijalankan.`
    );
  }

  return filePath;
}

/**
 * Mengunggah hasil foto preview yang sudah disamarkan (selective redaction)
 * ke folder 'redacted/' di bucket 'barang-images'.
 * Foto asli TIDAK PERNAH diunggah melalui fungsi ini.
 */
export async function uploadPreviewTersamar(
  redactedUri: string,
  userId: string
): Promise<string> {
  const trimmed = redactedUri.trim();
  if (!trimmed) {
    throw new Error("URI hasil redaction kosong.");
  }

  if (!isSupabaseConfigured) {
    return trimmed;
  }

  const { ext, contentType } = getExtensionAndMime(trimmed);
  const filePath = `${PUBLIC_REDACTED_FOLDER}/${userId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  const arrayBuffer = await readUriAsArrayBuffer(trimmed);
  const { error } = await supabase.storage
    .from(PUBLIC_STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Gagal mengunggah preview tersamar (${error.message}).`);
  }

  const { data } = supabase.storage
    .from(PUBLIC_STORAGE_BUCKET)
    .getPublicUrl(filePath);

  return data.publicUrl;
}

/**
 * Orkestrasi penuh mode PRIVAT:
 * 1. Simpan foto asli ke bucket privat 'barang-private'.
 * 2. Jalankan OCR & deteksi PII.
 * 3. Jalankan selective redaction (blur hanya pada area PII).
 * 4. Unggah preview hasil blur ke bucket publik.
 *
 * Jika OCR, deteksi PII, atau blur gagal:
 * - Foto asli tetap aman di 'barang-private'.
 * - Preview publik TIDAK dibuat (previewImageUrl = null).
 * - Mengembalikan privacyStatus = 'failed' beserta pesan error yang jelas.
 */
export async function prosesDanUnggahFotoPrivat(
  imageUri: string,
  userId: string
): Promise<PrivacyUploadOutcome> {
  const privateImagePath = await uploadFotoAsliPrivat(imageUri, userId);

  try {
    const ocrResult = await ekstrakTeksDenganOcr(imageUri);
    const piiResult = deteksiPiiDariOcr(ocrResult);
    const redacted = await samarkanAreaSensitif(
      imageUri,
      piiResult.redactionBoxes
    );

    const previewImageUrl = await uploadPreviewTersamar(
      redacted.redactedUri,
      userId
    );

    return {
      success: true,
      privateImagePath,
      previewImageUrl,
      privacyStatus: "protected",
      detectedPiiTypes: piiResult.detectedTypes,
      redactionCount: redacted.redactionCount,
    };
  } catch (err) {
    return {
      success: false,
      privateImagePath,
      previewImageUrl: null,
      privacyStatus: "failed",
      detectedPiiTypes: [],
      redactionCount: 0,
      error:
        err instanceof Error
          ? err.message
          : "Pemrosesan OCR atau penyamaran foto gagal.",
    };
  }
}

/**
 * Mengambil Temporary Signed URL untuk melihat foto asli di bucket 'barang-private'.
 * Hanya pemilik laporan atau Admin terverifikasi yang diizinkan.
 * Tidak menggunakan service_role key di frontend; otorisasi ditegakkan oleh RLS Supabase Storage.
 */
export async function ambilSignedUrlFotoAsli(
  barang: Pick<Barang, "id" | "user_id" | "is_private" | "private_image_path">,
  currentUserId?: string | null,
  isAdmin: boolean = false,
  expiresInSeconds: number = 60
): Promise<string> {
  if (!barang.is_private || !barang.private_image_path) {
    throw new Error("Laporan ini tidak memiliki foto asli privat.");
  }

  if (!currentUserId) {
    throw new Error(
      "Autentikasi diperlukan untuk mengakses foto dokumen asli."
    );
  }

  const isOwner = Boolean(barang.user_id && barang.user_id === currentUserId);
  if (!isOwner && !isAdmin) {
    throw new Error(
      "Akses ditolak: hanya pemilik laporan atau Admin yang dapat melihat foto asli."
    );
  }

  if (!isSupabaseConfigured) {
    throw new Error("Supabase belum dikonfigurasi untuk membuat signed URL.");
  }

  const { data, error } = await supabase.storage
    .from(PRIVATE_STORAGE_BUCKET)
    .createSignedUrl(barang.private_image_path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(
      error?.message ||
        "Gagal membuat signed URL sementara untuk foto asli privat."
    );
  }

  return data.signedUrl;
}

/**
 * Mencoba ulang proses OCR + deteksi PII + selective redaction
 * menggunakan foto asli yang sudah tersimpan aman di 'barang-private'.
 */
export async function cobaUlangProteksiFoto(
  barang: Barang,
  currentUserId?: string | null,
  isAdmin: boolean = false
): Promise<Barang> {
  if (!currentUserId) {
    throw new Error("Anda harus login untuk mencoba ulang pemrosesan foto.");
  }

  const signedOriginalUrl = await ambilSignedUrlFotoAsli(
    barang,
    currentUserId,
    isAdmin,
    120
  );

  try {
    const ocrResult = await ekstrakTeksDenganOcr(signedOriginalUrl);
    const piiResult = deteksiPiiDariOcr(ocrResult);
    const redacted = await samarkanAreaSensitif(
      signedOriginalUrl,
      piiResult.redactionBoxes
    );

    const targetFolderUserId = barang.user_id || currentUserId;
    const previewImageUrl = await uploadPreviewTersamar(
      redacted.redactedUri,
      targetFolderUserId
    );

    const { data, error } = await supabase
      .from("barang")
      .update({
        gambar: previewImageUrl,
        privacy_status: "protected",
        detected_pii_types: piiResult.detectedTypes,
        redaction_count: redacted.redactionCount,
        privacy_error: null,
      })
      .eq("id", barang.id)
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return data as Barang;
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Pemrosesan ulang OCR atau penyamaran gagal.";

    if (isSupabaseConfigured) {
      await supabase
        .from("barang")
        .update({
          privacy_status: "failed",
          privacy_error: message,
        })
        .eq("id", barang.id);
    }

    throw new Error(message);
  }
}

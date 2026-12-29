import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { optimizeImageForUpload } from "../utils/imageOptimizer";
import { KlaimBarang, SengketaKlaim } from "../types/barang";
import { PRIVATE_STORAGE_BUCKET } from "./privacyStorageService";
import {
  picuPushKlaimDiajukanKePelapor,
  picuPushSengketaKeAdmin,
  picuPushSerahTerimaKePengklaim,
} from "./notificationService";

/**
 * Pengklaim mengajukan klaim kepemilikan barang disertai ciri-ciri khusus barang.
 * Database menegakkan UNIQUE (barang_id, pengklaim_id) dan hanya mengizinkan jika status_klaim = 'Tersedia'.
 */
export async function ajukanKlaimBarang(
  barangId: string,
  buktiKepemilikan: string,
  kontakPengklaim?: string
): Promise<KlaimBarang> {
  const cleanBukti = buktiKepemilikan.trim();
  if (!cleanBukti) {
    throw new Error("Ciri-ciri atau bukti kepemilikan wajib diisi.");
  }

  if (!isSupabaseConfigured) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user?.id) {
    throw new Error("Silakan login terlebih dahulu untuk mengajukan klaim.");
  }

  const { data, error } = await supabase
    .from("klaim_barang")
    .insert({
      barang_id: barangId,
      pengklaim_id: user.id,
      bukti_kepemilikan: cleanBukti,
      kontak_pengklaim: kontakPengklaim?.trim() || null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("Anda sudah mengajukan klaim untuk barang ini.");
    }
    throw new Error(error.message);
  }

  // Picu push notification ke pelapor/penemu barang
  picuPushKlaimDiajukanKePelapor(barangId).catch(() => {});

  return data as KlaimBarang;
}

/**
 * Mengambil daftar pengajuan klaim yang masuk pada semua barang milik pelapor (untuk Inbox Notifikasi).
 */
export async function muatKlaimMasukUntukPelapor(
  pelaporUserId: string
): Promise<
  (KlaimBarang & { barang?: { id: string; nama: string; user_id?: string } | null })[]
> {
  if (!isSupabaseConfigured || !pelaporUserId) return [];

  const { data, error } = await supabase
    .from("klaim_barang")
    .select(
      `
      *,
      barang:barang_id!inner (
        id,
        nama,
        user_id
      )
    `
    )
    .eq("barang.user_id", pelaporUserId)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    throw new Error(error.message);
  }

  return (
    (data as (KlaimBarang & {
      barang?: { id: string; nama: string; user_id?: string } | null;
    })[]) ?? []
  );
}

/**
 * Mengambil daftar pengajuan klaim untuk suatu barang (terlihat oleh pelapor, pengklaim terkait, atau Admin).
 */
export async function muatDaftarKlaimBarang(
  barangId: string
): Promise<KlaimBarang[]> {
  if (!isSupabaseConfigured || !barangId) return [];

  const { data, error } = await supabase
    .from("klaim_barang")
    .select("*")
    .eq("barang_id", barangId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data as KlaimBarang[]) ?? [];
}

/**
 * Mengunggah foto wajah pengklaim saat serah-terima ke bucket PRIVAT ('barang-private').
 * Hanya dapat diakses oleh pelapor, pengklaim terkait, dan Admin via Signed URL.
 */
export async function unggahFotoWajahPengklaim(
  uri: string,
  pelaporUserId: string,
  barangId: string,
  klaimId: string
): Promise<string> {
  const trimmed = uri.trim();
  if (!trimmed) {
    throw new Error("Foto wajah pengklaim wajib diambil.");
  }

  const optimized = await optimizeImageForUpload(trimmed);
  const response = await fetch(optimized.uri);
  if (!response.ok) {
    throw new Error("Gagal membaca file foto wajah pengklaim.");
  }

  const arrayBuffer = await response.arrayBuffer();
  const filePath = `${pelaporUserId}/handover-${barangId}-${klaimId}.${optimized.extension}`;

  const { error } = await supabase.storage
    .from(PRIVATE_STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType: optimized.contentType,
      upsert: true,
    });

  if (error) {
    throw new Error(
      `Gagal mengunggah foto bukti serah-terima ke bucket privat (${error.message}).`
    );
  }

  return filePath;
}

/**
 * Pelapor menyerahkan barang ke pengklaim terpilih dengan wajib melampirkan foto wajah pengklaim.
 * Menggunakan fungsi RPC atomik serahkan_barang_dengan_bukti() untuk mencegah klaim ganda.
 */
export async function serahkanBarangDenganBukti(
  barangId: string,
  klaimId: string,
  fotoWajahUri: string
): Promise<{
  barang_id: string;
  klaim_id: string;
  pengklaim_id: string;
  status_klaim: "Diserahkan";
  foto_wajah_path: string;
}> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user?.id) {
    throw new Error("Autentikasi diperlukan untuk melakukan serah-terima.");
  }

  const fotoPath = await unggahFotoWajahPengklaim(
    fotoWajahUri,
    user.id,
    barangId,
    klaimId
  );

  const { data, error } = await supabase.rpc("serahkan_barang_dengan_bukti", {
    p_barang_id: barangId,
    p_klaim_id: klaimId,
    p_foto_wajah_path: fotoPath,
  });

  if (error) {
    throw new Error(error.message);
  }

  // Picu push notification ke pengklaim bahwa serah-terima telah selesai
  picuPushSerahTerimaKePengklaim(barangId, klaimId).catch(() => {});

  return data as {
    barang_id: string;
    klaim_id: string;
    pengklaim_id: string;
    status_klaim: "Diserahkan";
    foto_wajah_path: string;
  };
}

/**
 * Mengambil temporary Signed URL (60 detik) untuk melihat foto wajah pengklaim dari bucket privat.
 */
export async function ambilSignedUrlFotoWajah(
  fotoPath: string,
  expiresInSeconds: number = 60
): Promise<string> {
  if (!fotoPath) {
    throw new Error("Path foto bukti serah-terima tidak tersedia.");
  }

  const { data, error } = await supabase.storage
    .from(PRIVATE_STORAGE_BUCKET)
    .createSignedUrl(fotoPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(
      error?.message || "Gagal membuat tautan aman foto serah-terima."
    );
  }

  return data.signedUrl;
}

/**
 * Pemilik asli melaporkan sengketa ke Admin jika barang miliknya diklaim oleh orang lain.
 * Memicu push notification langsung ke Admin.
 */
export async function laporkanSengketaKlaim(
  barangId: string,
  alasan: string,
  kontakPelaporSengketa?: string
): Promise<SengketaKlaim> {
  const cleanAlasan = alasan.trim();
  if (!cleanAlasan) {
    throw new Error("Alasan atau kronologi sengketa wajib diisi.");
  }

  if (!isSupabaseConfigured) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user?.id) {
    throw new Error("Silakan login terlebih dahulu untuk melapor ke Admin.");
  }

  const { data, error } = await supabase
    .from("sengketa_klaim")
    .insert({
      barang_id: barangId,
      pelapor_sengketa_id: user.id,
      alasan: cleanAlasan,
      kontak_pelapor_sengketa: kontakPelaporSengketa?.trim() || null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("Anda sudah mengirimkan laporan sengketa untuk barang ini.");
    }
    throw new Error(error.message);
  }

  // Picu push notification ke Admin
  picuPushSengketaKeAdmin(barangId).catch(() => {});

  return data as SengketaKlaim;
}

/**
 * Mengambil daftar laporan sengketa untuk Dashboard Admin (beserta detail barang & foto serah-terima).
 */
export async function muatDaftarSengketaAdmin(): Promise<SengketaKlaim[]> {
  if (!isSupabaseConfigured) return [];

  const { data, error } = await supabase
    .from("sengketa_klaim")
    .select(
      `
      *,
      barang:barang_id (
        id,
        nama,
        kategori,
        lokasi,
        status,
        status_klaim,
        kontak,
        foto_serah_terima_path,
        diserahkan_at,
        klaim_disetujui_id
      )
    `
    )
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data as SengketaKlaim[]) ?? [];
}

/**
 * Admin menandai laporan sengketa sudah selesai ditindaklanjuti (1 tombol ringkas).
 */
export async function tandaiSengketaSelesaiAdmin(
  sengketaId: string
): Promise<SengketaKlaim> {
  const { data, error } = await supabase
    .from("sengketa_klaim")
    .update({
      status: "Selesai",
      diselesaikan_at: new Date().toISOString(),
    })
    .eq("id", sengketaId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as SengketaKlaim;
}

/**
 * Mengambil daftar klaim yang pernah diajukan oleh pengklaim tertentu (untuk Riwayat Aktivitas & Statistik Profil).
 */
export async function muatKlaimPengguna(
  pengklaimId: string
): Promise<(KlaimBarang & { barang?: { id: string; nama: string; lokasi: string; gambar?: string | null; status: string } | null })[]> {
  if (!isSupabaseConfigured || !pengklaimId) return [];

  const { data, error } = await supabase
    .from("klaim_barang")
    .select(
      `
      *,
      barang:barang_id (
        id,
        nama,
        lokasi,
        gambar,
        status
      )
    `
    )
    .eq("pengklaim_id", pengklaimId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message);
  }

  return (
    (data as (KlaimBarang & {
      barang?: { id: string; nama: string; lokasi: string; gambar?: string | null; status: string } | null;
    })[]) ?? []
  );
}

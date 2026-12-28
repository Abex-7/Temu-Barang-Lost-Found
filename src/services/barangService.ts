import { Barang, StatusBarang, StatusVerifikasi } from "../types/barang";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { daftarBarang as fallbackBarang } from "../data/barang";
import { optimizeImageForUpload } from "../utils/imageOptimizer";
import { prosesDanUnggahFotoPrivat } from "./privacyStorageService";
import {
  denganRetry,
  ErrorJaringan,
  statusBolehDiulang,
  type OpsiRetry,
} from "../lib/retry";

export interface FilterBarangParams {
  status?: "Semua" | StatusBarang;
  keyword?: string;
  kategori?: string;
  page?: number;
  pageSize?: number;
}

export interface PaginatedBarangResult {
  data: Barang[];
  totalCount: number;
  hasMore: boolean;
  ringkasan?: RingkasanJumlahBarang;
}

export interface RingkasanJumlahBarang {
  dicari: number;
  ditemukan: number;
}

function sanitasiKeywordOr(keyword: string): string {
  // Mencegah karakter khusus PostgREST filter (.or) merusak sintaks query
  return keyword.trim().replace(/[,()%*]/g, " ").trim();
}

export async function cariBarang(
  kata: string,
  status: "Semua" | StatusBarang,
  kategori: string,
  from: number,
  pageSize: number
): Promise<PaginatedBarangResult> {
  const { data, error } = await supabase.rpc("cari_barang", {
    p_kata: kata,
    p_status: status === "Semua" ? null : status,
    p_kategori: kategori === "Semua" ? null : kategori,
    p_limit: pageSize,
    p_offset: from,
  });

  if (error) {
    throw new Error(error.message);
  }

  const hasil = data as { data: Barang[] } & RingkasanJumlahBarang;
  const { dicari, ditemukan } = hasil;
  const total =
    status === "Dicari"
      ? dicari
      : status === "Ditemukan"
      ? ditemukan
      : dicari + ditemukan;

  return {
    data: hasil.data,
    totalCount: total,
    hasMore: from + hasil.data.length < total,
    ringkasan: { dicari, ditemukan },
  };
}

/**
 * SELECT (Terpaginasi + Server-Side Filter):
 * Dirancang untuk menangani 100.000+ baris data di Supabase tanpa terkena limit 1.000 baris
 * dan tanpa membebani memori perangkat mobile.
 */
export async function muatBarangTerpaginasi({
  status = "Semua",
  keyword = "",
  kategori = "Semua",
  page = 0,
  pageSize = 15,
}: FilterBarangParams): Promise<PaginatedBarangResult> {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const kata = keyword.trim();

  if (isSupabaseConfigured) {
    if (kata.length > 0) {
      return cariBarang(kata, status, kategori, from, pageSize);
    }

    let query = supabase
      .from("barang")
      .select("*", { count: "exact" });

    if (status && status !== "Semua") {
      query = query.eq("status", status);
    }

    if (kategori && kategori !== "Semua") {
      query = query.ilike("kategori", `%${kategori}%`);
    }

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data as Barang[]) ?? [];
    const total = count ?? rows.length;
    return {
      data: rows,
      totalCount: total,
      hasMore: from + rows.length < total,
    };
  }

  // Fallback data lokal (jika offline / belum konfigurasi)
  const kataLower = keyword.trim().toLowerCase();
  const filtered = fallbackBarang.filter((barang) => {
    if (status && status !== "Semua" && barang.status !== status) return false;
    if (
      kategori !== "Semua" &&
      !barang.kategori.toLowerCase().includes(kategori.toLowerCase())
    ) {
      return false;
    }
    if (kataLower.length > 0) {
      return (
        barang.nama.toLowerCase().includes(kataLower) ||
        barang.lokasi.toLowerCase().includes(kataLower) ||
        barang.kategori.toLowerCase().includes(kataLower)
      );
    }
    return true;
  });

  const sliced = filtered.slice(from, to + 1);
  return {
    data: sliced,
    totalCount: filtered.length,
    hasMore: from + sliced.length < filtered.length,
  };
}

/**
 * Mengambil total jumlah barang Dicari dan Ditemukan secara ringan
 * menggunakan HEAD count query (tidak mengunduh baris data).
 */
export async function muatRingkasanJumlahBarang(
  keyword: string = "",
  kategori: string = "Semua"
): Promise<RingkasanJumlahBarang> {
  const cleanKata = sanitasiKeywordOr(keyword);

  if (isSupabaseConfigured) {
    const hitungStatus = async (status: StatusBarang): Promise<number> => {
      let query = supabase
        .from("barang")
        .select("*", { count: "exact", head: true })
        .eq("status", status);

      if (kategori && kategori !== "Semua") {
        query = query.ilike("kategori", `%${kategori}%`);
      }

      if (cleanKata.length > 0) {
        query = query.or(
          `nama.ilike.%${cleanKata}%,lokasi.ilike.%${cleanKata}%,kategori.ilike.%${cleanKata}%`
        );
      }

      const { count, error } = await query;
      if (error) throw new Error(error.message);
      return count ?? 0;
    };

    const [dicari, ditemukan] = await Promise.all([
      hitungStatus("Dicari"),
      hitungStatus("Ditemukan"),
    ]);

    return { dicari, ditemukan };
  }
  //loop hitung dicari/ditemukan
  const kataLower = keyword.trim().toLowerCase();
  const cocok = fallbackBarang.filter((barang) => {
    if (
      kategori !== "Semua" &&
      !barang.kategori.toLowerCase().includes(kategori.toLowerCase())
    ) {
      return false;
    }
    if (kataLower.length > 0) {
      return (
        barang.nama.toLowerCase().includes(kataLower) ||
        barang.lokasi.toLowerCase().includes(kataLower) ||
        barang.kategori.toLowerCase().includes(kataLower)
      );
    }
    return true;
  });

  return {
    dicari: cocok.filter((b) => b.status === "Dicari").length,
    ditemukan: cocok.filter((b) => b.status === "Ditemukan").length,
  };
}

/**
 * SELECT (Milik Pengguna): Mengambil laporan milik user tertentu langsung di PostgreSQL
 * agar tidak mengunduh ratusan ribu data milik orang lain ke perangkat.
 */
export async function muatLaporanPengguna(userId: string): Promise<Barang[]> {
  if (!userId) return [];

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("barang")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error && data) {
        return data as Barang[];
      }
    } catch {
      // Lanjut ke data lokal jika koneksi gagal
    }
  }

  return fallbackBarang.filter((b) => b.user_id === userId);
}

/**
 * SELECT: Mengambil daftar barang dari Supabase Cloud (PostgreSQL) dengan batas aman.
 * Untuk feed skala besar, gunakan muatBarangTerpaginasi().
 */
export async function muatDaftarBarang(limit: number = 50): Promise<Barang[]> {
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("barang")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (!error && data) {
        return data as Barang[];
      }
    } catch {
      // Lanjut ke data lokal jika koneksi Supabase gagal
    }
  }

  // Mengembalikan data lokal (kosong di awal jika belum ada input)
  return fallbackBarang.slice(0, limit);
}

/**
 * SELECT (Detail): Mengambil data satu barang berdasarkan ID.
 */
export async function muatDetailBarang(id: string): Promise<Barang> {
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("barang")
        .select("*")
        .eq("id", id)
        .single();

      if (!error && data) {
        return data as Barang;
      }
    } catch {
      // Lanjut ke fallback data lokal
    }
  }

  // Fallback data lokal
  const item = fallbackBarang.find((b) => b.id === id);
  if (item) return item;

  throw new Error(`Barang dengan id "${id}" tidak ditemukan.`);
}

/**
 * Peta gambar resolusi tinggi Unsplash yang relevan dengan jenis barang kampus.
 * Digunakan jika gambar tidak diisi atau jika gambar adalah placeholder lama.
 */
export function getDefaultGambarBarang(
  nama: string = "",
  kategori: string = ""
): string {
  const query = `${nama} ${kategori}`.toLowerCase();

  if (query.includes("kunci") || query.includes("key")) {
    return "https://images.unsplash.com/photo-1582139329536-e7284fece509?auto=format&fit=crop&w=800&q=80"; // Kunci Motor & Gantungan
  }
  if (
    query.includes("dompet") ||
    query.includes("wallet") ||
    query.includes("uang")
  ) {
    return "https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=800&q=80"; // Dompet Kulit
  }
  if (
    query.includes("flashdisk") ||
    query.includes("usb") ||
    query.includes("flasdisk") ||
    query.includes("drive")
  ) {
    return "https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=800&q=80"; // Flashdisk / USB
  }
  if (
    query.includes("tas") ||
    query.includes("ransel") ||
    query.includes("backpack") ||
    query.includes("bag")
  ) {
    return "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80"; // Tas Ransel
  }
  if (
    query.includes("ktm") ||
    query.includes("kartu") ||
    query.includes("dokumen") ||
    query.includes("ktp") ||
    query.includes("sim") ||
    query.includes("surat") ||
    query.includes("buku")
  ) {
    return "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=800&q=80"; // Kartu / Dokumen / KTM
  }
  if (query.includes("helm") || query.includes("helmet")) {
    return "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=800&q=80"; // Helm Motor
  }
  if (
    query.includes("botol") ||
    query.includes("tumbler") ||
    query.includes("minum") ||
    query.includes("thermos")
  ) {
    return "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=800&q=80"; // Botol Minum / Tumbler
  }
  if (
    query.includes("earphone") ||
    query.includes("tws") ||
    query.includes("headphone") ||
    query.includes("headset") ||
    query.includes("airpod")
  ) {
    return "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80"; // Earphone / TWS
  }
  if (
    query.includes("jaket") ||
    query.includes("hoodie") ||
    query.includes("baju") ||
    query.includes("sweater") ||
    query.includes("pakaian")
  ) {
    return "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80"; // Jaket / Hoodie
  }
  if (
    query.includes("jam") ||
    query.includes("watch") ||
    query.includes("arloji")
  ) {
    return "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80"; // Jam Tangan
  }
  if (query.includes("kacamata") || query.includes("glasses")) {
    return "https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=800&q=80"; // Kacamata
  }
  if (
    query.includes("laptop") ||
    query.includes("notebook") ||
    query.includes("macbook")
  ) {
    return "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=800&q=80"; // Laptop
  }
  if (
    query.includes("hp") ||
    query.includes("handphone") ||
    query.includes("smartphone") ||
    query.includes("iphone") ||
    query.includes("android")
  ) {
    return "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80"; // HP / Smartphone
  }
  if (query.includes("payung") || query.includes("umbrella")) {
    return "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80"; // Payung
  }

  // Fallback barang umum
  return "https://images.unsplash.com/photo-1584438784894-089d6a62b8fa?auto=format&fit=crop&w=800&q=80";
}

/**
 * Mendapatkan URL gambar yang valid dan sesuai untuk barang:
 * Jika gambar dari database adalah placeholder generik (picsum), typo, atau kosong,
 * fungsi ini mengembalikan gambar Unsplash yang tepat sesuai nama/kategori barang.
 */
export function getGambarBarang(
  gambar?: string | null,
  nama: string = "",
  kategori: string = ""
): string {
  if (
    gambar &&
    gambar.trim() !== "" &&
    !gambar.includes("picsum.photos") &&
    !gambar.startsWith("hhttps://")
  ) {
    return gambar.trim();
  }
  return getDefaultGambarBarang(nama, kategori);
}

/**
 * Mengembalikan URL gambar yang aman untuk tampilan publik:
 * - Untuk foto privat yang belum selesai/gagal diproses, TIDAK PERNAH mengembalikan foto asli.
 * - Untuk foto privat yang sudah terlindungi ('protected'), mengembalikan sanitized preview.
 * - Untuk foto publik atau barang lama, perilaku identik dengan getGambarBarang().
 */
export function getGambarBarangAman(barang: Barang): string {
  if (barang.is_private && barang.privacy_status !== "protected") {
    return getDefaultGambarBarang(barang.nama, barang.kategori);
  }
  return getGambarBarang(barang.gambar, barang.nama, barang.kategori);
}

export const STORAGE_BUCKET_BARANG = "barang-images";

/**
 * Mengunggah foto lokal (file://, content://, ph://) dari kamera/galeri
 * ke Supabase Storage public bucket agar menghasilkan URL HTTPS yang dapat diakses
 * dari perangkat lain maupun browser.
 */
export async function uploadGambarBarang(
  uri: string,
  userId?: string,
  kunciFoto?: string,
  opsiRetry?: OpsiRetry
): Promise<string> {
  const trimmed = uri.trim();
  if (!trimmed) return "";

  // Jika sudah berupa URL publik (http/https), langsung kembalikan tanpa upload ulang
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  if (!isSupabaseConfigured) {
    return trimmed;
  }

  // 1. Optimasi gambar di sisi klien (resize proporsional <= 1080px + kompresi JPEG 0.75)
  const optimized = await optimizeImageForUpload(trimmed);

  const response = await fetch(optimized.uri);
  if (!response.ok) {
    throw new Error("Gagal membaca file foto hasil optimasi untuk diunggah.");
  }

  const arrayBuffer = await response.arrayBuffer();
  const folder = userId || "anonymous";
  const namaKunci =
    kunciFoto || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const fileName = `${folder}/${namaKunci}.${optimized.extension}`;

  const uploadStartMs = Date.now();
  await denganRetry(async () => {
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET_BARANG)
      .upload(fileName, arrayBuffer, {
        contentType: optimized.contentType,
        cacheControl: "31536000",
        upsert: false,
      });

    if (!uploadError) return;

    const { status, statusCode } = uploadError as {
      status?: number;
      statusCode?: string;
    };
    // 409 = file sudah masuk pada percobaan sebelumnya, berarti sukses
    if (status === 409 || String(statusCode) === "409") return;

    if (statusBolehDiulang(status)) {
      throw new ErrorJaringan("Koneksi terputus saat mengunggah foto.");
    }

    throw new Error(
      `Gagal mengunggah foto ke Supabase Storage (${uploadError.message}). Pastikan migrasi 03_storage_and_public_image_urls.sql sudah dijalankan.`
    );
  }, opsiRetry);
  const uploadTimeMs = Date.now() - uploadStartMs;

  if (__DEV__) {
    console.log("[MEDIA_BENCHMARK]", {
      originalSizeKB: optimized.originalSizeKB,
      compressedSizeKB: optimized.compressedSizeKB,
      reductionPercent: optimized.reductionPercent,
      compressionTimeMs: optimized.compressionTimeMs,
      uploadTimeMs,
      finalDimensions: optimized.finalDimensions,
    });
  }

  const { data: publicUrlData } = supabase.storage
    .from(STORAGE_BUCKET_BARANG)
    .getPublicUrl(fileName);

  return publicUrlData.publicUrl;
}

/**
 * INSERT: Menambahkan barang baru ke Supabase PostgreSQL.
 * Sesuai RLS Codelab 5, user_id otomatis terisi dari user yang sedang login.
 * Jika foto berasal dari kamera/galeri lokal, otomatis diunggah ke Supabase Storage terlebih dahulu.
 */
function buatUuidFallback(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `fallback-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * INSERT (Idempotent): Menambahkan barang baru ke Supabase PostgreSQL.
 * Sesuai RLS Codelab 5, user_id otomatis terisi dari sesi pengguna yang sedang login.
 * Menggunakan idempotency key (UUID) + upsert onConflict: "id" serta retry otomatis
 * agar gangguan jaringan tidak menghasilkan data atau foto duplikat.
 */
export async function tambahBarangBaru(
  dataBarang: {
    nama: string;
    kategori: string;
    lokasi: string;
    status: StatusBarang;
    gambar?: string;
    kontak?: string;
    isPrivate?: boolean;
  },
  kunci?: { laporan: string; foto: string },
  opsiRetry?: OpsiRetry
): Promise<Barang> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  const kunciAktif = kunci ?? {
    laporan: buatUuidFallback(),
    foto: buatUuidFallback(),
  };

  const { isPrivate, ...baseData } = dataBarang;
  const gambarInput = baseData.gambar?.trim() || "";

  let payload: Barang;

  if (isPrivate && gambarInput) {
    if (!user?.id && isSupabaseConfigured) {
      throw new Error("Anda harus login untuk mengunggah foto dokumen privat.");
    }

    const privacyOutcome = await prosesDanUnggahFotoPrivat(
      gambarInput,
      user?.id || "anonymous"
    );

    payload = {
      ...baseData,
      id: kunciAktif.laporan,
      user_id: user?.id,
      // Jangan pernah menaruh URL foto asli pada kolom publik `gambar` jika redaction gagal
      gambar: privacyOutcome.success ? privacyOutcome.previewImageUrl : null,
      is_private: true,
      private_image_path: privacyOutcome.privateImagePath,
      privacy_status: privacyOutcome.privacyStatus,
      detected_pii_types: privacyOutcome.detectedPiiTypes,
      redaction_count: privacyOutcome.redactionCount,
      privacy_error: privacyOutcome.error ?? null,
    };
  } else {
    let gambarFinal = gambarInput;
    if (gambarFinal && isSupabaseConfigured) {
      gambarFinal = await uploadGambarBarang(
        gambarFinal,
        user?.id,
        kunciAktif.foto,
        opsiRetry
      );
    }

    payload = {
      ...baseData,
      id: kunciAktif.laporan,
      user_id: user?.id,
      gambar:
        gambarFinal ||
        getDefaultGambarBarang(baseData.nama, baseData.kategori),
    };
  }

  if (isSupabaseConfigured) {
    const data = await denganRetry(async () => {
      const { data, error, status } = await supabase
        .from("barang")
        .upsert(
          { ...payload, kontak: payload.kontak ?? null },
          { onConflict: "id" }
        )
        .select()
        .single();

      if (!error) return data as Barang;
      if (statusBolehDiulang(status)) {
        throw new ErrorJaringan("Koneksi terputus saat menyimpan laporan.");
      }
      throw new Error(error.message);
    }, opsiRetry);

    if (!fallbackBarang.some((b) => b.id === data.id)) {
      fallbackBarang.unshift(data);
    }
    return data;
  }

  // Simpan ke data lokal sebagai fallback jika offline
  if (!fallbackBarang.some((b) => b.id === payload.id)) {
    fallbackBarang.unshift(payload);
  }
  return payload;
}

/**
 * UPDATE: Memperbarui data barang (hanya pemilik yang diizinkan oleh RLS).
 */
export async function perbaruiBarang(
  id: string,
  pembaruan: Partial<Barang>
): Promise<Barang> {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from("barang")
      .update(pembaruan)
      .eq("id", id)
      .select()
      .single();

    if (!error && data) {
      const idx = fallbackBarang.findIndex((b) => b.id === id);
      if (idx !== -1) {
        fallbackBarang[idx] = data as Barang;
      }
      return data as Barang;
    }

    if (error) {
      throw new Error(error.message);
    }
  }

  const idx = fallbackBarang.findIndex((b) => b.id === id);
  if (idx !== -1) {
    fallbackBarang[idx] = { ...fallbackBarang[idx], ...pembaruan };
    return fallbackBarang[idx];
  }

  throw new Error(`Barang dengan id "${id}" tidak ditemukan.`);
}

/**
 * DELETE: Menghapus data barang (hanya pemilik yang diizinkan oleh RLS).
 */
export async function hapusBarang(id: string): Promise<void> {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from("barang").delete().eq("id", id);
    if (error) {
      throw new Error(error.message);
    }
  }

  const idx = fallbackBarang.findIndex((b) => b.id === id);
  if (idx !== -1) {
    fallbackBarang.splice(idx, 1);
  }
}

// ============================================================================
// FUNGSI ADMINISTRATIF (ADMIN MODERASI & VERIFIKASI LAPORAN - MODUL 6)
// ============================================================================

export interface FilterAdminParams {
  statusVerifikasi?: "Semua" | StatusVerifikasi;
  status?: "Semua" | StatusBarang;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export interface RingkasanVerifikasiAdmin {
  total: number;
  menunggu: number;
  diproses: number;
  disetujui: number;
  ditolak: number;
  selesai: number;
}

/**
 * SELECT (Admin Dashboard): Mengambil seluruh laporan pengguna dengan filter status_verifikasi.
 */
export async function muatBarangAdmin({
  statusVerifikasi = "Semua",
  status = "Semua",
  keyword = "",
  page = 0,
  pageSize = 20,
}: FilterAdminParams): Promise<PaginatedBarangResult> {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const cleanKata = sanitasiKeywordOr(keyword);

  if (isSupabaseConfigured) {
    let query = supabase
      .from("barang")
      .select("*", { count: "exact" });

    if (statusVerifikasi && statusVerifikasi !== "Semua") {
      query = query.eq("status_verifikasi", statusVerifikasi);
    }

    if (status && status !== "Semua") {
      query = query.eq("status", status);
    }

    if (cleanKata.length > 0) {
      query = query.or(
        `nama.ilike.%${cleanKata}%,lokasi.ilike.%${cleanKata}%,kategori.ilike.%${cleanKata}%`
      );
    }

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data as Barang[]) ?? [];
    const total = count ?? rows.length;
    return {
      data: rows,
      totalCount: total,
      hasMore: from + rows.length < total,
    };
  }

  const filtered = fallbackBarang.filter((item) => {
    const verif = item.status_verifikasi ?? "Menunggu";
    if (statusVerifikasi !== "Semua" && verif !== statusVerifikasi) return false;
    if (status !== "Semua" && item.status !== status) return false;
    if (cleanKata.length > 0) {
      const lower = cleanKata.toLowerCase();
      return (
        item.nama.toLowerCase().includes(lower) ||
        item.lokasi.toLowerCase().includes(lower) ||
        item.kategori.toLowerCase().includes(lower)
      );
    }
    return true;
  });

  const sliced = filtered.slice(from, to + 1);
  return {
    data: sliced,
    totalCount: filtered.length,
    hasMore: from + sliced.length < filtered.length,
  };
}

/**
 * Mengambil ringkasan jumlah laporan berdasarkan status_verifikasi untuk KPI Dashboard Admin.
 */
export async function muatRingkasanVerifikasiAdmin(): Promise<RingkasanVerifikasiAdmin> {
  if (isSupabaseConfigured) {
    const hitungVerifikasi = async (sv?: StatusVerifikasi): Promise<number> => {
      let query = supabase
        .from("barang")
        .select("*", { count: "exact", head: true });
      if (sv) {
        query = query.eq("status_verifikasi", sv);
      }
      const { count, error } = await query;
      if (error) return 0;
      return count ?? 0;
    };

    const [total, menunggu, diproses, disetujui, ditolak, selesai] =
      await Promise.all([
        hitungVerifikasi(),
        hitungVerifikasi("Menunggu"),
        hitungVerifikasi("Diproses"),
        hitungVerifikasi("Disetujui"),
        hitungVerifikasi("Ditolak"),
        hitungVerifikasi("Selesai"),
      ]);

    return { total, menunggu, diproses, disetujui, ditolak, selesai };
  }

  const getStatus = (b: Barang) => b.status_verifikasi ?? "Menunggu";
  return {
    total: fallbackBarang.length,
    menunggu: fallbackBarang.filter((b) => getStatus(b) === "Menunggu").length,
    diproses: fallbackBarang.filter((b) => getStatus(b) === "Diproses").length,
    disetujui: fallbackBarang.filter((b) => getStatus(b) === "Disetujui").length,
    ditolak: fallbackBarang.filter((b) => getStatus(b) === "Ditolak").length,
    selesai: fallbackBarang.filter((b) => getStatus(b) === "Selesai").length,
  };
}

/**
 * UPDATE (Khusus Admin): Memperbarui status_verifikasi dan catatan_admin laporan di Supabase.
 * Dilindungi oleh RLS & trigger database sehingga User biasa tidak dapat mengubah kolom ini.
 */
export async function verifikasiLaporanAdmin(
  id: string,
  statusVerifikasi: StatusVerifikasi,
  catatanAdmin?: string
): Promise<Barang> {
  const pembaruan: Partial<Barang> = {
    status_verifikasi: statusVerifikasi,
    catatan_admin: catatanAdmin?.trim() || null,
  };

  return perbaruiBarang(id, pembaruan);
}

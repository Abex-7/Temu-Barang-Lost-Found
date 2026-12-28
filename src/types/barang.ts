// Tipe untuk status barang: hanya boleh salah satu dari dua nilai ini (union type)
export type StatusBarang = "Ditemukan" | "Dicari";

// Status verifikasi laporan oleh Admin di backend Supabase
export type StatusVerifikasi =
  | "Menunggu"
  | "Diproses"
  | "Disetujui"
  | "Ditolak"
  | "Selesai";

// Role pengguna terverifikasi dari tabel public.profiles di Supabase
export type UserRole = "admin" | "user";

// Status perlindungan privasi foto dokumen (Privacy-Aware Document Image Protection)
export type PrivacyStatus = "public" | "processing" | "protected" | "failed";

export interface UserProfile {
  id: string;
  email: string | null;
  nama: string | null;
  role: UserRole;
  created_at?: string;
}

// Status klaim barang pada alur serah-terima
export type StatusKlaimBarang = "Tersedia" | "Diserahkan";
export type StatusPengajuanKlaim = "Menunggu" | "Disetujui" | "Ditolak";
export type StatusSengketa = "Terbuka" | "Selesai";

export interface KlaimBarang {
  id: string;
  barang_id: string;
  pengklaim_id: string;
  bukti_kepemilikan: string;
  kontak_pengklaim?: string | null;
  status: StatusPengajuanKlaim;
  foto_wajah_path?: string | null;
  created_at?: string;
}

export interface SengketaKlaim {
  id: string;
  barang_id: string;
  pelapor_sengketa_id: string;
  alasan: string;
  kontak_pelapor_sengketa?: string | null;
  status: StatusSengketa;
  diselesaikan_at?: string | null;
  created_at?: string;
  barang?: Partial<Barang> | null;
  klaim_disetujui?: Partial<KlaimBarang> | null;
}

// Bentuk data satu barang di aplikasi dan database Supabase
export interface Barang {
  readonly id: string;
  user_id?: string;                 // ID user pembuat laporan dari auth.users
  nama: string;
  kategori: string;
  lokasi: string;
  status: StatusBarang;
  status_verifikasi?: StatusVerifikasi;
  catatan_admin?: string | null;
  status_klaim?: StatusKlaimBarang;
  klaim_disetujui_id?: string | null;
  diserahkan_at?: string | null;
  foto_serah_terima_path?: string | null;
  gambar?: string | null;           // URL gambar publik atau sanitized preview
  kontak?: string;                  // Pos satpam / kontak pelapor
  is_private?: boolean;             // true jika foto mengandung dokumen privat
  private_image_path?: string | null; // Path objek foto asli di bucket privat 'barang-private'
  privacy_status?: PrivacyStatus;   // Status pemrosesan OCR & selective redaction
  detected_pii_types?: string[];    // Kategori PII yang terdeteksi (misal: NIK, NIM, TELEPON)
  redaction_count?: number;         // Jumlah area sensitif yang disamarkan
  privacy_error?: string | null;    // Pesan error jika OCR/blur gagal
  created_at?: string;              // Timestamp pembuatan
  updated_at?: string;              // Timestamp pembaruan terakhir
}

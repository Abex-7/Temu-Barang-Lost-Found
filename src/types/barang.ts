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

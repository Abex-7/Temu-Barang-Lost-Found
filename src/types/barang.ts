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
  gambar?: string;                  // URL gambar barang
  kontak?: string;                  // Pos satpam / kontak pelapor
  created_at?: string;              // Timestamp pembuatan
  updated_at?: string;              // Timestamp pembaruan terakhir
}

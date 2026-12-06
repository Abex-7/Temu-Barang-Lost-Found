-- =====================================================================
-- SKRIP SEED 100.000 DATA FIKTIF TEMU BARANG (UJI SKALA POSTGRESQL)
-- Jalankan isi file ini pada Supabase Dashboard > SQL Editor
-- =====================================================================

-- Pastikan indeks performa sudah terpasang agar query & filter tetap instan
CREATE INDEX IF NOT EXISTS idx_barang_created_at ON public.barang (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_barang_status_created_at ON public.barang (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_barang_kategori ON public.barang (kategori);
CREATE INDEX IF NOT EXISTS idx_barang_user_id ON public.barang (user_id);

-- Generate 100.000 data fiktif barang hilang & ditemukan dalam satu batch
INSERT INTO public.barang (nama, kategori, lokasi, status, gambar, kontak, created_at)
SELECT
  (ARRAY[
    'Kunci Motor Honda Beat',
    'Dompet Kulit Coklat',
    'Flashdisk Sandisk 32GB',
    'Tas Ransel Navy Eiger',
    'KTM Mahasiswa Informatika',
    'Helm Motor Hitam',
    'Tumbler Minum Stainless',
    'Earphone TWS Putih',
    'Jaket Hoodie Abu-abu',
    'Jam Tangan Casio'
  ])[1 + (i % 10)] || ' #' || i AS nama,
  (ARRAY['Kunci', 'Dompet', 'Elektronik', 'Tas', 'Dokumen', 'Aksesoris', 'Lainnya'])[1 + (i % 7)] AS kategori,
  (ARRAY[
    'Kantin Kampus 3',
    'Parkiran GKB 1',
    'Parkiran GKB 2',
    'Lab Informatika',
    'Perpustakaan Lt. 1',
    'Masjid AR Fachruddin',
    'Helipad UMM'
  ])[1 + (i % 7)] AS lokasi,
  CASE WHEN i % 2 = 0 THEN 'Ditemukan' ELSE 'Dicari' END AS status,
  NULL AS gambar,
  'Pos Satpam Kampus ' || (1 + (i % 5)) AS kontak,
  now() - (i || ' seconds')::interval AS created_at
FROM generate_series(1, 100000) AS s(i);

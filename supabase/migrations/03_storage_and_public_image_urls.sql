-- ============================================================================
-- SKRIP MIGRASI SUPABASE: STORAGE FOTO & URL PUBLIK 100K DATA DUMMY
-- Jalankan skrip ini di Supabase Dashboard > SQL Editor
-- ============================================================================

-- 1. Buat Public Bucket 'barang-images' di Supabase Storage
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'barang-images',
  'barang-images',
  true,
  5242880, -- Maksimal 5 MB per foto
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
ON CONFLICT (id) DO UPDATE
SET public = true;

-- 2. Kebijakan RLS untuk bucket 'barang-images'
DROP POLICY IF EXISTS "Publik dapat melihat foto barang" ON storage.objects;
DROP POLICY IF EXISTS "User terautentikasi dapat mengunggah foto barang" ON storage.objects;
DROP POLICY IF EXISTS "Pemilik atau Admin dapat menghapus foto barang" ON storage.objects;

CREATE POLICY "Publik dapat melihat foto barang"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'barang-images');

CREATE POLICY "User terautentikasi dapat mengunggah foto barang"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'barang-images');

CREATE POLICY "Pemilik atau Admin dapat menghapus foto barang"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'barang-images'
    AND (auth.uid() = owner OR public.is_admin())
  );

-- 3. Isi URL Gambar HTTPS Publik untuk 100.000 data dummy yang gambarnya masih NULL / lokal
UPDATE public.barang
SET gambar = CASE
  WHEN LOWER(nama) LIKE '%kunci%' OR LOWER(kategori) = 'kunci' THEN
    'https://images.unsplash.com/photo-1582139329536-e7284fece509?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%dompet%' OR LOWER(kategori) = 'dompet' THEN
    'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%flashdisk%' OR LOWER(nama) LIKE '%usb%' THEN
    'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%tas%' OR LOWER(nama) LIKE '%ransel%' OR LOWER(kategori) = 'tas' THEN
    'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%ktm%' OR LOWER(nama) LIKE '%kartu%' OR LOWER(kategori) = 'dokumen' THEN
    'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%helm%' THEN
    'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%tumbler%' OR LOWER(nama) LIKE '%botol%' THEN
    'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%earphone%' OR LOWER(nama) LIKE '%tws%' THEN
    'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%jaket%' OR LOWER(nama) LIKE '%hoodie%' THEN
    'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80'
  WHEN LOWER(nama) LIKE '%jam%' OR LOWER(kategori) = 'aksesoris' THEN
    'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80'
  ELSE
    'https://images.unsplash.com/photo-1584438784894-089d6a62b8fa?auto=format&fit=crop&w=800&q=80'
END
WHERE gambar IS NULL
   OR TRIM(gambar) = ''
   OR gambar LIKE 'file://%'
   OR gambar LIKE 'content://%'
   OR gambar LIKE 'ph://%';

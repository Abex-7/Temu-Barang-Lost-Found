-- ============================================================================
-- SKRIP MIGRASI SUPABASE: TEMU BARANG (LOST & FOUND KAMPUS)
-- Privacy-Aware Document Image Protection (Additive Migration)
-- ============================================================================
-- PENTING:
-- 1. Jalankan skrip ini di Supabase Dashboard > SQL Editor SETELAH migrasi 01, 02, 03.
-- 2. Bersifat idempotent dan additive: TIDAK menghapus kolom, tabel, bucket, atau data lama.
-- 3. Data barang lama otomatis mendapat default aman: is_private = false, privacy_status = 'public'.

-- ============================================================================
-- 1. KOLOM PRIVASI PADA TABEL public.barang
-- ============================================================================
ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS private_image_path TEXT;

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS privacy_status TEXT NOT NULL DEFAULT 'public'
    CHECK (privacy_status IN ('public', 'processing', 'protected', 'failed'));

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS detected_pii_types TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS redaction_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS privacy_error TEXT;

CREATE INDEX IF NOT EXISTS idx_barang_is_private_status
  ON public.barang (is_private, privacy_status, created_at DESC);

-- ============================================================================
-- 2. BUCKET PRIVAT 'barang-private' DI SUPABASE STORAGE
-- ============================================================================
-- Bucket 'barang-images' yang sudah ada tetap dipertahankan tanpa perubahan.
-- Bucket 'barang-private' bersifat PRIVAT (public = false) untuk menyimpan foto dokumen asli.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'barang-private',
  'barang-private',
  false,
  10485760, -- Maksimal 10 MB per foto dokumen
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760;

-- ============================================================================
-- 3. STORAGE POLICIES UNTUK BUCKET 'barang-private'
-- ============================================================================
-- Hanya pemilik laporan (berdasarkan folder user_id / owner) dan Admin (public.is_admin())
-- yang diizinkan mengakses atau membuat signed URL untuk objek di 'barang-private'.
-- Pengguna umum / anon tidak memiliki akses SELECT sama sekali.

DROP POLICY IF EXISTS "Pemilik atau Admin dapat melihat foto privat" ON storage.objects;
DROP POLICY IF EXISTS "User terautentikasi dapat mengunggah foto privat miliknya" ON storage.objects;
DROP POLICY IF EXISTS "Pemilik atau Admin dapat memperbarui foto privat" ON storage.objects;
DROP POLICY IF EXISTS "Pemilik atau Admin dapat menghapus foto privat" ON storage.objects;

CREATE POLICY "Pemilik atau Admin dapat melihat foto privat"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'barang-private'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR auth.uid() = owner
      OR public.is_admin()
    )
  );

CREATE POLICY "User terautentikasi dapat mengunggah foto privat miliknya"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'barang-private'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Pemilik atau Admin dapat memperbarui foto privat"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'barang-private'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR auth.uid() = owner
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'barang-private'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR auth.uid() = owner
      OR public.is_admin()
    )
  );

CREATE POLICY "Pemilik atau Admin dapat menghapus foto privat"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'barang-private'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR auth.uid() = owner
      OR public.is_admin()
    )
  );

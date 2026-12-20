-- ============================================================================
-- SKRIP MIGRASI SUPABASE: TEMU BARANG (LOST & FOUND KAMPUS)
-- Modul 6: Sistem Role (Admin & User), Verifikasi Laporan, & Push Tokens
-- ============================================================================
-- PENTING: Jalankan skrip ini di Supabase SQL Editor SETELAH 01_create_barang_and_rls.sql.
-- Skrip ini bersifat idempotent (aman dijalankan ulang tanpa merusak data lama).

-- ============================================================================
-- 1. TABEL PROFILES (SUMBER ROLE TERPERCAYA DI BACKEND)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  nama TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Fungsi helper aman (SECURITY DEFINER) untuk mengecek apakah user saat ini Admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Trigger otomatis saat user mendaftar: SELALU set role = 'user'
-- (Tidak pernah mempercayai input role dari frontend/raw_user_meta_data!)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, nama, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'callsign', NEW.raw_user_meta_data->>'nama', split_part(NEW.email, '@', 1)),
    'user'
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Backfill akun yang sudah terdaftar sebelumnya ke tabel profiles sebagai 'user'
INSERT INTO public.profiles (id, email, nama, role)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'callsign', u.raw_user_meta_data->>'nama', split_part(u.email, '@', 1)),
  'user'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- Policy RLS tabel profiles
GRANT SELECT, UPDATE ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "User melihat profil sendiri atau Admin melihat semua" ON public.profiles;
DROP POLICY IF EXISTS "User memperbarui nama profil sendiri tanpa mengubah role" ON public.profiles;

CREATE POLICY "User melihat profil sendiri atau Admin melihat semua"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "User memperbarui nama profil sendiri tanpa mengubah role"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);

-- ============================================================================
-- 2. KOLOM VERIFIKASI ADMIN PADA TABEL BARANG + UPDATE RLS
-- ============================================================================
ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS status_verifikasi TEXT NOT NULL DEFAULT 'Menunggu'
    CHECK (status_verifikasi IN ('Menunggu', 'Diproses', 'Disetujui', 'Ditolak', 'Selesai'));

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS catatan_admin TEXT;

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

-- Trigger perlindungan field administratif: User biasa tidak bisa memanipulasi status_verifikasi / catatan_admin
CREATE OR REPLACE FUNCTION public.protect_barang_admin_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc'::text, now());

  IF NOT public.is_admin() THEN
    NEW.status_verifikasi := OLD.status_verifikasi;
    NEW.catatan_admin := OLD.catatan_admin;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_barang_admin_fields ON public.barang;
CREATE TRIGGER trg_protect_barang_admin_fields
  BEFORE UPDATE ON public.barang
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_barang_admin_fields();

-- Perbarui RLS tabel barang agar mendukung Admin & melindungi laporan yang ditolak
DROP POLICY IF EXISTS "Semua user dapat melihat daftar barang" ON public.barang;
DROP POLICY IF EXISTS "User terautentikasi dapat menambah barang miliknya" ON public.barang;
DROP POLICY IF EXISTS "Pemilik dapat memperbarui barang miliknya" ON public.barang;
DROP POLICY IF EXISTS "Admin dapat memperbarui semua laporan" ON public.barang;
DROP POLICY IF EXISTS "Pemilik dapat menghapus barang miliknya" ON public.barang;
DROP POLICY IF EXISTS "Pemilik atau Admin dapat menghapus barang" ON public.barang;

-- SELECT: Laporan yang tidak ditolak dapat dilihat publik/user, sedangkan laporan 'Ditolak' hanya bisa dilihat pemilik & Admin
CREATE POLICY "Semua user dapat melihat daftar barang"
  ON public.barang
  FOR SELECT
  USING (
    status_verifikasi <> 'Ditolak'
    OR auth.uid() = user_id
    OR public.is_admin()
  );

-- INSERT: User terautentikasi hanya bisa membuat laporan miliknya dengan status awal 'Menunggu'
CREATE POLICY "User terautentikasi dapat menambah barang miliknya"
  ON public.barang
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status_verifikasi = 'Menunggu'
  );

-- UPDATE (Pemilik): Pemilik bisa memperbarui data barangnya (trigger mencegah ubah status_verifikasi)
CREATE POLICY "Pemilik dapat memperbarui barang miliknya"
  ON public.barang
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- UPDATE (Admin): Admin berhak memverifikasi dan mengubah status seluruh laporan
CREATE POLICY "Admin dapat memperbarui semua laporan"
  ON public.barang
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- DELETE: Pemilik atau Admin dapat menghapus laporan
CREATE POLICY "Pemilik atau Admin dapat menghapus barang"
  ON public.barang
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

CREATE INDEX IF NOT EXISTS idx_barang_status_verifikasi ON public.barang (status_verifikasi, created_at DESC);

-- ============================================================================
-- 3. TABEL PUSH_TOKENS (PENYIMPANAN EXPO PUSH TOKEN PER PENGGUNA & PERANGKAT)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.push_tokens (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expo_push_token TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  platform TEXT,
  device_name TEXT,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT push_tokens_user_token_unique UNIQUE (user_id, expo_push_token)
);

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

-- Trigger menyinkronkan kolom role pada push_tokens dari tabel public.profiles (tidak percaya frontend)
CREATE OR REPLACE FUNCTION public.sync_push_token_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_role TEXT;
BEGIN
  SELECT role INTO user_role FROM public.profiles WHERE id = NEW.user_id;
  NEW.role := COALESCE(user_role, 'user');
  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_push_token_role ON public.push_tokens;
CREATE TRIGGER trg_sync_push_token_role
  BEFORE INSERT OR UPDATE ON public.push_tokens
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_push_token_role();

DROP POLICY IF EXISTS "User melihat token miliknya atau Admin melihat semua" ON public.push_tokens;
DROP POLICY IF EXISTS "User mendaftarkan token miliknya" ON public.push_tokens;
DROP POLICY IF EXISTS "User memperbarui token miliknya" ON public.push_tokens;
DROP POLICY IF EXISTS "User menghapus token miliknya" ON public.push_tokens;

CREATE POLICY "User melihat token miliknya atau Admin melihat semua"
  ON public.push_tokens
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "User mendaftarkan token miliknya"
  ON public.push_tokens
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "User memperbarui token miliknya"
  ON public.push_tokens
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "User menghapus token miliknya"
  ON public.push_tokens
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_push_tokens_role ON public.push_tokens (role);
CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id ON public.push_tokens (user_id);

-- ============================================================================
-- CARA MENETAPKAN AKUN ADMIN YANG SAH (JALANKAN MANUAL DI SUPABASE SQL EDITOR):
-- 1. Daftarkan akun seperti biasa lewat halaman registrasi aplikasi.
-- 2. Promosikan akun tersebut menjadi Admin lewat SQL Editor Supabase:
--
--    UPDATE public.profiles
--    SET role = 'admin'
--    WHERE email = 'admin@webmail.umm.ac.id';
--
-- ============================================================================

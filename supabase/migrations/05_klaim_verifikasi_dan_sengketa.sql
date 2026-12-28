-- ============================================================================
-- PROBLEM ENGINEERING #2: VALIDASI PEMILIK ASLI, KONTROL KLAIM & SENGKETA
-- Jalankan di Supabase SQL Editor SETELAH migrasi 01, 02, 03, 04.
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

-- 1. Kolom status klaim & bukti foto serah-terima privat pada public.barang
ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS status_klaim TEXT NOT NULL DEFAULT 'Tersedia'
    CHECK (status_klaim IN ('Tersedia', 'Diserahkan'));

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS klaim_disetujui_id UUID NULL;

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS diserahkan_at TIMESTAMPTZ NULL;

ALTER TABLE public.barang
  ADD COLUMN IF NOT EXISTS foto_serah_terima_path TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_barang_status_klaim
  ON public.barang (status_klaim, created_at DESC);

-- 2. Tabel pengajuan klaim barang (1 user hanya boleh 1 klaim per barang)
CREATE TABLE IF NOT EXISTS public.klaim_barang (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barang_id UUID NOT NULL REFERENCES public.barang(id) ON DELETE CASCADE,
  pengklaim_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bukti_kepemilikan TEXT NOT NULL,
  kontak_pengklaim TEXT,
  status TEXT NOT NULL DEFAULT 'Menunggu'
    CHECK (status IN ('Menunggu', 'Disetujui', 'Ditolak')),
  foto_wajah_path TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE (barang_id, pengklaim_id)
);

ALTER TABLE public.klaim_barang ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.klaim_barang TO authenticated;

DROP POLICY IF EXISTS "Pengklaim, pemilik laporan, atau Admin dapat melihat klaim" ON public.klaim_barang;
DROP POLICY IF EXISTS "User terautentikasi dapat mengajukan klaim barang tersedia" ON public.klaim_barang;

CREATE POLICY "Pengklaim, pemilik laporan, atau Admin dapat melihat klaim"
  ON public.klaim_barang
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = pengklaim_id
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.barang b
      WHERE b.id = barang_id AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "User terautentikasi dapat mengajukan klaim barang tersedia"
  ON public.klaim_barang
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = pengklaim_id
    AND length(trim(bukti_kepemilikan)) > 0
    AND EXISTS (
      SELECT 1 FROM public.barang b
      WHERE b.id = barang_id
        AND b.status_klaim = 'Tersedia'
        AND b.user_id IS DISTINCT FROM auth.uid()
    )
  );

CREATE INDEX IF NOT EXISTS idx_klaim_barang_id ON public.klaim_barang (barang_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_klaim_pengklaim_id ON public.klaim_barang (pengklaim_id);

-- 3. Fungsi RPC atomik untuk serah-terima barang + wajib foto wajah pengklaim
--    Mengunci baris barang dengan FOR UPDATE agar tidak mungkin terjadi klaim ganda
CREATE OR REPLACE FUNCTION public.serahkan_barang_dengan_bukti(
  p_barang_id UUID,
  p_klaim_id UUID,
  p_foto_wajah_path TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_barang public.barang%ROWTYPE;
  v_klaim public.klaim_barang%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  IF length(trim(coalesce(p_foto_wajah_path, ''))) = 0 THEN
    RAISE EXCEPTION 'Foto bukti wajah pengklaim wajib diambil sebelum serah-terima.';
  END IF;

  -- Kunci baris barang agar 2 request bersamaan tidak bisa menyerahkan barang yang sama
  SELECT * INTO v_barang
  FROM public.barang
  WHERE id = p_barang_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Barang tidak ditemukan.';
  END IF;

  IF v_barang.user_id IS DISTINCT FROM v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Hanya pelapor barang yang dapat melakukan serah-terima.';
  END IF;

  IF v_barang.status_klaim = 'Diserahkan' THEN
    RAISE EXCEPTION 'Barang ini sudah diserahkan kepada pengklaim lain.';
  END IF;

  SELECT * INTO v_klaim
  FROM public.klaim_barang
  WHERE id = p_klaim_id AND barang_id = p_barang_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data pengajuan klaim tidak ditemukan.';
  END IF;

  -- Setujui klaim terpilih & simpan path foto wajah pengklaim (bucket privat)
  UPDATE public.klaim_barang
  SET status = 'Disetujui',
      foto_wajah_path = p_foto_wajah_path
  WHERE id = p_klaim_id;

  -- Tolak klaim lain pada barang yang sama
  UPDATE public.klaim_barang
  SET status = 'Ditolak'
  WHERE barang_id = p_barang_id
    AND id <> p_klaim_id
    AND status = 'Menunggu';

  -- Kunci barang sebagai Diserahkan
  UPDATE public.barang
  SET status_klaim = 'Diserahkan',
      klaim_disetujui_id = p_klaim_id,
      diserahkan_at = timezone('utc'::text, now()),
      foto_serah_terima_path = p_foto_wajah_path
  WHERE id = p_barang_id;

  RETURN jsonb_build_object(
    'barang_id', p_barang_id,
    'klaim_id', p_klaim_id,
    'pengklaim_id', v_klaim.pengklaim_id,
    'status_klaim', 'Diserahkan',
    'foto_wajah_path', p_foto_wajah_path
  );
END;
$$;

REVOKE ALL ON FUNCTION public.serahkan_barang_dengan_bukti(UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.serahkan_barang_dengan_bukti(UUID, UUID, TEXT) TO authenticated;

-- 4. Tabel sengketa klaim (dilaporkan oleh pemilik asli ke Admin)
CREATE TABLE IF NOT EXISTS public.sengketa_klaim (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barang_id UUID NOT NULL REFERENCES public.barang(id) ON DELETE CASCADE,
  pelapor_sengketa_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  alasan TEXT NOT NULL,
  kontak_pelapor_sengketa TEXT,
  status TEXT NOT NULL DEFAULT 'Terbuka'
    CHECK (status IN ('Terbuka', 'Selesai')),
  diselesaikan_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE (barang_id, pelapor_sengketa_id)
);

ALTER TABLE public.sengketa_klaim ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.sengketa_klaim TO authenticated;

DROP POLICY IF EXISTS "Pelapor sengketa atau Admin dapat melihat sengketa" ON public.sengketa_klaim;
DROP POLICY IF EXISTS "User dapat melaporkan sengketa barang yang sudah diserahkan" ON public.sengketa_klaim;
DROP POLICY IF EXISTS "Admin dapat menandai sengketa selesai" ON public.sengketa_klaim;

CREATE POLICY "Pelapor sengketa atau Admin dapat melihat sengketa"
  ON public.sengketa_klaim
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = pelapor_sengketa_id
    OR public.is_admin()
  );

CREATE POLICY "User dapat melaporkan sengketa barang yang sudah diserahkan"
  ON public.sengketa_klaim
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = pelapor_sengketa_id
    AND length(trim(alasan)) > 0
    AND EXISTS (
      SELECT 1 FROM public.barang b
      WHERE b.id = barang_id AND b.status_klaim = 'Diserahkan'
    )
  );

CREATE POLICY "Admin dapat menandai sengketa selesai"
  ON public.sengketa_klaim
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_sengketa_status_created
  ON public.sengketa_klaim (status, created_at DESC);

-- 5. Aktifkan Supabase Realtime agar klaim & sengketa masuk langsung tanpa reload
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.klaim_barang;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.sengketa_klaim;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';

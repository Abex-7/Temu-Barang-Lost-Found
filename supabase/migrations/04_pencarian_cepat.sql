-- ============================================================================
-- PROBLEM ENGINEERING #1: PENCARIAN CEPAT PADA 100.000 DATA
-- Jalankan di Supabase SQL Editor SETELAH migrasi 01, 02, dan 03.
-- Aman dijalankan ulang.
-- ============================================================================

-- 1. Index trigram: teks dipecah per 3 huruf sehingga '%kata%' bisa memakai index
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
SET search_path = public, extensions;

CREATE INDEX IF NOT EXISTS idx_barang_nama_trgm
  ON public.barang USING gin (nama gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_barang_lokasi_trgm
  ON public.barang USING gin (lokasi gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_barang_kategori_trgm
  ON public.barang USING gin (kategori gin_trgm_ops);

-- 2. Fungsi pencarian: satu panggilan untuk data halaman + semua jumlah.
--    SECURITY DEFINER diperlukan karena RLS membuat ILIKE tidak boleh memakai
--    index. Karena RLS dilewati, aturan aksesnya WAJIB ditulis ulang di WHERE.
CREATE OR REPLACE FUNCTION public.cari_barang(
  p_kata     TEXT,
  p_status   TEXT DEFAULT NULL,
  p_kategori TEXT DEFAULT NULL,
  p_limit    INT  DEFAULT 18,
  p_offset   INT  DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET plan_cache_mode = force_custom_plan
AS $$
DECLARE
  v_uid    UUID    := auth.uid();
  v_admin  BOOLEAN := public.is_admin();
  -- Karakter khusus LIKE (\ % _) dianggap huruf biasa
  v_pola   TEXT    := '%' || regexp_replace(trim(p_kata), '([\\%_])', '\\\1', 'g') || '%';
  v_hasil  JSONB;
BEGIN
  IF length(trim(coalesce(p_kata, ''))) = 0 THEN
    RAISE EXCEPTION 'Kata kunci tidak boleh kosong';
  END IF;

  WITH cocok AS MATERIALIZED (
    SELECT b.id, b.status, b.created_at
    FROM public.barang b
    WHERE (b.nama ILIKE v_pola OR b.lokasi ILIKE v_pola OR b.kategori ILIKE v_pola)
      AND (p_kategori IS NULL OR b.kategori ILIKE '%' || p_kategori || '%')
      -- Sama dengan policy SELECT di migrasi 02
      AND (b.status_verifikasi <> 'Ditolak' OR b.user_id = v_uid OR v_admin)
  ),
  halaman AS (
    SELECT c.id
    FROM cocok c
    WHERE p_status IS NULL OR c.status = p_status
    ORDER BY c.created_at DESC, c.id
    LIMIT least(greatest(p_limit, 1), 50)
    OFFSET greatest(p_offset, 0)
  )
  SELECT jsonb_build_object(
    'data', coalesce(
      (SELECT jsonb_agg(to_jsonb(b) ORDER BY b.created_at DESC, b.id)
       FROM public.barang b JOIN halaman h ON h.id = b.id),
      '[]'::jsonb),
    'dicari',    (SELECT count(*) FROM cocok WHERE status = 'Dicari'),
    'ditemukan', (SELECT count(*) FROM cocok WHERE status = 'Ditemukan')
  ) INTO v_hasil;

  RETURN v_hasil;
END;
$$;

REVOKE ALL ON FUNCTION public.cari_barang(TEXT, TEXT, TEXT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cari_barang(TEXT, TEXT, TEXT, INT, INT) TO anon, authenticated;

RESET search_path;

-- 3. Perbarui statistik agar PostgreSQL memilih rencana query yang tepat
ANALYZE public.barang;

-- 4. Minta Supabase API membaca fungsi baru
NOTIFY pgrst, 'reload schema';

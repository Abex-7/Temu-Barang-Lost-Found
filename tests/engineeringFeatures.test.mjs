import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const compiledDir = process.env.ENGINEERING_TEST_COMPILED_DIR;
if (!compiledDir) {
  throw new Error("ENGINEERING_TEST_COMPILED_DIR belum diset.");
}

// State simulasi Supabase Storage, DB, dan RPC
const uploadedObjects = new Map(); // key: `${bucket}/${filePath}`
const dbRows = new Map(); // key: id
let rpcCalls = [];
let normalQueryCalls = 0;
let simulatedUpsertNetworkFailures = 0;
let simulatedUploadNetworkFailures = 0;
let simulatedPermanentError = null;
let simulatedRpcResponse = null;

const mockSupabaseClient = {
  auth: {
    getSession: async () => ({
      data: { session: { user: { id: "user-test-1" } } },
    }),
  },
  storage: {
    from: (bucket) => ({
      upload: async (filePath, _buf, opts) => {
        const key = `${bucket}/${filePath}`;
        if (simulatedUploadNetworkFailures > 0) {
          simulatedUploadNetworkFailures--;
          // Simulasi: file sebenarnya sudah masuk di server pada percobaan pertama, tapi respons hilang
          if (!uploadedObjects.has(key)) {
            uploadedObjects.set(key, { bucket, filePath, contentType: opts?.contentType });
          }
          return { error: { message: "Network timeout", status: 503 } };
        }
        if (uploadedObjects.has(key)) {
          return { error: { message: "The resource already exists", status: 409, statusCode: "409" } };
        }
        uploadedObjects.set(key, { bucket, filePath, contentType: opts?.contentType });
        return { error: null };
      },
      getPublicUrl: (filePath) => ({
        data: {
          publicUrl: `https://example.supabase.co/storage/v1/object/public/${bucket}/${filePath}`,
        },
      }),
    }),
  },
  from: (_table) => ({
    upsert: (row, opts) => ({
      select: () => ({
        single: async () => {
          if (simulatedPermanentError) {
            const err = simulatedPermanentError;
            simulatedPermanentError = null;
            return { data: null, error: { message: err.message }, status: err.status };
          }
          // Simulasi: data tersimpan di DB (berdasarkan onConflict: "id"), tetapi respons hilang
          const conflictCol = opts?.onConflict || "id";
          const rowKey = row[conflictCol];
          dbRows.set(rowKey, { ...row });

          if (simulatedUpsertNetworkFailures > 0) {
            simulatedUpsertNetworkFailures--;
            return {
              data: null,
              error: { message: "Connection reset" },
              status: undefined,
            };
          }
          return { data: dbRows.get(rowKey), error: null, status: 200 };
        },
      }),
    }),
    select: (_cols, _opts) => {
      normalQueryCalls++;
      const chain = {
        eq: () => chain,
        ilike: () => chain,
        order: () => chain,
        range: async () => ({
          data: [
            {
              id: "normal-1",
              nama: "Kunci Kos",
              kategori: "Kunci",
              lokasi: "GKB 1",
              status: "Ditemukan",
            },
          ],
          error: null,
          count: 1,
        }),
      };
      return chain;
    },
  }),
  rpc: async (fnName, params) => {
    rpcCalls.push({ fnName, params });
    return {
      data: simulatedRpcResponse ?? {
        data: [
          {
            id: "rpc-1",
            nama: "Dompet Kulit #77777",
            kategori: "Dompet",
            lokasi: "Kantin Kampus 3",
            status: "Dicari",
          },
        ],
        dicari: 25,
        ditemukan: 12,
      },
      error: null,
    };
  },
};

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react-native") {
    return {
      Platform: { OS: "ios" },
      Image: { getSize: (_uri, ok) => ok(800, 600) },
    };
  }
  if (request === "expo-secure-store") {
    return {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    };
  }
  if (request === "expo-image-manipulator") {
    const saveResult = { uri: "file:///mock-opt.jpg", width: 800, height: 600 };
    const ctx = {
      resize: () => ctx,
      renderAsync: async () => ({ saveAsync: async () => saveResult }),
    };
    return {
      ImageManipulator: { manipulate: () => ctx },
      manipulateAsync: async (uri) => ({ uri, width: 800, height: 600 }),
      SaveFormat: { JPEG: "jpeg" },
    };
  }
  if (request === "expo-file-system") {
    return {
      getInfoAsync: async () => ({ exists: true, size: 102400 }),
    };
  }
  if (request === "@supabase/supabase-js") {
    return { createClient: () => mockSupabaseClient };
  }
  return origLoad.apply(this, arguments);
};

process.env.EXPO_PUBLIC_SUPABASE_URL = "https://mock-project.supabase.co";
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";

globalThis.__DEV__ = false;
globalThis.fetch = async () => ({
  ok: true,
  arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
});

const {
  ErrorJaringan,
  statusBolehDiulang,
  denganTimeout,
  denganRetry,
} = require(path.join(compiledDir, "lib", "retry.js"));

const {
  tambahBarangBaru,
  muatBarangTerpaginasi,
} = require(path.join(compiledDir, "services", "barangService.js"));

test("1. statusBolehDiulang hanya mengizinkan error jaringan/timeout, 408, 429, dan 5xx", () => {
  assert.equal(statusBolehDiulang(undefined), true);
  assert.equal(statusBolehDiulang(0), true);
  assert.equal(statusBolehDiulang(408), true);
  assert.equal(statusBolehDiulang(429), true);
  assert.equal(statusBolehDiulang(500), true);
  assert.equal(statusBolehDiulang(503), true);

  assert.equal(statusBolehDiulang(400), false);
  assert.equal(statusBolehDiulang(401), false);
  assert.equal(statusBolehDiulang(403), false);
  assert.equal(statusBolehDiulang(404), false);
  assert.equal(statusBolehDiulang(422), false);
});

test("2. denganTimeout melempar ErrorJaringan saat melebihi batas waktu", async () => {
  const janjiLambat = new Promise((resolve) => setTimeout(() => resolve("ok"), 200));
  await assert.rejects(
    () => denganTimeout(janjiLambat, 20),
    (err) => err instanceof ErrorJaringan && err.message.includes("timeout")
  );
});

test("3. denganRetry mengulang ErrorJaringan hingga maksPercobaan dan langsung berhenti pada error permanen", async () => {
  let percobaan = 0;
  const retryLog = [];
  const hasil = await denganRetry(
    async () => {
      percobaan++;
      if (percobaan < 3) throw new ErrorJaringan("Sinyal putus");
      return "berhasil";
    },
    {
      maksPercobaan: 4,
      jedaAwalMs: 10,
      timeoutMs: 500,
      onRetry: (ke, maks) => retryLog.push(`${ke}/${maks}`),
    }
  );
  assert.equal(hasil, "berhasil");
  assert.equal(percobaan, 3);
  assert.deepEqual(retryLog, ["2/4", "3/4"]);

  // Error permanen (bukan ErrorJaringan) tidak boleh diulang
  let percobaanPermanen = 0;
  await assert.rejects(
    () =>
      denganRetry(
        async () => {
          percobaanPermanen++;
          throw new Error("new row violates row-level security policy");
        },
        { maksPercobaan: 4, jedaAwalMs: 10, timeoutMs: 500 }
      ),
    /row-level security/
  );
  assert.equal(percobaanPermanen, 1);
});

test("4. Idempotency: respons server hilang saat upload foto (409) & upsert DB tidak menghasilkan duplikat", async () => {
  uploadedObjects.clear();
  dbRows.clear();
  simulatedUploadNetworkFailures = 1;
  simulatedUpsertNetworkFailures = 2;

  const retryEvents = [];
  const item = await tambahBarangBaru(
    {
      nama: "Dompet Demo",
      kategori: "Dompet",
      lokasi: "Kantin Kampus 3",
      status: "Dicari",
      gambar: "file:///mock-dompet.jpg",
    },
    { laporan: "uuid-laporan-tetap-1", foto: "uuid-foto-tetap-1" },
    {
      maksPercobaan: 4,
      jedaAwalMs: 10,
      timeoutMs: 500,
      onRetry: (ke, maks) => retryEvents.push(`${ke}/${maks}`),
    }
  );

  assert.equal(item.id, "uuid-laporan-tetap-1");
  assert.equal(dbRows.size, 1, "Laporan harus tersimpan tepat 1 kali di database");
  assert.equal(uploadedObjects.size, 1, "Foto harus tersimpan tepat 1 kali di storage");
  assert.ok(retryEvents.length >= 2, "Retry harus tercatat saat gangguan terjadi");

  // Simulasi user menekan kirim ulang dengan kunciLaporan & kunciFoto yang sama
  await tambahBarangBaru(
    {
      nama: "Dompet Demo",
      kategori: "Dompet",
      lokasi: "Kantin Kampus 3",
      status: "Dicari",
      gambar: "file:///mock-dompet.jpg",
    },
    { laporan: "uuid-laporan-tetap-1", foto: "uuid-foto-tetap-1" },
    { maksPercobaan: 4, jedaAwalMs: 10, timeoutMs: 500 }
  );

  assert.equal(dbRows.size, 1, "Kirim ulang tidak boleh menambah baris baru");
  assert.equal(uploadedObjects.size, 1, "Kirim ulang tidak boleh menambah file foto baru");
});

test("5. Error permanen (403 RLS) di tambahBarangBaru langsung gagal tanpa retry", async () => {
  simulatedPermanentError = { message: "RLS violation", status: 403 };
  let retryCount = 0;

  await assert.rejects(
    () =>
      tambahBarangBaru(
        {
          nama: "Barang Ditolak RLS",
          kategori: "Lainnya",
          lokasi: "GKB 1",
          status: "Dicari",
        },
        { laporan: "uuid-rls-1", foto: "uuid-foto-rls-1" },
        {
          maksPercobaan: 4,
          jedaAwalMs: 10,
          onRetry: () => retryCount++,
        }
      ),
    /RLS violation/
  );
  assert.equal(retryCount, 0);
});

test("6. Query Optimization: pencarian dengan keyword memanggil RPC cari_barang dengan pagination & filter", async () => {
  rpcCalls = [];
  normalQueryCalls = 0;

  const res = await muatBarangTerpaginasi({
    status: "Dicari",
    keyword: "  #77777  ",
    kategori: "Dompet",
    page: 1,
    pageSize: 18,
  });

  assert.equal(rpcCalls.length, 1);
  assert.equal(normalQueryCalls, 0);
  assert.equal(rpcCalls[0].fnName, "cari_barang");
  assert.deepEqual(rpcCalls[0].params, {
    p_kata: "#77777",
    p_status: "Dicari",
    p_kategori: "Dompet",
    p_limit: 18,
    p_offset: 18,
  });
  assert.equal(res.totalCount, 25);
  assert.equal(res.hasMore, true);
  assert.deepEqual(res.ringkasan, { dicari: 25, ditemukan: 12 });

  // Tanpa keyword harus memakai query normal
  await muatBarangTerpaginasi({
    status: "Semua",
    keyword: "   ",
    kategori: "Semua",
    page: 0,
    pageSize: 18,
  });
  assert.equal(normalQueryCalls, 1);
});

test("7. Validasi struktur migrasi SQL 04_pencarian_cepat.sql", () => {
  const sqlPath = path.resolve(
    process.cwd(),
    "supabase",
    "migrations",
    "04_pencarian_cepat.sql"
  );
  const sql = fs.readFileSync(sqlPath, "utf8");

  assert.ok(sql.includes("CREATE SCHEMA IF NOT EXISTS extensions;"));
  assert.ok(sql.includes("CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;"));
  assert.ok(sql.includes("idx_barang_nama_trgm"));
  assert.ok(sql.includes("idx_barang_lokasi_trgm"));
  assert.ok(sql.includes("idx_barang_kategori_trgm"));
  assert.ok(sql.includes("CREATE OR REPLACE FUNCTION public.cari_barang("));
  assert.ok(sql.includes("SECURITY DEFINER"));
  assert.ok(sql.includes("auth.uid()"));
  assert.ok(sql.includes("public.is_admin()"));
  assert.ok(sql.includes("WITH cocok AS MATERIALIZED"));
  assert.ok(sql.includes("b.status_verifikasi <> 'Ditolak' OR b.user_id = v_uid OR v_admin"));
  assert.ok(sql.includes("ANALYZE public.barang;"));
  assert.ok(sql.includes("NOTIFY pgrst, 'reload schema';"));
});

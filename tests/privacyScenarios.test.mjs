import test from "node:test";
import assert from "node:assert/strict";
import Module, { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const compiledDir = process.env.PRIVACY_TEST_COMPILED_DIR;
if (!compiledDir) {
  throw new Error("PRIVACY_TEST_COMPILED_DIR belum diset.");
}

// State simulasi Supabase Storage & DB untuk menguji skenario 1–7 tanpa kredensial asli
const uploadedObjects = [];
const insertedRows = [];
let shouldOcrFail = false;

const mockSupabaseClient = {
  auth: {
    getUser: async () => ({ data: { user: { id: "user-owner-1" } } }),
  },
  storage: {
    from: (bucket) => ({
      upload: async (filePath, _buf, opts) => {
        uploadedObjects.push({ bucket, filePath, contentType: opts?.contentType });
        return { error: null };
      },
      getPublicUrl: (filePath) => ({
        data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/${bucket}/${filePath}` },
      }),
      createSignedUrl: async (filePath, expiresIn) => {
        if (bucket !== "barang-private") {
          return { data: null, error: { message: "Bucket bukan privat" } };
        }
        return {
          data: {
            signedUrl: `https://example.supabase.co/storage/v1/object/sign/${bucket}/${filePath}?token=temp-${expiresIn}s`,
          },
          error: null,
        };
      },
    }),
  },
  from: (table) => ({
    insert: (rows) => ({
      select: () => ({
        single: async () => {
          const row = { id: `row-${insertedRows.length + 1}`, ...rows[0] };
          insertedRows.push({ table, row });
          return { data: row, error: null };
        },
      }),
    }),
  }),
};

// Mock modul native & external sebelum me-require service TypeScript terkompilasi
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react-native") {
    return { Platform: { OS: "ios" } };
  }
  if (request === "expo-secure-store") {
    return {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    };
  }
  if (request === "@supabase/supabase-js") {
    return { createClient: () => mockSupabaseClient };
  }
  return origLoad.apply(this, arguments);
};

// Set env agar isSupabaseConfigured = true selama pengujian skenario
process.env.EXPO_PUBLIC_SUPABASE_URL = "https://mock-project.supabase.co";
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";

// Mock global fetch untuk membaca URI lokal fiktif
globalThis.fetch = async () => ({
  ok: true,
  arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
});

const { registerPrivacyBridge } = require(
  path.join(compiledDir, "services", "privacyBridge.js")
);
const { ambilSignedUrlFotoAsli } = require(
  path.join(compiledDir, "services", "privacyStorageService.js")
);
const { tambahBarangBaru, getGambarBarangAman } = require(
  path.join(compiledDir, "services", "barangService.js")
);

registerPrivacyBridge({
  runOcr: async () => {
    if (shouldOcrFail) {
      throw new Error("Simulasi OCR gagal membaca dokumen.");
    }
    return {
      engine: "mock-ocr",
      imageWidth: 800,
      imageHeight: 500,
      text: "NIK : 9999000011112222\nNIM : 202110370311999",
      words: [
        { text: "NIK", bbox: { x0: 20, y0: 50, x1: 60, y1: 75 }, lineIndex: 0 },
        { text: "9999000011112222", bbox: { x0: 80, y0: 50, x1: 260, y1: 75 }, lineIndex: 0 },
        { text: "NIM", bbox: { x0: 20, y0: 100, x1: 60, y1: 125 }, lineIndex: 1 },
        { text: "202110370311999", bbox: { x0: 80, y0: 100, x1: 250, y1: 125 }, lineIndex: 1 },
      ],
    };
  },
  runRedaction: async (_uri, boxes) => ({
    redactedUri: "file:///mock-redacted-preview.jpg",
    width: 800,
    height: 500,
    redactionCount: boxes.length,
  }),
});

test("Skenario 1 — Upload Publik tidak menjalankan OCR/blur dan masuk ke barang-images", async () => {
  uploadedObjects.length = 0;
  shouldOcrFail = false;

  const item = await tambahBarangBaru({
    nama: "Kunci Motor Honda",
    kategori: "Kunci",
    lokasi: "Parkiran GKB 1",
    status: "Ditemukan",
    gambar: "file:///mock-public-photo.jpg",
    isPrivate: false,
  });

  assert.equal(uploadedObjects.length, 1);
  assert.equal(uploadedObjects[0].bucket, "barang-images");
  assert.equal(item.is_private, undefined);
  assert.ok(item.gambar?.includes("/barang-images/"));
});

test("Skenario 2 — Upload Privat dengan PII menyimpan asli ke barang-private & preview blur ke publik", async () => {
  uploadedObjects.length = 0;
  shouldOcrFail = false;

  const item = await tambahBarangBaru({
    nama: "KTM Mahasiswa Contoh",
    kategori: "Dokumen",
    lokasi: "Kantin Kampus 3",
    status: "Ditemukan",
    gambar: "file:///mock-private-ktm.jpg",
    isPrivate: true,
  });

  const privObj = uploadedObjects.find((o) => o.bucket === "barang-private");
  const pubObj = uploadedObjects.find((o) => o.bucket === "barang-images");

  assert.ok(privObj, "Foto asli harus tersimpan di bucket barang-private");
  assert.ok(pubObj, "Preview tersamar harus tersimpan di bucket barang-images");
  assert.ok(pubObj.filePath.startsWith("redacted/"));

  assert.equal(item.is_private, true);
  assert.equal(item.privacy_status, "protected");
  assert.equal(item.redaction_count, 2);
  assert.deepEqual(item.detected_pii_types?.sort(), ["NIK", "NIM"]);
  assert.ok(item.gambar?.includes("/redacted/"));
});

test("Skenario 3, 4, 5 — Access Control Signed URL (Umum ditolak, Pemilik & Admin diizinkan)", async () => {
  const privateItem = {
    id: "item-priv-1",
    user_id: "user-owner-1",
    is_private: true,
    private_image_path: "user-owner-1/ktm-asli.jpg",
  };

  // Skenario 3: Pengguna umum / tidak terautentikasi ditolak
  await assert.rejects(
    () => ambilSignedUrlFotoAsli(privateItem, null, false),
    /Autentikasi diperlukan/
  );
  await assert.rejects(
    () => ambilSignedUrlFotoAsli(privateItem, "user-lain-99", false),
    /Akses ditolak/
  );

  // Skenario 4: Pemilik terautentikasi mendapat signed URL sementara
  const ownerUrl = await ambilSignedUrlFotoAsli(privateItem, "user-owner-1", false, 60);
  assert.ok(ownerUrl.includes("/sign/barang-private/user-owner-1/ktm-asli.jpg"));

  // Skenario 5: Admin terautentikasi mendapat signed URL sementara
  const adminUrl = await ambilSignedUrlFotoAsli(privateItem, "admin-user-1", true, 60);
  assert.ok(adminUrl.includes("/sign/barang-private/user-owner-1/ktm-asli.jpg"));
});

test("Skenario 6 — Jika OCR gagal, foto asli tetap di barang-private & TIDAK bocor ke publik", async () => {
  uploadedObjects.length = 0;
  shouldOcrFail = true;

  const item = await tambahBarangBaru({
    nama: "KTP Fiktif",
    kategori: "Dokumen",
    lokasi: "Masjid AR Fachruddin",
    status: "Ditemukan",
    gambar: "file:///mock-private-ktp.jpg",
    isPrivate: true,
  });

  // Hanya barang-private yang boleh menerima upload; barang-images HARUS 0
  assert.equal(uploadedObjects.filter((o) => o.bucket === "barang-private").length, 1);
  assert.equal(uploadedObjects.filter((o) => o.bucket === "barang-images").length, 0);

  assert.equal(item.is_private, true);
  assert.equal(item.privacy_status, "failed");
  assert.equal(item.gambar, null);
  assert.ok(item.private_image_path?.startsWith("user-owner-1/"));
  assert.ok(item.privacy_error?.includes("Simulasi OCR gagal"));

  // Pastikan helper tampilan publik tidak pernah mengembalikan path privat
  const safeDisplayUrl = getGambarBarangAman(item);
  assert.equal(safeDisplayUrl.includes("barang-private"), false);
  assert.ok(safeDisplayUrl.startsWith("https://images.unsplash.com/"));
});

test("Skenario 7 — Barang lama tetap dapat ditampilkan tanpa kerusakan", () => {
  const legacyItem = {
    id: "legacy-1",
    nama: "Dompet Kulit",
    kategori: "Dompet",
    lokasi: "Perpustakaan Lt. 1",
    status: "Dicari",
    gambar: "https://example.supabase.co/storage/v1/object/public/barang-images/legacy.jpg",
  };

  assert.equal(
    getGambarBarangAman(legacyItem),
    "https://example.supabase.co/storage/v1/object/public/barang-images/legacy.jpg"
  );
});

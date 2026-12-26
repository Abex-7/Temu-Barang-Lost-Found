import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const compiledDir = process.env.PRIVACY_TEST_COMPILED_DIR;
if (!compiledDir) {
  throw new Error("PRIVACY_TEST_COMPILED_DIR belum diset.");
}

const { deteksiPiiDariOcr, maskPiiValue } = require(
  path.join(compiledDir, "services", "piiDetectionService.js")
);

function makeSyntheticKtmOcr() {
  return {
    engine: "synthetic-test",
    imageWidth: 1000,
    imageHeight: 600,
    text: [
      "UNIVERSITAS MUHAMMADIYAH MALANG",
      "KARTU TANDA MAHASISWA",
      "NIK : 9999000011112222",
      "NIM : 202110370311999",
      "Fakultas Teknik",
      "HP : 081200009999",
      "contoh.umm@example.edu",
      "Alamat : Jl. Contoh No. 123",
    ].join("\n"),
    words: [
      { text: "UNIVERSITAS", bbox: { x0: 50, y0: 30, x1: 220, y1: 60 }, lineIndex: 0 },
      { text: "MUHAMMADIYAH", bbox: { x0: 230, y0: 30, x1: 430, y1: 60 }, lineIndex: 0 },
      { text: "MALANG", bbox: { x0: 440, y0: 30, x1: 560, y1: 60 }, lineIndex: 0 },

      { text: "KARTU", bbox: { x0: 50, y0: 75, x1: 140, y1: 100 }, lineIndex: 1 },
      { text: "TANDA", bbox: { x0: 150, y0: 75, x1: 240, y1: 100 }, lineIndex: 1 },
      { text: "MAHASISWA", bbox: { x0: 250, y0: 75, x1: 420, y1: 100 }, lineIndex: 1 },

      { text: "NIK", bbox: { x0: 50, y0: 140, x1: 100, y1: 170 }, lineIndex: 2 },
      { text: ":", bbox: { x0: 110, y0: 140, x1: 120, y1: 170 }, lineIndex: 2 },
      { text: "9999000011112222", bbox: { x0: 135, y0: 140, x1: 380, y1: 170 }, lineIndex: 2 },

      { text: "NIM", bbox: { x0: 50, y0: 190, x1: 100, y1: 220 }, lineIndex: 3 },
      { text: ":", bbox: { x0: 110, y0: 190, x1: 120, y1: 220 }, lineIndex: 3 },
      { text: "202110370311999", bbox: { x0: 135, y0: 190, x1: 360, y1: 220 }, lineIndex: 3 },

      { text: "Fakultas", bbox: { x0: 50, y0: 240, x1: 150, y1: 270 }, lineIndex: 4 },
      { text: "Teknik", bbox: { x0: 160, y0: 240, x1: 240, y1: 270 }, lineIndex: 4 },

      { text: "HP", bbox: { x0: 50, y0: 290, x1: 90, y1: 320 }, lineIndex: 5 },
      { text: ":", bbox: { x0: 100, y0: 290, x1: 110, y1: 320 }, lineIndex: 5 },
      { text: "081200009999", bbox: { x0: 125, y0: 290, x1: 310, y1: 320 }, lineIndex: 5 },

      { text: "contoh.umm@example.edu", bbox: { x0: 125, y0: 340, x1: 420, y1: 370 }, lineIndex: 6 },

      { text: "Alamat", bbox: { x0: 50, y0: 390, x1: 130, y1: 420 }, lineIndex: 7 },
      { text: ":", bbox: { x0: 140, y0: 390, x1: 150, y1: 420 }, lineIndex: 7 },
      { text: "Jl.", bbox: { x0: 165, y0: 390, x1: 200, y1: 420 }, lineIndex: 7 },
      { text: "Contoh", bbox: { x0: 210, y0: 390, x1: 300, y1: 420 }, lineIndex: 7 },
      { text: "No.", bbox: { x0: 310, y0: 390, x1: 350, y1: 420 }, lineIndex: 7 },
      { text: "123", bbox: { x0: 360, y0: 390, x1: 410, y1: 420 }, lineIndex: 7 },
    ],
  };
}

test("Skenario 2 (PII Detection): mendeteksi NIK, NIM, TELEPON, EMAIL, ALAMAT secara selektif", () => {
  const result = deteksiPiiDariOcr(makeSyntheticKtmOcr());

  assert.equal(result.hasPii, true);
  assert.deepEqual(
    result.detectedTypes.sort(),
    ["ALAMAT", "EMAIL", "NIK", "NIM", "TELEPON"].sort()
  );
  assert.equal(result.matches.length, 5);
  assert.equal(result.redactionBoxes.length, 5);

  // Header dokumen (y0 < 100) tidak ikut disamarkan
  assert.equal(result.redactionBoxes.some((b) => b.y0 < 100), false);

  const nikMatch = result.matches.find((m) => m.type === "NIK");
  assert.ok(nikMatch);
  assert.equal(nikMatch.maskedValue.includes("9999000011112222"), false);
});

test("Dokumen tanpa PII menghasilkan hasPii = false dan tidak memicu redaction box", () => {
  const result = deteksiPiiDariOcr({
    engine: "synthetic-test",
    imageWidth: 800,
    imageHeight: 600,
    text: "UNIVERSITAS MUHAMMADIYAH MALANG\nFAKULTAS TEKNIK",
    words: [
      { text: "UNIVERSITAS", bbox: { x0: 40, y0: 40, x1: 200, y1: 80 }, lineIndex: 0 },
      { text: "MUHAMMADIYAH", bbox: { x0: 210, y0: 40, x1: 420, y1: 80 }, lineIndex: 0 },
      { text: "FAKULTAS", bbox: { x0: 40, y0: 100, x1: 180, y1: 140 }, lineIndex: 1 },
      { text: "TEKNIK", bbox: { x0: 190, y0: 100, x1: 300, y1: 140 }, lineIndex: 1 },
    ],
  });

  assert.equal(result.hasPii, false);
  assert.equal(result.redactionBoxes.length, 0);
  assert.deepEqual(result.detectedTypes, []);
});

test("Deteksi PII mandiri tanpa label (NIK 16 digit, NIM 15 digit UMM, NPWP, BPJS)", () => {
  const result = deteksiPiiDariOcr({
    engine: "synthetic-test",
    imageWidth: 1000,
    imageHeight: 500,
    text: "9999000011112222 202210370311888 0001234567890 12.345.678.9-012.345",
    words: [
      { text: "9999000011112222", bbox: { x0: 20, y0: 20, x1: 220, y1: 50 }, lineIndex: 0 },
      { text: "202210370311888", bbox: { x0: 20, y0: 70, x1: 210, y1: 100 }, lineIndex: 1 },
      { text: "0001234567890", bbox: { x0: 20, y0: 120, x1: 200, y1: 150 }, lineIndex: 2 },
      { text: "12.345.678.9-012.345", bbox: { x0: 20, y0: 170, x1: 260, y1: 200 }, lineIndex: 3 },
    ],
  });

  assert.equal(result.hasPii, true);
  assert.deepEqual(
    result.detectedTypes.sort(),
    ["BPJS", "NIK", "NIM", "NPWP"].sort()
  );
});

test("maskPiiValue menyembunyikan bagian tengah informasi sensitif", () => {
  const masked = maskPiiValue("202110370311999");
  assert.equal(masked.startsWith("20"), true);
  assert.equal(masked.endsWith("99"), true);
  assert.equal(masked.includes("10370311"), false);
});

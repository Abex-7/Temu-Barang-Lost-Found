import { Barang, StatusBarang } from "../types/barang";
//Modul 1
// Array of objects: data barang lokal (kosong di awal, akan terisi dari input pengguna)
export const daftarBarang: Barang[] = [];

// Custom function: mengubah status menjadi kalimat keterangan
export function getStatusLabel(status: StatusBarang): string {
  if (status === "Ditemukan") {
    return "Barang ini sudah ditemukan";
  }
  return "Barang ini sedang dicari";
}

// Custom function: mencari barang berdasarkan nama (disiapkan untuk modul berikutnya)
export const cariBarang = (kataKunci: string): Barang[] => {
  return daftarBarang.filter((barang) =>
    barang.nama.toLowerCase().includes(kataKunci.toLowerCase())


  );
};
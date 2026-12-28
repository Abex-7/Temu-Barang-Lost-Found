import React, { useState, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { CameraView, CameraType, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { uuid } from "expo";
import { ErrorJaringan } from "../../lib/retry";
import { tambahBarangBaru } from "../../services/barangService";
import { kirimKonfirmasiLaporanUser } from "../../services/notificationService";
import { StatusBarang } from "../../types/barang";
import { colors } from "../../styles/styles";

interface DraftFotoInfo {
  uri: string;
  sumber: "camera" | "gallery" | "url";
  width?: number;
  height?: number;
  fileName?: string;
  mimeType?: string;
}

const KATEGORI_OPTIONS = [
  "Kunci",
  "Dompet",
  "Elektronik",
  "Tas",
  "Dokumen",
  "Aksesoris",
  "Lainnya",
];

const LOKASI_OPTIONS = [
  "Kantin Kampus 3",
  "Parkiran GKB 1",
  "Parkiran GKB 2",
  "Lab Informatika",
  "Perpustakaan Lt. 1",
  "Masjid AR Fachruddin",
  "GKB 1 / GKB 2",
  "Helipad UMM",
  "Lainnya",
];

/**
 * TambahBarangScreen - Mengadopsi pola DoorDash Form & Checkout Sections:
 * - Segmented Pill Control di bagian atas (Kehilangan vs Menemukan)
 * - Pengelompokan field ke dalam kartu-kartu bersih (Card Sections)
 * - Chip selector horizontal ergonomis
 * - Full-width pill action button di bagian bawah
 */
export default function TambahBarangScreen() {
  const router = useRouter();

  const [nama, setNama] = useState<string>("");
  const [kategori, setKategori] = useState<string>("Kunci");
  const [lokasi, setLokasi] = useState<string>("Kantin Kampus 3");
  const [status, setStatus] = useState<StatusBarang>("Ditemukan");
  const [gambar, setGambar] = useState<string>("");
  const [fotoInfo, setFotoInfo] = useState<DraftFotoInfo | null>(null);
  const [isPrivate, setIsPrivate] = useState<boolean>(false);
  const [kontak, setKontak] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [teksProses, setTeksProses] = useState<string>("");

  // Satu form = satu ID laporan, tetap sama saat dikirim ulang
  const [kunciLaporan] = useState<string>(() => uuid.v4());
  // Kunci foto hanya berganti kalau fotonya berganti
  const kunciFoto = useRef<{ uri: string; id: string }>({ uri: "", id: "" });
  // Menahan tap ganda
  const sedangMengirim = useRef<boolean>(false);

  // Device Access 1: expo-camera state & permission hook
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [showCamera, setShowCamera] = useState<boolean>(false);
  const [facing, setFacing] = useState<CameraType>("back");
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [takingPhoto, setTakingPhoto] = useState<boolean>(false);
  const [showGantiOpsi, setShowGantiOpsi] = useState<boolean>(false);
  const cameraRef = useRef<CameraView>(null);

  // Membuka modal kamera dan memeriksa izin terlebih dahulu
  const handleBukaKamera = async () => {
    try {
      setCameraReady(false);
      if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
        await requestCameraPermission();
      }
      setShowCamera(true);
    } catch (err) {
      Alert.alert(
        "Gagal Membuka Kamera",
        err instanceof Error ? err.message : "Tidak dapat memeriksa izin kamera."
      );
    }
  };

  // Meminta izin kamera dari dalam tampilan conditional rendering modal
  const handleMintaIzinKamera = async () => {
    try {
      const hasil = await requestCameraPermission();
      if (!hasil.granted && !hasil.canAskAgain) {
        Alert.alert(
          "Izin Kamera Ditolak Permanen",
          "Aktifkan izin kamera secara manual melalui Pengaturan perangkat agar fitur ambil foto dapat digunakan.",
          [
            { text: "Tutup", style: "cancel" },
            {
              text: "Buka Pengaturan",
              onPress: () => {
                Linking.openSettings().catch(() => {});
              },
            },
          ]
        );
      }
    } catch (err) {
      Alert.alert(
        "Error Izin Kamera",
        err instanceof Error ? err.message : "Gagal meminta izin akses kamera."
      );
    }
  };

  // Mengganti kamera depan <-> belakang
  const toggleCameraFacing = () => {
    setFacing((prev) => (prev === "back" ? "front" : "back"));
  };

  // Mengambil foto dari CameraView dan menyimpannya ke draft form
  const handleAmbilFoto = async () => {
    if (!cameraRef.current) {
      Alert.alert("Kamera Belum Siap", "Tunggu sebentar hingga kamera aktif.");
      return;
    }
    if (!cameraReady || takingPhoto) return;

    setTakingPhoto(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.75,
      });

      if (photo && photo.uri) {
        setGambar(photo.uri);
        setFotoInfo({
          uri: photo.uri,
          sumber: "camera",
          width: photo.width,
          height: photo.height,
        });
        setShowGantiOpsi(false);
        setShowCamera(false);
      } else {
        Alert.alert("Gagal", "Foto tidak menghasilkan URI yang valid.");
      }
    } catch (err) {
      Alert.alert(
        "Gagal Mengambil Foto",
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menangkap gambar dari kamera."
      );
    } finally {
      setTakingPhoto(false);
    }
  };

  // Device Access 2: expo-image-picker untuk memilih gambar dari galeri
  const handlePilihDariGaleri = async () => {
    try {
      if (Platform.OS !== "web") {
        const permissionResult =
          await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permissionResult.granted) {
          Alert.alert(
            "Izin Galeri Ditolak",
            "Aplikasi memerlukan izin akses galeri foto untuk memilih gambar barang.",
            [
              { text: "Tutup", style: "cancel" },
              ...(permissionResult.canAskAgain
                ? []
                : [
                    {
                      text: "Buka Pengaturan",
                      onPress: () => {
                        Linking.openSettings().catch(() => {});
                      },
                    },
                  ]),
            ]
          );
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (result.canceled) {
        // Pengguna membatalkan pemilihan gambar: tidak crash & draft sebelumnya tetap aman
        return;
      }

      if (result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (!asset?.uri) {
          Alert.alert("Gambar Tidak Valid", "URI foto tidak tersedia.");
          return;
        }

        setGambar(asset.uri);
        setFotoInfo({
          uri: asset.uri,
          sumber: "gallery",
          width: asset.width,
          height: asset.height,
          fileName: asset.fileName ?? undefined,
          mimeType: asset.mimeType,
        });
        setShowGantiOpsi(false);
      } else {
        Alert.alert("Tidak Ada Gambar", "Tidak ada file gambar yang diterima.");
      }
    } catch (err) {
      Alert.alert(
        "Gagal Membuka Galeri",
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memilih foto dari galeri."
      );
    }
  };

  // Mengganti foto dengan toggle pilihan sumber (Kamera atau Galeri)
  const handleGantiFoto = () => {
    if (Platform.OS === "web") {
      setShowGantiOpsi((prev) => !prev);
      return;
    }
    Alert.alert("Ganti Foto Barang", "Pilih sumber foto baru untuk laporan:", [
      { text: "Batal", style: "cancel" },
      { text: "Ambil Foto (Kamera)", onPress: handleBukaKamera },
      { text: "Pilih dari Galeri", onPress: handlePilihDariGaleri },
    ]);
  };

  // Menghapus foto dari draft laporan
  const handleHapusFoto = () => {
    setGambar("");
    setFotoInfo(null);
    setShowGantiOpsi(false);
  };

  // Sinkronisasi input URL manual
  const handleUbahUrlManual = (text: string) => {
    setGambar(text);
    const trimmed = text.trim();
    if (trimmed) {
      setFotoInfo({ uri: trimmed, sumber: "url" });
    } else {
      setFotoInfo(null);
    }
  };

  const handleSimpan = async () => {
    const cleanNama = nama.trim();
    if (!cleanNama) {
      Alert.alert("Form Belum Lengkap", "Nama barang wajib diisi.");
      return;
    }

    if (sedangMengirim.current) return;
    sedangMengirim.current = true;
    setLoading(true);

    const uriFoto = gambar.trim();
    setTeksProses(
      isPrivate && uriFoto.length > 0
        ? "Memproses OCR & menyamarkan PII..."
        : "Mengirim laporan..."
    );

    if (kunciFoto.current.uri !== uriFoto || !kunciFoto.current.id) {
      kunciFoto.current = { uri: uriFoto, id: uuid.v4() };
    }

    try {
      const laporanBaru = await tambahBarangBaru(
        {
          nama: cleanNama,
          kategori,
          lokasi,
          status,
          gambar: uriFoto || undefined,
          kontak: kontak.trim() || undefined,
          isPrivate,
        },
        { laporan: kunciLaporan, foto: kunciFoto.current.id },
        {
          onRetry: (ke, maks) =>
            setTeksProses(`Sinyal terganggu, mencoba lagi (${ke}/${maks})...`),
        }
      );

      // Setelah tersimpan di Supabase:
      // Tampilkan notifikasi konfirmasi lokal untuk User (laporan baru langsung tampil tanpa antrean verifikasi Admin)
      await kirimKonfirmasiLaporanUser(laporanBaru);

      if (laporanBaru.is_private && laporanBaru.privacy_status === "failed") {
        Alert.alert(
          "Laporan Tersimpan (Pemrosesan Privasi Gagal)",
          `Foto asli Anda telah disimpan aman di bucket privat dan TIDAK ditampilkan ke publik.\n\nAlasan: ${
            laporanBaru.privacy_error || "OCR atau blur gagal diproses."
          }\n\nAnda dapat mencoba pemrosesan ulang pada halaman detail barang.`,
          [
            {
              text: "Lihat Detail",
              onPress: () => router.replace(`/barang/${laporanBaru.id}` as any),
            },
          ]
        );
      } else {
        Alert.alert(
          "Berhasil 🎉",
          laporanBaru.is_private
            ? `Laporan berhasil disimpan. Foto dokumen telah diproteksi (${
                laporanBaru.redaction_count ?? 0
              } area sensitif disamarkan) dan foto asli tersimpan aman di penyimpanan privat.`
            : "Laporan barang berhasil disimpan ke Supabase dan sedang menunggu pemeriksaan Admin.",
          [
            {
              text: "OK",
              onPress: () => router.replace("/"),
            },
          ]
        );
      }
    } catch (err) {
      if (err instanceof ErrorJaringan) {
        Alert.alert(
          "Koneksi Bermasalah",
          "Isi form tetap tersimpan selama halaman ini terbuka. Tekan simpan lagi saat sinyal membaik, laporan tidak akan terkirim dua kali."
        );
        return;
      }
      Alert.alert(
        "Gagal Menyimpan",
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan data ke database."
      );
    } finally {
      sedangMengirim.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      {/* 1. Header Bar Minimalis */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderLight,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.surfaceSecondary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="arrow-back" size={20} color={colors.primary} />
        </Pressable>

        <Text
          style={{
            fontSize: 17,
            fontWeight: "800",
            color: colors.textPrimary,
            letterSpacing: -0.3,
          }}
        >
          Laporkan Barang
        </Text>

        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 2. DoorDash Pill Segmented Switcher (Jenis Laporan) */}
          <View
            style={{
              flexDirection: "row",
              backgroundColor: colors.inputBg,
              borderRadius: 9999,
              padding: 4,
              marginBottom: 18,
            }}
          >
            <Pressable
              onPress={() => setStatus("Ditemukan")}
              style={{
                flex: 1,
                paddingVertical: 10,
                alignItems: "center",
                borderRadius: 9999,
                backgroundColor:
                  status === "Ditemukan" ? colors.primary : "transparent",
              }}
            >
              <Text
                style={{
                  fontWeight: "800",
                  fontSize: 13,
                  color:
                    status === "Ditemukan" ? "#FFFFFF" : colors.textSecondary,
                }}
              >
                ✓ Saya Menemukan
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setStatus("Dicari")}
              style={{
                flex: 1,
                paddingVertical: 10,
                alignItems: "center",
                borderRadius: 9999,
                backgroundColor:
                  status === "Dicari" ? colors.primary : "transparent",
              }}
            >
              <Text
                style={{
                  fontWeight: "800",
                  fontSize: 13,
                  color:
                    status === "Dicari" ? "#FFFFFF" : colors.textSecondary,
                }}
              >
                📢 Saya Kehilangan
              </Text>
            </Pressable>
          </View>

          {/* CARD SECTION 1: Informasi Utama Barang */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 18,
              padding: 16,
              borderWidth: 1,
              borderColor: colors.borderLight,
              marginBottom: 14,
            }}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: "800",
                color: colors.textPrimary,
                marginBottom: 12,
              }}
            >
              Informasi Barang
            </Text>

            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.textSecondary,
                  marginBottom: 6,
                }}
              >
                Nama Barang *
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.surfaceSecondary,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  height: 48,
                  fontSize: 14,
                  color: colors.textPrimary,
                }}
                placeholder="Contoh: Dompet Kulit Hitam Eiger"
                placeholderTextColor={colors.textMuted}
                value={nama}
                onChangeText={setNama}
              />
            </View>

            {/* Pilihan Kategori Horizontal Chips */}
            <View>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.textSecondary,
                  marginBottom: 8,
                }}
              >
                Kategori Barang
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {KATEGORI_OPTIONS.map((item) => {
                    const terpilih = kategori === item;
                    return (
                      <Pressable
                        key={item}
                        onPress={() => setKategori(item)}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderRadius: 9999,
                          backgroundColor: terpilih
                            ? colors.primary
                            : colors.surfaceSecondary,
                          borderWidth: 1,
                          borderColor: terpilih
                            ? colors.primary
                            : colors.border,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: terpilih ? "#FFFFFF" : colors.textPrimary,
                          }}
                        >
                          {item}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </View>

          {/* CARD SECTION 2: Lokasi Kejadian */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 18,
              padding: 16,
              borderWidth: 1,
              borderColor: colors.borderLight,
              marginBottom: 14,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "800",
                  color: colors.textPrimary,
                }}
              >
                Lokasi Kampus
              </Text>
              <Pressable
                onPress={() => router.push("/lokasi" as any)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  backgroundColor: colors.secondaryTint,
                  borderWidth: 1,
                  borderColor: colors.secondaryTintBorder,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 9999,
                }}
              >
                <Ionicons name="navigate-outline" size={13} color={colors.primary} />
                <Text style={{ fontSize: 11, fontWeight: "700", color: colors.primary }}>
                  Cek GPS
                </Text>
              </Pressable>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
                {LOKASI_OPTIONS.map((loc) => {
                  const terpilih = lokasi === loc;
                  return (
                    <Pressable
                      key={loc}
                      onPress={() => setLokasi(loc)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 9999,
                        backgroundColor: terpilih
                          ? colors.primary
                          : colors.surfaceSecondary,
                        borderWidth: 1,
                        borderColor: terpilih
                          ? colors.primary
                          : colors.border,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: terpilih ? "#FFFFFF" : colors.textPrimary,
                        }}
                      >
                        {loc}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>

          {/* CARD SECTION 3: Pos Penjemputan / Kontak */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 18,
              padding: 16,
              borderWidth: 1,
              borderColor: colors.borderLight,
              marginBottom: 14,
            }}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: "800",
                color: colors.textPrimary,
                marginBottom: 12,
              }}
            >
              Pos Layanan / Kontak
            </Text>

            <View style={{ marginBottom: 12 }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.textSecondary,
                  marginBottom: 6,
                }}
              >
                Pusat Pengambilan / Pos Satpam (Opsional)
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.surfaceSecondary,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  height: 48,
                  fontSize: 14,
                  color: colors.textPrimary,
                }}
                placeholder="Contoh: Dititipkan di Pos Satpam Gedung A"
                placeholderTextColor={colors.textMuted}
                value={kontak}
                onChangeText={setKontak}
              />
            </View>

            <View>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.textSecondary,
                  marginBottom: 8,
                }}
              >
                Foto Barang (Kamera / Galeri / Tautan)
              </Text>

              {/* Dua Opsi Device Access: Ambil Foto (expo-camera) & Pilih dari Galeri (expo-image-picker) */}
              <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
                <Pressable
                  onPress={handleBukaKamera}
                  disabled={loading}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.secondaryTint,
                    borderWidth: 1,
                    borderColor: colors.secondaryTintBorder,
                    borderRadius: 12,
                    paddingVertical: 11,
                    paddingHorizontal: 10,
                  }}
                >
                  <Ionicons
                    name="camera-outline"
                    size={18}
                    color={colors.primary}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "700",
                      color: colors.primary,
                    }}
                  >
                    Ambil Foto
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handlePilihDariGaleri}
                  disabled={loading}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.surfaceSecondary,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 12,
                    paddingVertical: 11,
                    paddingHorizontal: 10,
                  }}
                >
                  <Ionicons
                    name="images-outline"
                    size={18}
                    color={colors.textPrimary}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "700",
                      color: colors.textPrimary,
                    }}
                  >
                    Pilih dari Galeri
                  </Text>
                </Pressable>
              </View>

              {/* Conditional Rendering: Preview Foto Draft jika sudah dipilih/diambil */}
              {gambar.trim().length > 0 && (
                <View
                  style={{
                    backgroundColor: colors.surfaceSecondary,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 10,
                    marginBottom: 12,
                  }}
                >
                  <Image
                    source={{ uri: gambar.trim() }}
                    style={{
                      width: "100%",
                      height: 185,
                      borderRadius: 10,
                      backgroundColor: colors.borderLight,
                    }}
                    resizeMode="cover"
                  />

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: 8,
                    }}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: colors.textPrimary,
                        }}
                      >
                        {fotoInfo?.sumber === "camera"
                          ? "Foto dari Kamera"
                          : fotoInfo?.sumber === "gallery"
                          ? "Foto dari Galeri"
                          : "Foto dari Tautan URL"}
                      </Text>
                      <Text
                        numberOfLines={1}
                        ellipsizeMode="middle"
                        style={{
                          fontSize: 11,
                          color: colors.textMuted,
                          marginTop: 2,
                        }}
                      >
                        {fotoInfo?.fileName
                          ? `${fotoInfo.fileName} • ${gambar.trim()}`
                          : gambar.trim()}
                      </Text>
                      {(fotoInfo?.sumber === "camera" ||
                        fotoInfo?.sumber === "gallery") && (
                        <Text
                          style={{
                            fontSize: 11,
                            color: colors.textSecondary,
                            marginTop: 3,
                          }}
                        >
                          *URI lokal perangkat disimpan di draft (belum diunggah ke Supabase Storage).
                        </Text>
                      )}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                    <Pressable
                      onPress={handleGantiFoto}
                      style={{
                        flex: 1,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 10,
                        paddingVertical: 8,
                      }}
                    >
                      <Ionicons
                        name="swap-horizontal-outline"
                        size={15}
                        color={colors.textPrimary}
                        style={{ marginRight: 5 }}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: colors.textPrimary,
                        }}
                      >
                        Ganti Foto
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={handleHapusFoto}
                      style={{
                        flex: 1,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: colors.statusLostBg,
                        borderWidth: 1,
                        borderColor: colors.danger,
                        borderRadius: 10,
                        paddingVertical: 8,
                      }}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={15}
                        color={colors.danger}
                        style={{ marginRight: 5 }}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: colors.danger,
                        }}
                      >
                        Hapus Foto
                      </Text>
                    </Pressable>
                  </View>

                  {showGantiOpsi && (
                    <View
                      style={{
                        flexDirection: "row",
                        gap: 8,
                        marginTop: 8,
                        paddingTop: 8,
                        borderTopWidth: 1,
                        borderTopColor: colors.borderLight,
                      }}
                    >
                      <Pressable
                        onPress={handleBukaKamera}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 8,
                          backgroundColor: colors.secondaryTint,
                          alignItems: "center",
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
                          Kamera Baru
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={handlePilihDariGaleri}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 8,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          alignItems: "center",
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textPrimary }}>
                          Galeri Baru
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )}

              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "600",
                  color: colors.textMuted,
                  marginBottom: 6,
                }}
              >
                Atau masukkan tautan foto manual (opsional)
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.surfaceSecondary,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  height: 44,
                  fontSize: 13,
                  color: colors.textPrimary,
                }}
                placeholder="https://... (otomatis terisi saat ambil/pilih foto)"
                placeholderTextColor={colors.textMuted}
                value={gambar}
                onChangeText={handleUbahUrlManual}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {/* Pilihan Privasi Foto Dokumen (Publik vs Privat) */}
              <View
                style={{
                  marginTop: 14,
                  paddingTop: 14,
                  borderTopWidth: 1,
                  borderTopColor: colors.borderLight,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: colors.textSecondary,
                    marginBottom: 8,
                  }}
                >
                  Privasi Foto Dokumen
                </Text>

                <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
                  <Pressable
                    onPress={() => setIsPrivate(false)}
                    disabled={loading}
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      paddingVertical: 10,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: !isPrivate ? colors.primary : colors.border,
                      backgroundColor: !isPrivate
                        ? colors.secondaryTint
                        : colors.surfaceSecondary,
                    }}
                  >
                    <Ionicons
                      name="globe-outline"
                      size={16}
                      color={!isPrivate ? colors.primary : colors.textSecondary}
                    />
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "700",
                        color: !isPrivate ? colors.primary : colors.textSecondary,
                      }}
                    >
                      Publik
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setIsPrivate(true)}
                    disabled={loading}
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      paddingVertical: 10,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isPrivate ? colors.primary : colors.border,
                      backgroundColor: isPrivate
                        ? colors.secondaryTint
                        : colors.surfaceSecondary,
                    }}
                  >
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={16}
                      color={isPrivate ? colors.primary : colors.textSecondary}
                    />
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "700",
                        color: isPrivate ? colors.primary : colors.textSecondary,
                      }}
                    >
                      Privat (OCR + Blur)
                    </Text>
                  </Pressable>
                </View>

                {!isPrivate ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "flex-start",
                      gap: 8,
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: "#FFFBEB",
                      borderWidth: 1,
                      borderColor: "#FDE68A",
                    }}
                  >
                    <Ionicons
                      name="warning-outline"
                      size={16}
                      color="#D97706"
                      style={{ marginTop: 1 }}
                    />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 11,
                        lineHeight: 16,
                        color: "#92400E",
                      }}
                    >
                      Foto publik dapat dilihat semua pengguna dan sebaiknya tidak mengandung informasi pribadi (NIK, NIM, nomor telepon, atau alamat).
                    </Text>
                  </View>
                ) : (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "flex-start",
                      gap: 8,
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: "#ECFDF5",
                      borderWidth: 1,
                      borderColor: "#A7F3D0",
                    }}
                  >
                    <Ionicons
                      name="lock-closed-outline"
                      size={16}
                      color="#059669"
                      style={{ marginTop: 1 }}
                    />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 11,
                        lineHeight: 16,
                        color: "#065F46",
                      }}
                    >
                      Foto asli disimpan privat dan hanya bisa diakses pemilik/Admin. Sistem menjalankan OCR &amp; selective blur untuk menyamarkan PII pada preview publik.
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {/* 3. DoorDash Full-Pill CTA Button */}
          <Pressable
            onPress={handleSimpan}
            disabled={loading}
            style={{
              backgroundColor: loading ? colors.primaryMuted : colors.primary,
              borderRadius: 9999,
              height: 52,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              marginTop: 10,
              shadowColor: colors.primary,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 4,
            }}
          >
            {loading ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <ActivityIndicator color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }}>
                  {teksProses || "Mengirim laporan..."}
                </Text>
              </View>
            ) : (
              <>
                <Ionicons
                  name="cloud-upload-outline"
                  size={19}
                  color="#FFFFFF"
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: 15,
                    fontWeight: "800",
                    letterSpacing: 0.2,
                  }}
                >
                  Kirim Laporan ke Database
                </Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* MODAL KAMERA EXPO-CAMERA (Terintegrasi tanpa membuat halaman baru) */}
      <Modal
        visible={showCamera}
        animationType="slide"
        onRequestClose={() => setShowCamera(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000000" }}>
          {!cameraPermission ? (
            /* Kondisi 1: Permission masih loading */
            <View
              style={{
                flex: 1,
                justifyContent: "center",
                alignItems: "center",
                padding: 24,
              }}
            >
              <ActivityIndicator size="large" color="#FFFFFF" />
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: 15,
                  fontWeight: "600",
                  marginTop: 14,
                  textAlign: "center",
                }}
              >
                Memeriksa izin akses kamera...
              </Text>
            </View>
          ) : !cameraPermission.granted ? (
            /* Kondisi 2: Izin kamera belum diberikan / ditolak */
            <View
              style={{
                flex: 1,
                justifyContent: "center",
                alignItems: "center",
                padding: 24,
                backgroundColor: colors.surface,
              }}
            >
              <View
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 34,
                  backgroundColor: colors.secondaryTint,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 16,
                }}
              >
                <Ionicons name="camera-outline" size={34} color={colors.primary} />
              </View>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  color: colors.textPrimary,
                  textAlign: "center",
                  marginBottom: 8,
                }}
              >
                Akses Kamera Diperlukan
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 20,
                  marginBottom: 22,
                }}
              >
                {cameraPermission.canAskAgain
                  ? "Aplikasi membutuhkan izin kamera agar Anda dapat memotret barang hilang atau ditemukan secara langsung."
                  : "Izin kamera ditolak. Silakan aktifkan izin kamera untuk Expo Go / Temu Barang melalui Pengaturan perangkat."}
              </Text>

              <Pressable
                onPress={handleMintaIzinKamera}
                style={{
                  backgroundColor: colors.primary,
                  paddingHorizontal: 24,
                  paddingVertical: 14,
                  borderRadius: 9999,
                  width: "100%",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "800" }}>
                  {cameraPermission.canAskAgain
                    ? "Izinkan Kamera"
                    : "Buka Pengaturan / Coba Lagi"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setShowCamera(false)}
                style={{
                  paddingHorizontal: 24,
                  paddingVertical: 12,
                  borderRadius: 9999,
                  width: "100%",
                  alignItems: "center",
                  backgroundColor: colors.surfaceSecondary,
                }}
              >
                <Text
                  style={{
                    color: colors.textPrimary,
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  Kembali ke Form
                </Text>
              </Pressable>
            </View>
          ) : (
            /* Kondisi 3: Izin tersedia -> tampilkan live CameraView dengan flex: 1 */
            <View style={{ flex: 1 }}>
              <CameraView
                ref={cameraRef}
                style={{ flex: 1 }}
                facing={facing}
                onCameraReady={() => setCameraReady(true)}
              />

              {/* Kontrol Atas Kamera: Tutup & Ganti Kamera Depan/Belakang */}
              <View
                style={{
                  position: "absolute",
                  top: 16,
                  left: 16,
                  right: 16,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Pressable
                  onPress={() => setShowCamera(false)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: "rgba(0,0,0,0.55)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="close" size={24} color="#FFFFFF" />
                </Pressable>

                <View
                  style={{
                    backgroundColor: "rgba(0,0,0,0.55)",
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 9999,
                  }}
                >
                  <Text
                    style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}
                  >
                    Kamera {facing === "back" ? "Belakang" : "Depan"}
                  </Text>
                </View>

                <Pressable
                  onPress={toggleCameraFacing}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: "rgba(0,0,0,0.55)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons
                    name="camera-reverse-outline"
                    size={22}
                    color="#FFFFFF"
                  />
                </Pressable>
              </View>

              {/* Kontrol Bawah Kamera: Tombol Shutter Ambil Foto */}
              <View
                style={{
                  position: "absolute",
                  bottom: 28,
                  left: 0,
                  right: 0,
                  alignItems: "center",
                }}
              >
                <Pressable
                  onPress={handleAmbilFoto}
                  disabled={!cameraReady || takingPhoto}
                  style={{
                    width: 74,
                    height: 74,
                    borderRadius: 37,
                    backgroundColor: "rgba(255,255,255,0.28)",
                    borderWidth: 4,
                    borderColor: "#FFFFFF",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: !cameraReady || takingPhoto ? 0.6 : 1,
                  }}
                >
                  {takingPhoto ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <View
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 28,
                        backgroundColor: "#FFFFFF",
                      }}
                    />
                  )}
                </Pressable>
                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: 12,
                    fontWeight: "600",
                    marginTop: 10,
                    backgroundColor: "rgba(0,0,0,0.45)",
                    paddingHorizontal: 12,
                    paddingVertical: 4,
                    borderRadius: 9999,
                  }}
                >
                  {cameraReady ? "Ketuk untuk mengambil foto" : "Menyiapkan kamera..."}
                </Text>
              </View>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

import React, { useState, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
  Linking,
  Switch,
  StyleSheet,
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
import BottomSheetModal from "../../components/BottomSheetModal";
import AppModal, { AppModalTone } from "../../components/AppModal";
import { StatusBarang } from "../../types/barang";
import { colors } from "../../styles/styles";

interface DraftFotoInfo {
  uri: string;
  sumber: "camera" | "gallery" | "url";
  width?: number;
  height?: number;
  fileName?: string;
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
 * Buat Laporan Screen - Redesigned sesuai referensi 10_lapor.png dengan
 * BottomSheetModal untuk Kamera/Galeri, Kategori, Lokasi, & Info Privasi Foto.
 */
export default function TambahBarangScreen() {
  const router = useRouter();

  const [nama, setNama] = useState<string>("");
  const [kategori, setKategori] = useState<string>("Kunci");
  const [lokasi, setLokasi] = useState<string>("Kantin Kampus 3");
  const [status, setStatus] = useState<StatusBarang>("Dicari");
  const [gambar, setGambar] = useState<string>("");
  const [fotoInfo, setFotoInfo] = useState<DraftFotoInfo | null>(null);
  const [isPrivate, setIsPrivate] = useState<boolean>(false);
  const [kontak, setKontak] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [teksProses, setTeksProses] = useState<string>("");

  // Idempotency keys & double-tap guard
  const [kunciLaporan] = useState<string>(() => uuid.v4());
  const kunciFoto = useRef<{ uri: string; id: string }>({ uri: "", id: "" });
  const sedangMengirim = useRef<boolean>(false);

  // Bottom sheets & modals
  const [showPhotoSheet, setShowPhotoSheet] = useState<boolean>(false);
  const [showKategoriSheet, setShowKategoriSheet] = useState<boolean>(false);
  const [showLokasiSheet, setShowLokasiSheet] = useState<boolean>(false);
  const [showPrivacyInfo, setShowPrivacyInfo] = useState<boolean>(false);
  const [showUrlInput, setShowUrlInput] = useState<boolean>(false);

  const [appModal, setAppModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    tone: AppModalTone;
    confirmLabel?: string;
    onConfirm?: () => void;
  }>({
    visible: false,
    title: "",
    message: "",
    tone: "info",
  });

  // Device Access: expo-camera
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [showCamera, setShowCamera] = useState<boolean>(false);
  const [facing, setFacing] = useState<CameraType>("back");
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [takingPhoto, setTakingPhoto] = useState<boolean>(false);
  const cameraRef = useRef<CameraView>(null);

  const handleBukaKamera = async () => {
    setShowPhotoSheet(false);
    try {
      setCameraReady(false);
      if (
        cameraPermission &&
        !cameraPermission.granted &&
        cameraPermission.canAskAgain
      ) {
        await requestCameraPermission();
      }
      setShowCamera(true);
    } catch (err) {
      setAppModal({
        visible: true,
        title: "Gagal Membuka Kamera",
        message:
          err instanceof Error
            ? err.message
            : "Tidak dapat memeriksa izin kamera.",
        tone: "danger",
      });
    }
  };

  const handleMintaIzinKamera = async () => {
    try {
      const hasil = await requestCameraPermission();
      if (!hasil.granted && !hasil.canAskAgain) {
        setAppModal({
          visible: true,
          title: "Izin Kamera Ditolak",
          message:
            "Aktifkan izin kamera melalui Pengaturan perangkat agar fitur ambil foto dapat digunakan.",
          tone: "danger",
          confirmLabel: "Buka Pengaturan",
          onConfirm: () => {
            setAppModal((p) => ({ ...p, visible: false }));
            Linking.openSettings().catch(() => {});
          },
        });
      }
    } catch (err) {
      setAppModal({
        visible: true,
        title: "Error Izin Kamera",
        message:
          err instanceof Error ? err.message : "Gagal meminta izin kamera.",
        tone: "danger",
      });
    }
  };

  const handleAmbilFoto = async () => {
    if (!cameraRef.current || !cameraReady || takingPhoto) return;
    setTakingPhoto(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.75 });
      if (photo?.uri) {
        setGambar(photo.uri);
        setFotoInfo({
          uri: photo.uri,
          sumber: "camera",
          width: photo.width,
          height: photo.height,
        });
        setShowCamera(false);
      }
    } catch (err) {
      setAppModal({
        visible: true,
        title: "Gagal Mengambil Foto",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat menangkap gambar.",
        tone: "danger",
      });
    } finally {
      setTakingPhoto(false);
    }
  };

  const handlePilihDariGaleri = async () => {
    setShowPhotoSheet(false);
    try {
      if (Platform.OS !== "web") {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setAppModal({
            visible: true,
            title: "Izin Galeri Diperlukan",
            message:
              "Aplikasi memerlukan izin akses galeri untuk memilih foto barang.",
            tone: "danger",
            confirmLabel: perm.canAskAgain ? "Tutup" : "Buka Pengaturan",
            onConfirm: () => {
              setAppModal((p) => ({ ...p, visible: false }));
              if (!perm.canAskAgain) Linking.openSettings().catch(() => {});
            },
          });
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]?.uri) return;
      const asset = result.assets[0];
      setGambar(asset.uri);
      setFotoInfo({
        uri: asset.uri,
        sumber: "gallery",
        width: asset.width,
        height: asset.height,
        fileName: asset.fileName ?? undefined,
      });
    } catch (err) {
      setAppModal({
        visible: true,
        title: "Gagal Membuka Galeri",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memilih foto.",
        tone: "danger",
      });
    }
  };

  const handleUbahUrlManual = (text: string) => {
    setGambar(text);
    const trimmed = text.trim();
    setFotoInfo(trimmed ? { uri: trimmed, sumber: "url" } : null);
  };

  const handleHapusFoto = () => {
    setGambar("");
    setFotoInfo(null);
    setShowUrlInput(false);
  };

  const handleSimpan = async () => {
    const cleanNama = nama.trim();
    if (!cleanNama) {
      setAppModal({
        visible: true,
        title: "Form Belum Lengkap",
        message: "Nama barang wajib diisi sebelum mengirim laporan.",
        tone: "danger",
      });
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

      await kirimKonfirmasiLaporanUser(laporanBaru);

      if (laporanBaru.is_private && laporanBaru.privacy_status === "failed") {
        setAppModal({
          visible: true,
          title: "Laporan Tersimpan (Privasi Tertunda)",
          message: `Foto asli tersimpan aman di bucket privat dan tidak ditampilkan ke publik.\n\nAlasan: ${
            laporanBaru.privacy_error || "OCR/blur gagal diproses."
          }`,
          tone: "info",
          confirmLabel: "Lihat Detail",
          onConfirm: () => {
            setAppModal((p) => ({ ...p, visible: false }));
            router.replace(`/barang/${laporanBaru.id}` as any);
          },
        });
      } else {
        setAppModal({
          visible: true,
          title: "Laporan Berhasil Dikirim",
          message: laporanBaru.is_private
            ? `Laporan tersimpan dan dokumen telah diproteksi (${
                laporanBaru.redaction_count ?? 0
              } area sensitif disamarkan).`
            : "Laporan barang berhasil disimpan ke Supabase dan dapat dipantau di Riwayat.",
          tone: "success",
          confirmLabel: "Selesai",
          onConfirm: () => {
            setAppModal((p) => ({ ...p, visible: false }));
            router.replace("/");
          },
        });
      }
    } catch (err) {
      if (err instanceof ErrorJaringan) {
        setAppModal({
          visible: true,
          title: "Koneksi Bermasalah",
          message:
            "Isi form tetap aman. Tekan kirim lagi saat sinyal membaik, laporan tidak akan terduplikasi.",
          tone: "danger",
        });
        return;
      }
      setAppModal({
        visible: true,
        title: "Gagal Menyimpan",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat menyimpan laporan.",
        tone: "danger",
      });
    } finally {
      sedangMengirim.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={formStyles.safe} edges={["top"]}>
      {/* Header */}
      <View style={formStyles.header}>
        <Pressable onPress={() => router.back()} style={formStyles.backBtn}>
          <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
        </Pressable>
        <Text style={formStyles.headerTitle}>Buat laporan</Text>
        <View style={{ width: 38 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={formStyles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Segmented Switcher (Sesuai 10_lapor.png) */}
          <View style={formStyles.segment}>
            <Pressable
              onPress={() => setStatus("Dicari")}
              style={[
                formStyles.segmentBtn,
                status === "Dicari" && formStyles.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  formStyles.segmentText,
                  status === "Dicari" && formStyles.segmentTextActive,
                ]}
              >
                Barang hilang
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setStatus("Ditemukan")}
              style={[
                formStyles.segmentBtn,
                status === "Ditemukan" && formStyles.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  formStyles.segmentText,
                  status === "Ditemukan" && formStyles.segmentTextActive,
                ]}
              >
                Barang ditemukan
              </Text>
            </Pressable>
          </View>

          {/* 2. Foto Barang (Dashed Upload Box) */}
          <Text style={formStyles.label}>Foto barang</Text>
          {gambar.trim().length > 0 ? (
            <View style={formStyles.previewCard}>
              <Image
                source={{ uri: gambar.trim() }}
                style={formStyles.previewImage}
                resizeMode="cover"
              />
              <View style={formStyles.previewFooter}>
                <Text style={formStyles.previewMeta} numberOfLines={1}>
                  {fotoInfo?.sumber === "camera"
                    ? "Foto dari Kamera"
                    : fotoInfo?.sumber === "gallery"
                    ? "Foto dari Galeri"
                    : "Tautan URL"}
                </Text>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <Pressable onPress={() => setShowPhotoSheet(true)}>
                    <Text style={formStyles.actionLink}>Ganti</Text>
                  </Pressable>
                  <Pressable onPress={handleHapusFoto}>
                    <Text style={[formStyles.actionLink, { color: colors.danger }]}>
                      Hapus
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => setShowPhotoSheet(true)}
              style={formStyles.uploadBox}
            >
              <Ionicons name="camera-outline" size={28} color={colors.primary} />
              <Text style={formStyles.uploadTitle}>Tambahkan foto</Text>
              <Text style={formStyles.uploadSub}>
                Ambil dari kamera, galeri, atau tautan URL
              </Text>
            </Pressable>
          )}

          {showUrlInput ? (
            <View style={[formStyles.inputWrap, { marginTop: 8 }]}>
              <Ionicons name="link-outline" size={18} color={colors.textSecondary} />
              <TextInput
                style={formStyles.input}
                placeholder="https://contoh.com/foto-barang.jpg"
                placeholderTextColor={colors.textMuted}
                value={gambar}
                onChangeText={handleUbahUrlManual}
                autoCapitalize="none"
              />
            </View>
          ) : null}

          {/* 3. Nama Barang */}
          <Text style={formStyles.label}>Nama barang</Text>
          <View style={formStyles.inputWrap}>
            <TextInput
              style={formStyles.input}
              placeholder="Contoh: Dompet kulit cokelat"
              placeholderTextColor={colors.textMuted}
              value={nama}
              onChangeText={setNama}
            />
          </View>

          {/* 4. Kategori (Picker Bottom Sheet) */}
          <Text style={formStyles.label}>Kategori</Text>
          <Pressable
            onPress={() => setShowKategoriSheet(true)}
            style={formStyles.selectWrap}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons name="pricetag-outline" size={18} color={colors.textSecondary} />
              <Text style={formStyles.selectText}>{kategori}</Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>

          {/* 5. Lokasi + GPS Shortcut */}
          <View style={formStyles.labelRow}>
            <Text style={[formStyles.label, { marginTop: 0, marginBottom: 0 }]}>
              Lokasi
            </Text>
            <Pressable
              onPress={() => router.push("/lokasi" as any)}
              style={formStyles.gpsBtn}
            >
              <Ionicons name="navigate-outline" size={13} color={colors.primary} />
              <Text style={formStyles.gpsBtnText}>Cek GPS</Text>
            </Pressable>
          </View>
          <Pressable
            onPress={() => setShowLokasiSheet(true)}
            style={formStyles.selectWrap}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons name="location-outline" size={18} color={colors.textSecondary} />
              <Text style={formStyles.selectText}>{lokasi}</Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>

          {/* 6. Pos Layanan / Kontak */}
          <Text style={formStyles.label}>Pos layanan / kontak (opsional)</Text>
          <View style={formStyles.inputWrap}>
            <Ionicons name="call-outline" size={18} color={colors.textSecondary} />
            <TextInput
              style={formStyles.input}
              placeholder="Contoh: Pos Satpam GKB 1 / 0812..."
              placeholderTextColor={colors.textMuted}
              value={kontak}
              onChangeText={setKontak}
            />
          </View>

          {/* 7. Privasi Dokumen (Sensor KTP/KTM) */}
          <View style={formStyles.privacyCard}>
            <View style={formStyles.privacyTop}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={formStyles.privacyTitle}>
                    Foto Dokumen Privat (KTP/KTM)
                  </Text>
                  <Pressable onPress={() => setShowPrivacyInfo(true)} hitSlop={8}>
                    <Ionicons
                      name="information-circle-outline"
                      size={17}
                      color={colors.primary}
                    />
                  </Pressable>
                </View>
                <Text style={formStyles.privacySub}>
                  Otomatis sensor NIK/NIM pada preview publik &amp; simpan foto asli di bucket privat.
                </Text>
              </View>
              <Switch
                value={isPrivate}
                onValueChange={setIsPrivate}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* 8. Submit Button */}
          <Pressable
            onPress={handleSimpan}
            disabled={loading}
            style={[
              formStyles.submitBtn,
              loading && { backgroundColor: colors.primaryMuted },
            ]}
          >
            {loading ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={formStyles.submitText}>
                  {teksProses || "Mengirim laporan..."}
                </Text>
              </View>
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                <Text style={formStyles.submitText}>Kirim laporan</Text>
              </View>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Bottom Sheet: Pilih Sumber Foto */}
      <BottomSheetModal
        visible={showPhotoSheet}
        onClose={() => setShowPhotoSheet(false)}
        title="Pilih sumber foto"
        subtitle="Foto akan otomatis dikompres agar ringan saat diunggah"
      >
        <View style={{ gap: 10 }}>
          <Pressable onPress={handleBukaKamera} style={formStyles.sheetOption}>
            <View style={[formStyles.sheetIcon, { backgroundColor: colors.secondaryTint }]}>
              <Ionicons name="camera-outline" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={formStyles.sheetOptionTitle}>Ambil Foto (Kamera)</Text>
              <Text style={formStyles.sheetOptionSub}>
                Potret langsung barang menggunakan kamera perangkat
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable onPress={handlePilihDariGaleri} style={formStyles.sheetOption}>
            <View style={[formStyles.sheetIcon, { backgroundColor: colors.secondaryTint }]}>
              <Ionicons name="images-outline" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={formStyles.sheetOptionTitle}>Pilih dari Galeri</Text>
              <Text style={formStyles.sheetOptionSub}>
                Unggah foto barang yang sudah tersimpan di galeri
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => {
              setShowPhotoSheet(false);
              setShowUrlInput(true);
            }}
            style={formStyles.sheetOption}
          >
            <View style={[formStyles.sheetIcon, { backgroundColor: colors.surfaceSecondary }]}>
              <Ionicons name="link-outline" size={20} color={colors.textPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={formStyles.sheetOptionTitle}>Masukkan URL Gambar</Text>
              <Text style={formStyles.sheetOptionSub}>
                Gunakan tautan gambar HTTPS secara manual
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      </BottomSheetModal>

      {/* Bottom Sheet: Pilih Kategori */}
      <BottomSheetModal
        visible={showKategoriSheet}
        onClose={() => setShowKategoriSheet(false)}
        title="Pilih kategori barang"
      >
        <View style={{ gap: 6 }}>
          {KATEGORI_OPTIONS.map((item) => {
            const selected = kategori === item;
            return (
              <Pressable
                key={item}
                onPress={() => {
                  setKategori(item);
                  setShowKategoriSheet(false);
                }}
                style={[
                  formStyles.pickerRow,
                  selected && formStyles.pickerRowActive,
                ]}
              >
                <Text
                  style={[
                    formStyles.pickerText,
                    selected && formStyles.pickerTextActive,
                  ]}
                >
                  {item}
                </Text>
                {selected ? (
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheetModal>

      {/* Bottom Sheet: Pilih Lokasi */}
      <BottomSheetModal
        visible={showLokasiSheet}
        onClose={() => setShowLokasiSheet(false)}
        title="Pilih lokasi kampus"
      >
        <View style={{ gap: 6 }}>
          {LOKASI_OPTIONS.map((loc) => {
            const selected = lokasi === loc;
            return (
              <Pressable
                key={loc}
                onPress={() => {
                  setLokasi(loc);
                  setShowLokasiSheet(false);
                }}
                style={[
                  formStyles.pickerRow,
                  selected && formStyles.pickerRowActive,
                ]}
              >
                <Text
                  style={[
                    formStyles.pickerText,
                    selected && formStyles.pickerTextActive,
                  ]}
                >
                  {loc}
                </Text>
                {selected ? (
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheetModal>

      {/* Modal Info Privasi Foto */}
      <AppModal
        visible={showPrivacyInfo}
        onClose={() => setShowPrivacyInfo(false)}
        title="Perlindungan Privasi Dokumen"
        message="Jika diaktifkan, sistem menjalankan OCR dan selective blur pada data sensitif (NIK, NIM, nomor telepon) untuk preview publik. Foto asli disimpan terpisah di bucket privat dan hanya dapat diakses oleh pemilik laporan atau Admin."
        tone="info"
      />

      {/* Modal Feedback */}
      <AppModal
        visible={appModal.visible}
        onClose={() => setAppModal((p) => ({ ...p, visible: false }))}
        title={appModal.title}
        message={appModal.message}
        tone={appModal.tone}
        confirmLabel={appModal.confirmLabel}
        onConfirm={appModal.onConfirm}
      />

      {/* Modal Kamera Expo */}
      <Modal
        visible={showCamera}
        animationType="slide"
        onRequestClose={() => setShowCamera(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000000" }}>
          {!cameraPermission ? (
            <View style={formStyles.camCenter}>
              <ActivityIndicator size="large" color="#FFFFFF" />
              <Text style={formStyles.camWaitText}>
                Memeriksa izin akses kamera...
              </Text>
            </View>
          ) : !cameraPermission.granted ? (
            <View style={formStyles.camPermBox}>
              <View style={formStyles.camPermIcon}>
                <Ionicons name="camera-outline" size={32} color={colors.primary} />
              </View>
              <Text style={formStyles.camPermTitle}>Akses Kamera Diperlukan</Text>
              <Text style={formStyles.camPermSub}>
                Aplikasi membutuhkan izin kamera agar Anda dapat memotret barang secara langsung.
              </Text>
              <Pressable
                onPress={handleMintaIzinKamera}
                style={formStyles.camPermBtn}
              >
                <Text style={formStyles.camPermBtnText}>Izinkan Kamera</Text>
              </Pressable>
              <Pressable
                onPress={() => setShowCamera(false)}
                style={formStyles.camCancelBtn}
              >
                <Text style={formStyles.camCancelText}>Kembali ke Form</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <CameraView
                ref={cameraRef}
                style={{ flex: 1 }}
                facing={facing}
                onCameraReady={() => setCameraReady(true)}
              />
              <View style={formStyles.camTopBar}>
                <Pressable
                  onPress={() => setShowCamera(false)}
                  style={formStyles.camCircleBtn}
                >
                  <Ionicons name="close" size={24} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  onPress={() =>
                    setFacing((p) => (p === "back" ? "front" : "back"))
                  }
                  style={formStyles.camCircleBtn}
                >
                  <Ionicons
                    name="camera-reverse-outline"
                    size={22}
                    color="#FFFFFF"
                  />
                </Pressable>
              </View>
              <View style={formStyles.camShutterWrap}>
                <Pressable
                  onPress={handleAmbilFoto}
                  disabled={!cameraReady || takingPhoto}
                  style={[
                    formStyles.camShutterOuter,
                    (!cameraReady || takingPhoto) && { opacity: 0.6 },
                  ]}
                >
                  {takingPhoto ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <View style={formStyles.camShutterInner} />
                  )}
                </Pressable>
              </View>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const formStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.background,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingBottom: 40,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: "center",
  },
  segmentBtnActive: {
    backgroundColor: colors.surface,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
      },
      android: { elevation: 1 },
    }),
  },
  segmentText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  segmentTextActive: {
    fontWeight: "800",
    color: colors.primary,
  },
  label: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.textPrimary,
    marginTop: 14,
    marginBottom: 7,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 7,
  },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.secondaryTint,
    borderWidth: 1,
    borderColor: colors.secondaryTintBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  gpsBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.primary,
  },
  uploadBox: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.secondaryTintBorder,
    backgroundColor: colors.secondaryTint,
    borderRadius: 18,
    paddingVertical: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  uploadTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
    marginTop: 4,
  },
  uploadSub: {
    fontSize: 11.5,
    color: colors.textSecondary,
  },
  previewCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  previewImage: {
    width: "100%",
    height: 185,
    borderRadius: 12,
    backgroundColor: colors.surfaceSecondary,
  },
  previewFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    paddingHorizontal: 4,
  },
  previewMeta: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  actionLink: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.primary,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },
  selectWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  selectText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  privacyCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 16,
    padding: 14,
    marginTop: 14,
  },
  privacyTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  privacyTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  privacySub: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 3,
    lineHeight: 16,
  },
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: 9999,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.28,
        shadowRadius: 8,
      },
      android: { elevation: 4 },
    }),
  },
  submitText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  sheetOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surfaceSecondary,
  },
  sheetIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetOptionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  sheetOptionSub: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
  },
  pickerRowActive: {
    backgroundColor: colors.secondaryTint,
  },
  pickerText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  pickerTextActive: {
    fontWeight: "800",
    color: colors.primary,
  },
  camCenter: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  camWaitText: { color: "#FFFFFF", fontSize: 14, marginTop: 12 },
  camPermBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: colors.surface,
  },
  camPermIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.secondaryTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  camPermTitle: { fontSize: 18, fontWeight: "800", color: colors.textPrimary, marginBottom: 8 },
  camPermSub: { fontSize: 13.5, color: colors.textSecondary, textAlign: "center", marginBottom: 20 },
  camPermBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 9999,
    width: "100%",
    alignItems: "center",
    marginBottom: 10,
  },
  camPermBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  camCancelBtn: {
    backgroundColor: colors.surfaceSecondary,
    paddingVertical: 12,
    borderRadius: 9999,
    width: "100%",
    alignItems: "center",
  },
  camCancelText: { color: colors.textPrimary, fontWeight: "700", fontSize: 14 },
  camTopBar: {
    position: "absolute",
    top: 16,
    left: 16,
    right: 16,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  camCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  camShutterWrap: {
    position: "absolute",
    bottom: 28,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  camShutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: "rgba(255,255,255,0.28)",
    borderWidth: 4,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  camShutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
  },
});

import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  Share,
  Modal,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import CachedBarangImage from "../../components/CachedBarangImage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Loading from "../../components/Loading";
import { styles, colors } from "../../styles/styles";
import { getStatusLabel } from "../../data/barang";
import {
  muatDetailBarang,
  perbaruiBarang,
  hapusBarang,
  verifikasiLaporanAdmin,
  getGambarBarangAman,
} from "../../services/barangService";
import {
  ambilSignedUrlFotoAsli,
  cobaUlangProteksiFoto,
} from "../../services/privacyStorageService";
import { picuPushPerubahanStatusKeUser } from "../../services/notificationService";
import {
  ajukanKlaimBarang,
  muatDaftarKlaimBarang,
  serahkanBarangDenganBukti,
  ambilSignedUrlFotoWajah,
  laporkanSengketaKlaim,
} from "../../services/klaimService";
import { getVerifikasiBadgeStyle } from "../admin/index";
import { Barang, KlaimBarang, StatusVerifikasi } from "../../types/barang";
import { useAuth } from "../../context/AuthContext";

/**
 * Halaman Detail Barang - Mengadopsi pola DoorDash Item Detail:
 * - Edge-to-edge Large Hero Image dengan floating circular navigation buttons
 * - Overlapping content sheet dengan rounded top corners 28px
 * - Structured metadata specs grid
 * - RLS Owner control action bar
 * - Sticky bottom full-width pill action button
 */
export default function DetailBarang() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [barang, setBarang] = useState<Barang | null>(null);
  const [catatanAdmin, setCatatanAdmin] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(false);
  const [signedOriginalUrl, setSignedOriginalUrl] = useState<string | null>(null);
  const [showOriginalModal, setShowOriginalModal] = useState<boolean>(false);
  const [privacyLoading, setPrivacyLoading] = useState<boolean>(false);

  // State Problem #2: Klaim, Serah-Terima Foto Wajah Pengklaim, & Sengketa
  const [daftarKlaim, setDaftarKlaim] = useState<KlaimBarang[]>([]);
  const [klaimLoading, setKlaimLoading] = useState<boolean>(false);
  const [showKlaimModal, setShowKlaimModal] = useState<boolean>(false);
  const [buktiKepemilikan, setBuktiKepemilikan] = useState<string>("");
  const [kontakPengklaim, setKontakPengklaim] = useState<string>("");

  const [showHandoverCamera, setShowHandoverCamera] = useState<boolean>(false);
  const [klaimTerpilih, setKlaimTerpilih] = useState<KlaimBarang | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [fotoWajahUri, setFotoWajahUri] = useState<string | null>(null);
  const handoverCameraRef = useRef<CameraView>(null);

  const [showSengketaModal, setShowSengketaModal] = useState<boolean>(false);
  const [alasanSengketa, setAlasanSengketa] = useState<string>("");
  const [kontakSengketa, setKontakSengketa] = useState<string>("");

  useEffect(() => {
    const muat = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await muatDetailBarang(id);
        setBarang(data);
        setCatatanAdmin(data.catatan_admin ?? "");
        if (user?.id) {
          muatDaftarKlaimBarang(id)
            .then(setDaftarKlaim)
            .catch(() => {});
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Terjadi kesalahan");
      } finally {
        setLoading(false);
      }
    };
    muat();
  }, [id]);

  const kembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(isAdmin ? ("/admin" as any) : "/");
    }
  };

  const handleShare = async () => {
    if (!barang) return;
    try {
      await Share.share({
        message: `[Temu Barang UMM] Laporan ${barang.status}: ${barang.nama} di ${barang.lokasi}. Kategori: ${barang.kategori}.`,
      });
    } catch {
      // Abaikan
    }
  };

  // Codelab 5 C: UPDATE data barang (RLS Owner check)
  const handleToggleStatus = async () => {
    if (!barang) return;
    const statusBaru = barang.status === "Ditemukan" ? "Dicari" : "Ditemukan";

    setActionLoading(true);
    try {
      const hasil = await perbaruiBarang(barang.id, { status: statusBaru });
      setBarang(hasil);
      Alert.alert(
        "Status Diperbarui",
        `Status barang berhasil diubah menjadi "${statusBaru}".`
      );
    } catch (err) {
      Alert.alert(
        "Gagal Memperbarui",
        err instanceof Error ? err.message : "Terjadi kesalahan hak akses RLS."
      );
    } finally {
      setActionLoading(false);
    }
  };

  // Verifikasi & Ubah Status Laporan Khusus Admin (Modul 6)
  const handleVerifikasiAdmin = async (statusVerifikasiBaru: StatusVerifikasi) => {
    if (!barang || !isAdmin) return;

    setActionLoading(true);
    try {
      // 1. Simpan perubahan ke Supabase terlebih dahulu
      const hasil = await verifikasiLaporanAdmin(
        barang.id,
        statusVerifikasiBaru,
        catatanAdmin
      );
      setBarang(hasil);

      // 2. Setelah DB berhasil diperbarui, kirim push notification ke pemilik laporan
      const pushRes = await picuPushPerubahanStatusKeUser(hasil.id);

      Alert.alert(
        "Status Verifikasi Diperbarui",
        `Laporan "${hasil.nama}" kini berstatus "${statusVerifikasiBaru}".${
          pushRes.ok
            ? "\nNotifikasi push telah dikirim ke pemilik laporan."
            : "\nPerubahan tersimpan di database (uji remote push juga tersedia di Pusat Notifikasi / Expo Push Tool)."
        }`
      );
    } catch (err) {
      Alert.alert(
        "Gagal Memperbarui Verifikasi",
        err instanceof Error
          ? err.message
          : "Pastikan akun Anda memiliki role Admin dan migrasi SQL Modul 6 sudah dijalankan."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleLihatFotoAsli = async () => {
    if (!barang) return;
    setPrivacyLoading(true);
    try {
      const url = await ambilSignedUrlFotoAsli(
        barang,
        user?.id,
        isAdmin,
        60
      );
      setSignedOriginalUrl(url);
      setShowOriginalModal(true);
    } catch (err) {
      Alert.alert(
        "Akses Foto Asli Ditolak",
        err instanceof Error
          ? err.message
          : "Tidak dapat membuat signed URL sementara."
      );
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleAjukanKlaim = async () => {
    if (!barang) return;
    if (!buktiKepemilikan.trim()) {
      Alert.alert("Form Belum Lengkap", "Isi ciri-ciri khusus atau bukti kepemilikan barang.");
      return;
    }
    setKlaimLoading(true);
    try {
      const baru = await ajukanKlaimBarang(
        barang.id,
        buktiKepemilikan,
        kontakPengklaim
      );
      setDaftarKlaim((prev) => [baru, ...prev]);
      setShowKlaimModal(false);
      setBuktiKepemilikan("");
      setKontakPengklaim("");
      Alert.alert(
        "Klaim Diajukan",
        "Pengajuan klaim berhasil dikirim ke pelapor. Saat mengambil barang nanti, pelapor akan mengambil foto bukti serah-terima."
      );
    } catch (err) {
      Alert.alert(
        "Gagal Mengajukan Klaim",
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengajukan klaim."
      );
    } finally {
      setKlaimLoading(false);
    }
  };

  const handleBukaKameraSerahTerima = async (klaim: KlaimBarang) => {
    setKlaimTerpilih(klaim);
    setFotoWajahUri(null);
    setCameraReady(false);
    if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
      await requestCameraPermission();
    }
    setShowHandoverCamera(true);
  };

  const handleAmbilFotoWajah = async () => {
    if (!handoverCameraRef.current || !cameraReady) return;
    try {
      const photo = await handoverCameraRef.current.takePictureAsync({
        quality: 0.75,
      });
      if (photo?.uri) {
        setFotoWajahUri(photo.uri);
      }
    } catch (err) {
      Alert.alert(
        "Gagal Mengambil Foto",
        err instanceof Error ? err.message : "Kamera gagal menangkap foto."
      );
    }
  };

  const handleKonfirmasiSerahTerima = async () => {
    if (!barang || !klaimTerpilih || !fotoWajahUri) return;
    setKlaimLoading(true);
    try {
      const res = await serahkanBarangDenganBukti(
        barang.id,
        klaimTerpilih.id,
        fotoWajahUri
      );
      setBarang({
        ...barang,
        status_klaim: "Diserahkan",
        klaim_disetujui_id: res.klaim_id,
        foto_serah_terima_path: res.foto_wajah_path,
      });
      const updatedKlaim = await muatDaftarKlaimBarang(barang.id);
      setDaftarKlaim(updatedKlaim);
      setShowHandoverCamera(false);
      setFotoWajahUri(null);
      setKlaimTerpilih(null);
      Alert.alert(
        "Serah-Terima Selesai",
        "Barang resmi diserahkan. Foto bukti wajah pengklaim disimpan aman di penyimpanan privat."
      );
    } catch (err) {
      Alert.alert(
        "Serah-Terima Gagal",
        err instanceof Error ? err.message : "Tidak dapat menyelesaikan serah-terima."
      );
    } finally {
      setKlaimLoading(false);
    }
  };

  const handleLihatFotoSerahTerima = async () => {
    if (!barang?.foto_serah_terima_path) return;
    setPrivacyLoading(true);
    try {
      const url = await ambilSignedUrlFotoWajah(barang.foto_serah_terima_path, 60);
      setSignedOriginalUrl(url);
      setShowOriginalModal(true);
    } catch (err) {
      Alert.alert(
        "Akses Ditolak",
        err instanceof Error ? err.message : "Tidak dapat membuka foto serah-terima."
      );
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleKirimSengketa = async () => {
    if (!barang) return;
    if (!alasanSengketa.trim()) {
      Alert.alert("Form Belum Lengkap", "Jelaskan alasan/kronologi sengketa klaim.");
      return;
    }
    setKlaimLoading(true);
    try {
      await laporkanSengketaKlaim(barang.id, alasanSengketa, kontakSengketa);
      setShowSengketaModal(false);
      setAlasanSengketa("");
      setKontakSengketa("");
      Alert.alert(
        "Laporan Sengketa Terkirim",
        "Laporan Anda telah dikirim ke Admin beserta notifikasi push untuk ditindaklanjuti."
      );
    } catch (err) {
      Alert.alert(
        "Gagal Mengirim Sengketa",
        err instanceof Error ? err.message : "Terjadi kesalahan saat melapor ke Admin."
      );
    } finally {
      setKlaimLoading(false);
    }
  };

  const handleRetryProteksi = async () => {
    if (!barang) return;
    setPrivacyLoading(true);
    try {
      const updated = await cobaUlangProteksiFoto(barang, user?.id, isAdmin);
      setBarang(updated);
      Alert.alert(
        "Proteksi Berhasil",
        `Preview tersamar berhasil dibuat (${updated.redaction_count ?? 0} area disamarkan).`
      );
    } catch (err) {
      Alert.alert(
        "Pemrosesan Ulang Gagal",
        err instanceof Error
          ? err.message
          : "Gagal menjalankan ulang OCR & selective blur."
      );
    } finally {
      setPrivacyLoading(false);
    }
  };

  // Codelab 5 D: DELETE data barang (RLS Owner / Admin check)
  const handleHapus = () => {
    if (!barang) return;

    Alert.alert(
      "Konfirmasi Hapus Laporan",
      `Apakah Anda yakin ingin menghapus laporan "${barang.nama}" dari database?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus Permanen",
          style: "destructive",
          onPress: async () => {
            setActionLoading(true);
            try {
              await hapusBarang(barang.id);
              Alert.alert("Berhasil", "Laporan berhasil dihapus.", [
                {
                  text: "OK",
                  onPress: () =>
                    router.replace(isAdmin ? ("/admin" as any) : "/"),
                },
              ]);
            } catch (err) {
              Alert.alert(
                "Gagal Menghapus",
                err instanceof Error
                  ? err.message
                  : "Terjadi pelanggaran hak akses RLS."
              );
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.detailContainer}>
        <Loading pesan="Mengambil detail barang..." />
      </View>
    );
  }

  if (error || !barang) {
    return (
      <View style={styles.detailContainer}>
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="search" size={28} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Barang Tidak Ditemukan</Text>
          <Text style={styles.emptySubtitle}>
            {error ?? `Barang dengan ID "${id}" tidak ada dalam sistem.`}
          </Text>
          <Pressable
            style={[styles.tombol, { width: 200, marginTop: 16 }]}
            onPress={() => router.replace("/")}
          >
            <Text style={styles.tombolText}>Kembali ke Beranda</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const isDitemukan = barang.status === "Ditemukan";
  const isOwner = Boolean(user && barang.user_id && barang.user_id === user.id);
  const statusVerifikasi: StatusVerifikasi =
    barang.status_verifikasi ?? "Menunggu";
  const verifBadge = getVerifikasiBadgeStyle(statusVerifikasi);

  // Proteksi tambahan: laporan yang ditolak hanya boleh dilihat pemiliknya atau Admin
  if (statusVerifikasi === "Ditolak" && !isOwner && !isAdmin) {
    return (
      <View style={styles.detailContainer}>
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="lock-closed-outline" size={28} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Akses Terbatas</Text>
          <Text style={styles.emptySubtitle}>
            Laporan ini tidak tersedia untuk publik.
          </Text>
          <Pressable
            style={[styles.tombol, { width: 200, marginTop: 16 }]}
            onPress={() => router.replace("/")}
          >
            <Text style={styles.tombolText}>Kembali ke Beranda</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.detailContainer}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.detailContent}
      >
        {/* 1. Large Hero Image with Floating Controls */}
        <View style={styles.detailHeroContainer}>
          <CachedBarangImage
            uri={getGambarBarangAman(barang)}
            label={barang.nama}
            style={styles.detailGambar}
          />

          {/* Floating Circle Navigation Top Bar */}
          <View style={styles.detailFloatingTopBar}>
            <Pressable
              style={styles.detailCircleButton}
              onPress={kembali}
              hitSlop={8}
            >
              <Ionicons name="arrow-back" size={20} color={colors.primary} />
            </Pressable>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                style={styles.detailCircleButton}
                onPress={handleShare}
                hitSlop={8}
              >
                <Ionicons name="share-social-outline" size={19} color={colors.primary} />
              </Pressable>

              <Pressable
                style={styles.detailCircleButton}
                onPress={() => setIsBookmarked((p) => !p)}
                hitSlop={8}
              >
                <Ionicons
                  name={isBookmarked ? "heart" : "heart-outline"}
                  size={20}
                  color={isBookmarked ? colors.primary : colors.textSecondary}
                />
              </Pressable>
            </View>
          </View>

          {/* Status Badge floating at bottom of hero */}
          <View style={styles.detailHeroBadge}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: "800",
                color: isDitemukan ? colors.statusFoundText : colors.statusLostText,
              }}
            >
              {isDitemukan ? "✓ TELAH DITEMUKAN" : "📢 SEDANG DICARI"}
            </Text>
          </View>
        </View>

        {/* 2. Overlapping Sheet Card */}
        <View style={styles.detailSheetCard}>
          <Text style={styles.detailNama}>{barang.nama}</Text>

          {/* Tags Row */}
          <View style={styles.detailTagsRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{barang.kategori}</Text>
            </View>
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: isDitemukan
                    ? colors.statusFoundBg
                    : colors.statusLostBg,
                  borderColor: isDitemukan
                    ? colors.statusFoundBorder
                    : colors.statusLostBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  {
                    color: isDitemukan
                      ? colors.statusFoundText
                      : colors.statusLostText,
                  },
                ]}
              >
                {barang.status}
              </Text>
            </View>
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: verifBadge.bg,
                  borderColor: verifBadge.border,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                },
              ]}
            >
              <Ionicons name={verifBadge.icon} size={12} color={verifBadge.text} />
              <Text style={[styles.badgeText, { color: verifBadge.text }]}>
                Verifikasi: {statusVerifikasi}
              </Text>
            </View>
          </View>

          {barang.is_private && (
            <View
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 12,
                backgroundColor:
                  barang.privacy_status === "failed" ? "#FEF2F2" : "#ECFDF5",
                borderWidth: 1,
                borderColor:
                  barang.privacy_status === "failed" ? "#FECACA" : "#A7F3D0",
                gap: 8,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ionicons
                  name={
                    barang.privacy_status === "failed"
                      ? "alert-circle"
                      : "shield-checkmark"
                  }
                  size={16}
                  color={
                    barang.privacy_status === "failed" ? "#DC2626" : "#059669"
                  }
                />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "800",
                    color:
                      barang.privacy_status === "failed" ? "#991B1B" : "#065F46",
                  }}
                >
                  {barang.privacy_status === "failed"
                    ? "Pemrosesan Privasi Gagal — Foto Asli Tetap Terlindung"
                    : "Dokumen Privat (Preview Tersamar)"}
                </Text>
              </View>

              {barang.privacy_status === "failed" ? (
                <Text style={{ fontSize: 11, color: "#991B1B", lineHeight: 16 }}>
                  {barang.privacy_error ||
                    "Proses OCR atau blur gagal. Foto asli tidak ditampilkan ke publik dan tetap aman di penyimpanan privat."}
                </Text>
              ) : (
                <Text style={{ fontSize: 11, color: "#065F46", lineHeight: 16 }}>
                  {`Menampilkan preview publik hasil selective redaction (${
                    barang.redaction_count ?? 0
                  } area PII disamarkan${
                    barang.detected_pii_types &&
                    barang.detected_pii_types.length > 0
                      ? `: ${barang.detected_pii_types.join(", ")}`
                      : ""
                  }).`}
                </Text>
              )}

              {(isOwner || isAdmin) && barang.private_image_path && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <Pressable
                    onPress={handleLihatFotoAsli}
                    disabled={privacyLoading}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                      backgroundColor: colors.primary,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 9999,
                    }}
                  >
                    {privacyLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="key-outline" size={14} color="#FFFFFF" />
                        <Text
                          style={{
                            color: "#FFFFFF",
                            fontSize: 11,
                            fontWeight: "800",
                          }}
                        >
                          Lihat Foto Asli (Signed URL)
                        </Text>
                      </>
                    )}
                  </Pressable>

                  {barang.privacy_status === "failed" && (
                    <Pressable
                      onPress={handleRetryProteksi}
                      disabled={privacyLoading}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        backgroundColor: "#DC2626",
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 9999,
                      }}
                    >
                      <Ionicons name="refresh" size={14} color="#FFFFFF" />
                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        Proses Ulang OCR &amp; Blur
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          )}

          {barang.catatan_admin ? (
            <View
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 12,
                backgroundColor: colors.surfaceSecondary,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "800",
                  color: colors.primary,
                  marginBottom: 2,
                }}
              >
                Catatan Admin:
              </Text>
              <Text style={{ fontSize: 12, color: colors.textPrimary }}>
                {barang.catatan_admin}
              </Text>
            </View>
          ) : null}

          <Text style={styles.detailKeterangan}>
            {getStatusLabel(barang.status)}
          </Text>

          <View style={styles.detailSeparator} />

          {/* 3. Specification Grid */}
          <Text style={styles.detailSpecsSectionTitle}>
            Spesifikasi &amp; Lokasi Informasi
          </Text>

          <View style={styles.detailSpecsGrid}>
            {/* Lokasi */}
            <View style={styles.detailSpecCard}>
              <View style={styles.detailSpecIconWrap}>
                <Ionicons
                  name="location-sharp"
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.detailSpecInfo}>
                <Text style={styles.detailSpecLabel}>
                  {isDitemukan
                    ? "Lokasi Penemuan Barang"
                    : "Lokasi Terakhir Terlihat"}
                </Text>
                <Text style={styles.detailSpecValue}>{barang.lokasi}</Text>
              </View>
            </View>

            {/* Pos / Kontak Pelapor */}
            <View style={styles.detailSpecCard}>
              <View style={styles.detailSpecIconWrap}>
                <Ionicons
                  name="shield-checkmark"
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.detailSpecInfo}>
                <Text style={styles.detailSpecLabel}>
                  Pusat Pengambilan / Pos Layanan
                </Text>
                <Text style={styles.detailSpecValue}>
                  {barang.kontak || "Pos Satpam & Pusat Layanan Kampus 3"}
                </Text>
              </View>
            </View>

            {/* Kategori */}
            <View style={styles.detailSpecCard}>
              <View style={styles.detailSpecIconWrap}>
                <Ionicons
                  name="pricetag-outline"
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.detailSpecInfo}>
                <Text style={styles.detailSpecLabel}>Kategori Objek</Text>
                <Text style={styles.detailSpecValue}>{barang.kategori}</Text>
              </View>
            </View>
          </View>

          {/* 4A. Panel Moderasi & Verifikasi Khusus Admin (Modul 6) */}
          {isAdmin && (
            <View
              style={{
                marginTop: 20,
                padding: 16,
                backgroundColor: colors.secondaryTint,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.secondaryTintBorder,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ionicons name="shield-checkmark" size={17} color={colors.primary} />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "800",
                    color: colors.primary,
                  }}
                >
                  Panel Moderasi &amp; Verifikasi Admin
                </Text>
              </View>

              <TextInput
                style={{
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 13,
                  color: colors.textPrimary,
                }}
                placeholder="Catatan Admin (opsional, misal alasan penolakan / info pos)"
                placeholderTextColor={colors.textMuted}
                value={catatanAdmin}
                onChangeText={setCatatanAdmin}
                editable={!actionLoading}
              />

              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {(
                  [
                    { status: "Diproses", bg: "#2563EB", label: "Proses" },
                    { status: "Disetujui", bg: "#059669", label: "Setujui" },
                    { status: "Ditolak", bg: "#DC2626", label: "Tolak" },
                    { status: "Selesai", bg: "#374151", label: "Selesai" },
                  ] as { status: StatusVerifikasi; bg: string; label: string }[]
                ).map((btn) => (
                  <Pressable
                    key={btn.status}
                    onPress={() => handleVerifikasiAdmin(btn.status)}
                    disabled={actionLoading}
                    style={{
                      flexGrow: 1,
                      minWidth: "45%",
                      backgroundColor: btn.bg,
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      borderRadius: 9999,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {actionLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontWeight: "800",
                          fontSize: 12,
                        }}
                      >
                        {btn.label}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>

              <Pressable
                onPress={handleHapus}
                disabled={actionLoading}
                style={{
                  backgroundColor: "#FEF2F2",
                  borderWidth: 1,
                  borderColor: "#FECACA",
                  paddingVertical: 10,
                  borderRadius: 9999,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 6,
                }}
              >
                <Ionicons name="trash-outline" size={15} color="#DC2626" />
                <Text style={{ color: "#DC2626", fontWeight: "800", fontSize: 12 }}>
                  Hapus Laporan (Admin)
                </Text>
              </Pressable>
            </View>
          )}

          {/* Seksi Klaim, Verifikasi Wajah Pengklaim, & Lapor Sengketa (Problem #2) */}
          <View
            style={{
              backgroundColor: colors.surfaceSecondary,
              borderRadius: 16,
              padding: 14,
              marginTop: 16,
              borderWidth: 1,
              borderColor: colors.borderLight,
              gap: 10,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: "800", color: colors.textPrimary }}>
                Status Klaim &amp; Serah-Terima
              </Text>
              <View
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 9999,
                  backgroundColor:
                    barang.status_klaim === "Diserahkan" ? "#ECFDF5" : "#EFF6FF",
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "800",
                    color:
                      barang.status_klaim === "Diserahkan" ? "#059669" : "#2563EB",
                  }}
                >
                  {barang.status_klaim === "Diserahkan"
                    ? "Sudah Diserahkan"
                    : "Tersedia untuk Diklaim"}
                </Text>
              </View>
            </View>

            {isOwner && barang.status_klaim !== "Diserahkan" && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                  Daftar pengajuan klaim masuk ({daftarKlaim.length}):
                </Text>
                {daftarKlaim.length === 0 ? (
                  <Text style={{ fontSize: 12, color: colors.textMuted, fontStyle: "italic" }}>
                    Belum ada pengajuan klaim.
                  </Text>
                ) : (
                  daftarKlaim.map((k) => (
                    <View
                      key={k.id}
                      style={{
                        backgroundColor: colors.surface,
                        borderRadius: 12,
                        padding: 12,
                        borderWidth: 1,
                        borderColor: colors.borderLight,
                        gap: 6,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.textPrimary }}>
                        Bukti: {k.bukti_kepemilikan}
                      </Text>
                      {!!k.kontak_pengklaim && (
                        <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                          Kontak: {k.kontak_pengklaim}
                        </Text>
                      )}
                      {k.status === "Menunggu" && (
                        <Pressable
                          onPress={() => handleBukaKameraSerahTerima(k)}
                          style={{
                            marginTop: 4,
                            backgroundColor: colors.primary,
                            borderRadius: 10,
                            paddingVertical: 10,
                            alignItems: "center",
                            flexDirection: "row",
                            justifyContent: "center",
                            gap: 6,
                          }}
                        >
                          <Ionicons name="camera" size={16} color="#FFFFFF" />
                          <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "800" }}>
                            Serahkan &amp; Foto Pengklaim
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  ))
                )}
              </View>
            )}

            {(isOwner || isAdmin) &&
              barang.status_klaim === "Diserahkan" &&
              !!barang.foto_serah_terima_path && (
                <Pressable
                  onPress={handleLihatFotoSerahTerima}
                  disabled={privacyLoading}
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.primary,
                    borderRadius: 10,
                    paddingVertical: 10,
                    alignItems: "center",
                    flexDirection: "row",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  <Ionicons name="person-circle-outline" size={18} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "800" }}>
                    {privacyLoading
                      ? "Membuat tautan aman..."
                      : "Lihat Foto Bukti Wajah Pengklaim (Privat)"}
                  </Text>
                </Pressable>
              )}

            {!isOwner && barang.status_klaim !== "Diserahkan" && (
              <View style={{ gap: 6 }}>
                {daftarKlaim.some((k) => k.pengklaim_id === user?.id) ? (
                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#059669" }}>
                    ✓ Anda sudah mengajukan klaim untuk barang ini (status:{" "}
                    {daftarKlaim.find((k) => k.pengklaim_id === user?.id)?.status}).
                  </Text>
                ) : (
                  <Pressable
                    onPress={() => {
                      if (!user?.id) {
                        Alert.alert("Login Diperlukan", "Silakan login untuk mengajukan klaim.");
                        return;
                      }
                      setShowKlaimModal(true);
                    }}
                    style={{
                      backgroundColor: colors.primary,
                      borderRadius: 10,
                      paddingVertical: 10,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "800" }}>
                      Ajukan Klaim Kepemilikan
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {!isOwner && barang.status_klaim === "Diserahkan" && (
              <Pressable
                onPress={() => {
                  if (!user?.id) {
                    Alert.alert("Login Diperlukan", "Silakan login untuk melapor ke Admin.");
                    return;
                  }
                  setShowSengketaModal(true);
                }}
                style={{
                  backgroundColor: "#FEF2F2",
                  borderWidth: 1,
                  borderColor: "#FECACA",
                  borderRadius: 10,
                  paddingVertical: 10,
                  alignItems: "center",
                  flexDirection: "row",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
                <Text style={{ color: "#DC2626", fontSize: 12, fontWeight: "800" }}>
                  Barang Saya Diklaim Orang Lain? Laporkan ke Admin
                </Text>
              </Pressable>
            )}
          </View>

          {/* 4B. Action Panel Khusus Pemilik Laporan (RLS Demonstration) */}
          {isOwner && !isAdmin && (
            <View
              style={{
                marginTop: 20,
                padding: 16,
                backgroundColor: colors.secondaryTint,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.secondaryTintBorder,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 10,
                }}
              >
                <Ionicons
                  name="key-outline"
                  size={16}
                  color={colors.primary}
                />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "800",
                    color: colors.primary,
                  }}
                >
                  Kelola Laporan Anda (Otorisasi Pemilik - RLS)
                </Text>
              </View>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  onPress={handleToggleStatus}
                  disabled={actionLoading}
                  style={{
                    flex: 1,
                    backgroundColor: colors.primary,
                    paddingVertical: 11,
                    borderRadius: 9999,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                  }}
                >
                  {actionLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons
                        name="swap-horizontal"
                        size={16}
                        color="#FFFFFF"
                        style={{ marginRight: 6 }}
                      />
                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontWeight: "800",
                          fontSize: 13,
                        }}
                      >
                        Ubah Status
                      </Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  onPress={handleHapus}
                  disabled={actionLoading}
                  style={{
                    backgroundColor: "#EF4444",
                    paddingVertical: 11,
                    paddingHorizontal: 16,
                    borderRadius: 9999,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                  }}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color="#FFFFFF"
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={{
                      color: "#FFFFFF",
                      fontWeight: "800",
                      fontSize: 13,
                    }}
                  >
                    Hapus
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* 5. Sticky Bottom Action Bar Bergaya DoorDash */}
      <View style={styles.detailStickyBottomBar}>
        <Pressable
          style={styles.tombolDetail}
          onPress={() => {
            Alert.alert(
              "Hubungi Pos Pengambilan",
              `Barang ini dapat diklaim atau dilaporkan di:\n${
                barang.kontak || "Pos Satpam Kampus 3 UMM"
              }\n\nPastikan Anda membawa kartu identitas mahasiswa (KTM) saat proses verifikasi.`,
              [{ text: "Mengerti" }]
            );
          }}
          android_ripple={{ color: "rgba(255, 255, 255, 0.2)" }}
        >
          <Ionicons name="chatbubbles-outline" size={18} color="#FFFFFF" />
          <Text style={styles.tombolDetailText}>
            {isDitemukan
              ? "Klaim Barang Ini di Pos Pelayanan"
              : "Kirim Informasi Penemuan"}
          </Text>
        </Pressable>
      </View>

      {/* Modal Foto Asli Privat (Hanya Pemilik / Admin via Temporary Signed URL) */}
      <Modal
        visible={showOriginalModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOriginalModal(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.85)",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 18,
              padding: 14,
              gap: 10,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "800",
                  color: colors.textPrimary,
                }}
              >
                Foto Dokumen Asli (Privat)
              </Text>
              <Pressable
                onPress={() => {
                  setShowOriginalModal(false);
                  setSignedOriginalUrl(null);
                }}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            {signedOriginalUrl && (
              <CachedBarangImage
                uri={signedOriginalUrl}
                label="Dokumen Asli (Signed URL)"
                cachePolicy="none"
                contentFit="contain"
                style={{
                  width: "100%",
                  height: 320,
                  borderRadius: 12,
                  backgroundColor: "#000",
                }}
              />
            )}

            <Text style={{ fontSize: 11, color: colors.textSecondary }}>
              Akses khusus {isAdmin ? "Admin" : "Pemilik"} melalui temporary signed URL (kedaluwarsa dalam 60 detik). Jangan sebarkan dokumen asli tanpa izin.
            </Text>
          </View>
        </View>
      </Modal>

      {/* Modal Ajukan Klaim */}
      <Modal
        visible={showKlaimModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          setShowKlaimModal(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <Pressable
            onPress={Keyboard.dismiss}
            style={{
              flex: 1,
              backgroundColor: "rgba(0,0,0,0.5)",
              justifyContent: "center",
              padding: 16,
            }}
          >
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 18,
                padding: 16,
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: "800", color: colors.textPrimary }}>
                Ajukan Klaim Barang
              </Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 4 }}>
                Sebutkan ciri-ciri khusus barang untuk membuktikan kepemilikan Anda.
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textPrimary }}>
                Ciri-Ciri / Bukti Kepemilikan *
              </Text>
              <TextInput
                placeholder="Contoh: Ada gantungan kunci biru, lecet di sudut kanan..."
                placeholderTextColor="#6B7280"
                value={buktiKepemilikan}
                onChangeText={setBuktiKepemilikan}
                multiline
                style={{
                  backgroundColor: "#F9FAFB",
                  borderWidth: 1,
                  borderColor: "#D1D5DB",
                  borderRadius: 12,
                  padding: 12,
                  height: 92,
                  fontSize: 14,
                  textAlignVertical: "top",
                  color: colors.textPrimary,
                }}
              />
              <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textPrimary, marginTop: 2 }}>
                Nomor HP / WhatsApp (Opsional)
              </Text>
              <TextInput
                placeholder="Contoh: 08123456789"
                placeholderTextColor="#6B7280"
                value={kontakPengklaim}
                onChangeText={setKontakPengklaim}
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
                style={{
                  backgroundColor: "#F9FAFB",
                  borderWidth: 1,
                  borderColor: "#D1D5DB",
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  height: 46,
                  fontSize: 14,
                  color: colors.textPrimary,
                }}
              />
              <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowKlaimModal(false);
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: colors.surfaceSecondary,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ fontWeight: "700", color: colors.textSecondary }}>Batal</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    handleAjukanKlaim();
                  }}
                  disabled={klaimLoading}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: colors.primary,
                    alignItems: "center",
                  }}
                >
                  {klaimLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={{ fontWeight: "800", color: "#FFFFFF" }}>Kirim Klaim</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Lapor Sengketa ke Admin */}
      <Modal
        visible={showSengketaModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          setShowSengketaModal(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <Pressable
            onPress={Keyboard.dismiss}
            style={{
              flex: 1,
              backgroundColor: "rgba(0,0,0,0.5)",
              justifyContent: "center",
              padding: 16,
            }}
          >
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 18,
                padding: 16,
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: "800", color: "#DC2626" }}>
                Laporkan Klaim ke Admin
              </Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 4 }}>
                Laporan akan dikirim ke Admin agar dapat meninjau bukti foto serah-terima pengklaim.
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textPrimary }}>
                Kronologi &amp; Bukti Kepemilikan *
              </Text>
              <TextInput
                placeholder="Contoh: Ini barang saya yang hilang kemarin, di dalamnya ada..."
                placeholderTextColor="#6B7280"
                value={alasanSengketa}
                onChangeText={setAlasanSengketa}
                multiline
                style={{
                  backgroundColor: "#F9FAFB",
                  borderWidth: 1,
                  borderColor: "#D1D5DB",
                  borderRadius: 12,
                  padding: 12,
                  height: 92,
                  fontSize: 14,
                  textAlignVertical: "top",
                  color: colors.textPrimary,
                }}
              />
              <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textPrimary, marginTop: 2 }}>
                Nomor HP / WhatsApp Anda
              </Text>
              <TextInput
                placeholder="Contoh: 08123456789"
                placeholderTextColor="#6B7280"
                value={kontakSengketa}
                onChangeText={setKontakSengketa}
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
                style={{
                  backgroundColor: "#F9FAFB",
                  borderWidth: 1,
                  borderColor: "#D1D5DB",
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  height: 46,
                  fontSize: 14,
                  color: colors.textPrimary,
                }}
              />
              <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowSengketaModal(false);
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: colors.surfaceSecondary,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ fontWeight: "700", color: colors.textSecondary }}>Batal</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    handleKirimSengketa();
                  }}
                  disabled={klaimLoading}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: "#DC2626",
                    alignItems: "center",
                  }}
                >
                  {klaimLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={{ fontWeight: "800", color: "#FFFFFF" }}>Kirim ke Admin</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Kamera Wajib Foto Wajah Pengklaim saat Serah-Terima */}
      <Modal
        visible={showHandoverCamera}
        animationType="slide"
        onRequestClose={() => setShowHandoverCamera(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000000" }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              padding: 16,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "800" }}>
              Foto Bukti Wajah Pengklaim
            </Text>
            <Pressable onPress={() => setShowHandoverCamera(false)} hitSlop={8}>
              <Ionicons name="close" size={26} color="#FFFFFF" />
            </Pressable>
          </View>

          {fotoWajahUri ? (
            <View style={{ flex: 1, padding: 16, justifyContent: "space-between" }}>
              <Image
                source={{ uri: fotoWajahUri }}
                style={{ flex: 1, borderRadius: 16 }}
                resizeMode="contain"
              />
              <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
                <Pressable
                  onPress={() => setFotoWajahUri(null)}
                  style={{
                    flex: 1,
                    paddingVertical: 14,
                    borderRadius: 12,
                    backgroundColor: "#374151",
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Foto Ulang</Text>
                </Pressable>
                <Pressable
                  onPress={handleKonfirmasiSerahTerima}
                  disabled={klaimLoading}
                  style={{
                    flex: 1,
                    paddingVertical: 14,
                    borderRadius: 12,
                    backgroundColor: "#059669",
                    alignItems: "center",
                  }}
                >
                  {klaimLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>
                      Simpan &amp; Serahkan
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : !cameraPermission?.granted ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
              <Text style={{ color: "#FFFFFF", textAlign: "center" }}>
                Izin kamera diperlukan untuk memfoto wajah pengklaim sebagai bukti serah-terima.
              </Text>
              <Pressable
                onPress={() => requestCameraPermission()}
                style={{
                  backgroundColor: colors.primary,
                  paddingHorizontal: 20,
                  paddingVertical: 12,
                  borderRadius: 12,
                }}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>Izinkan Kamera</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <CameraView
                ref={handoverCameraRef}
                style={{ flex: 1 }}
                facing="back"
                onCameraReady={() => setCameraReady(true)}
              />
              <View style={{ padding: 20, alignItems: "center" }}>
                <Pressable
                  onPress={handleAmbilFotoWajah}
                  style={{
                    backgroundColor: colors.primary,
                    paddingHorizontal: 28,
                    paddingVertical: 14,
                    borderRadius: 9999,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Ionicons name="camera" size={20} color="#FFFFFF" />
                  <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>
                    Ambil Foto Pengklaim
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

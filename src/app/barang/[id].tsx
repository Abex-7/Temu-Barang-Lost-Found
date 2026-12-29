import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Share,
  Modal,
  StyleSheet,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import CachedBarangImage from "../../components/CachedBarangImage";
import Loading from "../../components/Loading";
import BottomSheetModal from "../../components/BottomSheetModal";
import AppModal, { AppModalTone } from "../../components/AppModal";
import { colors } from "../../styles/styles";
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
import {
  ajukanKlaimBarang,
  ambilSignedUrlFotoWajah,
  laporkanSengketaKlaim,
  muatDaftarKlaimBarang,
  serahkanBarangDenganBukti,
} from "../../services/klaimService";
import { picuPushPerubahanStatusKeUser } from "../../services/notificationService";
import { getVerifikasiBadgeStyle } from "../admin/index";
import { Barang, KlaimBarang, StatusVerifikasi } from "../../types/barang";
import { useAuth } from "../../context/AuthContext";
import { useSavedItems } from "../../context/SavedItemsContext";

function formatTanggal(iso?: string): string {
  if (!iso) return "Hari ini";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Hari ini";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function DetailBarang() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const { isSaved, toggleSaved } = useSavedItems();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [barang, setBarang] = useState<Barang | null>(null);
  const [catatanAdmin, setCatatanAdmin] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [signedOriginalUrl, setSignedOriginalUrl] = useState<string | null>(null);
  const [showOriginalModal, setShowOriginalModal] = useState<boolean>(false);
  const [privacyLoading, setPrivacyLoading] = useState<boolean>(false);

  // Klaim, serah-terima foto wajah, & sengketa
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

  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [feedbackModal, setFeedbackModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    tone: AppModalTone;
    onConfirm?: () => void;
  }>({
    visible: false,
    title: "",
    message: "",
    tone: "info",
  });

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
  }, [id, user?.id]);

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

  const handleToggleStatus = async () => {
    if (!barang) return;
    const statusBaru = barang.status === "Ditemukan" ? "Dicari" : "Ditemukan";
    setActionLoading(true);
    try {
      const hasil = await perbaruiBarang(barang.id, { status: statusBaru });
      setBarang(hasil);
      setFeedbackModal({
        visible: true,
        title: "Status Diperbarui",
        message: `Status barang berhasil diubah menjadi "${statusBaru}".`,
        tone: "success",
      });
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Gagal Memperbarui",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan hak akses RLS.",
        tone: "danger",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifikasiAdmin = async (statusVerifikasiBaru: StatusVerifikasi) => {
    if (!barang || !isAdmin) return;
    setActionLoading(true);
    try {
      const hasil = await verifikasiLaporanAdmin(
        barang.id,
        statusVerifikasiBaru,
        catatanAdmin
      );
      setBarang(hasil);
      const pushRes = await picuPushPerubahanStatusKeUser(hasil.id);
      setFeedbackModal({
        visible: true,
        title: "Status Verifikasi Diperbarui",
        message: `Laporan "${hasil.nama}" kini berstatus "${statusVerifikasiBaru}".${
          pushRes.ok
            ? "\nNotifikasi push telah dikirim ke pemilik laporan."
            : "\nPerubahan tersimpan di database."
        }`,
        tone: "success",
      });
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Gagal Memperbarui Verifikasi",
        message:
          err instanceof Error
            ? err.message
            : "Pastikan akun memiliki role Admin.",
        tone: "danger",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleLihatFotoAsli = async () => {
    if (!barang) return;
    setPrivacyLoading(true);
    try {
      const url = await ambilSignedUrlFotoAsli(barang, user?.id, isAdmin, 60);
      setSignedOriginalUrl(url);
      setShowOriginalModal(true);
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Akses Foto Asli Ditolak",
        message:
          err instanceof Error
            ? err.message
            : "Tidak dapat membuat signed URL sementara.",
        tone: "danger",
      });
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleRetryProteksi = async () => {
    if (!barang) return;
    setPrivacyLoading(true);
    try {
      const updated = await cobaUlangProteksiFoto(barang, user?.id, isAdmin);
      setBarang(updated);
      setFeedbackModal({
        visible: true,
        title: "Proteksi Berhasil",
        message: `Preview tersamar berhasil dibuat (${
          updated.redaction_count ?? 0
        } area disamarkan).`,
        tone: "success",
      });
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Pemrosesan Ulang Gagal",
        message:
          err instanceof Error
            ? err.message
            : "Gagal menjalankan ulang OCR & selective blur.",
        tone: "danger",
      });
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleAjukanKlaim = async () => {
    if (!barang) return;
    if (!buktiKepemilikan.trim()) {
      setFeedbackModal({
        visible: true,
        title: "Form Belum Lengkap",
        message: "Isi ciri-ciri khusus atau bukti kepemilikan barang.",
        tone: "danger",
      });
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
      setFeedbackModal({
        visible: true,
        title: "Klaim Diajukan",
        message:
          "Permintaan klaim berhasil dikirim ke pelapor. Saat serah-terima nanti, pelapor akan mengambil foto bukti penyerahan.",
        tone: "success",
      });
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Gagal Mengajukan Klaim",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat mengajukan klaim.",
        tone: "danger",
      });
    } finally {
      setKlaimLoading(false);
    }
  };

  const handleBukaKameraSerahTerima = async (klaim: KlaimBarang) => {
    setKlaimTerpilih(klaim);
    setFotoWajahUri(null);
    setCameraReady(false);
    if (
      cameraPermission &&
      !cameraPermission.granted &&
      cameraPermission.canAskAgain
    ) {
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
      if (photo?.uri) setFotoWajahUri(photo.uri);
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Gagal Mengambil Foto",
        message:
          err instanceof Error ? err.message : "Kamera gagal menangkap foto.",
        tone: "danger",
      });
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
      setFeedbackModal({
        visible: true,
        title: "Serah-Terima Selesai",
        message:
          "Barang resmi diserahkan. Foto bukti wajah pengklaim tersimpan aman di penyimpanan privat.",
        tone: "success",
      });
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Serah-Terima Gagal",
        message:
          err instanceof Error
            ? err.message
            : "Tidak dapat menyelesaikan serah-terima.",
        tone: "danger",
      });
    } finally {
      setKlaimLoading(false);
    }
  };

  const handleLihatFotoSerahTerima = async () => {
    if (!barang?.foto_serah_terima_path) return;
    setPrivacyLoading(true);
    try {
      const url = await ambilSignedUrlFotoWajah(
        barang.foto_serah_terima_path,
        60
      );
      setSignedOriginalUrl(url);
      setShowOriginalModal(true);
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Akses Ditolak",
        message:
          err instanceof Error
            ? err.message
            : "Tidak dapat membuka foto serah-terima.",
        tone: "danger",
      });
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleKirimSengketa = async () => {
    if (!barang) return;
    if (!alasanSengketa.trim()) {
      setFeedbackModal({
        visible: true,
        title: "Form Belum Lengkap",
        message: "Jelaskan alasan atau kronologi sengketa klaim.",
        tone: "danger",
      });
      return;
    }
    setKlaimLoading(true);
    try {
      await laporkanSengketaKlaim(barang.id, alasanSengketa, kontakSengketa);
      setShowSengketaModal(false);
      setAlasanSengketa("");
      setKontakSengketa("");
      setFeedbackModal({
        visible: true,
        title: "Laporan Sengketa Terkirim",
        message:
          "Laporan Anda telah dikirim ke Admin beserta notifikasi push untuk ditindaklanjuti.",
        tone: "success",
      });
    } catch (err) {
      setFeedbackModal({
        visible: true,
        title: "Gagal Mengirim Sengketa",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat melapor ke Admin.",
        tone: "danger",
      });
    } finally {
      setKlaimLoading(false);
    }
  };

  const executeHapus = async () => {
    if (!barang) return;
    setActionLoading(true);
    try {
      await hapusBarang(barang.id);
      setConfirmDelete(false);
      setFeedbackModal({
        visible: true,
        title: "Laporan Dihapus",
        message: "Laporan barang berhasil dihapus dari database.",
        tone: "success",
        onConfirm: () => {
          setFeedbackModal((p) => ({ ...p, visible: false }));
          router.replace(isAdmin ? ("/admin" as any) : "/");
        },
      });
    } catch (err) {
      setConfirmDelete(false);
      setFeedbackModal({
        visible: true,
        title: "Gagal Menghapus",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi pelanggaran hak akses RLS.",
        tone: "danger",
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={detailStyles.safe}>
        <Loading pesan="Memuat detail barang..." />
      </SafeAreaView>
    );
  }

  if (error || !barang) {
    return (
      <SafeAreaView style={detailStyles.safe}>
        <View style={detailStyles.emptyCenter}>
          <Ionicons name="search-outline" size={34} color={colors.primary} />
          <Text style={detailStyles.emptyTitle}>Barang Tidak Ditemukan</Text>
          <Text style={detailStyles.emptySub}>
            {error ?? `Barang dengan ID "${id}" tidak tersedia.`}
          </Text>
          <Pressable
            style={detailStyles.primaryPillBtn}
            onPress={() => router.replace(isAdmin ? ("/admin" as any) : "/")}
          >
            <Text style={detailStyles.primaryPillText}>Kembali</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const isDitemukan = barang.status === "Ditemukan";
  const isOwner = Boolean(user && barang.user_id && barang.user_id === user.id);
  const statusVerifikasi: StatusVerifikasi =
    barang.status_verifikasi ?? "Menunggu";
  const verifBadge = getVerifikasiBadgeStyle(statusVerifikasi);
  const isDiserahkan = barang.status_klaim === "Diserahkan";
  const sudahMengajukanKlaim = daftarKlaim.some(
    (k) => k.pengklaim_id === user?.id
  );
  const saved = isSaved(barang.id);

  if (statusVerifikasi === "Ditolak" && !isOwner && !isAdmin) {
    return (
      <SafeAreaView style={detailStyles.safe}>
        <View style={detailStyles.emptyCenter}>
          <Ionicons name="lock-closed-outline" size={34} color={colors.primary} />
          <Text style={detailStyles.emptyTitle}>Akses Terbatas</Text>
          <Text style={detailStyles.emptySub}>
            Laporan ini tidak tersedia untuk publik.
          </Text>
          <Pressable
            style={detailStyles.primaryPillBtn}
            onPress={() => router.replace("/")}
          >
            <Text style={detailStyles.primaryPillText}>Kembali ke Beranda</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={detailStyles.safe} edges={["top"]}>
      {/* Top Bar */}
      <View style={detailStyles.topBar}>
        <Pressable onPress={kembali} style={detailStyles.circleBtn}>
          <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
        </Pressable>
        <Text style={detailStyles.headerTitle}>
          {isAdmin ? "Review laporan" : "Detail barang"}
        </Text>
        {isAdmin ? (
          <View style={detailStyles.adminBadge}>
            <Text style={detailStyles.adminBadgeText}>ADMIN</Text>
          </View>
        ) : (
          <Pressable onPress={handleShare} style={detailStyles.circleBtn}>
            <Ionicons name="share-social-outline" size={18} color={colors.textPrimary} />
          </Pressable>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={detailStyles.scroll}
      >
        {/* 1. Rounded Hero Image */}
        <View style={detailStyles.heroWrap}>
          <CachedBarangImage
            uri={getGambarBarangAman(barang)}
            label={barang.nama}
            style={detailStyles.heroImage}
          />
          <View style={detailStyles.counterPill}>
            <Text style={detailStyles.counterText}>1 / 1</Text>
          </View>
        </View>

        {/* 2. Badges + Title + Bookmark */}
        <View style={detailStyles.badgesRow}>
          <View
            style={[
              detailStyles.pill,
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
                detailStyles.pillText,
                {
                  color: isDitemukan
                    ? colors.statusFoundText
                    : colors.statusLostText,
                },
              ]}
            >
              {barang.status.toUpperCase()}
            </Text>
          </View>

          <View
            style={[
              detailStyles.pill,
              { backgroundColor: verifBadge.bg, borderColor: verifBadge.border },
            ]}
          >
            <Ionicons name={verifBadge.icon} size={11} color={verifBadge.text} />
            <Text style={[detailStyles.pillText, { color: verifBadge.text }]}>
              {statusVerifikasi.toUpperCase()}
            </Text>
          </View>

          {isDiserahkan ? (
            <View
              style={[
                detailStyles.pill,
                { backgroundColor: "#F3F4F6", borderColor: "#D1D5DB" },
              ]}
            >
              <Text style={[detailStyles.pillText, { color: "#374151" }]}>
                SUDAH DISERAHKAN
              </Text>
            </View>
          ) : null}
        </View>

        <View style={detailStyles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={detailStyles.title}>{barang.nama}</Text>
            <Text style={detailStyles.dateSub}>
              Diposting {formatTanggal(barang.created_at)} • {getStatusLabel(barang.status)}
            </Text>
          </View>

          <Pressable
            onPress={() => toggleSaved(barang.id)}
            style={detailStyles.bookmarkBtn}
          >
            <Ionicons
              name={saved ? "bookmark" : "bookmark-outline"}
              size={20}
              color={saved ? colors.primary : colors.textSecondary}
            />
          </Pressable>
        </View>

        {/* 3. 2x2 Spec Grid Card (Sesuai 08_detail_dicari.png) */}
        <View style={detailStyles.specCard}>
          <View style={detailStyles.specGrid}>
            <View style={detailStyles.specItem}>
              <Ionicons name="location-outline" size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={detailStyles.specLabel}>Lokasi</Text>
                <Text style={detailStyles.specValue}>{barang.lokasi}</Text>
              </View>
            </View>

            <View style={detailStyles.specItem}>
              <Ionicons name="calendar-outline" size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={detailStyles.specLabel}>Tanggal</Text>
                <Text style={detailStyles.specValue}>
                  {formatTanggal(barang.created_at)}
                </Text>
              </View>
            </View>

            <View style={detailStyles.specItem}>
              <Ionicons name="pricetag-outline" size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={detailStyles.specLabel}>Kategori</Text>
                <Text style={detailStyles.specValue}>{barang.kategori}</Text>
              </View>
            </View>

            <View style={detailStyles.specItem}>
              <Ionicons name="flag-outline" size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={detailStyles.specLabel}>Status</Text>
                <Text style={detailStyles.specValue}>
                  {isDiserahkan ? "Diserahkan" : statusVerifikasi}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* 4. Pos Layanan / Catatan Admin */}
        <Text style={detailStyles.sectionHeading}>Informasi layanan</Text>
        <Text style={detailStyles.descText}>
          Pos pengambilan / kontak:{" "}
          {barang.kontak || "Pos Satpam & Pusat Layanan Kampus 3 UMM"}. Pastikan membawa KTM saat proses verifikasi.
        </Text>

        {barang.catatan_admin ? (
          <View style={detailStyles.adminNoteBox}>
            <Text style={detailStyles.adminNoteTitle}>Catatan Admin</Text>
            <Text style={detailStyles.adminNoteBody}>{barang.catatan_admin}</Text>
          </View>
        ) : null}

        {/* 5. Pelapor Card */}
        <View style={detailStyles.reporterCard}>
          <View style={detailStyles.reporterAvatar}>
            <Text style={detailStyles.reporterInitials}>
              {isOwner ? "SY" : "UM"}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={detailStyles.reporterName}>
              {isOwner ? "Laporan Anda" : "Civitas Akademika UMM"}
            </Text>
            <Text style={detailStyles.reporterSub}>
              Pelapor barang • Terverifikasi akun kampus
            </Text>
          </View>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
        </View>

        {/* 6. Panel Privasi Dokumen (jika is_private) */}
        {barang.is_private ? (
          <View style={detailStyles.privacyCard}>
            <View style={detailStyles.privacyHeader}>
              <Ionicons
                name="shield-checkmark"
                size={17}
                color={
                  barang.privacy_status === "failed" ? colors.danger : "#059669"
                }
              />
              <Text style={detailStyles.privacyTitle}>
                Dokumen Privat ({barang.privacy_status ?? "protected"})
              </Text>
            </View>
            <Text style={detailStyles.privacySub}>
              {barang.privacy_status === "failed"
                ? barang.privacy_error ||
                  "OCR/sensor gagal. Foto asli tetap tersimpan aman di bucket privat."
                : `${
                    barang.redaction_count ?? 0
                  } area sensitif disamarkan pada thumbnail publik.`}
            </Text>

            {(isOwner || isAdmin) && barang.private_image_path ? (
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <Pressable
                  onPress={handleLihatFotoAsli}
                  disabled={privacyLoading}
                  style={detailStyles.secondarySmallBtn}
                >
                  <Text style={detailStyles.secondarySmallText}>
                    Lihat Foto Asli (60d)
                  </Text>
                </Pressable>
                {barang.privacy_status === "failed" ? (
                  <Pressable
                    onPress={handleRetryProteksi}
                    disabled={privacyLoading}
                    style={[
                      detailStyles.secondarySmallBtn,
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={[detailStyles.secondarySmallText, { color: "#FFFFFF" }]}
                    >
                      Proses Ulang
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 7. Bukti Serah-Terima (jika sudah diserahkan) */}
        {isDiserahkan && barang.foto_serah_terima_path && (isOwner || isAdmin || sudahMengajukanKlaim) ? (
          <View style={detailStyles.handoverCard}>
            <Text style={detailStyles.handoverTitle}>
              Barang Sudah Diserahkan
            </Text>
            <Text style={detailStyles.handoverSub}>
              Bukti foto wajah pengklaim saat serah-terima tersimpan aman di bucket privat.
            </Text>
            <Pressable
              onPress={handleLihatFotoSerahTerima}
              disabled={privacyLoading}
              style={[detailStyles.secondarySmallBtn, { marginTop: 10, alignSelf: "flex-start" }]}
            >
              <Text style={detailStyles.secondarySmallText}>
                Lihat Bukti Serah-Terima
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* 8. Daftar Klaim Masuk (untuk Pelapor / Admin) */}
        {(isOwner || isAdmin) && daftarKlaim.length > 0 ? (
          <View style={{ marginTop: 16 }}>
            <Text style={detailStyles.sectionHeading}>
              Pengajuan klaim ({daftarKlaim.length})
            </Text>
            {daftarKlaim.map((kl) => (
              <View key={kl.id} style={detailStyles.claimItem}>
                <View style={{ flex: 1 }}>
                  <Text style={detailStyles.claimStatus}>{kl.status}</Text>
                  <Text style={detailStyles.claimProof}>{kl.bukti_kepemilikan}</Text>
                  {kl.kontak_pengklaim ? (
                    <Text style={detailStyles.claimContact}>
                      Kontak: {kl.kontak_pengklaim}
                    </Text>
                  ) : null}
                </View>
                {isOwner && !isDiserahkan && kl.status === "Menunggu" ? (
                  <Pressable
                    onPress={() => handleBukaKameraSerahTerima(kl)}
                    style={detailStyles.handoverBtn}
                  >
                    <Ionicons name="camera-outline" size={14} color="#FFFFFF" />
                    <Text style={detailStyles.handoverBtnText}>Serahkan</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* 9. Panel Moderasi Admin (Sesuai 18_admin_review.png) */}
        {isAdmin ? (
          <View style={detailStyles.adminPanel}>
            <Text style={detailStyles.sectionHeading}>Catatan admin (opsional)</Text>
            <TextInput
              style={detailStyles.adminInput}
              placeholder="Tambahkan catatan peninjauan..."
              placeholderTextColor={colors.textMuted}
              value={catatanAdmin}
              onChangeText={setCatatanAdmin}
              multiline
              editable={!actionLoading}
            />

            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <Pressable
                onPress={() => handleVerifikasiAdmin("Diproses")}
                disabled={actionLoading}
                style={[detailStyles.miniAdminBtn, { backgroundColor: "#2563EB" }]}
              >
                <Text style={detailStyles.miniAdminText}>Proses</Text>
              </Pressable>
              <Pressable
                onPress={() => handleVerifikasiAdmin("Selesai")}
                disabled={actionLoading}
                style={[detailStyles.miniAdminBtn, { backgroundColor: "#374151" }]}
              >
                <Text style={detailStyles.miniAdminText}>Selesai</Text>
              </Pressable>
              <Pressable
                onPress={() => setConfirmDelete(true)}
                disabled={actionLoading}
                style={[detailStyles.miniAdminBtn, { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA" }]}
              >
                <Text style={[detailStyles.miniAdminText, { color: "#DC2626" }]}>
                  Hapus
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky Bottom Action Bar */}
      <View style={detailStyles.bottomBar}>
        {isAdmin ? (
          <View style={detailStyles.bottomSplit}>
            <Pressable
              onPress={() => handleVerifikasiAdmin("Ditolak")}
              disabled={actionLoading}
              style={detailStyles.rejectBtn}
            >
              <Ionicons name="close" size={18} color={colors.danger} />
              <Text style={detailStyles.rejectText}>Tolak</Text>
            </Pressable>
            <Pressable
              onPress={() => handleVerifikasiAdmin("Disetujui")}
              disabled={actionLoading}
              style={detailStyles.approveBtn}
            >
              {actionLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  <Text style={detailStyles.approveText}>Setujui</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : isOwner ? (
          <View style={detailStyles.bottomSplit}>
            <Pressable
              onPress={handleToggleStatus}
              disabled={actionLoading}
              style={detailStyles.approveBtn}
            >
              <Ionicons name="swap-horizontal" size={17} color="#FFFFFF" />
              <Text style={detailStyles.approveText}>Ubah Status</Text>
            </Pressable>
            <Pressable
              onPress={() => setConfirmDelete(true)}
              disabled={actionLoading}
              style={detailStyles.rejectBtn}
            >
              <Ionicons name="trash-outline" size={17} color={colors.danger} />
              <Text style={detailStyles.rejectText}>Hapus</Text>
            </Pressable>
          </View>
        ) : isDiserahkan ? (
          <Pressable
            onPress={() => setShowSengketaModal(true)}
            style={detailStyles.fullBottomBtn}
          >
            <Ionicons name="alert-circle-outline" size={18} color="#FFFFFF" />
            <Text style={detailStyles.approveText}>Laporkan Sengketa Klaim</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setShowKlaimModal(true)}
            disabled={sudahMengajukanKlaim}
            style={[
              detailStyles.fullBottomBtn,
              sudahMengajukanKlaim && { backgroundColor: colors.textMuted },
            ]}
          >
            <Ionicons
              name={isDitemukan ? "hand-left-outline" : "chatbubble-ellipses-outline"}
              size={18}
              color="#FFFFFF"
            />
            <Text style={detailStyles.approveText}>
              {sudahMengajukanKlaim
                ? "Klaim Sudah Diajukan"
                : isDitemukan
                ? "Ajukan klaim barang"
                : "Saya menemukan"}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Bottom Sheet: Ajukan Klaim (Sesuai 11_klaim.png) */}
      <BottomSheetModal
        visible={showKlaimModal}
        onClose={() => setShowKlaimModal(false)}
        title="Ajukan klaim"
        subtitle="Berikan informasi yang hanya diketahui pemilik asli barang"
        footer={
          <Pressable
            onPress={handleAjukanKlaim}
            disabled={klaimLoading}
            style={detailStyles.fullBottomBtn}
          >
            {klaimLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={detailStyles.approveText}>Kirim permintaan klaim</Text>
            )}
          </Pressable>
        }
      >
        <View style={detailStyles.sheetPreview}>
          <CachedBarangImage
            uri={getGambarBarangAman(barang)}
            style={detailStyles.sheetThumb}
          />
          <View style={{ flex: 1 }}>
            <Text style={detailStyles.sheetBarangName} numberOfLines={1}>
              {barang.nama}
            </Text>
            <Text style={detailStyles.sheetBarangLoc} numberOfLines={1}>
              {barang.lokasi}
            </Text>
          </View>
        </View>

        <Text style={detailStyles.sheetLabel}>Ciri khusus barang</Text>
        <TextInput
          style={detailStyles.sheetTextArea}
          placeholder="Contoh: Ada stiker kecil di bagian bawah atau isi kartu di dalamnya..."
          placeholderTextColor={colors.textMuted}
          value={buktiKepemilikan}
          onChangeText={setBuktiKepemilikan}
          multiline
        />

        <Text style={detailStyles.sheetLabel}>Nomor yang dapat dihubungi</Text>
        <TextInput
          style={detailStyles.sheetInput}
          placeholder="08xxxxxxxxxx"
          placeholderTextColor={colors.textMuted}
          value={kontakPengklaim}
          onChangeText={setKontakPengklaim}
          keyboardType="phone-pad"
        />
      </BottomSheetModal>

      {/* Bottom Sheet: Sengketa Klaim */}
      <BottomSheetModal
        visible={showSengketaModal}
        onClose={() => setShowSengketaModal(false)}
        title="Laporkan Sengketa Klaim"
        subtitle="Kirim laporan ke Admin untuk verifikasi ulang serah-terima"
        footer={
          <Pressable
            onPress={handleKirimSengketa}
            disabled={klaimLoading}
            style={detailStyles.fullBottomBtn}
          >
            {klaimLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={detailStyles.approveText}>Kirim Sengketa ke Admin</Text>
            )}
          </Pressable>
        }
      >
        <Text style={detailStyles.sheetLabel}>Alasan / kronologi sengketa</Text>
        <TextInput
          style={detailStyles.sheetTextArea}
          placeholder="Jelaskan mengapa barang tersebut adalah milik Anda..."
          placeholderTextColor={colors.textMuted}
          value={alasanSengketa}
          onChangeText={setAlasanSengketa}
          multiline
        />

        <Text style={detailStyles.sheetLabel}>Kontak Anda</Text>
        <TextInput
          style={detailStyles.sheetInput}
          placeholder="08xxxxxxxxxx"
          placeholderTextColor={colors.textMuted}
          value={kontakSengketa}
          onChangeText={setKontakSengketa}
        />
      </BottomSheetModal>

      {/* Modal Konfirmasi Hapus */}
      <AppModal
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Hapus Laporan?"
        message={`Laporan "${barang.nama}" akan dihapus permanen dari database. Tindakan ini tidak dapat dibatalkan.`}
        tone="danger"
        cancelLabel="Batal"
        confirmLabel="Hapus Permanen"
        onConfirm={executeHapus}
        loading={actionLoading}
      />

      {/* Modal Feedback */}
      <AppModal
        visible={feedbackModal.visible}
        onClose={() => setFeedbackModal((p) => ({ ...p, visible: false }))}
        title={feedbackModal.title}
        message={feedbackModal.message}
        tone={feedbackModal.tone}
        onConfirm={feedbackModal.onConfirm}
      />

      {/* Modal Signed URL Foto Asli / Foto Wajah Serah-Terima */}
      <Modal
        visible={showOriginalModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowOriginalModal(false);
          setSignedOriginalUrl(null);
        }}
      >
        <View style={detailStyles.modalOverlay}>
          <View style={detailStyles.modalCard}>
            <View style={detailStyles.modalHeader}>
              <Text style={detailStyles.modalTitle}>Foto Privat (Signed URL)</Text>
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
            {signedOriginalUrl ? (
              <CachedBarangImage
                uri={signedOriginalUrl}
                label="Dokumen Asli (Signed URL)"
                cachePolicy="none"
                contentFit="contain"
                style={{
                  width: "100%",
                  height: 320,
                  borderRadius: 12,
                  backgroundColor: "#000000",
                }}
              />
            ) : null}
            <Text style={detailStyles.modalNote}>
              Akses khusus {isAdmin ? "Admin" : "Pemilik"} melalui temporary signed URL (kedaluwarsa 60 detik).
            </Text>
          </View>
        </View>
      </Modal>

      {/* Modal Kamera Bukti Serah-Terima */}
      <Modal
        visible={showHandoverCamera}
        animationType="slide"
        onRequestClose={() => setShowHandoverCamera(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000000" }}>
          {fotoWajahUri ? (
            <View style={{ flex: 1, justifyContent: "space-between", padding: 20 }}>
              <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "800" }}>
                Konfirmasi Foto Bukti Serah-Terima
              </Text>
              <CachedBarangImage
                uri={fotoWajahUri}
                cachePolicy="none"
                contentFit="contain"
                style={{ width: "100%", height: "70%", borderRadius: 16 }}
              />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  onPress={() => setFotoWajahUri(null)}
                  style={[detailStyles.rejectBtn, { flex: 1 }]}
                >
                  <Text style={detailStyles.rejectText}>Foto Ulang</Text>
                </Pressable>
                <Pressable
                  onPress={handleKonfirmasiSerahTerima}
                  disabled={klaimLoading}
                  style={[detailStyles.approveBtn, { flex: 1 }]}
                >
                  {klaimLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={detailStyles.approveText}>Serahkan</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : !cameraPermission?.granted ? (
            <View style={[detailStyles.emptyCenter, { backgroundColor: colors.surface }]}>
              <Text style={detailStyles.emptyTitle}>Izin Kamera Diperlukan</Text>
              <Text style={detailStyles.emptySub}>
                Ambil foto pengklaim saat serah-terima sebagai bukti keamanan.
              </Text>
              <Pressable
                onPress={requestCameraPermission}
                style={detailStyles.primaryPillBtn}
              >
                <Text style={detailStyles.primaryPillText}>Izinkan Kamera</Text>
              </Pressable>
              <Pressable
                onPress={() => setShowHandoverCamera(false)}
                style={{ marginTop: 12 }}
              >
                <Text style={{ color: colors.textSecondary, fontWeight: "700" }}>
                  Batal
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <CameraView
                ref={handoverCameraRef}
                style={{ flex: 1 }}
                facing="front"
                onCameraReady={() => setCameraReady(true)}
              />
              <View style={{ position: "absolute", top: 16, left: 16 }}>
                <Pressable
                  onPress={() => setShowHandoverCamera(false)}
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
              </View>
              <View style={{ position: "absolute", bottom: 28, left: 0, right: 0, alignItems: "center" }}>
                <Pressable
                  onPress={handleAmbilFotoWajah}
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 36,
                    backgroundColor: "rgba(255,255,255,0.3)",
                    borderWidth: 4,
                    borderColor: "#FFFFFF",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: "#FFFFFF" }} />
                </Pressable>
              </View>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const detailStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  circleBtn: {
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
    fontSize: 17,
    fontWeight: "900",
    color: colors.textPrimary,
  },
  adminBadge: {
    backgroundColor: colors.secondaryTint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  adminBadgeText: {
    fontSize: 10.5,
    fontWeight: "900",
    color: colors.primary,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingBottom: 28,
  },
  heroWrap: {
    height: 230,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: colors.surfaceSecondary,
    position: "relative",
    marginBottom: 14,
  },
  heroImage: { width: "100%", height: "100%" },
  counterPill: {
    position: "absolute",
    bottom: 10,
    right: 10,
    backgroundColor: "rgba(17,24,39,0.72)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  counterText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  badgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
  },
  pillText: { fontSize: 10.5, fontWeight: "800" },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  dateSub: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 4,
  },
  bookmarkBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  specCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 16,
  },
  specGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 14,
  },
  specItem: {
    width: "50%",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingRight: 8,
  },
  specLabel: { fontSize: 11, color: colors.textSecondary },
  specValue: { fontSize: 13, fontWeight: "800", color: colors.textPrimary, marginTop: 1 },
  sectionHeading: {
    fontSize: 15,
    fontWeight: "900",
    color: colors.textPrimary,
    marginBottom: 6,
  },
  descText: {
    fontSize: 13.5,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: 14,
  },
  adminNoteBox: {
    backgroundColor: colors.secondaryTint,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  adminNoteTitle: { fontSize: 11.5, fontWeight: "800", color: colors.primary },
  adminNoteBody: { fontSize: 13, color: colors.textPrimary, marginTop: 2 },
  reporterCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  reporterAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.secondaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  reporterInitials: { fontSize: 14, fontWeight: "900", color: colors.primary },
  reporterName: { fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  reporterSub: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  privacyCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  privacyHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  privacyTitle: { fontSize: 13, fontWeight: "800", color: colors.textPrimary },
  privacySub: { fontSize: 12, color: colors.textSecondary, marginTop: 4, lineHeight: 17 },
  secondarySmallBtn: {
    backgroundColor: colors.secondaryTint,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  secondarySmallText: { fontSize: 12, fontWeight: "800", color: colors.primary },
  handoverCard: {
    backgroundColor: "#ECFDF5",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#A7F3D0",
    marginBottom: 14,
  },
  handoverTitle: { fontSize: 13.5, fontWeight: "800", color: "#059669" },
  handoverSub: { fontSize: 12, color: "#065F46", marginTop: 3 },
  claimItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 8,
  },
  claimStatus: { fontSize: 11, fontWeight: "800", color: colors.primary },
  claimProof: { fontSize: 13, color: colors.textPrimary, marginTop: 2 },
  claimContact: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  handoverBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  handoverBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  adminPanel: { marginTop: 6 },
  adminInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    minHeight: 74,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlignVertical: "top",
  },
  miniAdminBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9999,
    alignItems: "center",
  },
  miniAdminText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  bottomBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 26 : 14,
  },
  bottomSplit: { flexDirection: "row", gap: 10 },
  rejectBtn: {
    flex: 1,
    height: 50,
    borderRadius: 9999,
    borderWidth: 1.5,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  rejectText: { fontSize: 14, fontWeight: "800", color: colors.danger },
  approveBtn: {
    flex: 1,
    height: 50,
    borderRadius: 9999,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  approveText: { fontSize: 14, fontWeight: "800", color: "#FFFFFF" },
  fullBottomBtn: {
    height: 50,
    borderRadius: 9999,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  sheetPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 14,
    padding: 10,
    marginBottom: 14,
  },
  sheetThumb: { width: 52, height: 52, borderRadius: 12 },
  sheetBarangName: { fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  sheetBarangLoc: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  sheetLabel: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.textPrimary,
    marginBottom: 6,
  },
  sheetTextArea: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    minHeight: 88,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlignVertical: "top",
    marginBottom: 14,
  },
  sheetInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
    color: colors.textPrimary,
    marginBottom: 8,
  },
  emptyCenter: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  emptyTitle: { fontSize: 17, fontWeight: "900", color: colors.textPrimary, marginTop: 10 },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: "center", marginTop: 4, marginBottom: 16 },
  primaryPillBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 9999,
  },
  primaryPillText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(17,24,39,0.65)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: colors.textPrimary },
  modalNote: { fontSize: 11.5, color: colors.textSecondary },
});

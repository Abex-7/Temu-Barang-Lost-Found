import React, { useState, useEffect } from "react";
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
} from "react-native";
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
import { getVerifikasiBadgeStyle } from "../admin/index";
import { Barang, StatusVerifikasi } from "../../types/barang";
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

  useEffect(() => {
    const muat = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await muatDetailBarang(id);
        setBarang(data);
        setCatatanAdmin(data.catatan_admin ?? "");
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
    </View>
  );
}

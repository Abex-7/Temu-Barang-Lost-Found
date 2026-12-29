import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Modal,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import CachedBarangImage from "../../components/CachedBarangImage";
import Loading from "../../components/Loading";
import ErrorMessage from "../../components/ErrorMessage";
import AdminBottomNav from "../../components/AdminBottomNav";
import AppModal, { AppModalTone } from "../../components/AppModal";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import {
  muatBarangAdmin,
  muatRingkasanVerifikasiAdmin,
  getGambarBarangAman,
  RingkasanVerifikasiAdmin,
} from "../../services/barangService";
import {
  ambilSignedUrlFotoWajah,
  muatDaftarSengketaAdmin,
  tandaiSengketaSelesaiAdmin,
} from "../../services/klaimService";
import { Barang, SengketaKlaim, StatusVerifikasi } from "../../types/barang";
import { colors } from "../../styles/styles";

/** Dipertahankan untuk kompatibilitas import di komponen lain. */
export function getVerifikasiBadgeStyle(status?: StatusVerifikasi) {
  switch (status) {
    case "Disetujui":
      return {
        bg: "#ECFDF5",
        border: "#A7F3D0",
        text: "#059669",
        icon: "checkmark-circle" as const,
      };
    case "Diproses":
      return {
        bg: "#EFF6FF",
        border: "#BFDBFE",
        text: "#2563EB",
        icon: "sync-circle" as const,
      };
    case "Ditolak":
      return {
        bg: "#FEF2F2",
        border: "#FECACA",
        text: "#DC2626",
        icon: "close-circle" as const,
      };
    case "Selesai":
      return {
        bg: "#F3F4F6",
        border: "#D1D5DB",
        text: "#374151",
        icon: "checkmark-done-circle" as const,
      };
    case "Menunggu":
    default:
      return {
        bg: "#FFFBEB",
        border: "#FDE68A",
        text: "#D97706",
        icon: "time" as const,
      };
  }
}

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { isAdmin, loading: authLoading } = useAuth();
  const { unreadCount } = useNotifications();

  const [ringkasan, setRingkasan] = useState<RingkasanVerifikasiAdmin>({
    total: 0,
    menunggu: 0,
    diproses: 0,
    disetujui: 0,
    ditolak: 0,
    selesai: 0,
  });
  const [userCount, setUserCount] = useState<number>(0);
  const [pendingReports, setPendingReports] = useState<Barang[]>([]);
  const [sengketaList, setSengketaList] = useState<SengketaKlaim[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [signedFotoUrl, setSignedFotoUrl] = useState<string | null>(null);
  const [showFotoModal, setShowFotoModal] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    title: string;
    message: string;
    tone: AppModalTone;
  }>({ visible: false, title: "", message: "", tone: "info" });

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.replace("/");
    }
  }, [authLoading, isAdmin, router]);

  const muatDashboard = useCallback(
    async (isRefresh = false) => {
      if (!isAdmin) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const [summary, pendingRes, sengketaRes, profileCountRes] =
          await Promise.all([
            muatRingkasanVerifikasiAdmin(),
            muatBarangAdmin({
              statusVerifikasi: "Menunggu",
              page: 0,
              pageSize: 5,
            }),
            muatDaftarSengketaAdmin().catch(() => [] as SengketaKlaim[]),
            isSupabaseConfigured
              ? supabase
                  .from("profiles")
                  .select("*", { count: "exact", head: true })
              : Promise.resolve({ count: 0 }),
          ]);

        setRingkasan(summary);
        setPendingReports(pendingRes.data);
        setSengketaList(sengketaRes);
        setUserCount(profileCountRes.count ?? 0);
      } catch (e) {
        if (!isRefresh) {
          setError(
            e instanceof Error ? e.message : "Gagal memuat Dashboard Admin."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    muatDashboard(false);
  }, [muatDashboard]);

  const handleLihatFotoWajah = async (path?: string | null) => {
    if (!path) return;
    try {
      const url = await ambilSignedUrlFotoWajah(path, 60);
      setSignedFotoUrl(url);
      setShowFotoModal(true);
    } catch (err) {
      setFeedback({
        visible: true,
        title: "Gagal Membuka Foto",
        message:
          err instanceof Error
            ? err.message
            : "Tidak dapat membuat signed URL.",
        tone: "danger",
      });
    }
  };

  const handleSelesaikanSengketa = async (sengketaId: string) => {
    setProcessingId(sengketaId);
    try {
      const updated = await tandaiSengketaSelesaiAdmin(sengketaId);
      setSengketaList((prev) =>
        prev.map((item) =>
          item.id === sengketaId ? { ...item, ...updated } : item
        )
      );
      setFeedback({
        visible: true,
        title: "Sengketa Diselesaikan",
        message: "Laporan sengketa telah ditandai selesai.",
        tone: "success",
      });
    } catch (err) {
      setFeedback({
        visible: true,
        title: "Gagal Memperbarui",
        message:
          err instanceof Error
            ? err.message
            : "Tidak dapat menyelesaikan sengketa.",
        tone: "danger",
      });
    } finally {
      setProcessingId(null);
    }
  };

  if (authLoading || !isAdmin) {
    return (
      <SafeAreaView style={adminStyles.safe} edges={["top"]}>
        <Loading pesan="Memverifikasi hak akses Admin..." />
      </SafeAreaView>
    );
  }

  const laporanAktif = ringkasan.diproses + ringkasan.disetujui;

  return (
    <SafeAreaView style={adminStyles.safe} edges={["top"]}>
      {/* Header */}
      <View style={adminStyles.header}>
        <Text style={adminStyles.title}>Dashboard Admin</Text>
        <Pressable
          onPress={() => router.push("/notifikasi" as any)}
          style={adminStyles.bellBtn}
          hitSlop={8}
        >
          <Ionicons
            name="notifications-outline"
            size={20}
            color={colors.textPrimary}
          />
          {unreadCount > 0 ? <View style={adminStyles.unreadDot} /> : null}
        </Pressable>
      </View>

      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat ringkasan Admin..." />
        </View>
      ) : error ? (
        <View style={{ flex: 1 }}>
          <ErrorMessage pesan={error} onUlangi={() => muatDashboard(false)} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={adminStyles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => muatDashboard(true)}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          {/* 1. Dark Summary Card (Sesuai 16_admin_dashboard.png) */}
          <View style={adminStyles.heroCard}>
            <View style={adminStyles.adminBadge}>
              <Text style={adminStyles.adminBadgeText}>ADMIN</Text>
            </View>
            <Text style={adminStyles.heroTitle}>Ringkasan laporan</Text>
            <Text style={adminStyles.heroSub}>
              Kelola laporan barang dan aktivitas pengguna kampus.
            </Text>
          </View>

          {/* 2. 2x2 KPI Grid */}
          <View style={adminStyles.kpiGrid}>
            <Pressable
              style={adminStyles.kpiCard}
              onPress={() => router.push("/admin/laporan" as any)}
            >
              <Ionicons name="flag-outline" size={18} color={colors.primary} />
              <Text style={adminStyles.kpiValue}>
                {ringkasan.total.toLocaleString("id-ID")}
              </Text>
              <Text style={adminStyles.kpiLabel}>Total laporan</Text>
            </Pressable>

            <Pressable
              style={adminStyles.kpiCard}
              onPress={() =>
                router.push({
                  pathname: "/admin/laporan" as any,
                  params: { filter: "Review" },
                })
              }
            >
              <Ionicons name="time-outline" size={18} color="#D97706" />
              <Text style={adminStyles.kpiValue}>
                {ringkasan.menunggu.toLocaleString("id-ID")}
              </Text>
              <Text style={adminStyles.kpiLabel}>Menunggu review</Text>
            </Pressable>

            <Pressable
              style={adminStyles.kpiCard}
              onPress={() =>
                router.push({
                  pathname: "/admin/laporan" as any,
                  params: { filter: "Aktif" },
                })
              }
            >
              <Ionicons name="checkmark-outline" size={18} color="#059669" />
              <Text style={adminStyles.kpiValue}>
                {laporanAktif.toLocaleString("id-ID")}
              </Text>
              <Text style={adminStyles.kpiLabel}>Laporan aktif</Text>
            </Pressable>

            <Pressable
              style={adminStyles.kpiCard}
              onPress={() => router.push("/admin/pengguna" as any)}
            >
              <Ionicons name="people-outline" size={18} color={colors.primary} />
              <Text style={adminStyles.kpiValue}>
                {userCount.toLocaleString("id-ID")}
              </Text>
              <Text style={adminStyles.kpiLabel}>Pengguna terdaftar</Text>
            </Pressable>
          </View>

          {/* 3. Perlu Ditinjau */}
          <View style={adminStyles.sectionRow}>
            <Text style={adminStyles.sectionTitle}>Perlu ditinjau</Text>
            <Pressable
              onPress={() => router.push("/admin/laporan" as any)}
              hitSlop={8}
            >
              <Text style={adminStyles.seeAll}>Lihat semua</Text>
            </Pressable>
          </View>

          {pendingReports.length === 0 ? (
            <View style={adminStyles.emptyCard}>
              <Ionicons
                name="checkmark-done-circle-outline"
                size={26}
                color="#059669"
              />
              <Text style={adminStyles.emptyTitle}>Semua Laporan Sudah Ditinjau</Text>
            </View>
          ) : (
            pendingReports.map((item) => (
              <Pressable
                key={item.id}
                onPress={() =>
                  router.push({ pathname: "/barang/[id]", params: { id: item.id } })
                }
                style={adminStyles.reviewCard}
              >
                <View style={adminStyles.thumbWrap}>
                  <CachedBarangImage
                    uri={getGambarBarangAman(item)}
                    label={item.nama}
                    style={adminStyles.thumb}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={adminStyles.reviewBadge}>
                    <Text style={adminStyles.reviewBadgeText}>REVIEW</Text>
                  </View>
                  <Text style={adminStyles.cardTitle} numberOfLines={1}>
                    {item.nama}
                  </Text>
                  <Text style={adminStyles.cardMeta} numberOfLines={1}>
                    {item.lokasi} • {item.kategori}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textMuted}
                />
              </Pressable>
            ))
          )}

          {/* 4. Sengketa Klaim */}
          {sengketaList.length > 0 ? (
            <View style={{ marginTop: 14 }}>
              <Text style={[adminStyles.sectionTitle, { marginBottom: 10 }]}>
                Sengketa Klaim ({sengketaList.length})
              </Text>
              {sengketaList.map((item) => {
                const terbuka = item.status === "Terbuka";
                return (
                  <View key={item.id} style={adminStyles.disputeCard}>
                    <View style={adminStyles.disputeTop}>
                      <Text style={adminStyles.cardTitle} numberOfLines={1}>
                        {item.barang?.nama || "Laporan Barang"}
                      </Text>
                      <View
                        style={[
                          adminStyles.disputeBadge,
                          {
                            backgroundColor: terbuka ? "#FEF2F2" : "#ECFDF5",
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: "800",
                            color: terbuka ? "#DC2626" : "#059669",
                          }}
                        >
                          {item.status.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <Text style={adminStyles.disputeBody}>{item.alasan}</Text>
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                      {item.klaim_disetujui?.foto_wajah_path ? (
                        <Pressable
                          onPress={() =>
                            handleLihatFotoWajah(
                              item.klaim_disetujui?.foto_wajah_path
                            )
                          }
                          style={adminStyles.smallSecondaryBtn}
                        >
                          <Text style={adminStyles.smallSecondaryText}>
                            Foto Penerima
                          </Text>
                        </Pressable>
                      ) : null}
                      {terbuka ? (
                        <Pressable
                          onPress={() => handleSelesaikanSengketa(item.id)}
                          disabled={processingId === item.id}
                          style={adminStyles.smallPrimaryBtn}
                        >
                          {processingId === item.id ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={adminStyles.smallPrimaryText}>
                              Tandai Selesai
                            </Text>
                          )}
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      )}

      <AdminBottomNav active="dashboard" />

      {/* Modal Signed Foto Penerima */}
      <Modal
        visible={showFotoModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowFotoModal(false);
          setSignedFotoUrl(null);
        }}
      >
        <View style={adminStyles.modalOverlay}>
          <View style={adminStyles.modalCard}>
            <View style={adminStyles.modalHeader}>
              <Text style={adminStyles.modalTitle}>Foto Penerima Barang</Text>
              <Pressable
                onPress={() => {
                  setShowFotoModal(false);
                  setSignedFotoUrl(null);
                }}
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>
            {signedFotoUrl ? (
              <CachedBarangImage
                uri={signedFotoUrl}
                cachePolicy="none"
                contentFit="contain"
                style={{
                  width: "100%",
                  height: 300,
                  borderRadius: 12,
                  backgroundColor: "#000000",
                }}
              />
            ) : null}
          </View>
        </View>
      </Modal>

      <AppModal
        visible={feedback.visible}
        onClose={() => setFeedback((p) => ({ ...p, visible: false }))}
        title={feedback.title}
        message={feedback.message}
        tone={feedback.tone}
      />
    </SafeAreaView>
  );
}

const adminStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  title: { fontSize: 21, fontWeight: "900", color: colors.textPrimary },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  unreadDot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  scroll: { paddingHorizontal: 16, paddingBottom: 28 },
  heroCard: {
    backgroundColor: colors.darkHero,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
  },
  adminBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.secondaryTint,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 9999,
    marginBottom: 8,
  },
  adminBadgeText: {
    fontSize: 10,
    fontWeight: "900",
    color: colors.primary,
    letterSpacing: 0.5,
  },
  heroTitle: { fontSize: 20, fontWeight: "900", color: "#FFFFFF" },
  heroSub: {
    fontSize: 12.5,
    color: "rgba(255,255,255,0.72)",
    marginTop: 4,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
    marginBottom: 18,
  },
  kpiCard: {
    width: "48.5%",
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 4,
  },
  kpiValue: { fontSize: 22, fontWeight: "900", color: colors.textPrimary, marginTop: 4 },
  kpiLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: "900", color: colors.textPrimary },
  seeAll: { fontSize: 12.5, fontWeight: "800", color: colors.primary },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 6,
  },
  emptyTitle: { fontSize: 13.5, fontWeight: "800", color: colors.textPrimary },
  reviewCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  thumbWrap: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.surfaceSecondary,
    overflow: "hidden",
  },
  thumb: { width: "100%", height: "100%" },
  reviewBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
    marginBottom: 4,
  },
  reviewBadgeText: { fontSize: 9.5, fontWeight: "800", color: "#2563EB" },
  cardTitle: { fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  cardMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  disputeCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  disputeTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  disputeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  disputeBody: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 6,
  },
  smallSecondaryBtn: {
    backgroundColor: colors.secondaryTint,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  smallSecondaryText: { fontSize: 12, fontWeight: "800", color: colors.primary },
  smallPrimaryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  smallPrimaryText: { fontSize: 12, fontWeight: "800", color: "#FFFFFF" },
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
});

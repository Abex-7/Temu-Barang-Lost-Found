import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Logo from "../../components/Logo";
import CachedBarangImage from "../../components/CachedBarangImage";
import Loading from "../../components/Loading";
import ErrorMessage from "../../components/ErrorMessage";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import {
  ambilSignedUrlFotoWajah,
  muatDaftarSengketaAdmin,
  tandaiSengketaSelesaiAdmin,
} from "../../services/klaimService";
import { SengketaKlaim, StatusVerifikasi } from "../../types/barang";
import { styles, colors } from "../../styles/styles";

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

  const [sengketaList, setSengketaList] = useState<SengketaKlaim[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [signedFotoUrl, setSignedFotoUrl] = useState<string | null>(null);
  const [showFotoModal, setShowFotoModal] = useState<boolean>(false);

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.replace("/");
    }
  }, [authLoading, isAdmin, router]);

  const muatData = useCallback(async (isRefresh: boolean = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await muatDaftarSengketaAdmin();
      setSengketaList(data);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Gagal memuat daftar sengketa."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      muatData(false);
    }
  }, [isAdmin, muatData]);

  const handleLihatBuktiWajah = async (fotoPath?: string | null) => {
    if (!fotoPath) {
      Alert.alert("Tidak Ada Foto", "Foto bukti serah-terima tidak tersedia.");
      return;
    }
    try {
      const url = await ambilSignedUrlFotoWajah(fotoPath, 60);
      setSignedFotoUrl(url);
      setShowFotoModal(true);
    } catch (err) {
      Alert.alert(
        "Gagal Membuka Foto",
        err instanceof Error ? err.message : "Tidak dapat membuat signed URL."
      );
    }
  };

  const handleTandaiSelesai = async (sengketaId: string) => {
    setProcessingId(sengketaId);
    try {
      const updated = await tandaiSengketaSelesaiAdmin(sengketaId);
      setSengketaList((prev) =>
        prev.map((item) =>
          item.id === sengketaId ? { ...item, ...updated } : item
        )
      );
    } catch (err) {
      Alert.alert(
        "Gagal Memperbarui",
        err instanceof Error ? err.message : "Tidak dapat menandai sengketa selesai."
      );
    } finally {
      setProcessingId(null);
    }
  };

  if (authLoading || !isAdmin) {
    return <Loading pesan="Memverifikasi akses Admin..." />;
  }

  const jumlahTerbuka = sengketaList.filter((s) => s.status === "Terbuka").length;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Logo variant="full" size="medium" />

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable
              onPress={() => router.push("/notifikasi" as any)}
              hitSlop={8}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: colors.secondaryTint,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name="notifications-outline"
                size={20}
                color={colors.primary}
              />
              {unreadCount > 0 && (
                <View
                  style={{
                    position: "absolute",
                    top: 6,
                    right: 6,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: colors.danger,
                  }}
                />
              )}
            </Pressable>

            <Pressable
              onPress={() => router.replace("/")}
              style={{
                backgroundColor: colors.surfaceSecondary,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 9999,
              }}
            >
              <Text
                style={{ fontSize: 12, fontWeight: "700", color: colors.textPrimary }}
              >
                Beranda
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={{ marginTop: 10 }}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: colors.textPrimary }}>
            Inbox Sengketa Klaim
          </Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
            Laporan dari pemilik asli yang barangnya diklaim pihak lain ({jumlahTerbuka} terbuka).
          </Text>
        </View>
      </View>

      {loading ? (
        <Loading pesan="Memuat laporan sengketa..." />
      ) : error ? (
        <ErrorMessage pesan={error} onUlangi={() => muatData(false)} />
      ) : (
        <FlatList
          data={sengketaList}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => muatData(true)}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={{ padding: 32, alignItems: "center", gap: 8 }}>
              <Ionicons
                name="shield-checkmark-outline"
                size={42}
                color={colors.textMuted}
              />
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.textPrimary }}>
                Belum Ada Laporan Sengketa
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: colors.textSecondary,
                  textAlign: "center",
                }}
              >
                Admin hanya menerima laporan jika ada pemilik asli yang barangnya diklaim orang lain.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isSelesai = item.status === "Selesai";
            return (
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 16,
                  padding: 14,
                  borderWidth: 1,
                  borderColor: colors.borderLight,
                  gap: 8,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: "800",
                      color: colors.textPrimary,
                      flex: 1,
                    }}
                  >
                    {item.barang?.nama || "Barang"}
                  </Text>
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 9999,
                      backgroundColor: isSelesai ? "#ECFDF5" : "#FEF2F2",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "800",
                        color: isSelesai ? "#059669" : "#DC2626",
                      }}
                    >
                      {item.status}
                    </Text>
                  </View>
                </View>

                <Text style={{ fontSize: 13, color: colors.textPrimary }}>
                  Alasan: {item.alasan}
                </Text>

                {!!item.kontak_pelapor_sengketa && (
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    Kontak Pelapor Sengketa: {item.kontak_pelapor_sengketa}
                  </Text>
                )}

                {!!item.barang?.kontak && (
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    Kontak Penemu/Pos: {item.barang.kontak}
                  </Text>
                )}

                <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                  <Pressable
                    onPress={() =>
                      handleLihatBuktiWajah(item.barang?.foto_serah_terima_path)
                    }
                    style={{
                      flex: 1,
                      paddingVertical: 10,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: colors.primary,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "800",
                        color: colors.primary,
                      }}
                    >
                      Lihat Foto Pengklaim
                    </Text>
                  </Pressable>

                  {!isSelesai && (
                    <Pressable
                      onPress={() => handleTandaiSelesai(item.id)}
                      disabled={processingId === item.id}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: "#059669",
                        alignItems: "center",
                      }}
                    >
                      {processingId === item.id ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: "#FFFFFF",
                          }}
                        >
                          Tandai Selesai
                        </Text>
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}

      <Modal
        visible={showFotoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFotoModal(false)}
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
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text
                style={{ fontSize: 14, fontWeight: "800", color: colors.textPrimary }}
              >
                Bukti Foto Wajah Pengklaim (Privat)
              </Text>
              <Pressable onPress={() => setShowFotoModal(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>
            {signedFotoUrl && (
              <CachedBarangImage
                uri={signedFotoUrl}
                label="Bukti Serah-Terima"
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
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

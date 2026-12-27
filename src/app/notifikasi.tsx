import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  Platform,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import * as Clipboard from "expo-clipboard";
import { colors } from "../styles/styles";
import { useAuth } from "../context/AuthContext";
import {
  useNotifications,
  InboxNotificationItem,
} from "../context/NotificationContext";
import {
  kirimNotifikasiLokalInstan,
  jadwalkanNotifikasiLokalTertunda,
  batalkanNotifikasiTerjadwal,
  getExpoProjectId,
} from "../services/notificationService";
import {
  muatDaftarBarang,
  muatLaporanPengguna,
} from "../services/barangService";

type FilterNotif = "Semua" | "Belum Dibaca";

function formatWaktuRelatif(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getNotifIcon(item: InboxNotificationItem) {
  switch (item.statusVerifikasi) {
    case "Disetujui":
      return { name: "checkmark-circle" as const, color: "#059669", bg: "#ECFDF5" };
    case "Ditolak":
      return { name: "close-circle" as const, color: "#DC2626", bg: "#FEF2F2" };
    case "Diproses":
      return { name: "sync-circle" as const, color: "#2563EB", bg: "#EFF6FF" };
    case "Selesai":
      return { name: "checkmark-done-circle" as const, color: "#374151", bg: "#F3F4F6" };
    default:
      return item.type === "new_report"
        ? { name: "megaphone" as const, color: colors.primary, bg: colors.secondaryTint }
        : { name: "notifications" as const, color: "#D97706", bg: "#FFFBEB" };
  }
}

export default function NotifikasiScreen() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const {
    expoPushToken,
    permissionStatus,
    tokenError,
    savedToSupabase,
    registeringToken,
    lastScheduledId,
    notifications,
    unreadCount,
    inboxLoading,
    setLastScheduledId,
    registerToken,
    refreshInbox,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  const [filter, setFilter] = useState<FilterNotif>("Semua");
  const [showPushSettings, setShowPushSettings] = useState<boolean>(false);
  const [sampleReportId, setSampleReportId] = useState<string>("");
  const [busyLocal, setBusyLocal] = useState<boolean>(false);

  const projectId = getExpoProjectId();

  useEffect(() => {
    const ambilSampleId = async () => {
      try {
        if (isAdmin) {
          const all = await muatDaftarBarang(1);
          if (all[0]?.id) setSampleReportId(all[0].id);
        } else if (user?.id) {
          const own = await muatLaporanPengguna(user.id);
          if (own[0]?.id) {
            setSampleReportId(own[0].id);
          } else {
            const all = await muatDaftarBarang(1);
            if (all[0]?.id) setSampleReportId(all[0].id);
          }
        }
      } catch {
        // Abaikan jika belum ada data
      }
    };
    ambilSampleId();
  }, [isAdmin, user?.id]);

  const kembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(isAdmin ? ("/admin" as any) : "/");
    }
  };
  const handleTapNotifikasi = (item: InboxNotificationItem) => {
    markAsRead(item.id);
    if (item.reportId) {
      router.push({ pathname: "/barang/[id]", params: { id: item.reportId } });
    }
  };

  // Pendaftaran Token
  const handleDaftarToken = async () => {
    const res = await registerToken();
    if (res.token) {
      Alert.alert(
        "Push Notification Aktif",
        res.savedToSupabase
          ? "Perangkat berhasil terdaftar untuk menerima notifikasi real-time."
          : "Expo Push Token berhasil diperoleh."
      );
    } else if (res.error) {
      Alert.alert("Pengaturan Push", res.error);
    }
  };

  const handleSalinToken = async () => {
    if (!expoPushToken) return;
    await Clipboard.setStringAsync(expoPushToken);
    Alert.alert("Disalin", "Expo Push Token berhasil disalin ke clipboard.");
  };

  const handleNotifikasiInstan = async () => {
    setBusyLocal(true);
    try {
      const payloadId = sampleReportId || undefined;
      await kirimNotifikasiLokalInstan({
        title: isAdmin ? "Laporan Kehilangan Baru" : "Laporan Berhasil Dikirim",
        body: isAdmin
          ? "Ada laporan baru yang perlu diperiksa dan diverifikasi."
          : "Laporan barang Anda telah diterima dan sedang menunggu verifikasi Admin.",
        channelId: isAdmin ? "laporan-baru" : "status-laporan",
        data: {
          type: isAdmin ? "new_report" : "report_update",
          ...(payloadId ? { reportId: payloadId } : {}),
        },
      });
      Alert.alert("Terkirim", "Notifikasi lokal instan telah dikirim.");
    } catch (err) {
      Alert.alert(
        "Gagal",
        err instanceof Error ? err.message : "Gagal mengirim notifikasi lokal."
      );
    } finally {
      setBusyLocal(false);
    }
  };

  const handleNotifikasiTertunda = async () => {
    setBusyLocal(true);
    try {
      const id = await jadwalkanNotifikasiLokalTertunda({
        title: "Pengingat Temu Barang UMM",
        body: "Periksa pembaruan status verifikasi laporan Anda di aplikasi.",
        seconds: 5,
        channelId: "default",
        data: {
          type: "reminder",
          ...(sampleReportId ? { reportId: sampleReportId } : {}),
        },
      });
      setLastScheduledId(id);
      Alert.alert(
        "Dijadwalkan (5 Detik)",
        "Notifikasi akan muncul dalam 5 detik."
      );
    } catch (err) {
      Alert.alert(
        "Gagal Menjadwalkan",
        err instanceof Error ? err.message : "Tidak dapat menjadwalkan notifikasi."
      );
    } finally {
      setBusyLocal(false);
    }
  };

  const handleBatalkanTerjadwal = async () => {
    if (!lastScheduledId) return;
    setBusyLocal(true);
    try {
      await batalkanNotifikasiTerjadwal(lastScheduledId);
      setLastScheduledId(null);
      Alert.alert("Dibatalkan", "Notifikasi terjadwal berhasil dibatalkan.");
    } catch (err) {
      Alert.alert(
        "Gagal Membatalkan",
        err instanceof Error ? err.message : "Terjadi kesalahan."
      );
    } finally {
      setBusyLocal(false);
    }
  };

  const filteredList =
    filter === "Belum Dibaca"
      ? notifications.filter((n) => !n.read)
      : notifications;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      {/* Header Bersih */}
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
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable
            onPress={kembali}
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
          <View>
            <Text
              style={{
                fontSize: 17,
                fontWeight: "800",
                color: colors.textPrimary,
              }}
            >
              Notifikasi
            </Text>
            <Text style={{ fontSize: 11, color: colors.textMuted }}>
              {unreadCount > 0
                ? `${unreadCount} belum dibaca`
                : "Semua sudah dibaca"}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {unreadCount > 0 && (
            <Pressable
              onPress={markAllAsRead}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 9999,
                backgroundColor: colors.secondaryTint,
              }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: colors.primary,
                }}
              >
                Tandai Dibaca
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => setShowPushSettings((prev) => !prev)}
            hitSlop={8}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: showPushSettings
                ? colors.primary
                : colors.surfaceSecondary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name="settings-outline"
              size={18}
              color={showPushSettings ? "#FFFFFF" : colors.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      {/* Filter Pills */}
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 10,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderLight,
        }}
      >
        {(["Semua", "Belum Dibaca"] as FilterNotif[]).map((tab) => {
          const active = filter === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setFilter(tab)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 9999,
                backgroundColor: active ? colors.primary : colors.surfaceSecondary,
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? "#FFFFFF" : colors.textSecondary,
                }}
              >
                {tab === "Belum Dibaca" && unreadCount > 0
                  ? `Belum Dibaca (${unreadCount})`
                  : tab}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={inboxLoading}
            onRefresh={refreshInbox}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* Panel Pengaturan & Uji Push Notification (Collapsible untuk Demo Modul 6) */}
        {showPushSettings && (
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 16,
              padding: 14,
              borderWidth: 1,
              borderColor: colors.secondaryTintBorder,
              gap: 10,
              marginBottom: 4,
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
                  fontSize: 13,
                  fontWeight: "800",
                  color: colors.primary,
                }}
              >
                Pengaturan &amp; Uji Push Notification
              </Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textMuted }}>
                Izin: {permissionStatus}
              </Text>
            </View>

            <Text style={{ fontSize: 11, color: colors.textSecondary }}>
              Perangkat: {Device.isDevice ? "Fisik" : "Emulator/Web"} • Project ID:{" "}
              {projectId ? "Terkonfigurasi" : "-"} • Token:{" "}
              {savedToSupabase ? "Tersimpan" : expoPushToken ? "Lokal" : "Belum"}
            </Text>

            {tokenError ? (
              <Text style={{ fontSize: 11, color: "#D97706" }}>{tokenError}</Text>
            ) : null}

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Pressable
                onPress={handleDaftarToken}
                disabled={registeringToken || Platform.OS === "web"}
                style={{
                  backgroundColor: colors.primary,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 9999,
                }}
              >
                {registeringToken ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>
                    Sinkronkan Token
                  </Text>
                )}
              </Pressable>

              {expoPushToken && (
                <Pressable
                  onPress={handleSalinToken}
                  style={{
                    backgroundColor: colors.secondaryTint,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 9999,
                  }}
                >
                  <Text style={{ color: colors.primary, fontSize: 11, fontWeight: "700" }}>
                    Salin Token
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={handleNotifikasiInstan}
                disabled={busyLocal || Platform.OS === "web"}
                style={{
                  backgroundColor: colors.surfaceSecondary,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 9999,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: colors.textPrimary, fontSize: 11, fontWeight: "700" }}>
                  Uji Instan
                </Text>
              </Pressable>

              <Pressable
                onPress={handleNotifikasiTertunda}
                disabled={busyLocal || Platform.OS === "web"}
                style={{
                  backgroundColor: colors.surfaceSecondary,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 9999,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: colors.textPrimary, fontSize: 11, fontWeight: "700" }}>
                  Uji 5 Detik
                </Text>
              </Pressable>

              {lastScheduledId && (
                <Pressable
                  onPress={handleBatalkanTerjadwal}
                  disabled={busyLocal}
                  style={{
                    backgroundColor: "#FEF2F2",
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 9999,
                    borderWidth: 1,
                    borderColor: "#FECACA",
                  }}
                >
                  <Text style={{ color: "#DC2626", fontSize: 11, fontWeight: "700" }}>
                    Batalkan
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* Daftar Inbox Notifikasi */}
        {inboxLoading && filteredList.length === 0 ? (
          <View style={{ paddingVertical: 48, alignItems: "center" }}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={{ marginTop: 10, fontSize: 13, color: colors.textMuted }}>
              Memuat notifikasi...
            </Text>
          </View>
        ) : filteredList.length === 0 ? (
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 18,
              padding: 32,
              alignItems: "center",
              borderWidth: 1,
              borderColor: colors.borderLight,
              marginTop: 12,
            }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: colors.secondaryTint,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 12,
              }}
            >
              <Ionicons
                name="notifications-off-outline"
                size={26}
                color={colors.primary}
              />
            </View>
            <Text
              style={{
                fontSize: 15,
                fontWeight: "800",
                color: colors.textPrimary,
              }}
            >
              {filter === "Belum Dibaca"
                ? "Tidak Ada Notifikasi Belum Dibaca"
                : "Belum Ada Notifikasi"}
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: colors.textMuted,
                textAlign: "center",
                marginTop: 4,
              }}
            >
              {isAdmin
                ? "Laporan baru dari pengguna akan muncul otomatis di sini."
                : "Pembaruan status laporan Anda akan muncul otomatis di sini."}
            </Text>
          </View>
        ) : (
          filteredList.map((item) => {
            const icon = getNotifIcon(item);
            return (
              <Pressable
                key={item.id}
                onPress={() => handleTapNotifikasi(item)}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 12,
                  backgroundColor: item.read ? colors.surface : "#FFF9FA",
                  borderRadius: 16,
                  padding: 14,
                  borderWidth: 1,
                  borderColor: item.read
                    ? colors.borderLight
                    : colors.secondaryTintBorder,
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: icon.bg,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={icon.name} size={20} color={icon.color} />
                </View>

                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight: item.read ? "700" : "800",
                        color: colors.textPrimary,
                      }}
                    >
                      {item.title}
                    </Text>
                    {!item.read && (
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: colors.primary,
                        }}
                      />
                    )}
                  </View>

                  <Text
                    numberOfLines={2}
                    style={{
                      fontSize: 12,
                      color: colors.textSecondary,
                      marginTop: 3,
                      lineHeight: 17,
                    }}
                  >
                    {item.body}
                  </Text>

                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.textMuted,
                      marginTop: 6,
                    }}
                  >
                    {formatWaktuRelatif(item.createdAt)}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

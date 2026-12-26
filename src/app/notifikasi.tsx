import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import * as Clipboard from "expo-clipboard";
import { colors } from "../styles/styles";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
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

export default function NotifikasiScreen() {
  const router = useRouter();
  const { user, role, isAdmin } = useAuth();
  const {
    expoPushToken,
    permissionStatus,
    tokenError,
    savedToSupabase,
    registeringToken,
    lastScheduledId,
    lastNotification,
    setLastScheduledId,
    registerToken,
  } = useNotifications();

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
  // Pendaftaran Token
  const handleDaftarToken = async () => {
    const res = await registerToken();
    if (res.token) {
      Alert.alert(
        "Token Push Berhasil Diperoleh",
        res.savedToSupabase
          ? "Expo Push Token berhasil diambil dan disimpan ke Supabase."
          : "Expo Push Token berhasil diambil (siap dipakai untuk uji Expo Push Tool)."
      );
    } else if (res.error) {
      Alert.alert("Pendaftaran Token", res.error);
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
      if (isAdmin) {
        await kirimNotifikasiLokalInstan({
          title: "Laporan Kehilangan Baru",
          body: "Ada pengguna yang mengirim laporan kehilangan barang. Ketuk untuk memeriksa laporan.",
          channelId: "laporan-baru",
          data: {
            type: "new_report",
            ...(payloadId ? { reportId: payloadId } : {}),
          },
        });
      } else {
        await kirimNotifikasiLokalInstan({
          title: "Laporan Berhasil Dikirim",
          body: "Laporan barang kamu berhasil dikirim dan menunggu pemeriksaan Admin.",
          channelId: "status-laporan",
          data: {
            type: "report_update",
            ...(payloadId ? { reportId: payloadId } : {}),
          },
        });
      }
    } catch (err) {
      Alert.alert(
        "Gagal Memicu Notifikasi",
        err instanceof Error ? err.message : "Periksa izin notifikasi perangkat."
      );
    } finally {
      setBusyLocal(false);
    }
  };

  const handleJadwalkanNotifikasi = async () => {
    setBusyLocal(true);
    try {
      const payloadId = sampleReportId || undefined;
      const id = await jadwalkanNotifikasiLokalTertunda({
        title: isAdmin
          ? "Pengingat Moderasi Admin"
          : "Pengingat Cek Status Laporan",
        body: isAdmin
          ? "Periksa antrean laporan barang hilang & temuan yang masih menunggu verifikasi."
          : "Yuk cek perkembangan terbaru laporan barang kamu di aplikasi Temu Barang!",
        seconds: 5,
        channelId: isAdmin ? "laporan-baru" : "status-laporan",
        data: {
          type: isAdmin ? "new_report" : "report_update",
          ...(payloadId ? { reportId: payloadId } : {}),
        },
      });
      setLastScheduledId(id);
      Alert.alert(
        "Notifikasi Dijadwalkan (5 Detik)",
        `Notifikasi akan muncul dalam 5 detik.\nID: ${id ?? "-"}\nAnda dapat membatalkannya sebelum 5 detik berakhir.`
      );
    } catch (err) {
      Alert.alert(
        "Gagal Menjadwalkan",
        err instanceof Error ? err.message : "Periksa izin notifikasi perangkat."
      );
    } finally {
      setBusyLocal(false);
    }
  };

  const handleBatalkanNotifikasi = async () => {
    if (!lastScheduledId) {
      Alert.alert("Tidak Ada Jadwal", "Belum ada notifikasi terjadwal yang aktif.");
      return;
    }
    try {
      await batalkanNotifikasiTerjadwal(lastScheduledId);
      const canceledId = lastScheduledId;
      setLastScheduledId(null);
      Alert.alert(
        "Notifikasi Dibatalkan",
        `Notifikasi terjadwal dengan ID:\n${canceledId}\nberhasil dibatalkan.`
      );
    } catch (err) {
      Alert.alert(
        "Gagal Membatalkan",
        err instanceof Error ? err.message : "Terjadi kesalahan saat membatalkan."
      );
    }
  };

  const sampleJsonPayload = JSON.stringify(
    isAdmin
      ? {
          type: "new_report",
          reportId: sampleReportId || "<MASUKKAN_UUID_LAPORAN>",
        }
      : {
          type: "report_update",
          reportId: sampleReportId || "<MASUKKAN_UUID_LAPORAN>",
        },
    null,
    2
  );

  const handleSalinPayload = async () => {
    await Clipboard.setStringAsync(sampleJsonPayload);
    Alert.alert("Payload Disalin", "JSON Data siap ditempel di expo.dev/notifications.");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top"]}>
      {/* Header */}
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
          onPress={kembali}
          hitSlop={8}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: colors.surfaceSecondary,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: colors.borderLight,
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
          Pusat Notifikasi
        </Text>

        <View
          style={{
            backgroundColor: isAdmin ? colors.primary : colors.secondaryTint,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 9999,
          }}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "900",
              color: isAdmin ? "#FFFFFF" : colors.primary,
            }}
          >
            {role.toUpperCase()}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 50, gap: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {/* CARD 1: Pendaftaran Expo Push Token */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: 20,
            padding: 18,
            borderWidth: 1,
            borderColor: colors.borderLight,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Ionicons name="key-outline" size={20} color={colors.primary} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: colors.textPrimary }}>
              1. Pendaftaran Expo Push Token
            </Text>
          </View>

          <View style={{ gap: 6, marginBottom: 12 }}>
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
              Perangkat Fisik (`Device.isDevice`):{" "}
              <Text style={{ fontWeight: "800", color: Device.isDevice ? colors.success : colors.danger }}>
                {Device.isDevice ? "Ya (Valid)" : "Tidak (Emulator / Web)"}
              </Text>
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
              Status Izin OS:{" "}
              <Text style={{ fontWeight: "800", color: colors.textPrimary }}>
                {permissionStatus}
              </Text>
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
              Android Channel:{" "}
              <Text style={{ fontWeight: "800", color: colors.textPrimary }}>
                {Platform.OS === "android"
                  ? "default, laporan-baru, status-laporan (MAX)"
                  : `Platform ${Platform.OS}`}
              </Text>
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
              Project ID:{" "}
              <Text style={{ fontWeight: "700", color: colors.textPrimary }}>
                {projectId ?? "Default Expo Go / belum diatur di EAS"}
              </Text>
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
              Tersimpan di Supabase:{" "}
              <Text style={{ fontWeight: "800", color: savedToSupabase ? colors.success : colors.textSecondary }}>
                {savedToSupabase ? "Tersinkron ke push_tokens" : "Belum tersimpan"}
              </Text>
            </Text>
          </View>

          {tokenError && (
            <View
              style={{
                backgroundColor: "#FEF2F2",
                borderColor: "#FECACA",
                borderWidth: 1,
                borderRadius: 12,
                padding: 10,
                marginBottom: 12,
              }}
            >
              <Text style={{ fontSize: 12, color: "#B91C1C", fontWeight: "600" }}>
                {tokenError}
              </Text>
            </View>
          )}

          <View
            style={{
              backgroundColor: colors.surfaceSecondary,
              borderRadius: 12,
              padding: 12,
              borderWidth: 1,
              borderColor: colors.border,
              marginBottom: 12,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 4 }}>
              ExponentPushToken Perangkat Ini:
            </Text>
            <Text
              selectable
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: expoPushToken ? colors.primary : colors.textMuted,
              }}
            >
              {expoPushToken ?? "Belum ada token. Tekan tombol di bawah pada perangkat fisik."}
            </Text>
          </View>

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable
              onPress={handleDaftarToken}
              disabled={registeringToken}
              style={{
                flex: 1,
                backgroundColor: colors.primary,
                paddingVertical: 11,
                borderRadius: 9999,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 6,
              }}
            >
              {registeringToken ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
                  <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 13 }}>
                    Ambil Token
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable
              onPress={handleSalinToken}
              disabled={!expoPushToken}
              style={{
                backgroundColor: expoPushToken ? colors.secondaryTint : colors.surfaceSecondary,
                borderWidth: 1,
                borderColor: expoPushToken ? colors.secondaryTintBorder : colors.border,
                paddingVertical: 11,
                paddingHorizontal: 16,
                borderRadius: 9999,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 6,
              }}
            >
              <Ionicons
                name="copy-outline"
                size={16}
                color={expoPushToken ? colors.primary : colors.textMuted}
              />
              <Text
                style={{
                  color: expoPushToken ? colors.primary : colors.textMuted,
                  fontWeight: "800",
                  fontSize: 13,
                }}
              >
                Salin
              </Text>
            </Pressable>
          </View>
        </View>

        {/* CARD 2: Notifikasi Lokal & Terjadwal */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: 20,
            padding: 18,
            borderWidth: 1,
            borderColor: colors.borderLight,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <Ionicons name="alarm-outline" size={20} color={colors.primary} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: colors.textPrimary }}>
              2. Notifikasi Lokal &amp; Terjadwal
            </Text>
          </View>
          <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 14 }}>
            Uji notifikasi lokal instan, pengingat tertunda 5 detik, dan pembatalan berdasarkan notificationId.
          </Text>

          <View style={{ gap: 10 }}>
            <Pressable
              onPress={handleNotifikasiInstan}
              disabled={busyLocal}
              style={{
                backgroundColor: colors.primary,
                paddingVertical: 12,
                borderRadius: 9999,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 8,
              }}
            >
              <Ionicons name="flash-outline" size={17} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 13 }}>
                Kirim Notifikasi Lokal Instan
              </Text>
            </Pressable>

            <Pressable
              onPress={handleJadwalkanNotifikasi}
              disabled={busyLocal}
              style={{
                backgroundColor: colors.secondaryTint,
                borderWidth: 1,
                borderColor: colors.secondaryTintBorder,
                paddingVertical: 12,
                borderRadius: 9999,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 8,
              }}
            >
              <Ionicons name="time-outline" size={17} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13 }}>
                Jadwalkan Pengingat (5 Detik)
              </Text>
            </Pressable>

            <Pressable
              onPress={handleBatalkanNotifikasi}
              disabled={!lastScheduledId}
              style={{
                backgroundColor: lastScheduledId ? "#FEF2F2" : colors.surfaceSecondary,
                borderWidth: 1,
                borderColor: lastScheduledId ? "#FECACA" : colors.border,
                paddingVertical: 12,
                borderRadius: 9999,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 8,
              }}
            >
              <Ionicons
                name="close-circle-outline"
                size={17}
                color={lastScheduledId ? "#DC2626" : colors.textMuted}
              />
              <Text
                style={{
                  color: lastScheduledId ? "#DC2626" : colors.textMuted,
                  fontWeight: "800",
                  fontSize: 13,
                }}
              >
                Batalkan Notifikasi Terjadwal
              </Text>
            </Pressable>
          </View>

          {lastScheduledId && (
            <Text
              style={{
                fontSize: 11,
                color: colors.textSecondary,
                marginTop: 10,
                textAlign: "center",
              }}
            >
              ID Terjadwal Aktif: {lastScheduledId}
            </Text>
          )}
        </View>

        {/* CARD 3: Panduan Uji Remote Push (Expo Push Tool) */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: 20,
            padding: 18,
            borderWidth: 1,
            borderColor: colors.borderLight,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <Ionicons name="cloud-upload-outline" size={20} color={colors.primary} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: colors.textPrimary }}>
              3. Pengujian Remote Push (Expo Push Tool)
            </Text>
          </View>
          <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 10 }}>
            Buka https://expo.dev/notifications, tempel ExponentPushToken di atas, lalu gunakan contoh Data (JSON) sesuai role {role.toUpperCase()} berikut:
          </Text>

          <View
            style={{
              backgroundColor: "#111827",
              borderRadius: 12,
              padding: 12,
              marginBottom: 10,
            }}
          >
            <Text style={{ fontSize: 12, color: "#F9FAFB", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" }}>
              {sampleJsonPayload}
            </Text>
          </View>

          <Pressable
            onPress={handleSalinPayload}
            style={{
              backgroundColor: colors.secondaryTint,
              borderWidth: 1,
              borderColor: colors.secondaryTintBorder,
              paddingVertical: 10,
              borderRadius: 9999,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 6,
            }}
          >
            <Ionicons name="copy-outline" size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13 }}>
              Salin Payload JSON ({role.toUpperCase()})
            </Text>
          </Pressable>
        </View>

        {/* CARD 4: Log Notifikasi Terakhir (Foreground / Background / Cold-Start) */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: 20,
            padding: 18,
            borderWidth: 1,
            borderColor: colors.borderLight,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <Ionicons name="pulse-outline" size={20} color={colors.primary} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: colors.textPrimary }}>
              4. Log Penerima Notifikasi Terakhir
            </Text>
          </View>

          {lastNotification ? (
            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 12, fontWeight: "800", color: colors.primary }}>
                Sumber: {lastNotification.source.toUpperCase()} ({lastNotification.receivedAt})
              </Text>
              <Text style={{ fontSize: 13, fontWeight: "800", color: colors.textPrimary }}>
                {lastNotification.title}
              </Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                {lastNotification.body}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
                Payload: {JSON.stringify(lastNotification.data)}
              </Text>
            </View>
          ) : (
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
              Belum ada notifikasi yang diterima atau diketuk pada sesi ini.
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

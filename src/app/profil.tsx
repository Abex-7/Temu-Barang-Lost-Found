import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Platform,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import * as Clipboard from "expo-clipboard";
import { colors } from "../styles/styles";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { useSavedItems } from "../context/SavedItemsContext";
import { muatLaporanPengguna } from "../services/barangService";
import { muatKlaimPengguna } from "../services/klaimService";
import {
  kirimNotifikasiLokalInstan,
  jadwalkanNotifikasiLokalTertunda,
  batalkanNotifikasiTerjadwal,
  getExpoProjectId,
} from "../services/notificationService";
import UserBottomNav from "../components/UserBottomNav";
import AdminBottomNav from "../components/AdminBottomNav";
import BottomSheetModal from "../components/BottomSheetModal";
import AppModal, { AppModalTone } from "../components/AppModal";

/**
 * Halaman Profil Pengguna & Admin - Mengadopsi desain referensi 14_profil.png & 20_admin_profil.png.
 * Informasi teknis (Push Token, Keystore, Uji Notifikasi Modul 6) dipisahkan ke
 * BottomSheet "Pengaturan Lanjutan / Developer" agar profil utama tetap bersih & profesional.
 */
export default function Profil() {
  const router = useRouter();
  const { user, profile, isAdmin, refreshProfile, signOut } = useAuth();
  const { savedIds } = useSavedItems();
  const {
    expoPushToken,
    permissionStatus,
    tokenError,
    savedToSupabase,
    registeringToken,
    lastScheduledId,
    setLastScheduledId,
    registerToken,
  } = useNotifications();

  const [laporanCount, setLaporanCount] = useState<number>(0);
  const [klaimCount, setKlaimCount] = useState<number>(0);
  const [selesaiCount, setSelesaiCount] = useState<number>(0);
  const [loadingStats, setLoadingStats] = useState<boolean>(true);

  const [showPersonalModal, setShowPersonalModal] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);
  const [showDevModal, setShowDevModal] = useState<boolean>(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState<boolean>(false);
  const [busyLocal, setBusyLocal] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    title: string;
    message: string;
    tone: AppModalTone;
  }>({ visible: false, title: "", message: "", tone: "info" });

  const namaPengguna =
    profile?.nama ||
    (user?.user_metadata?.callsign as string) ||
    (user?.user_metadata?.nama as string) ||
    (isAdmin ? "Admin TemuBarang" : "Mahasiswa UMM");

  const prodiPengguna =
    (user?.user_metadata?.prodi as string) || "Informatika";
  const emailPengguna = user?.email || "tamu@webmail.umm.ac.id";
  const teleponPengguna = (user?.user_metadata?.telepon as string) || "-";

  const loadStats = useCallback(async () => {
    if (!user?.id) {
      setLoadingStats(false);
      return;
    }
    setLoadingStats(true);
    try {
      const [laporan, klaim] = await Promise.all([
        muatLaporanPengguna(user.id),
        muatKlaimPengguna(user.id).catch(() => []),
      ]);
      setLaporanCount(laporan.length);
      setKlaimCount(klaim.length);
      setSelesaiCount(
        laporan.filter(
          (b) =>
            b.status_verifikasi === "Selesai" ||
            b.status_klaim === "Diserahkan"
        ).length
      );
    } finally {
      setLoadingStats(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (user) {
      refreshProfile();
    }
  }, [user?.id, refreshProfile]);

  const handleConfirmSignOut = async () => {
    setShowLogoutConfirm(false);
    await signOut();
    router.replace("/login" as any);
  };

  const handleAmbilToken = async () => {
    const res = await registerToken();
    setFeedback({
      visible: true,
      title: res.token ? "Push Token Aktif" : "Pendaftaran Token",
      message:
        res.token
          ? res.savedToSupabase
            ? "Expo Push Token berhasil diambil dan disinkronkan ke Supabase."
            : "Expo Push Token berhasil diambil."
          : res.error || "Gagal mengambil token perangkat.",
      tone: res.token ? "success" : "danger",
    });
  };

  const handleSalinToken = async () => {
    if (!expoPushToken) return;
    await Clipboard.setStringAsync(expoPushToken);
    setFeedback({
      visible: true,
      title: "Token Disalin",
      message: "Expo Push Token berhasil disalin ke clipboard.",
      tone: "success",
    });
  };

  const handleUjiInstan = async () => {
    setBusyLocal(true);
    try {
      await kirimNotifikasiLokalInstan({
        title: isAdmin ? "Uji Notifikasi Admin" : "Laporan Berhasil Dikirim",
        body: isAdmin
          ? "Ada laporan barang baru yang membutuhkan peninjauan."
          : "Notifikasi lokal instan berhasil dijalankan.",
        channelId: isAdmin ? "laporan-baru" : "status-laporan",
        data: { type: isAdmin ? "new_report" : "report_update" },
      });
    } catch (err) {
      setFeedback({
        visible: true,
        title: "Gagal",
        message:
          err instanceof Error ? err.message : "Periksa izin notifikasi.",
        tone: "danger",
      });
    } finally {
      setBusyLocal(false);
    }
  };

  const handleUjiTerjadwal = async () => {
    setBusyLocal(true);
    try {
      const id = await jadwalkanNotifikasiLokalTertunda({
        title: "Pengingat Cek Laporan",
        body: "Yuk periksa perkembangan terbaru laporan barang Anda di Temu Barang.",
        seconds: 5,
        channelId: isAdmin ? "laporan-baru" : "status-laporan",
        data: { type: isAdmin ? "new_report" : "report_update" },
      });
      setLastScheduledId(id);
      setFeedback({
        visible: true,
        title: "Notifikasi Terjadwal (5 Detik)",
        message: `Akan muncul dalam 5 detik.\nID: ${id ?? "-"}`,
        tone: "info",
      });
    } catch (err) {
      setFeedback({
        visible: true,
        title: "Gagal Menjadwalkan",
        message:
          err instanceof Error ? err.message : "Periksa izin notifikasi.",
        tone: "danger",
      });
    } finally {
      setBusyLocal(false);
    }
  };

  const handleBatalTerjadwal = async () => {
    if (!lastScheduledId) return;
    await batalkanNotifikasiTerjadwal(lastScheduledId);
    setLastScheduledId(null);
    setFeedback({
      visible: true,
      title: "Dibatalkan",
      message: "Notifikasi terjadwal berhasil dibatalkan.",
      tone: "success",
    });
  };

  return (
    <SafeAreaView style={profStyles.safe} edges={["top"]}>
      {/* Top Header */}
      <View style={profStyles.header}>
        <Text style={profStyles.title}>
          {isAdmin ? "Profil Admin" : "Profil"}
        </Text>
        <Pressable
          onPress={() => setShowDevModal(true)}
          style={profStyles.gearBtn}
          hitSlop={8}
        >
          <Ionicons name="settings-outline" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={profStyles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Dark Profile Card (Sesuai 14_profil.png & 20_admin_profil.png) */}
        <View style={profStyles.heroCard}>
          <View style={profStyles.avatar}>
            <Text style={profStyles.avatarText}>
              {namaPengguna.slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <Text style={profStyles.heroName}>{namaPengguna}</Text>
          <Text style={profStyles.heroSub}>
            {isAdmin
              ? "Administrator kampus"
              : `Mahasiswa UMM • ${prodiPengguna}`}
          </Text>

          <Pressable
            onPress={() => router.push("/edit-profil" as any)}
            style={profStyles.editBtn}
          >
            <Ionicons name="pencil-outline" size={14} color="#FFFFFF" />
            <Text style={profStyles.editBtnText}>
              {isAdmin ? "Kelola profil" : "Edit profil"}
            </Text>
          </Pressable>
        </View>

        {/* 2. Stats Row (Khusus User: Laporan | Klaim | Selesai) */}
        {!isAdmin ? (
          <View style={profStyles.statsCard}>
            <View style={profStyles.statItem}>
              <Text style={profStyles.statVal}>
                {loadingStats ? "-" : laporanCount}
              </Text>
              <Text style={profStyles.statLbl}>Laporan</Text>
            </View>
            <View style={profStyles.statDivider} />
            <View style={profStyles.statItem}>
              <Text style={profStyles.statVal}>
                {loadingStats ? "-" : klaimCount}
              </Text>
              <Text style={profStyles.statLbl}>Klaim</Text>
            </View>
            <View style={profStyles.statDivider} />
            <View style={profStyles.statItem}>
              <Text style={profStyles.statVal}>
                {loadingStats ? "-" : selesaiCount}
              </Text>
              <Text style={profStyles.statLbl}>Selesai</Text>
            </View>
          </View>
        ) : null}

        {/* 3. Menu Section 1 */}
        <Text style={profStyles.groupTitle}>
          {isAdmin ? "Pengaturan" : "Akun"}
        </Text>
        <View style={profStyles.menuCard}>
          <Pressable
            style={profStyles.menuRow}
            onPress={() => setShowPersonalModal(true)}
          >
            <View style={profStyles.menuLeft}>
              <Ionicons name="person-outline" size={19} color={colors.textPrimary} />
              <Text style={profStyles.menuLabel}>Informasi pribadi</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
          </Pressable>

          {!isAdmin ? (
            <>
              <View style={profStyles.menuDivider} />
              <Pressable
                style={profStyles.menuRow}
                onPress={() =>
                  router.push({ pathname: "/jelajahi" as any, params: { saved: "1" } })
                }
              >
                <View style={profStyles.menuLeft}>
                  <Ionicons name="bookmark-outline" size={19} color={colors.textPrimary} />
                  <Text style={profStyles.menuLabel}>
                    Barang tersimpan ({savedIds.length})
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
              </Pressable>

              <View style={profStyles.menuDivider} />
              <Pressable
                style={profStyles.menuRow}
                onPress={() => router.push("/riwayat" as any)}
              >
                <View style={profStyles.menuLeft}>
                  <Ionicons name="time-outline" size={19} color={colors.textPrimary} />
                  <Text style={profStyles.menuLabel}>Riwayat aktivitas</Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
              </Pressable>
            </>
          ) : (
            <>
              <View style={profStyles.menuDivider} />
              <Pressable
                style={profStyles.menuRow}
                onPress={() => router.push("/admin/laporan" as any)}
              >
                <View style={profStyles.menuLeft}>
                  <Ionicons name="flag-outline" size={19} color={colors.textPrimary} />
                  <Text style={profStyles.menuLabel}>Moderasi laporan</Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
              </Pressable>
            </>
          )}

          <View style={profStyles.menuDivider} />
          <Pressable
            style={profStyles.menuRow}
            onPress={() => router.push("/notifikasi" as any)}
          >
            <View style={profStyles.menuLeft}>
              <Ionicons
                name="notifications-outline"
                size={19}
                color={colors.textPrimary}
              />
              <Text style={profStyles.menuLabel}>
                {isAdmin ? "Notifikasi admin" : "Pengaturan notifikasi"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* 4. Menu Section 2 */}
        <Text style={profStyles.groupTitle}>Bantuan</Text>
        <View style={profStyles.menuCard}>
          <Pressable
            style={profStyles.menuRow}
            onPress={() => setShowHelpModal(true)}
          >
            <View style={profStyles.menuLeft}>
              <Ionicons
                name="help-circle-outline"
                size={19}
                color={colors.textPrimary}
              />
              <Text style={profStyles.menuLabel}>Pusat bantuan</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
          </Pressable>

          <View style={profStyles.menuDivider} />
          <Pressable
            style={profStyles.menuRow}
            onPress={() => setShowPrivacyModal(true)}
          >
            <View style={profStyles.menuLeft}>
              <Ionicons
                name="shield-checkmark-outline"
                size={19}
                color={colors.textPrimary}
              />
              <Text style={profStyles.menuLabel}>Kebijakan privasi</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
          </Pressable>

          <View style={profStyles.menuDivider} />
          <Pressable
            style={profStyles.menuRow}
            onPress={() => setShowLogoutConfirm(true)}
          >
            <View style={profStyles.menuLeft}>
              <Ionicons name="log-out-outline" size={19} color={colors.danger} />
              <Text style={[profStyles.menuLabel, { color: colors.danger }]}>
                Keluar
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
          </Pressable>
        </View>
      </ScrollView>

      {isAdmin ? <AdminBottomNav active="profil" /> : <UserBottomNav active="profil" />}

      {/* Modal Informasi Pribadi */}
      <BottomSheetModal
        visible={showPersonalModal}
        onClose={() => setShowPersonalModal(false)}
        title="Informasi pribadi"
        footer={
          <Pressable
            style={profStyles.sheetCta}
            onPress={() => {
              setShowPersonalModal(false);
              router.push("/edit-profil" as any);
            }}
          >
            <Text style={profStyles.sheetCtaText}>Edit profil</Text>
          </Pressable>
        }
      >
        <View style={{ gap: 12 }}>
          <View style={profStyles.infoRow}>
            <Text style={profStyles.infoLabel}>Nama lengkap</Text>
            <Text style={profStyles.infoVal}>{namaPengguna}</Text>
          </View>
          <View style={profStyles.infoRow}>
            <Text style={profStyles.infoLabel}>Email</Text>
            <Text style={profStyles.infoVal}>{emailPengguna}</Text>
          </View>
          <View style={profStyles.infoRow}>
            <Text style={profStyles.infoLabel}>Program studi</Text>
            <Text style={profStyles.infoVal}>{prodiPengguna}</Text>
          </View>
          <View style={profStyles.infoRow}>
            <Text style={profStyles.infoLabel}>Nomor telepon</Text>
            <Text style={profStyles.infoVal}>{teleponPengguna}</Text>
          </View>
          <View style={profStyles.infoRow}>
            <Text style={profStyles.infoLabel}>Peran akun</Text>
            <Text style={profStyles.infoVal}>
              {isAdmin ? "Administrator" : "Pengguna Kampus"}
            </Text>
          </View>
        </View>
      </BottomSheetModal>

      {/* Modal Pusat Bantuan */}
      <AppModal
        visible={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        title="Pusat Bantuan Temu Barang"
        message="Untuk pengambilan barang temuan atau laporan kendala klaim, silakan kunjungi Pos Satpam Kampus 3 UMM dengan membawa Kartu Tanda Mahasiswa (KTM) asli."
        tone="info"
      />

      {/* Modal Kebijakan Privasi */}
      <AppModal
        visible={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
        title="Kebijakan Privasi & Keamanan"
        message="Sesi akun Anda dilindungi enkripsi hardware (Keychain/Keystore). Foto dokumen privat seperti KTP/KTM disamarkan otomatis untuk tampilan publik dan foto asli hanya dapat diakses pemilik laporan atau Admin melalui Signed URL sementara."
        tone="primary"
      />

      {/* Modal Konfirmasi Keluar */}
      <AppModal
        visible={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        title="Keluar dari Akun?"
        message="Sesi login Anda akan diakhiri. Anda dapat masuk kembali kapan saja menggunakan email dan kata sandi."
        tone="danger"
        cancelLabel="Batal"
        confirmLabel="Keluar"
        onConfirm={handleConfirmSignOut}
      />

      {/* Bottom Sheet Pengaturan Lanjutan / Developer (Modul 6 Demo Tools) */}
      <BottomSheetModal
        visible={showDevModal}
        onClose={() => setShowDevModal(false)}
        title="Pengaturan Lanjutan (Developer)"
        subtitle="Alat uji Push Token & Notifikasi Lokal (Praktikum Modul 6)"
      >
        <View style={{ gap: 10 }}>
          <View style={profStyles.devBox}>
            <Text style={profStyles.devLabel}>
              Perangkat Fisik: {Device.isDevice ? "Ya" : "Emulator / Web"} • Izin:{" "}
              {permissionStatus}
            </Text>
            <Text style={profStyles.devLabel}>
              Project ID: {getExpoProjectId() ?? "Default Expo Go"}
            </Text>
            <Text style={profStyles.devLabel}>
              Supabase Token:{" "}
              {savedToSupabase ? "Tersinkron ke push_tokens" : "Belum tersinkron"}
            </Text>
            {tokenError ? (
              <Text style={[profStyles.devLabel, { color: colors.danger }]}>
                {tokenError}
              </Text>
            ) : null}
            <Text selectable style={profStyles.devToken}>
              {expoPushToken ?? "Token belum diambil."}
            </Text>
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={handleAmbilToken}
              disabled={registeringToken}
              style={[profStyles.devBtn, { flex: 1, backgroundColor: colors.primary }]}
            >
              {registeringToken ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={profStyles.devBtnText}>Ambil Token</Text>
              )}
            </Pressable>
            <Pressable
              onPress={handleSalinToken}
              disabled={!expoPushToken}
              style={[
                profStyles.devBtn,
                {
                  paddingHorizontal: 16,
                  backgroundColor: expoPushToken
                    ? colors.secondaryTint
                    : colors.surfaceSecondary,
                },
              ]}
            >
              <Text
                style={[
                  profStyles.devBtnText,
                  { color: expoPushToken ? colors.primary : colors.textMuted },
                ]}
              >
                Salin
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={handleUjiInstan}
            disabled={busyLocal}
            style={[profStyles.devBtn, { backgroundColor: colors.darkHero }]}
          >
            <Text style={profStyles.devBtnText}>Uji Notifikasi Lokal Instan</Text>
          </Pressable>

          <Pressable
            onPress={handleUjiTerjadwal}
            disabled={busyLocal}
            style={[profStyles.devBtn, { backgroundColor: colors.secondaryTint }]}
          >
            <Text style={[profStyles.devBtnText, { color: colors.primary }]}>
              Jadwalkan Pengingat (5 Detik)
            </Text>
          </Pressable>

          {lastScheduledId ? (
            <Pressable
              onPress={handleBatalTerjadwal}
              style={[profStyles.devBtn, { backgroundColor: "#FEF2F2" }]}
            >
              <Text style={[profStyles.devBtnText, { color: colors.danger }]}>
                Batalkan Notifikasi Terjadwal
              </Text>
            </Pressable>
          ) : null}
        </View>
      </BottomSheetModal>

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

const profStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  title: { fontSize: 22, fontWeight: "900", color: colors.textPrimary },
  gearBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { paddingHorizontal: 16, paddingBottom: 28 },
  heroCard: {
    backgroundColor: colors.darkHero,
    borderRadius: 22,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 12,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.secondaryTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  avatarText: { fontSize: 22, fontWeight: "900", color: colors.primary },
  heroName: { fontSize: 19, fontWeight: "900", color: "#FFFFFF" },
  heroSub: {
    fontSize: 12.5,
    color: "rgba(255,255,255,0.72)",
    marginTop: 3,
    marginBottom: 14,
  },
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  editBtnText: { fontSize: 12.5, fontWeight: "700", color: "#FFFFFF" },
  statsCard: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 16,
  },
  statItem: { flex: 1, alignItems: "center" },
  statVal: { fontSize: 19, fontWeight: "900", color: colors.textPrimary },
  statLbl: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  statDivider: {
    width: 1,
    height: "65%",
    backgroundColor: colors.borderLight,
    alignSelf: "center",
  },
  groupTitle: {
    fontSize: 13.5,
    fontWeight: "900",
    color: colors.textPrimary,
    marginBottom: 8,
    marginTop: 4,
  },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 16,
    overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  menuLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  menuLabel: { fontSize: 14, fontWeight: "600", color: colors.textPrimary },
  menuDivider: { height: 1, backgroundColor: colors.borderLight, marginLeft: 47 },
  sheetCta: {
    backgroundColor: colors.primary,
    height: 48,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetCtaText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  infoRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  infoLabel: { fontSize: 11.5, color: colors.textSecondary },
  infoVal: { fontSize: 14, fontWeight: "700", color: colors.textPrimary, marginTop: 2 },
  devBox: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  devLabel: { fontSize: 11.5, color: colors.textSecondary },
  devToken: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.primary,
    marginTop: 4,
  },
  devBtn: {
    height: 44,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  devBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
});

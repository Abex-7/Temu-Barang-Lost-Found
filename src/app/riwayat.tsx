import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import CachedBarangImage from "../components/CachedBarangImage";
import Loading from "../components/Loading";
import UserBottomNav from "../components/UserBottomNav";
import { useAuth } from "../context/AuthContext";
import {
  muatLaporanPengguna,
  getGambarBarangAman,
  getDefaultGambarBarang,
} from "../services/barangService";
import { muatKlaimPengguna } from "../services/klaimService";
import { Barang, KlaimBarang } from "../types/barang";
import { colors } from "../styles/styles";

type RiwayatTab = "laporan" | "klaim";
type StatusFilter = "Semua" | "Aktif" | "Selesai";

type KlaimWithBarang = KlaimBarang & {
  barang?: {
    id: string;
    nama: string;
    lokasi: string;
    gambar?: string | null;
    status: string;
  } | null;
};

function formatDate(iso?: string): string {
  if (!iso) return "Hari ini";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Hari ini";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function RiwayatScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [tab, setTab] = useState<RiwayatTab>("laporan");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Semua");
  const [laporanList, setLaporanList] = useState<Barang[]>([]);
  const [klaimList, setKlaimList] = useState<KlaimWithBarang[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [laporan, klaim] = await Promise.all([
          muatLaporanPengguna(user.id),
          muatKlaimPengguna(user.id).catch(() => [] as KlaimWithBarang[]),
        ]);
        setLaporanList(laporan);
        setKlaimList(klaim);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const filteredLaporan = useMemo(() => {
    return laporanList.filter((item) => {
      const sv = item.status_verifikasi ?? "Menunggu";
      const isDone = sv === "Selesai" || item.status_klaim === "Diserahkan";
      if (statusFilter === "Aktif") return !isDone && sv !== "Ditolak";
      if (statusFilter === "Selesai") return isDone;
      return true;
    });
  }, [laporanList, statusFilter]);

  const filteredKlaim = useMemo(() => {
    return klaimList.filter((item) => {
      if (statusFilter === "Aktif") return item.status === "Menunggu";
      if (statusFilter === "Selesai") return item.status !== "Menunggu";
      return true;
    });
  }, [klaimList, statusFilter]);

  return (
    <SafeAreaView style={riwayatStyles.safe} edges={["top"]}>
      {/* Header */}
      <View style={riwayatStyles.header}>
        <Text style={riwayatStyles.title}>Riwayat aktivitas</Text>
        <Pressable
          onPress={() => loadData(true)}
          style={riwayatStyles.iconBtn}
          hitSlop={8}
        >
          <Ionicons name="refresh-outline" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      {/* Segmented Tabs: Laporan saya | Klaim saya */}
      <View style={riwayatStyles.segment}>
        <Pressable
          onPress={() => setTab("laporan")}
          style={[
            riwayatStyles.segmentBtn,
            tab === "laporan" && riwayatStyles.segmentBtnActive,
          ]}
        >
          <Text
            style={[
              riwayatStyles.segmentText,
              tab === "laporan" && riwayatStyles.segmentTextActive,
            ]}
          >
            Laporan saya
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("klaim")}
          style={[
            riwayatStyles.segmentBtn,
            tab === "klaim" && riwayatStyles.segmentBtnActive,
          ]}
        >
          <Text
            style={[
              riwayatStyles.segmentText,
              tab === "klaim" && riwayatStyles.segmentTextActive,
            ]}
          >
            Klaim saya
          </Text>
        </Pressable>
      </View>

      {/* Filter Chips */}
      <View style={riwayatStyles.chipsRow}>
        {(["Semua", "Aktif", "Selesai"] as StatusFilter[]).map((st) => {
          const active = statusFilter === st;
          return (
            <Pressable
              key={st}
              onPress={() => setStatusFilter(st)}
              style={[riwayatStyles.chip, active && riwayatStyles.chipActive]}
            >
              <Text
                style={[
                  riwayatStyles.chipText,
                  active && riwayatStyles.chipTextActive,
                ]}
              >
                {st}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat riwayat aktivitas..." />
        </View>
      ) : tab === "laporan" ? (
        <FlatList
          data={filteredLaporan}
          keyExtractor={(item) => item.id}
          contentContainerStyle={riwayatStyles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadData(true)}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={riwayatStyles.sectionRow}>
              <Text style={riwayatStyles.sectionTitle}>Laporan saya</Text>
              <Text style={riwayatStyles.sectionCount}>
                {filteredLaporan.length} laporan
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const sv = item.status_verifikasi ?? "Menunggu";
            const isSelesai = sv === "Selesai" || item.status_klaim === "Diserahkan";
            return (
              <Pressable
                onPress={() =>
                  router.push({ pathname: "/barang/[id]", params: { id: item.id } })
                }
                style={riwayatStyles.card}
              >
                <View style={riwayatStyles.thumbWrap}>
                  <CachedBarangImage
                    uri={getGambarBarangAman(item)}
                    label={item.nama}
                    style={riwayatStyles.thumb}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <View
                    style={[
                      riwayatStyles.badge,
                      isSelesai
                        ? riwayatStyles.badgeDone
                        : riwayatStyles.badgeActive,
                    ]}
                  >
                    <Text
                      style={[
                        riwayatStyles.badgeText,
                        isSelesai
                          ? riwayatStyles.badgeTextDone
                          : riwayatStyles.badgeTextActive,
                      ]}
                    >
                      {isSelesai ? "SELESAI" : sv.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={riwayatStyles.cardTitle} numberOfLines={1}>
                    {item.nama}
                  </Text>
                  <View style={riwayatStyles.metaRow}>
                    <Ionicons
                      name="location-outline"
                      size={12}
                      color={colors.textSecondary}
                    />
                    <Text style={riwayatStyles.metaText} numberOfLines={1}>
                      {item.lokasi}
                    </Text>
                  </View>
                  <Text style={riwayatStyles.dateText}>
                    {formatDate(item.created_at)}
                  </Text>
                </View>

                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textMuted}
                />
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={riwayatStyles.emptyBox}>
              <Ionicons
                name="document-text-outline"
                size={30}
                color={colors.primary}
              />
              <Text style={riwayatStyles.emptyTitle}>Belum Ada Laporan</Text>
              <Text style={riwayatStyles.emptySub}>
                Laporan barang hilang atau temuan yang Anda buat akan muncul di sini.
              </Text>
            </View>
          }
          ListFooterComponent={
            <Pressable
              onPress={() => router.push("/barang/tambah")}
              style={riwayatStyles.newReportBtn}
            >
              <Ionicons name="add" size={18} color={colors.textPrimary} />
              <Text style={riwayatStyles.newReportText}>Buat laporan baru</Text>
            </Pressable>
          }
        />
      ) : (
        <FlatList
          data={filteredKlaim}
          keyExtractor={(item) => item.id}
          contentContainerStyle={riwayatStyles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadData(true)}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={riwayatStyles.sectionRow}>
              <Text style={riwayatStyles.sectionTitle}>Klaim saya</Text>
              <Text style={riwayatStyles.sectionCount}>
                {filteredKlaim.length} klaim
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const imgUri =
              item.barang?.gambar ||
              getDefaultGambarBarang(item.barang?.nama || "");
            return (
              <Pressable
                onPress={() => {
                  if (item.barang_id) {
                    router.push({
                      pathname: "/barang/[id]",
                      params: { id: item.barang_id },
                    });
                  }
                }}
                style={riwayatStyles.card}
              >
                <View style={riwayatStyles.thumbWrap}>
                  <CachedBarangImage
                    uri={imgUri}
                    label={item.barang?.nama || "Klaim"}
                    style={riwayatStyles.thumb}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <View
                    style={[
                      riwayatStyles.badge,
                      item.status === "Disetujui"
                        ? riwayatStyles.badgeSuccess
                        : item.status === "Ditolak"
                        ? riwayatStyles.badgeDanger
                        : riwayatStyles.badgeActive,
                    ]}
                  >
                    <Text
                      style={[
                        riwayatStyles.badgeText,
                        item.status === "Disetujui"
                          ? { color: colors.statusFoundText }
                          : item.status === "Ditolak"
                          ? { color: colors.statusLostText }
                          : riwayatStyles.badgeTextActive,
                      ]}
                    >
                      {item.status.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={riwayatStyles.cardTitle} numberOfLines={1}>
                    {item.barang?.nama || "Barang Temuan"}
                  </Text>
                  <Text style={riwayatStyles.metaText} numberOfLines={1}>
                    {item.bukti_kepemilikan}
                  </Text>
                  <Text style={riwayatStyles.dateText}>
                    {formatDate(item.created_at)}
                  </Text>
                </View>

                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textMuted}
                />
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={riwayatStyles.emptyBox}>
              <Ionicons
                name="hand-left-outline"
                size={30}
                color={colors.primary}
              />
              <Text style={riwayatStyles.emptyTitle}>Belum Ada Pengajuan Klaim</Text>
              <Text style={riwayatStyles.emptySub}>
                Klaim kepemilikan barang yang Anda ajukan akan tampil di sini.
              </Text>
            </View>
          }
        />
      )}

      <UserBottomNav active="riwayat" />
    </SafeAreaView>
  );
}

const riwayatStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  title: {
    fontSize: 21,
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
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
  segmentText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  segmentTextActive: { fontWeight: "800", color: colors.primary },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.darkHero,
    borderColor: colors.darkHero,
  },
  chipText: { fontSize: 12.5, fontWeight: "700", color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF" },
  listContent: { paddingHorizontal: 16, paddingBottom: 26 },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15.5, fontWeight: "900", color: colors.textPrimary },
  sectionCount: { fontSize: 12.5, fontWeight: "800", color: colors.primary },
  card: {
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
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: colors.surfaceSecondary,
    overflow: "hidden",
  },
  thumb: { width: "100%", height: "100%" },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 9999,
    marginBottom: 4,
  },
  badgeActive: { backgroundColor: colors.secondaryTint },
  badgeDone: { backgroundColor: colors.surfaceSecondary },
  badgeSuccess: { backgroundColor: colors.statusFoundBg },
  badgeDanger: { backgroundColor: colors.statusLostBg },
  badgeText: { fontSize: 9.5, fontWeight: "800" },
  badgeTextActive: { color: colors.primary },
  badgeTextDone: { color: colors.textSecondary },
  cardTitle: { fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  metaText: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  dateText: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  emptyBox: { alignItems: "center", paddingVertical: 38, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 15, fontWeight: "800", color: colors.textPrimary, marginTop: 10 },
  emptySub: { fontSize: 12.5, color: colors.textSecondary, textAlign: "center", marginTop: 4 },
  newReportBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 6,
  },
  newReportText: { fontSize: 13.5, fontWeight: "800", color: colors.textPrimary },
});

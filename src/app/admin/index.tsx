import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  ScrollView,
  Pressable,
  Image,
  RefreshControl,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Logo from "../../components/Logo";
import SearchBar from "../../components/SearchBar";
import Loading from "../../components/Loading";
import ErrorMessage from "../../components/ErrorMessage";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import {
  muatBarangAdmin,
  muatRingkasanVerifikasiAdmin,
  getGambarBarang,
  RingkasanVerifikasiAdmin,
} from "../../services/barangService";
import { Barang, StatusBarang, StatusVerifikasi } from "../../types/barang";
import { styles, colors } from "../../styles/styles";

type FilterVerifikasi = "Semua" | StatusVerifikasi;
type FilterJenis = "Semua" | StatusBarang;

const VERIFIKASI_FILTERS: { id: FilterVerifikasi; label: string }[] = [
  { id: "Semua", label: "Semua" },
  { id: "Menunggu", label: "Menunggu" },
  { id: "Diproses", label: "Diproses" },
  { id: "Disetujui", label: "Disetujui" },
  { id: "Ditolak", label: "Ditolak" },
  { id: "Selesai", label: "Selesai" },
];

const PAGE_SIZE = 20;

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

  const [items, setItems] = useState<Barang[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [ringkasan, setRingkasan] = useState<RingkasanVerifikasiAdmin>({
    total: 0,
    menunggu: 0,
    diproses: 0,
    disetujui: 0,
    ditolak: 0,
    selesai: 0,
  });

  const [filterVerifikasi, setFilterVerifikasi] =
    useState<FilterVerifikasi>("Semua");
  const [filterJenis, setFilterJenis] = useState<FilterJenis>("Semua");
  const [keyword, setKeyword] = useState<string>("");
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>("");

  const [page, setPage] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Defense-in-depth: pastikan User biasa tidak bisa melihat konten dashboard Admin
  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.replace("/");
    }
  }, [authLoading, isAdmin, router]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedKeyword(keyword), 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const muatDataAwal = useCallback(
    async (isRefresh = false) => {
      if (!isAdmin) return;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [summary, res] = await Promise.all([
          muatRingkasanVerifikasiAdmin(),
          muatBarangAdmin({
            statusVerifikasi: filterVerifikasi,
            status: filterJenis,
            keyword: debouncedKeyword,
            page: 0,
            pageSize: PAGE_SIZE,
          }),
        ]);

        setRingkasan(summary);
        setItems(res.data);
        setTotalCount(res.totalCount);
        setPage(0);
        setHasMore(res.hasMore);
      } catch (e) {
        if (!isRefresh) {
          setError(
            e instanceof Error
              ? e.message
              : "Gagal memuat daftar laporan Admin."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin, filterVerifikasi, filterJenis, debouncedKeyword]
  );

  useEffect(() => {
    muatDataAwal(false);
  }, [muatDataAwal]);

  const muatLebihBanyak = async () => {
    if (loadingMore || !hasMore || loading) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await muatBarangAdmin({
        statusVerifikasi: filterVerifikasi,
        status: filterJenis,
        keyword: debouncedKeyword,
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      setItems((prev) => {
        const ids = new Set(prev.map((i) => i.id));
        return [...prev, ...res.data.filter((i) => !ids.has(i.id))];
      });
      setPage(nextPage);
      setHasMore(res.hasMore);
    } catch {
      // Abaikan error load more latar
    } finally {
      setLoadingMore(false);
    }
  };

  if (authLoading || !isAdmin) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <Loading pesan="Memverifikasi hak akses Admin..." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {/* 1. Header Admin */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Logo variant="full" size="small" />
            <View
              style={{
                backgroundColor: colors.primary,
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 9999,
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "900",
                  color: "#FFFFFF",
                  letterSpacing: 0.5,
                }}
              >
                ADMIN
              </Text>
            </View>
          </View>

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
                borderWidth: 1,
                borderColor: colors.secondaryTintBorder,
              }}
            >
              <Ionicons
                name="notifications-outline"
                size={19}
                color={colors.primary}
              />
              {unreadCount > 0 && (
                <View
                  style={{
                    position: "absolute",
                    top: -2,
                    right: -2,
                    minWidth: 17,
                    height: 17,
                    borderRadius: 9,
                    backgroundColor: "#DC2626",
                    alignItems: "center",
                    justifyContent: "center",
                    paddingHorizontal: 4,
                    borderWidth: 1.5,
                    borderColor: "#FFFFFF",
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontSize: 9, fontWeight: "900" }}>
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </Text>
                </View>
              )}
            </Pressable>

            <Pressable
              onPress={() => router.push("/profil")}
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
              <Ionicons name="person-outline" size={19} color={colors.primary} />
            </Pressable>
          </View>
        </View>
      </View>

      {/* 2. Search Bar */}
      <SearchBar
        value={keyword}
        onChangeText={setKeyword}
        onFilterPress={() => {
          setFilterVerifikasi("Semua");
          setFilterJenis("Semua");
        }}
      />

      {/* 3. KPI Summary Cards */}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}
        >
          {[
            { label: "Total", value: ringkasan.total, filter: "Semua" as FilterVerifikasi, color: colors.primary },
            { label: "Menunggu", value: ringkasan.menunggu, filter: "Menunggu" as FilterVerifikasi, color: "#D97706" },
            { label: "Diproses", value: ringkasan.diproses, filter: "Diproses" as FilterVerifikasi, color: "#2563EB" },
            { label: "Disetujui", value: ringkasan.disetujui, filter: "Disetujui" as FilterVerifikasi, color: "#059669" },
            { label: "Ditolak", value: ringkasan.ditolak, filter: "Ditolak" as FilterVerifikasi, color: "#DC2626" },
            { label: "Selesai", value: ringkasan.selesai, filter: "Selesai" as FilterVerifikasi, color: "#374151" },
          ].map((stat) => {
            const active = filterVerifikasi === stat.filter;
            return (
              <Pressable
                key={stat.label}
                onPress={() => setFilterVerifikasi(stat.filter)}
                style={{
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  minWidth: 88,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.borderLight,
                  ...Platform.select({
                    ios: {
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.04,
                      shadowRadius: 4,
                    },
                    android: { elevation: 1 },
                  }),
                }}
              >
                <Text
                  style={{
                    fontSize: 18,
                    fontWeight: "900",
                    color: active ? "#FFFFFF" : stat.color,
                  }}
                >
                  {stat.value.toLocaleString("id-ID")}
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: active ? "rgba(255,255,255,0.85)" : colors.textSecondary,
                    marginTop: 2,
                  }}
                >
                  {stat.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* 4. Filter Jenis Laporan Bergaya Pill */}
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
        {(["Semua", "Dicari", "Ditemukan"] as FilterJenis[]).map((jenis) => {
          const active = filterJenis === jenis;
          return (
            <Pressable
              key={jenis}
              onPress={() => setFilterJenis(jenis)}
              style={{
                flex: 1,
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 9999,
                backgroundColor: active ? colors.primary : colors.surfaceSecondary,
                borderWidth: 1,
                borderColor: active ? colors.primary : colors.borderLight,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? "#FFFFFF" : colors.textSecondary,
                }}
              >
                {jenis === "Semua"
                  ? "Semua Jenis"
                  : jenis === "Dicari"
                  ? "📢 Kehilangan"
                  : "✓ Penemuan"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 5. Daftar Laporan Untuk Moderasi Admin */}
      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat laporan seluruh pengguna..." />
        </View>
      ) : error ? (
        <View style={{ flex: 1 }}>
          <ErrorMessage pesan={error} onUlangi={() => muatDataAwal(false)} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          onEndReached={muatLebihBanyak}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => muatDataAwal(true)}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionTitle}>Antrean Moderasi Laporan</Text>
                <View style={styles.sectionCountBadge}>
                  <Text style={styles.sectionCountText}>
                    {totalCount.toLocaleString("id-ID")}
                  </Text>
                </View>
              </View>

              <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: "600" }}>
                Filter: {filterVerifikasi}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isDitemukan = item.status === "Ditemukan";
            const verifStatus: StatusVerifikasi =
              item.status_verifikasi ?? "Menunggu";
            const badge = getVerifikasiBadgeStyle(verifStatus);

            return (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/barang/[id]",
                    params: { id: item.id },
                  })
                }
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 18,
                  padding: 12,
                  marginBottom: 12,
                  borderWidth: 1,
                  borderColor: colors.borderLight,
                  flexDirection: "row",
                  gap: 12,
                  ...Platform.select({
                    ios: {
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.04,
                      shadowRadius: 6,
                    },
                    android: { elevation: 1 },
                  }),
                }}
              >
                <Image
                  source={{
                    uri: getGambarBarang(item.gambar, item.nama, item.kategori),
                  }}
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 14,
                    backgroundColor: colors.surfaceSecondary,
                  }}
                />

                <View style={{ flex: 1, justifyContent: "space-between" }}>
                  <View>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <Text
                        style={{
                          flex: 1,
                          fontSize: 14,
                          fontWeight: "800",
                          color: colors.textPrimary,
                        }}
                        numberOfLines={1}
                      >
                        {item.nama}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 3,
                          backgroundColor: badge.bg,
                          borderColor: badge.border,
                          borderWidth: 1,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 9999,
                        }}
                      >
                        <Ionicons name={badge.icon} size={11} color={badge.text} />
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: "800",
                            color: badge.text,
                          }}
                        >
                          {verifStatus}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={{
                        fontSize: 12,
                        color: colors.textSecondary,
                        marginTop: 3,
                      }}
                      numberOfLines={1}
                    >
                      {item.lokasi} • {item.kategori}
                    </Text>
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: 8,
                    }}
                  >
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 9999,
                        backgroundColor: isDitemukan
                          ? colors.statusFoundBg
                          : colors.statusLostBg,
                        borderWidth: 1,
                        borderColor: isDitemukan
                          ? colors.statusFoundBorder
                          : colors.statusLostBorder,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: "800",
                          color: isDitemukan
                            ? colors.statusFoundText
                            : colors.statusLostText,
                        }}
                      >
                        {isDitemukan ? "PENEMUAN" : "KEHILANGAN"}
                      </Text>
                    </View>

                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: colors.primary,
                        }}
                      >
                        Periksa &amp; Verifikasi
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={colors.primary}
                      />
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconWrap}>
                <Ionicons
                  name="checkmark-done-outline"
                  size={26}
                  color={colors.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>Tidak Ada Laporan</Text>
              <Text style={styles.emptySubtitle}>
                Tidak ada laporan yang cocok dengan filter status "{filterVerifikasi}".
              </Text>
            </View>
          }
          ListFooterComponent={
            hasMore ? (
              <View style={{ paddingVertical: 12, alignItems: "center" }}>
                {loadingMore ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Pressable
                    onPress={muatLebihBanyak}
                    style={{
                      backgroundColor: colors.secondaryTint,
                      borderWidth: 1,
                      borderColor: colors.secondaryTintBorder,
                      paddingHorizontal: 18,
                      paddingVertical: 9,
                      borderRadius: 9999,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.primary,
                        fontSize: 13,
                        fontWeight: "700",
                      }}
                    >
                      Muat Lebih Banyak
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
}

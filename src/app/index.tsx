import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import BarangCard from "../components/BarangCard";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import Logo from "../components/Logo";
import UserBottomNav from "../components/UserBottomNav";
import FilterSheetModal, { FilterValues } from "../components/FilterSheetModal";
import {
  muatBarangTerpaginasi,
  muatRingkasanJumlahBarang,
} from "../services/barangService";
import { Barang } from "../types/barang";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { useSavedItems } from "../context/SavedItemsContext";
import { colors } from "../styles/styles";

const PAGE_SIZE = 18;

export default function Index() {
  const router = useRouter();
  const { user, profile, isAdmin } = useAuth();
  const { unreadCount } = useNotifications();
  const { isSaved, toggleSaved } = useSavedItems();
  const { width } = useWindowDimensions();

  const numColumns = width >= 1100 ? 3 : 2;

  const [items, setItems] = useState<Barang[]>([]);
  const [totalDitemukan, setTotalDitemukan] = useState<number>(0);
  const [totalDicari, setTotalDicari] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [keyword, setKeyword] = useState<string>("");
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>("");
  const [showFilter, setShowFilter] = useState<boolean>(false);
  const [filters, setFilters] = useState<FilterValues>({
    status: "Semua",
    kategori: "Semua",
    lokasi: "Semua Lokasi",
    sortOrder: "terbaru",
  });

  const displayName =
    profile?.nama ||
    (user?.user_metadata?.callsign as string) ||
    (user?.user_metadata?.nama as string) ||
    "Mahasiswa";

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(keyword);
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const effectiveKeyword = useMemo(() => {
    const parts: string[] = [];
    if (debouncedKeyword.trim()) parts.push(debouncedKeyword.trim());
    if (filters.lokasi !== "Semua Lokasi") parts.push(filters.lokasi);
    return parts.join(" ");
  }, [debouncedKeyword, filters.lokasi]);

  const ambilHalamanAwal = useCallback(
    async (isRefresh: boolean = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [ringkasan, resFeed] = await Promise.all([
          muatRingkasanJumlahBarang(effectiveKeyword, filters.kategori),
          muatBarangTerpaginasi({
            status: filters.status,
            keyword: effectiveKeyword,
            kategori: filters.kategori,
            page: 0,
            pageSize: PAGE_SIZE,
          }),
        ]);

        setTotalDitemukan(ringkasan.ditemukan);
        setTotalDicari(ringkasan.dicari);

        const sortedData =
          filters.sortOrder === "terlama"
            ? [...resFeed.data].reverse()
            : resFeed.data;

        setItems(sortedData);
        setPage(0);
        setHasMore(resFeed.hasMore);
      } catch (e) {
        if (!isRefresh) {
          setError(
            e instanceof Error
              ? e.message
              : "Terjadi kesalahan saat memuat data"
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [effectiveKeyword, filters]
  );

  useEffect(() => {
    ambilHalamanAwal(false);
  }, [ambilHalamanAwal]);

  const muatLebihBanyak = async () => {
    if (loadingMore || !hasMore || loading) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await muatBarangTerpaginasi({
        status: filters.status,
        keyword: effectiveKeyword,
        kategori: filters.kategori,
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      setItems((prev) => {
        const ids = new Set(prev.map((item) => item.id));
        const unik = res.data.filter((item) => !ids.has(item.id));
        return [...prev, ...unik];
      });
      setPage(nextPage);
      setHasMore(res.hasMore);
    } catch {
      // Abaikan error latar
    } finally {
      setLoadingMore(false);
    }
  };

  const bukaDetail = useCallback(
    (id: string) => {
      router.push({ pathname: "/barang/[id]", params: { id } });
    },
    [router]
  );

  const keyExtractor = useCallback((item: Barang) => item.id, []);

  const itemWrapperStyle = useMemo(
    () => ({
      flex: 1 / numColumns,
      maxWidth: `${100 / numColumns}%` as `${number}%`,
      paddingHorizontal: 5,
      marginBottom: 12,
    }),
    [numColumns]
  );

  const renderBarangItem = useCallback(
    ({ item }: { item: Barang }) => (
      <View style={itemWrapperStyle}>
        <BarangCard
          barang={item}
          fullWidth
          disimpan={isSaved(item.id)}
          onPress={bukaDetail}
          onToggleSimpan={toggleSaved}
        />
      </View>
    ),
    [itemWrapperStyle, isSaved, bukaDetail, toggleSaved]
  );

  const renderDashboardHeader = () => (
    <View style={dashStyles.headerBlock}>
      {/* Greeting */}
      <Text style={dashStyles.greeting}>Halo, {displayName}!</Text>
      <View style={dashStyles.locationRow}>
        <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
        <Text style={dashStyles.locationText}>
          Universitas Muhammadiyah Malang
        </Text>
      </View>

      {/* Search + Dark Filter Button */}
      <View style={dashStyles.searchRow}>
        <View style={dashStyles.searchInputWrap}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={dashStyles.searchInput}
            placeholder="Cari nama barang, lokasi..."
            placeholderTextColor={colors.textMuted}
            value={keyword}
            onChangeText={setKeyword}
            returnKeyType="search"
          />
          {keyword.length > 0 ? (
            <Pressable onPress={() => setKeyword("")} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => setShowFilter(true)}
          style={dashStyles.filterBtn}
        >
          <Ionicons name="options-outline" size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* Dark Hero Banner (Sesuai 03_dashboard.png dengan aksen Maroon) */}
      <View style={dashStyles.heroBanner}>
        <View style={dashStyles.heroContent}>
          <Text style={dashStyles.heroKicker}>LOST &amp; FOUND UMM</Text>
          <Text style={dashStyles.heroTitle}>
            Barang hilang?{"\n"}Temukan kembali.
          </Text>
          <Text style={dashStyles.heroSub}>
            Laporkan atau bantu teman kampus menemukan barangnya.
          </Text>
          <Pressable
            style={dashStyles.heroCta}
            onPress={() => router.push("/barang/tambah")}
          >
            <Text style={dashStyles.heroCtaText}>Buat laporan</Text>
            <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
          </Pressable>
        </View>
        <View style={dashStyles.heroArt}>
          <Ionicons name="archive-outline" size={44} color={colors.secondaryTint} />
        </View>
      </View>

      {/* 2 Quick Cards: Barang dicari & Ditemukan */}
      <View style={dashStyles.quickRow}>
        <Pressable
          style={dashStyles.quickCard}
          onPress={() =>
            router.push({ pathname: "/jelajahi" as any, params: { status: "Dicari" } })
          }
        >
          <View style={[dashStyles.quickIcon, { backgroundColor: colors.statusLostBg }]}>
            <Ionicons name="search" size={18} color={colors.statusLostText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={dashStyles.quickTitle}>Barang dicari</Text>
            <Text style={dashStyles.quickSub}>
              {totalDicari.toLocaleString("id-ID")} laporan hilang
            </Text>
          </View>
        </Pressable>

        <Pressable
          style={dashStyles.quickCard}
          onPress={() =>
            router.push({ pathname: "/jelajahi" as any, params: { status: "Ditemukan" } })
          }
        >
          <View style={[dashStyles.quickIcon, { backgroundColor: colors.statusFoundBg }]}>
            <Ionicons name="archive-outline" size={18} color={colors.statusFoundText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={dashStyles.quickTitle}>Ditemukan</Text>
            <Text style={dashStyles.quickSub}>
              {totalDitemukan.toLocaleString("id-ID")} barang temuan
            </Text>
          </View>
        </Pressable>
      </View>

      {/* Section Header: Laporan terbaru */}
      <View style={dashStyles.sectionRow}>
        <Text style={dashStyles.sectionTitle}>Laporan terbaru</Text>
        <Pressable onPress={() => router.push("/jelajahi" as any)} hitSlop={8}>
          <Text style={dashStyles.seeAll}>Lihat semua</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={dashStyles.screen} edges={["top"]}>
      {/* Top App Bar */}
      <View style={dashStyles.topBar}>
        <Logo variant="full" size="small" />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {isAdmin ? (
            <Pressable
              onPress={() => router.replace("/admin" as any)}
              style={dashStyles.adminPill}
            >
              <Text style={dashStyles.adminPillText}>Admin</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => router.push("/notifikasi" as any)}
            style={dashStyles.bellBtn}
            hitSlop={8}
          >
            <Ionicons
              name="notifications-outline"
              size={20}
              color={colors.textPrimary}
            />
            {unreadCount > 0 ? <View style={dashStyles.unreadDot} /> : null}
          </Pressable>
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat laporan kampus..." />
        </View>
      ) : error ? (
        <View style={{ flex: 1 }}>
          <ErrorMessage pesan={error} onUlangi={() => ambilHalamanAwal(false)} />
        </View>
      ) : (
        // [UAP - Modul 2 & 5] FlatList Virtualization & Infinite Scroll
        <FlatList
          key={`dash-cols-${numColumns}`}
          data={items}
          keyExtractor={keyExtractor}
          numColumns={numColumns}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={dashStyles.listContent}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={5}
          updateCellsBatchingPeriod={50}
          removeClippedSubviews={Platform.OS === "android"}
          onEndReached={muatLebihBanyak}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => ambilHalamanAwal(true)}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={renderDashboardHeader()}
          renderItem={renderBarangItem}
          ListEmptyComponent={
            <View style={dashStyles.emptyBox}>
              <Ionicons name="search-outline" size={30} color={colors.primary} />
              <Text style={dashStyles.emptyTitle}>Belum ada laporan cocok</Text>
              <Text style={dashStyles.emptySub}>
                Coba ubah kata kunci atau reset filter pencarian Anda.
              </Text>
            </View>
          }
          ListFooterComponent={
            hasMore ? (
              <View style={{ paddingVertical: 14, alignItems: "center" }}>
                {loadingMore ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Pressable
                    onPress={muatLebihBanyak}
                    style={dashStyles.loadMoreBtn}
                  >
                    <Text style={dashStyles.loadMoreText}>Muat lebih banyak</Text>
                  </Pressable>
                )}
              </View>
            ) : undefined
          }
        />
      )}

      <UserBottomNav active="beranda" />

      <FilterSheetModal
        visible={showFilter}
        onClose={() => setShowFilter(false)}
        values={filters}
        onApply={setFilters}
      />
    </SafeAreaView>
  );
}

const dashStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.background,
  },
  adminPill: {
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  adminPillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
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
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  listContent: {
    paddingHorizontal: 11,
    paddingBottom: 24,
  },
  headerBlock: {
    paddingHorizontal: 5,
  },
  greeting: {
    fontSize: 22,
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.5,
    marginTop: 4,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
    marginBottom: 14,
  },
  locationText: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: "500",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.darkHero,
    alignItems: "center",
    justifyContent: "center",
  },
  heroBanner: {
    backgroundColor: colors.darkHero,
    borderRadius: 22,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    overflow: "hidden",
  },
  heroContent: {
    flex: 1,
    paddingRight: 10,
  },
  heroKicker: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.secondaryTint,
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: "900",
    color: "#FFFFFF",
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 11.5,
    color: "rgba(255,255,255,0.72)",
    marginTop: 6,
    marginBottom: 14,
    lineHeight: 16,
  },
  heroCta: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9999,
  },
  heroCtaText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "800",
  },
  heroArt: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "rgba(251, 234, 235, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  quickRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 18,
  },
  quickCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  quickSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  seeAll: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.primary,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 36,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.textPrimary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 4,
  },
  loadMoreBtn: {
    backgroundColor: colors.secondaryTint,
    borderWidth: 1,
    borderColor: colors.secondaryTintBorder,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 9999,
  },
  loadMoreText: {
    color: colors.primary,
    fontSize: 12.5,
    fontWeight: "800",
  },
});

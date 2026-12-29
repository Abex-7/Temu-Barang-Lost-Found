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
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import BarangCard from "../components/BarangCard";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import UserBottomNav from "../components/UserBottomNav";
import FilterSheetModal, { FilterStatus, FilterValues } from "../components/FilterSheetModal";
import { muatBarangTerpaginasi } from "../services/barangService";
import { Barang } from "../types/barang";
import { useNotifications } from "../context/NotificationContext";
import { useSavedItems } from "../context/SavedItemsContext";
import { colors } from "../styles/styles";

const PAGE_SIZE = 18;

export default function JelajahiScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ status?: string; saved?: string }>();
  const { unreadCount } = useNotifications();
  const { savedIds, isSaved, toggleSaved } = useSavedItems();
  const { width } = useWindowDimensions();

  const numColumns = width >= 1100 ? 3 : 2;

  const [modeTab, setModeTab] = useState<"semua" | "disimpan">(
    params.saved === "1" ? "disimpan" : "semua"
  );
  const [keyword, setKeyword] = useState<string>("");
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>("");
  const [showFilter, setShowFilter] = useState<boolean>(false);
  const [filters, setFilters] = useState<FilterValues>({
    status:
      params.status === "Dicari" || params.status === "Ditemukan"
        ? params.status
        : "Semua",
    kategori: "Semua",
    lokasi: "Semua Lokasi",
    sortOrder: "terbaru",
  });

  const [items, setItems] = useState<Barang[]>([]);
  const [page, setPage] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.status === "Dicari" || params.status === "Ditemukan") {
      setFilters((prev) => ({ ...prev, status: params.status as FilterStatus }));
    }
    if (params.saved === "1") {
      setModeTab("disimpan");
    }
  }, [params.status, params.saved]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedKeyword(keyword), 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const effectiveKeyword = useMemo(() => {
    const parts: string[] = [];
    if (debouncedKeyword.trim()) parts.push(debouncedKeyword.trim());
    if (filters.lokasi !== "Semua Lokasi") parts.push(filters.lokasi);
    return parts.join(" ");
  }, [debouncedKeyword, filters.lokasi]);

  const muatAwal = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await muatBarangTerpaginasi({
          status: filters.status,
          keyword: effectiveKeyword,
          kategori: filters.kategori,
          page: 0,
          pageSize: PAGE_SIZE,
        });
        const data =
          filters.sortOrder === "terlama" ? [...res.data].reverse() : res.data;
        setItems(data);
        setPage(0);
        setHasMore(res.hasMore);
      } catch (e) {
        if (!isRefresh) {
          setError(
            e instanceof Error ? e.message : "Gagal memuat daftar barang."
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
    muatAwal(false);
  }, [muatAwal]);

  const muatLagi = async () => {
    if (loadingMore || !hasMore || loading || modeTab === "disimpan") return;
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
        const ids = new Set(prev.map((i) => i.id));
        return [...prev, ...res.data.filter((i) => !ids.has(i.id))];
      });
      setPage(nextPage);
      setHasMore(res.hasMore);
    } catch {
      // Abaikan error latar
    } finally {
      setLoadingMore(false);
    }
  };

  const displayedItems = useMemo(() => {
    if (modeTab === "disimpan") {
      return items.filter((it) => savedIds.includes(it.id));
    }
    return items;
  }, [items, modeTab, savedIds]);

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

  const renderItem = useCallback(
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

  const pageTitle =
    filters.status === "Dicari"
      ? "Barang Dicari"
      : filters.status === "Ditemukan"
      ? "Barang Ditemukan"
      : "Jelajahi Barang";

  return (
    <SafeAreaView style={jelajahiStyles.screen} edges={["top"]}>
      {/* Header */}
      <View style={jelajahiStyles.topBar}>
        <Text style={jelajahiStyles.title}>{pageTitle}</Text>
        <Pressable
          onPress={() => router.push("/notifikasi" as any)}
          style={jelajahiStyles.bellBtn}
          hitSlop={8}
        >
          <Ionicons name="notifications-outline" size={20} color={colors.textPrimary} />
          {unreadCount > 0 ? <View style={jelajahiStyles.unreadDot} /> : null}
        </Pressable>
      </View>

      {/* Search + Dark Filter Button */}
      <View style={jelajahiStyles.searchRow}>
        <View style={jelajahiStyles.searchWrap}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={jelajahiStyles.searchInput}
            placeholder="Cari nama barang, lokasi..."
            placeholderTextColor={colors.textMuted}
            value={keyword}
            onChangeText={setKeyword}
          />
          {keyword.length > 0 ? (
            <Pressable onPress={() => setKeyword("")} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          onPress={() => setShowFilter(true)}
          style={jelajahiStyles.filterBtn}
        >
          <Ionicons name="options-outline" size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* Segmented Control: Semua laporan | Disimpan */}
      <View style={jelajahiStyles.segment}>
        <Pressable
          style={[
            jelajahiStyles.segmentBtn,
            modeTab === "semua" && jelajahiStyles.segmentBtnActive,
          ]}
          onPress={() => setModeTab("semua")}
        >
          <Text
            style={[
              jelajahiStyles.segmentText,
              modeTab === "semua" && jelajahiStyles.segmentTextActive,
            ]}
          >
            Semua laporan
          </Text>
        </Pressable>
        <Pressable
          style={[
            jelajahiStyles.segmentBtn,
            modeTab === "disimpan" && jelajahiStyles.segmentBtnActive,
          ]}
          onPress={() => setModeTab("disimpan")}
        >
          <Text
            style={[
              jelajahiStyles.segmentText,
              modeTab === "disimpan" && jelajahiStyles.segmentTextActive,
            ]}
          >
            Disimpan ({savedIds.length})
          </Text>
        </Pressable>
      </View>

      {/* Status Chips */}
      <View style={jelajahiStyles.chipsRow}>
        {(["Semua", "Dicari", "Ditemukan"] as FilterStatus[]).map((st) => {
          const active = filters.status === st;
          return (
            <Pressable
              key={st}
              onPress={() => setFilters((p) => ({ ...p, status: st }))}
              style={[jelajahiStyles.chip, active && jelajahiStyles.chipActive]}
            >
              <Text
                style={[
                  jelajahiStyles.chipText,
                  active && jelajahiStyles.chipTextActive,
                ]}
              >
                {st}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Grid Feed */}
      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat daftar laporan..." />
        </View>
      ) : error ? (
        <View style={{ flex: 1 }}>
          <ErrorMessage pesan={error} onUlangi={() => muatAwal(false)} />
        </View>
      ) : (
        <FlatList
          key={`jelajahi-cols-${numColumns}`}
          data={displayedItems}
          keyExtractor={keyExtractor}
          numColumns={numColumns}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={jelajahiStyles.listContent}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={5}
          updateCellsBatchingPeriod={50}
          removeClippedSubviews={Platform.OS === "android"}
          onEndReached={muatLagi}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => muatAwal(true)}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={jelajahiStyles.listHeader}>
              <Text style={jelajahiStyles.listHeading}>Laporan barang</Text>
              <Text style={jelajahiStyles.sortLabel}>
                {filters.sortOrder === "terlama" ? "Terlama" : "Terbaru"}
              </Text>
            </View>
          }
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={jelajahiStyles.emptyBox}>
              <Ionicons
                name={modeTab === "disimpan" ? "bookmark-outline" : "search-outline"}
                size={30}
                color={colors.primary}
              />
              <Text style={jelajahiStyles.emptyTitle}>
                {modeTab === "disimpan"
                  ? "Belum Ada Barang Disimpan"
                  : "Barang Tidak Ditemukan"}
              </Text>
              <Text style={jelajahiStyles.emptySub}>
                {modeTab === "disimpan"
                  ? "Tekan ikon bookmark pada kartu barang untuk menyimpannya di sini."
                  : "Coba ubah filter atau kata kunci pencarian."}
              </Text>
            </View>
          }
          ListFooterComponent={
            hasMore && modeTab === "semua" ? (
              <View style={{ paddingVertical: 14, alignItems: "center" }}>
                {loadingMore ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Pressable onPress={muatLagi} style={jelajahiStyles.loadMoreBtn}>
                    <Text style={jelajahiStyles.loadMoreText}>Muat lebih banyak</Text>
                  </Pressable>
                )}
              </View>
            ) : undefined
          }
        />
      )}

      <UserBottomNav active="jelajahi" />

      <FilterSheetModal
        visible={showFilter}
        onClose={() => setShowFilter(false)}
        values={filters}
        onApply={setFilters}
      />
    </SafeAreaView>
  );
}

const jelajahiStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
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
    letterSpacing: -0.5,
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
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  searchWrap: {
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
  segmentText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  segmentTextActive: {
    fontWeight: "800",
    color: colors.primary,
  },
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
  chipText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 11,
    paddingBottom: 24,
  },
  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 5,
    marginTop: 4,
    marginBottom: 10,
  },
  listHeading: {
    fontSize: 15.5,
    fontWeight: "900",
    color: colors.textPrimary,
  },
  sortLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.primary,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 40,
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

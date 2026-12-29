import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Platform,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AdminLaporanItem from "../../components/AdminLaporanItem";
import AdminBottomNav from "../../components/AdminBottomNav";
import Loading from "../../components/Loading";
import ErrorMessage from "../../components/ErrorMessage";
import { muatBarangAdmin } from "../../services/barangService";
import { useAuth } from "../../context/AuthContext";
import { Barang, StatusVerifikasi } from "../../types/barang";
import { colors } from "../../styles/styles";

type AdminChip = "Semua" | "Review" | "Aktif" | "Selesai";

const PAGE_SIZE = 20;

export default function AdminLaporanScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { isAdmin, loading: authLoading } = useAuth();

  const [chip, setChip] = useState<AdminChip>(
    params.filter === "Review" ||
      params.filter === "Aktif" ||
      params.filter === "Selesai"
      ? params.filter
      : "Semua"
  );
  const [keyword, setKeyword] = useState<string>("");
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>("");

  const [items, setItems] = useState<Barang[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.replace("/");
    }
  }, [authLoading, isAdmin, router]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedKeyword(keyword), 300);
    return () => clearTimeout(t);
  }, [keyword]);

  const mappedStatusVerif = (): "Semua" | StatusVerifikasi => {
    if (chip === "Review") return "Menunggu";
    if (chip === "Aktif") return "Disetujui";
    if (chip === "Selesai") return "Selesai";
    return "Semua";
  };

  const muatAwal = useCallback(
    async (isRefresh = false) => {
      if (!isAdmin) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await muatBarangAdmin({
          statusVerifikasi: mappedStatusVerif(),
          keyword: debouncedKeyword,
          page: 0,
          pageSize: PAGE_SIZE,
        });
        setItems(res.data);
        setTotalCount(res.totalCount);
        setPage(0);
        setHasMore(res.hasMore);
      } catch (e) {
        if (!isRefresh) {
          setError(
            e instanceof Error ? e.message : "Gagal memuat daftar laporan."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin, chip, debouncedKeyword]
  );

  useEffect(() => {
    muatAwal(false);
  }, [muatAwal]);

  const muatLagi = async () => {
    if (loadingMore || !hasMore || loading) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await muatBarangAdmin({
        statusVerifikasi: mappedStatusVerif(),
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

  const renderItem = useCallback(
    ({ item }: { item: Barang }) => (
      <AdminLaporanItem item={item} onPress={bukaDetail} />
    ),
    [bukaDetail]
  );

  return (
    <SafeAreaView style={lapStyles.safe} edges={["top"]}>
      <View style={lapStyles.header}>
        <Text style={lapStyles.title}>Monitoring laporan</Text>
      </View>

      <View style={lapStyles.searchRow}>
        <View style={lapStyles.searchWrap}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={lapStyles.searchInput}
            placeholder="Cari laporan atau lokasi..."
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
      </View>

      <View style={lapStyles.chipsRow}>
        {(["Semua", "Review", "Aktif", "Selesai"] as AdminChip[]).map((c) => {
          const active = chip === c;
          return (
            <Pressable
              key={c}
              onPress={() => setChip(c)}
              style={[lapStyles.chip, active && lapStyles.chipActive]}
            >
              <Text
                style={[lapStyles.chipText, active && lapStyles.chipTextActive]}
              >
                {c}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat laporan..." />
        </View>
      ) : error ? (
        <View style={{ flex: 1 }}>
          <ErrorMessage pesan={error} onUlangi={() => muatAwal(false)} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={lapStyles.listContent}
          showsVerticalScrollIndicator={false}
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
            <View style={lapStyles.listHeader}>
              <Text style={lapStyles.countText}>
                {totalCount.toLocaleString("id-ID")} laporan ditemukan
              </Text>
            </View>
          }
          ListEmptyComponent={
            <View style={lapStyles.emptyBox}>
              <Ionicons
                name="checkmark-done-outline"
                size={30}
                color={colors.primary}
              />
              <Text style={lapStyles.emptyTitle}>Tidak Ada Laporan</Text>
              <Text style={lapStyles.emptySub}>
                Belum ada laporan untuk filter "{chip}".
              </Text>
            </View>
          }
          ListFooterComponent={
            hasMore ? (
              <View style={{ paddingVertical: 12, alignItems: "center" }}>
                {loadingMore ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Pressable onPress={muatLagi} style={lapStyles.loadMoreBtn}>
                    <Text style={lapStyles.loadMoreText}>Muat lebih banyak</Text>
                  </Pressable>
                )}
              </View>
            ) : undefined
          }
        />
      )}

      <AdminBottomNav active="laporan" />
    </SafeAreaView>
  );
}

const lapStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  title: { fontSize: 21, fontWeight: "900", color: colors.textPrimary },
  searchRow: { paddingHorizontal: 16, marginBottom: 12 },
  searchWrap: {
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
  searchInput: { flex: 1, fontSize: 13.5, color: colors.textPrimary },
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
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  listHeader: { marginBottom: 10 },
  countText: { fontSize: 12.5, fontWeight: "700", color: colors.textSecondary },
  emptyBox: { alignItems: "center", paddingVertical: 40 },
  emptyTitle: { fontSize: 15, fontWeight: "800", color: colors.textPrimary, marginTop: 10 },
  emptySub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 4 },
  loadMoreBtn: {
    backgroundColor: colors.secondaryTint,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 9999,
  },
  loadMoreText: { fontSize: 12.5, fontWeight: "800", color: colors.primary },
});

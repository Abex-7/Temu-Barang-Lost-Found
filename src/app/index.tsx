import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import SearchBar from "../components/SearchBar";
import BarangCard from "../components/BarangCard";
import Loading from "../components/Loading";
import ErrorMessage from "../components/ErrorMessage";
import Logo from "../components/Logo";
import {
  muatBarangTerpaginasi,
  muatRingkasanJumlahBarang,
} from "../services/barangService";
import { Barang, StatusBarang } from "../types/barang";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { styles, colors } from "../styles/styles";

// Pilihan tab status
type Tab = "Semua" | StatusBarang;
// Array of object
// Kategori barang dengan icon pendukung bergaya DoorDash
const KATEGORI_LIST = [
  { id: "Semua", label: "Semua", icon: "grid-outline" },
  { id: "Kunci", label: "Kunci", icon: "key-outline" },
  { id: "Dompet", label: "Dompet", icon: "wallet-outline" },
  { id: "Elektronik", label: "Elektronik", icon: "phone-portrait-outline" },
  { id: "Tas", label: "Tas", icon: "briefcase-outline" },
  { id: "Dokumen", label: "Dokumen", icon: "card-outline" },
  { id: "Aksesoris", label: "Aksesoris", icon: "watch-outline" },
  { id: "Lainnya", label: "Lainnya", icon: "cube-outline" },
];

const PAGE_SIZE = 18;

export default function Index() {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { unreadCount } = useNotifications();
  const { width } = useWindowDimensions();

  // Grid responsif: 1 kolom di HP, 2 kolom di tablet, 3 kolom di desktop web
  const numColumns = width >= 1100 ? 3 : width >= 640 ? 2 : 1;
  //useState nyimpan data yg tampil
  // STATE data feed vertikal terpaginasi (mendukung 100.000+ data dengan lancar)
  const [items, setItems] = useState<Barang[]>([]);
  const [totalTabCount, setTotalTabCount] = useState<number>(0);
  const [totalDitemukan, setTotalDitemukan] = useState<number>(0);
  const [totalDicari, setTotalDicari] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // STATE filter tampilan + debounce search
  const [keyword, setKeyword] = useState<string>("");
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>("");
  const [tab, setTab] = useState<Tab>("Semua");
  const [kategoriTerpilih, setKategoriTerpilih] = useState<string>("Semua");
  const [disimpan, setDisimpan] = useState<string[]>([]);
  const nomorPermintaan = useRef<number>(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(keyword);
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const ambilHalamanAwal = useCallback(
    async (isRefresh: boolean = false) => {
      const nomor = ++nomorPermintaan.current;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [ringkasan, resFeed] = await Promise.all([
          debouncedKeyword.trim()
            ? null
            : muatRingkasanJumlahBarang("", kategoriTerpilih),
          muatBarangTerpaginasi({
            status: tab,
            keyword: debouncedKeyword,
            kategori: kategoriTerpilih,
            page: 0,
            pageSize: PAGE_SIZE,
          }),
        ]);

        if (nomor !== nomorPermintaan.current) return;

        const jumlah = resFeed.ringkasan ?? ringkasan;
        setTotalDitemukan(jumlah?.ditemukan ?? 0);
        setTotalDicari(jumlah?.dicari ?? 0);

        setItems(resFeed.data);
        setTotalTabCount(resFeed.totalCount);
        setPage(0);
        setHasMore(resFeed.hasMore);
      } catch (e) {
        if (!isRefresh && nomor === nomorPermintaan.current) {
          setError(
            e instanceof Error
              ? e.message
              : "Terjadi kesalahan saat memuat data"
          );
        }
      } finally {
        if (nomor === nomorPermintaan.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [debouncedKeyword, kategoriTerpilih, tab]
  );

  useEffect(() => {
    ambilHalamanAwal(false);
  }, [ambilHalamanAwal]);

  const muat = () => ambilHalamanAwal(false);
  const handleRefresh = useCallback(() => {
    ambilHalamanAwal(true);
  }, [ambilHalamanAwal]);

  const muatLebihBanyak = async () => {
    if (loadingMore || !hasMore || loading) return;
    setLoadingMore(true);
    const nomor = nomorPermintaan.current;
    try {
      const nextPage = page + 1;
      const res = await muatBarangTerpaginasi({
        status: tab,
        keyword: debouncedKeyword,
        kategori: kategoriTerpilih,
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      if (nomor !== nomorPermintaan.current) return;
      setItems((prev) => {
        const ids = new Set(prev.map((item) => item.id));
        const unik = res.data.filter((item) => !ids.has(item.id));
        return [...prev, ...unik];
      });
      setPage(nextPage);
      setHasMore(res.hasMore);
    } catch {
      // Abaikan error load more latar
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

  const toggleSimpan = useCallback((id: string) => {
    setDisimpan((sebelumnya) =>
      sebelumnya.includes(id)
        ? sebelumnya.filter((item) => item !== id)
        : [...sebelumnya, id]
    );
  }, []);

  const keyExtractor = useCallback((item: Barang) => item.id, []);

  const itemWrapperStyle = useMemo(
    () => ({
      flex: 1 / numColumns,
      maxWidth: `${100 / numColumns}%` as `${number}%`,
      paddingHorizontal: numColumns > 1 ? 6 : 0,
      marginBottom: 14,
    }),
    [numColumns]
  );

  const renderBarangItem = useCallback(
    ({ item }: { item: Barang }) => (
      <View style={itemWrapperStyle}>
        <BarangCard
          barang={item}
          fullWidth
          disimpan={disimpan.includes(item.id)}
          onPress={bukaDetail}
          onToggleSimpan={toggleSimpan}
        />
      </View>
    ),
    [itemWrapperStyle, disimpan, bukaDetail, toggleSimpan]
  );

  const laporBarang = () => {
    router.push("/barang/tambah");
  };

  const judulSection =
    tab === "Ditemukan"
      ? "Ditemukan di sekitar kampus"
      : tab === "Dicari"
      ? "Sedang dicari pemiliknya"
      : "Laporan Terbaru Kampus";

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {/* 1. Header Minimalis & Modern: TEMU BARANG */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          {/* Logo TEMU BARANG (tanpa Lost&Found) */}
          <Logo variant="full" size="medium" />

          {/* Shortcut Notifikasi & Profil */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {isAdmin && (
              <Pressable
                onPress={() => router.replace("/admin" as any)}
                hitSlop={8}
                style={{
                  backgroundColor: colors.primary,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 9999,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: "800", color: "#FFFFFF" }}>
                  Dashboard Admin
                </Text>
              </Pressable>
            )}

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

      {/* 2. Search Bar Bergaya DoorDash Full-Pill */}
      <SearchBar
        value={keyword}
        onChangeText={setKeyword}
        onFilterPress={() => {
          if (kategoriTerpilih !== "Semua") setKategoriTerpilih("Semua");
        }}
      />

      {/* 3. DoorDash Category Chips Carousel (Horizontal Scroll) */}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryCarousel}
        >
          {KATEGORI_LIST.map((kat) => { //loop tombol kategori
            const isAktif = kategoriTerpilih === kat.id;
            return (
              <Pressable
                key={kat.id}
                style={[
                  styles.categoryChip,
                  isAktif && styles.categoryChipActive,
                ]}
                onPress={() => setKategoriTerpilih(kat.id)}
              >
                <Ionicons
                  name={kat.icon as any}
                  size={15}
                  color={isAktif ? colors.textInverted : colors.primary}
                />
                <Text
                  style={[
                    styles.categoryChipText,
                    isAktif && styles.categoryChipTextActive,
                  ]}
                >
                  {kat.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* 4. Filter Status Bar Bergaya Pill (Konsisten dengan Admin) */}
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
        {(
          [
            { id: "Semua" as Tab, label: "Semua Status" },
            { id: "Dicari" as Tab, label: `📢 Dicari (${totalDicari.toLocaleString("id-ID")})` },
            { id: "Ditemukan" as Tab, label: `✓ Ditemukan (${totalDitemukan.toLocaleString("id-ID")})` },
          ]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={{
                flex: item.id === "Semua" ? 0.9 : 1.05,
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
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 5. Main Vertical Feed Area (Scroll ke Bawah + Grid Responsif + Infinite Scroll) */}
      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Mengambil data barang kampus..." />
        </View>
      ) : error ? (
        <View style={{ flex: 1 }}>
          <ErrorMessage pesan={error} onUlangi={muat} />
        </View>
      ) : (
        <FlatList
          key={`feed-cols-${numColumns}`}
          data={items}
          keyExtractor={keyExtractor}
          numColumns={numColumns}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: numColumns > 1 ? 10 : 16 },
          ]}
          columnWrapperStyle={
            numColumns > 1 ? { justifyContent: "flex-start" } : undefined
          }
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
              onRefresh={handleRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            items.length > 0 ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginTop: 14,
                  marginBottom: 12,
                  paddingHorizontal: numColumns > 1 ? 6 : 2,
                }}
              >
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionTitle}>{judulSection}</Text>
                  <View style={styles.sectionCountBadge}>
                    <Text style={styles.sectionCountText}>
                      {totalTabCount.toLocaleString("id-ID")}
                    </Text>
                  </View>
                </View>

                <Text
                  style={{
                    fontSize: 12,
                    color: colors.textSecondary,
                    fontWeight: "600",
                  }}
                >
                  Menampilkan {items.length.toLocaleString("id-ID")}
                </Text>
              </View>
            ) : undefined
          }
          renderItem={renderBarangItem}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconWrap}>
                <Ionicons name="search" size={26} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>Barang Tidak Ditemukan</Text>
              <Text style={styles.emptySubtitle}>
                {keyword.trim().length > 0
                  ? `Tidak ada barang yang cocok dengan "${keyword}". Coba kata kunci lain.`
                  : kategoriTerpilih !== "Semua"
                  ? `Belum ada barang di kategori "${kategoriTerpilih}".`
                  : "Belum ada laporan barang yang sesuai."}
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
                    style={{
                      backgroundColor: colors.secondaryTint,
                      borderWidth: 1,
                      borderColor: colors.secondaryTintBorder,
                      paddingHorizontal: 20,
                      paddingVertical: 10,
                      borderRadius: 9999,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Ionicons
                      name="chevron-down-circle-outline"
                      size={18}
                      color={colors.primary}
                    />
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

      {/* 6. DoorDash Bottom Dock: Floating CTA Pill Button + Bottom Tab Bar */}
      <View style={styles.bottomNavWrapper}>
        <Pressable
          style={styles.tombol}
          onPress={laporBarang}
          android_ripple={{ color: "rgba(255, 255, 255, 0.2)" }}
        >
          <Ionicons name="add-circle" size={18} color="#FFFFFF" />
          <Text style={styles.tombolText}>+ Laporkan Barang Baru</Text>
        </Pressable>

        <View style={styles.bottomTabBar}>
          <Pressable
            style={styles.bottomTabItem}
            onPress={() => {
              setTab("Semua");
              setKategoriTerpilih("Semua");
            }}
            hitSlop={6}
          >
            <Ionicons
              name={tab === "Semua" ? "grid" : "grid-outline"}
              size={20}
              color={tab === "Semua" ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[
                styles.bottomTabLabel,
                tab === "Semua" && styles.bottomTabLabelAktif,
              ]}
            >
              Semua
            </Text>
          </Pressable>

          <Pressable
            style={styles.bottomTabItem}
            onPress={() => setTab("Dicari")}
            hitSlop={6}
          >
            <Ionicons
              name={tab === "Dicari" ? "megaphone" : "megaphone-outline"}
              size={20}
              color={tab === "Dicari" ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[
                styles.bottomTabLabel,
                tab === "Dicari" && styles.bottomTabLabelAktif,
              ]}
            >
              Dicari
            </Text>
          </Pressable>

          <Pressable
            style={styles.bottomTabItem}
            onPress={() => setTab("Ditemukan")}
            hitSlop={6}
          >
            <Ionicons
              name={
                tab === "Ditemukan"
                  ? "checkmark-circle"
                  : "checkmark-circle-outline"
              }
              size={20}
              color={tab === "Ditemukan" ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[
                styles.bottomTabLabel,
                tab === "Ditemukan" && styles.bottomTabLabelAktif,
              ]}
            >
              Ditemukan
            </Text>
          </Pressable>

          <Pressable
            style={styles.bottomTabItem}
            onPress={() => router.push("/profil")}
            hitSlop={6}
          >
            <Ionicons
              name="person-outline"
              size={20}
              color={colors.textSecondary}
            />
            <Text style={styles.bottomTabLabel}>Profil</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

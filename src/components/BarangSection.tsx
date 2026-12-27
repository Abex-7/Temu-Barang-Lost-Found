import React, { useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BarangCard from "./BarangCard";
import { Barang } from "../types/barang";
import { styles, colors } from "../styles/styles";

interface BarangSectionProps {
  judul: string;
  data: Barang[];
  totalCount?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  disimpan: string[];
  onToggleSimpan: (id: string) => void;
  onBukaDetail: (id: string) => void;
  onLihatSemua: () => void;
}

export default function BarangSection({
  judul,
  data,
  totalCount,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  disimpan,
  onToggleSimpan,
  onBukaDetail,
  onLihatSemua,
}: BarangSectionProps) {
  const displayCount = (totalCount ?? data.length).toLocaleString("id-ID");

  const keyExtractor = useCallback((item: Barang) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: Barang }) => (
      <BarangCard
        barang={item}
        disimpan={disimpan.includes(item.id)}
        onPress={onBukaDetail}
        onToggleSimpan={onToggleSimpan}
      />
    ),
    [disimpan, onBukaDetail, onToggleSimpan]
  );

  return (
    <View style={styles.section}>
      {/* Header section bergaya DoorDash dengan judul tegas & action */}
      <Pressable
        style={styles.sectionHeader}
        onPress={onLihatSemua}
        hitSlop={8}
      >
        <View style={styles.sectionTitleRow}>
          <Text style={styles.sectionTitle}>{judul}</Text>
          <View style={styles.sectionCountBadge}>
            <Text style={styles.sectionCountText}>{displayCount}</Text>
          </View>
        </View>

        <View style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>Lihat Semua</Text>
          <Ionicons
            name="chevron-forward"
            size={15}
            color={colors.primary}
          />
        </View>
      </Pressable>

      {/* FlatList Horizontal Tervirtualisasi (aman hingga 100.000+ baris tanpa OOM) */}
      <FlatList
        horizontal
        data={data}
        keyExtractor={keyExtractor}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.sectionList}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === "android"}
        onEndReached={() => {
          if (hasMore && !loadingMore && onLoadMore) {
            onLoadMore();
          }
        }}
        onEndReachedThreshold={0.4}
        renderItem={renderItem}
        ListFooterComponent={
          hasMore ? (
            <View
              style={{
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 14,
                height: 210,
              }}
            >
              {loadingMore ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Pressable
                  onPress={onLoadMore}
                  style={{
                    backgroundColor: colors.secondaryTint,
                    borderWidth: 1,
                    borderColor: colors.secondaryTintBorder,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 9999,
                    alignItems: "center",
                  }}
                >
                  <Ionicons
                    name="arrow-forward-circle-outline"
                    size={22}
                    color={colors.primary}
                  />
                  <Text
                    style={{
                      color: colors.primary,
                      fontSize: 11,
                      fontWeight: "800",
                      marginTop: 4,
                    }}
                  >
                    Muat Lagi
                  </Text>
                </Pressable>
              )}
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

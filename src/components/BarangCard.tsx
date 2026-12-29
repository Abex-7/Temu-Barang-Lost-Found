import React, { memo, useCallback } from "react";
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../styles/styles";
import { Barang } from "../types/barang";
import { getGambarBarangAman } from "../services/barangService";
import CachedBarangImage from "./CachedBarangImage";

interface BarangCardProps {
  barang: Barang;
  disimpan: boolean;
  onPress: (id: string) => void;
  onToggleSimpan: (id: string) => void;
  fullWidth?: boolean;
}

function formatTanggalRingkas(iso?: string): string {
  if (!iso) return "Hari ini";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Hari ini";
  const diffHours = (Date.now() - date.getTime()) / 3600000;
  if (diffHours < 24 && diffHours >= 0) return "Hari ini";
  if (diffHours < 48 && diffHours >= 24) return "Kemarin";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

/**
 * BarangCard - Mengadopsi desain referensi modern:
 * - Gambar rounded dengan pill status di kiri atas & tombol bookmark di kanan atas
 * - Tetap menjaga badge Dokumen Privat & CachedBarangImage (expo-image memory-disk)
 */
function BarangCard({
  barang,
  disimpan,
  onPress,
  onToggleSimpan,
  fullWidth = false,
}: BarangCardProps) {
  const isDitemukan = barang.status === "Ditemukan";

  const handlePress = useCallback(() => {
    onPress(barang.id);
  }, [onPress, barang.id]);

  const handleToggleSimpan = useCallback(() => {
    onToggleSimpan(barang.id);
  }, [onToggleSimpan, barang.id]);

  return (
    <Pressable
      style={[cardStyles.card, fullWidth && cardStyles.cardFull]}
      onPress={handlePress}
      android_ripple={{ color: "rgba(88, 24, 37, 0.08)" }}
    >
      <View style={[cardStyles.imageWrap, fullWidth && cardStyles.imageWrapFull]}>
        <CachedBarangImage
          uri={getGambarBarangAman(barang)}
          label={barang.nama}
          style={cardStyles.image}
        />

        {/* Status Pill (Merah untuk DICARI, Hijau untuk DITEMUKAN) */}
        <View
          style={[
            cardStyles.statusPill,
            isDitemukan ? cardStyles.pillFound : cardStyles.pillLost,
          ]}
        >
          <Text
            style={[
              cardStyles.statusText,
              isDitemukan ? cardStyles.textFound : cardStyles.textLost,
            ]}
          >
            {barang.status.toUpperCase()}
          </Text>
        </View>

        {/* Bookmark / Simpan Button */}
        <Pressable
          style={cardStyles.bookmarkBtn}
          onPress={handleToggleSimpan}
          hitSlop={8}
        >
          <Ionicons
            name={disimpan ? "bookmark" : "bookmark-outline"}
            size={15}
            color={disimpan ? colors.primary : colors.textSecondary}
          />
        </Pressable>

        {/* Privacy Badge jika dokumen privat */}
        {barang.is_private && (
          <View
            style={[
              cardStyles.privacyBadge,
              barang.privacy_status === "failed" && cardStyles.privacyBadgeFailed,
            ]}
          >
            <Ionicons
              name={
                barang.privacy_status === "failed"
                  ? "alert-circle"
                  : "shield-checkmark"
              }
              size={10}
              color="#FFFFFF"
            />
            <Text style={cardStyles.privacyText}>
              {barang.privacy_status === "failed" ? "Privat" : "Privat"}
            </Text>
          </View>
        )}
      </View>

      <View style={cardStyles.body}>
        <Text style={cardStyles.title} numberOfLines={1}>
          {barang.nama}
        </Text>

        <View style={cardStyles.metaRow}>
          <Ionicons
            name="location-outline"
            size={12}
            color={colors.textSecondary}
          />
          <Text style={cardStyles.metaText} numberOfLines={1}>
            {barang.lokasi}
          </Text>
        </View>

        <View style={cardStyles.metaRow}>
          <Ionicons
            name="time-outline"
            size={12}
            color={colors.textMuted}
          />
          <Text style={cardStyles.timeText} numberOfLines={1}>
            {formatTanggalRingkas(barang.created_at)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    width: 190,
    backgroundColor: colors.surface,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
      web: { boxShadow: "0 2px 8px rgba(0,0,0,0.04)" },
    }),
  },
  cardFull: {
    width: "100%",
  },
  imageWrap: {
    width: "100%",
    height: 118,
    backgroundColor: colors.surfaceSecondary,
    position: "relative",
  },
  imageWrapFull: {
    height: 128,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  statusPill: {
    position: "absolute",
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 1,
  },
  pillFound: {
    backgroundColor: colors.statusFoundBg,
    borderColor: colors.statusFoundBorder,
  },
  pillLost: {
    backgroundColor: colors.statusLostBg,
    borderColor: colors.statusLostBorder,
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  textFound: {
    color: colors.statusFoundText,
  },
  textLost: {
    color: colors.statusLostText,
  },
  bookmarkBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  privacyBadge: {
    position: "absolute",
    bottom: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(15, 23, 42, 0.84)",
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 9999,
  },
  privacyBadgeFailed: {
    backgroundColor: "rgba(220, 38, 38, 0.9)",
  },
  privacyText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "700",
  },
  body: {
    padding: 11,
    gap: 4,
  },
  title: {
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.textPrimary,
    marginBottom: 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: "500",
    color: colors.textSecondary,
  },
  timeText: {
    flex: 1,
    fontSize: 11,
    fontWeight: "500",
    color: colors.textMuted,
  },
});

export default memo(BarangCard);

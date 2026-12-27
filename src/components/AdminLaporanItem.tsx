import React, { memo, useCallback } from "react";
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Barang, StatusVerifikasi } from "../types/barang";
import { getGambarBarang } from "../services/barangService";
import { colors } from "../styles/styles";
import CachedBarangImage from "./CachedBarangImage";

interface BadgeStyleInfo {
  bg: string;
  border: string;
  text: string;
  icon:
    | "checkmark-circle"
    | "sync-circle"
    | "close-circle"
    | "checkmark-done-circle"
    | "time";
}

function getBadgeStyle(status?: StatusVerifikasi): BadgeStyleInfo {
  switch (status) {
    case "Disetujui":
      return {
        bg: "#ECFDF5",
        border: "#A7F3D0",
        text: "#059669",
        icon: "checkmark-circle",
      };
    case "Diproses":
      return {
        bg: "#EFF6FF",
        border: "#BFDBFE",
        text: "#2563EB",
        icon: "sync-circle",
      };
    case "Ditolak":
      return {
        bg: "#FEF2F2",
        border: "#FECACA",
        text: "#DC2626",
        icon: "close-circle",
      };
    case "Selesai":
      return {
        bg: "#F3F4F6",
        border: "#D1D5DB",
        text: "#374151",
        icon: "checkmark-done-circle",
      };
    case "Menunggu":
    default:
      return {
        bg: "#FFFBEB",
        border: "#FDE68A",
        text: "#D97706",
        icon: "time",
      };
  }
}

interface AdminLaporanItemProps {
  item: Barang;
  onPress: (id: string) => void;
}

/**
 * Item kartu laporan untuk Dashboard Admin yang dibungkus React.memo
 * dan menggunakan CachedBarangImage (expo-image memory-disk cache).
 */
function AdminLaporanItem({ item, onPress }: AdminLaporanItemProps) {
  const isDitemukan = item.status === "Ditemukan";
  const verifStatus: StatusVerifikasi = item.status_verifikasi ?? "Menunggu";
  const badge = getBadgeStyle(verifStatus);

  const handlePress = useCallback(() => {
    onPress(item.id);
  }, [onPress, item.id]);

  return (
    <Pressable onPress={handlePress} style={localStyles.card}>
      <View style={localStyles.imageContainer}>
        <CachedBarangImage
          uri={getGambarBarang(item.gambar, item.nama, item.kategori)}
          label={item.nama}
          style={localStyles.image}
        />
      </View>

      <View style={localStyles.content}>
        <View>
          <View style={localStyles.titleRow}>
            <Text style={localStyles.title} numberOfLines={1}>
              {item.nama}
            </Text>
            <View
              style={[
                localStyles.verifBadge,
                { backgroundColor: badge.bg, borderColor: badge.border },
              ]}
            >
              <Ionicons name={badge.icon} size={11} color={badge.text} />
              <Text style={[localStyles.verifBadgeText, { color: badge.text }]}>
                {verifStatus}
              </Text>
            </View>
          </View>

          <Text style={localStyles.subtitle} numberOfLines={1}>
            {item.lokasi} • {item.kategori}
          </Text>
        </View>

        <View style={localStyles.footerRow}>
          <View
            style={[
              localStyles.statusPill,
              isDitemukan
                ? localStyles.statusPillFound
                : localStyles.statusPillLost,
            ]}
          >
            <Text
              style={[
                localStyles.statusPillText,
                isDitemukan
                  ? localStyles.statusTextFound
                  : localStyles.statusTextLost,
              ]}
            >
              {isDitemukan ? "PENEMUAN" : "KEHILANGAN"}
            </Text>
          </View>

          <View style={localStyles.actionRow}>
            <Text style={localStyles.actionText}>Periksa &amp; Verifikasi</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.primary} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const localStyles = StyleSheet.create({
  card: {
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
  },
  imageContainer: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: colors.surfaceSecondary,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  content: {
    flex: 1,
    justifyContent: "space-between",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  verifBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  verifBadgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 3,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
    borderWidth: 1,
  },
  statusPillFound: {
    backgroundColor: colors.statusFoundBg,
    borderColor: colors.statusFoundBorder,
  },
  statusPillLost: {
    backgroundColor: colors.statusLostBg,
    borderColor: colors.statusLostBorder,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: "800",
  },
  statusTextFound: {
    color: colors.statusFoundText,
  },
  statusTextLost: {
    color: colors.statusLostText,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  actionText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
});

export default memo(AdminLaporanItem);

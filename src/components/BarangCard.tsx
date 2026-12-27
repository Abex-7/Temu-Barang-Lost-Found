import React, { memo, useCallback } from "react";
import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { styles, colors } from "../styles/styles";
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

/**
 * BarangCard - Mengadopsi tata letak DoorDash Store/Item Card:
 * - Menggunakan expo-image (CachedBarangImage) dengan cachePolicy="memory-disk"
 * - Dibungkus React.memo untuk mencegah re-render item yang tidak berubah saat scroll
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
      style={[styles.card, fullWidth && styles.cardVertical]}
      onPress={handlePress}
      android_ripple={{ color: "rgba(88, 24, 37, 0.08)" }}
    >
      <View style={[styles.gambarWrap, fullWidth && styles.gambarWrapVertical]}>
        <CachedBarangImage
          uri={getGambarBarangAman(barang)}
          label={barang.nama}
          style={styles.gambar}
        />

        {barang.is_private && (
          <View
            style={{
              position: "absolute",
              bottom: 10,
              left: 10,
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              backgroundColor:
                barang.privacy_status === "failed"
                  ? "rgba(220, 38, 38, 0.9)"
                  : "rgba(15, 23, 42, 0.82)",
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 9999,
            }}
          >
            <Ionicons
              name={
                barang.privacy_status === "failed"
                  ? "alert-circle"
                  : "shield-checkmark"
              }
              size={11}
              color="#FFFFFF"
            />
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 10,
                fontWeight: "700",
              }}
            >
              {barang.privacy_status === "failed"
                ? "Privat (Gagal Proses)"
                : "Dokumen Privat"}
            </Text>
          </View>
        )}

        {/* Floating Status Pill Overlay */}
        <View
          style={[
            styles.pill,
            isDitemukan ? styles.pillFound : styles.pillLost,
          ]}
        >
          <Ionicons
            name={isDitemukan ? "checkmark-circle" : "megaphone"}
            size={12}
            color={
              isDitemukan ? colors.statusFoundText : colors.statusLostText
            }
          />
          <Text
            style={[
              styles.pillText,
              isDitemukan ? styles.pillTextFound : styles.pillTextLost,
            ]}
          >
            {barang.status.toUpperCase()}
          </Text>
        </View>

        {/* Floating Heart / Bookmark Button */}
        <Pressable
          style={styles.hati}
          onPress={handleToggleSimpan}
          hitSlop={8}
        >
          <Ionicons
            name={disimpan ? "heart" : "heart-outline"}
            size={18}
            color={disimpan ? colors.primary : colors.textSecondary}
          />
        </Pressable>
      </View>

      {/* Card Info Content */}
      <View style={styles.cardContent}>
        <Text style={styles.nama} numberOfLines={1}>
          {barang.nama}
        </Text>

        <View style={styles.cardMetaRow}>
          <Ionicons
            name="location-sharp"
            size={12}
            color={colors.primary}
          />
          <Text style={styles.detail} numberOfLines={1}>
            {barang.lokasi}
          </Text>
          <Text style={styles.metaDot}>•</Text>
          <Text
            style={[styles.detail, { flex: 0, fontWeight: "600" }]}
            numberOfLines={1}
          >
            {barang.kategori}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export default memo(BarangCard);

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../styles/styles";

interface LogoProps {
  variant?: "full" | "icon" | "wordmark";
  size?: "small" | "medium" | "large";
  showSubtitle?: boolean;
}

/**
 * Komponen Logo Resmi Temu Barang:
 * Rounded-square search badge Maroon (#581825) + Wordmark TemuBarang.
 */
export default function Logo({
  variant = "full",
  size = "medium",
  showSubtitle = true,
}: LogoProps) {
  const iconSize = size === "small" ? 34 : size === "large" ? 48 : 40;
  const searchSize = size === "small" ? 18 : size === "large" ? 26 : 21;
  const titleFontSize = size === "small" ? 17 : size === "large" ? 23 : 20;

  const renderIconMark = () => (
    <View
      style={[
        styles.iconContainer,
        {
          width: iconSize,
          height: iconSize,
          borderRadius: Math.round(iconSize * 0.28),
        },
      ]}
    >
      <Ionicons name="search" size={searchSize} color="#FFFFFF" />
    </View>
  );

  if (variant === "icon") {
    return renderIconMark();
  }

  return (
    <View style={styles.container}>
      {renderIconMark()}
      <View style={styles.textWrap}>
        <Text style={[styles.titleDark, { fontSize: titleFontSize }]}>
          Temu<Text style={styles.titleMain}>Barang</Text>
        </Text>
        {showSubtitle && (
          <Text style={styles.subtitle}>Lost &amp; Found Kampus</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconContainer: {
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  textWrap: {
    justifyContent: "center",
  },
  titleDark: {
    fontWeight: "900",
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  titleMain: {
    fontWeight: "900",
    color: colors.primary,
  },
  subtitle: {
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.textSecondary,
    marginTop: -1,
  },
});

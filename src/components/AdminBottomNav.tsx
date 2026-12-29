import React from "react";
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../styles/styles";

export type AdminTabKey = "dashboard" | "laporan" | "pengguna" | "profil";

interface AdminBottomNavProps {
  active: AdminTabKey;
}

/**
 * Bottom Navigation 4-slot khusus Admin sesuai referensi desain:
 * Dashboard | Laporan | Pengguna | Profil
 */
export default function AdminBottomNav({ active }: AdminBottomNavProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const navigateTo = (tab: AdminTabKey) => {
    if (tab === active) return;
    if (tab === "dashboard") router.replace("/admin" as any);
    else if (tab === "laporan") router.replace("/admin/laporan" as any);
    else if (tab === "pengguna") router.replace("/admin/pengguna" as any);
    else router.replace("/profil");
  };

  const tabs: {
    key: AdminTabKey;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { key: "dashboard", label: "Dashboard", icon: "grid-outline", activeIcon: "grid" },
    { key: "laporan", label: "Laporan", icon: "flag-outline", activeIcon: "flag" },
    { key: "pengguna", label: "Pengguna", icon: "people-outline", activeIcon: "people" },
    { key: "profil", label: "Profil", icon: "person-outline", activeIcon: "person" },
  ];

  return (
    <View
      style={[
        adminNavStyles.container,
        { paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      {tabs.map((t) => {
        const isActive = t.key === active;
        return (
          <Pressable
            key={t.key}
            style={adminNavStyles.tabItem}
            onPress={() => navigateTo(t.key)}
            hitSlop={6}
          >
            <Ionicons
              name={isActive ? t.activeIcon : t.icon}
              size={21}
              color={isActive ? colors.primary : colors.textSecondary}
            />
            <Text
              style={[
                adminNavStyles.tabLabel,
                isActive && adminNavStyles.tabLabelActive,
              ]}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const adminNavStyles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: 10,
    paddingHorizontal: 8,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: { elevation: 8 },
    }),
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  tabLabelActive: {
    fontWeight: "800",
    color: colors.primary,
  },
});

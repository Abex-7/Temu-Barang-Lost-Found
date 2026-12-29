import React from "react";
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../styles/styles";

export type UserTabKey = "beranda" | "jelajahi" | "riwayat" | "profil";

interface UserBottomNavProps {
  active: UserTabKey;
}

/**
 * Bottom Navigation 5-slot sesuai referensi desain:
 * Beranda | Jelajahi | (+ Lapor) | Riwayat | Profil
 */
export default function UserBottomNav({ active }: UserBottomNavProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const navigateTo = (tab: UserTabKey) => {
    if (tab === active) return;
    if (tab === "beranda") router.replace("/");
    else if (tab === "jelajahi") router.replace("/jelajahi" as any);
    else if (tab === "riwayat") router.replace("/riwayat" as any);
    else router.replace("/profil");
  };

  return (
    <View
      style={[
        navStyles.container,
        { paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      <Pressable
        style={navStyles.tabItem}
        onPress={() => navigateTo("beranda")}
        hitSlop={6}
      >
        <Ionicons
          name={active === "beranda" ? "home" : "home-outline"}
          size={21}
          color={active === "beranda" ? colors.primary : colors.textSecondary}
        />
        <Text
          style={[
            navStyles.tabLabel,
            active === "beranda" && navStyles.tabLabelActive,
          ]}
        >
          Beranda
        </Text>
      </Pressable>

      <Pressable
        style={navStyles.tabItem}
        onPress={() => navigateTo("jelajahi")}
        hitSlop={6}
      >
        <Ionicons
          name={active === "jelajahi" ? "search" : "search-outline"}
          size={21}
          color={active === "jelajahi" ? colors.primary : colors.textSecondary}
        />
        <Text
          style={[
            navStyles.tabLabel,
            active === "jelajahi" && navStyles.tabLabelActive,
          ]}
        >
          Jelajahi
        </Text>
      </Pressable>

      <View style={navStyles.centerSlot}>
        <Pressable
          style={navStyles.fab}
          onPress={() => router.push("/barang/tambah")}
          android_ripple={{ color: "rgba(255,255,255,0.22)" }}
        >
          <Ionicons name="add" size={26} color="#FFFFFF" />
        </Pressable>
        <Text style={navStyles.fabLabel}>Lapor</Text>
      </View>

      <Pressable
        style={navStyles.tabItem}
        onPress={() => navigateTo("riwayat")}
        hitSlop={6}
      >
        <Ionicons
          name={active === "riwayat" ? "time" : "time-outline"}
          size={21}
          color={active === "riwayat" ? colors.primary : colors.textSecondary}
        />
        <Text
          style={[
            navStyles.tabLabel,
            active === "riwayat" && navStyles.tabLabelActive,
          ]}
        >
          Riwayat
        </Text>
      </Pressable>

      <Pressable
        style={navStyles.tabItem}
        onPress={() => navigateTo("profil")}
        hitSlop={6}
      >
        <Ionicons
          name={active === "profil" ? "person" : "person-outline"}
          size={21}
          color={active === "profil" ? colors.primary : colors.textSecondary}
        />
        <Text
          style={[
            navStyles.tabLabel,
            active === "profil" && navStyles.tabLabelActive,
          ]}
        >
          Profil
        </Text>
      </Pressable>
    </View>
  );
}

const navStyles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-around",
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: 8,
    paddingHorizontal: 6,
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
    paddingVertical: 4,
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
  centerSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: -22,
    gap: 3,
  },
  fab: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.surface,
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.32,
        shadowRadius: 8,
      },
      android: { elevation: 6 },
    }),
  },
  fabLabel: {
    fontSize: 10.5,
    fontWeight: "800",
    color: colors.primary,
  },
});

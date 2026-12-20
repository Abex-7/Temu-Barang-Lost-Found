/*
=====================================================
TABLE OF CONTENTS
1.1 IMPORTS SECTION
1.2 EXPORT DEFAULT FUNCTION
  2.1 STATE SECTION
  2.2 FUNCTION SECTION
  2.3 MAIN RENDER SECTION
    3.1 MAIN VIEW COMPONENT
      4.1 PAGE HEADER & TITLE
      4.2 GET LOCATION BUTTON
      4.3 LOCATION RESULTS (IF ANY)
        5.1 LOCATION RESULTS MAIN VIEW COMPONENT
          6.1 LATITUDE
          6.2 LONGITUDE
          6.3 ACCURACY
1.3 STYLESHEET SECTION
=====================================================
*/

// 1.1 IMPORTS SECTION
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../styles/styles";

// 1.2 EXPORT DEFAULT FUNCTION
export default function LocationScreen() {
  const router = useRouter();

  // 2.1 STATE SECTION
  const [location, setLocation] = useState<Location.LocationObject | null>(
    null,
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [permissionStatus, setPermissionStatus] = useState<string | null>(null);

  // 2.2 FUNCTION SECTION
  async function getLocation() {
    setLoading(true);
    try {
      const { status, canAskAgain } =
        await Location.requestForegroundPermissionsAsync();
      setPermissionStatus(status);

      if (status !== "granted") {
        Alert.alert(
          "Permission denied",
          canAskAgain
            ? "Izin akses lokasi ditolak. Silakan izinkan lokasi untuk mengambil koordinat GPS."
            : "Izin lokasi ditolak permanen. Aktifkan izin lokasi melalui Pengaturan perangkat.",
          [
            { text: "Tutup", style: "cancel" },
            ...(!canAskAgain
              ? [
                  {
                    text: "Buka Pengaturan",
                    onPress: () => {
                      Linking.openSettings().catch(() => {});
                    },
                  },
                ]
              : []),
          ],
        );
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({});
      setLocation(currentLocation);
    } catch (error: any) {
      Alert.alert(
        "Error",
        error?.message || "Gagal mengambil lokasi GPS perangkat.",
      );
    } finally {
      setLoading(false);
    }
  }

  const openInMaps = () => {
    if (location) {
      const url = `https://www.google.com/maps/search/?api=1&query=${location.coords.latitude},${location.coords.longitude}`;
      Linking.openURL(url).catch(() => {
        Alert.alert("Gagal", "Tidak dapat membuka Google Maps.");
      });
    }
  };

  const kembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  // 2.3 MAIN RENDER SECTION
  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      {/* Top Navigation Bar */}
      <View style={styles.headerBar}>
        <Pressable onPress={kembali} hitSlop={8} style={styles.backButton}>
          <Ionicons name="arrow-back" size={20} color={colors.primary} />
        </Pressable>
        <Text style={styles.headerTitle}>Location / GPS Kampus</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* 3.1 MAIN VIEW COMPONENT */}
        <View style={styles.card}>
          {/* 4.1 PAGE TITLE */}
          <View style={styles.iconCircle}>
            <Ionicons name="location" size={28} color={colors.primary} />
          </View>
          <Text style={styles.title}>Lokasi / GPS Perangkat</Text>
          <Text style={styles.subtitle}>
            Gunakan fitur Device Access Lokasi (expo-location) untuk mengecek
            titik koordinat GPS tempat barang hilang atau ditemukan.
          </Text>

          {/* 4.2 GET LOCATION BUTTON */}
          <Pressable
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
              loading && styles.buttonDisabled,
            ]}
            onPress={getLocation}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <View style={styles.buttonContent}>
                <Ionicons name="navigate-outline" size={18} color="#FFFFFF" />
                <Text style={styles.buttonText}>Ambil Lokasi Saat Ini</Text>
              </View>
            )}
          </Pressable>

          {permissionStatus === "denied" && !location && (
            <View style={styles.deniedBox}>
              <Ionicons
                name="warning-outline"
                size={18}
                color={colors.statusLostText}
              />
              <Text style={styles.deniedText}>
                Izin lokasi ditolak. Berikan izin akses lokasi untuk melihat
                koordinat GPS.
              </Text>
            </View>
          )}

          {/* 4.3 LOCATION RESULTS (IF ANY) */}
          {location && (
            // 5.1 LOCATION RESULTS MAIN VIEW COMPONENT
            <View style={styles.result}>
              <Text style={styles.resultHeading}>Koordinat GPS Terdeteksi</Text>

              {/* 6.1 LATITUDE */}
              <View style={styles.rowItem}>
                <Text style={styles.label}>Latitude</Text>
                <Text style={styles.value}>{location.coords.latitude}</Text>
              </View>

              {/* 6.2 LONGITUDE */}
              <View style={styles.rowItem}>
                <Text style={styles.label}>Longitude</Text>
                <Text style={styles.value}>{location.coords.longitude}</Text>
              </View>

              {/* 6.3 ACCURACY */}
              <View style={[styles.rowItem, { borderBottomWidth: 0 }]}>
                <Text style={styles.label}>Accuracy</Text>
                <Text style={styles.value}>
                  {location.coords.accuracy != null
                    ? `${location.coords.accuracy.toFixed(2)} meter`
                    : "Tidak tersedia"}
                </Text>
              </View>

              <Pressable style={styles.mapButton} onPress={openInMaps}>
                <Ionicons name="map-outline" size={18} color={colors.primary} />
                <Text style={styles.mapButtonText}>Buka di Google Maps</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// 1.3 STYLESHEET SECTION
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  container: {
    padding: 16,
    alignItems: "center",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 22,
    width: "100%",
    maxWidth: 520,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
      web: { boxShadow: "0 3px 10px rgba(0,0,0,0.05)" },
    }),
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.secondaryTint,
    borderWidth: 1,
    borderColor: colors.secondaryTintBorder,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 18,
  },
  button: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  deniedBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.statusLostBg,
    borderWidth: 1,
    borderColor: colors.statusLostBorder,
  },
  deniedText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.statusLostText,
    fontWeight: "600",
  },
  result: {
    marginTop: 18,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultHeading: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
    marginBottom: 8,
  },
  rowItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  label: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.textSecondary,
    marginBottom: 2,
  },
  value: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  mapButton: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.secondaryTint,
    borderWidth: 1,
    borderColor: colors.secondaryTintBorder,
    borderRadius: 9999,
    paddingVertical: 11,
  },
  mapButtonText: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
  },
});

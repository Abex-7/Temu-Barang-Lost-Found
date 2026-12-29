import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import PrivacyImageProcessor from "../components/PrivacyImageProcessor";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { NotificationProvider } from "../context/NotificationContext";
import { SavedItemsProvider } from "../context/SavedItemsContext";
import { colors } from "../styles/styles";

function RouteGuardLayout() {
  const { user, isAdmin, loading, isConfigured } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    // [UAP - Modul 3 & 4] Route Guard & Proteksi Role Admin/User
    const segs = segments as string[];
    const inAuthGroup = segs.includes("(auth)") || segs.includes("login");
    const inAdminGroup = segs[0] === "admin";

    if (isConfigured) {
      if (!user && !inAuthGroup) {
        router.replace("/login" as any);
      } else if (user && inAuthGroup) {
        if (isAdmin) {
          router.replace("/admin" as any);
        } else {
          router.replace("/");
        }
      } else if (user && !isAdmin && inAdminGroup) {
        router.replace("/");
      }
    }
  }, [user, isAdmin, loading, segments, isConfigured, router]);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ title: "Temu Barang" }} />
      <Stack.Screen name="jelajahi" options={{ title: "Jelajahi Barang" }} />
      <Stack.Screen name="riwayat" options={{ title: "Riwayat Aktivitas" }} />
      <Stack.Screen name="profil" options={{ title: "Profil Pengguna" }} />
      <Stack.Screen name="edit-profil" options={{ title: "Edit Profil" }} />
      <Stack.Screen name="notifikasi" options={{ title: "Notifikasi" }} />
      <Stack.Screen name="lokasi" options={{ title: "Lokasi GPS" }} />
      <Stack.Screen name="(auth)/login" />
      <Stack.Screen name="barang/tambah" />
      <Stack.Screen name="barang/[id]" options={{ title: "Detail Barang" }} />
      <Stack.Screen name="admin/index" options={{ title: "Dashboard Admin" }} />
      <Stack.Screen name="admin/laporan" options={{ title: "Monitoring Laporan" }} />
      <Stack.Screen name="admin/pengguna" options={{ title: "Daftar Pengguna" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SavedItemsProvider>
        <NotificationProvider>
          <RouteGuardLayout />
          <PrivacyImageProcessor />
        </NotificationProvider>
      </SavedItemsProvider>
    </AuthProvider>
  );
}

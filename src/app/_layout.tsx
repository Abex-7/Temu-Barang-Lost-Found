import React, { useEffect } from "react";
import { View, ActivityIndicator } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { NotificationProvider } from "../context/NotificationContext";
import PrivacyImageProcessor from "../components/PrivacyImageProcessor";
import { colors } from "../styles/styles";

function RouteGuardLayout() {
  const { user, isAdmin, loading, isConfigured } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    // Navigation Guards & Segmen Rute + Proteksi Role Admin/User
    const segs = segments as string[];
    const inAuthGroup = segs.includes("(auth)") || segs.includes("login");
    const inAdminGroup = segs[0] === "admin";

    if (isConfigured) {
      if (!user && !inAuthGroup) {
        // Tamu yang belum login diarahkan ke /login
        router.replace("/login" as any);
      } else if (user && inAuthGroup) {
        // Setelah login, arahkan sesuai role terverifikasi dari backend
        if (isAdmin) {
          router.replace("/admin" as any);
        } else {
          router.replace("/");
        }
      } else if (user && !isAdmin && inAdminGroup) {
        // Proteksi ketat: User biasa TIDAK BOLEH mengakses halaman Admin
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
    <Stack>
      <Stack.Screen
        name="index"
        options={{
          title: "Temu Barang",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="admin/index"
        options={{
          title: "Dashboard Admin",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="(auth)/login"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="barang/tambah"
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="profil"
        options={{
          title: "Profil Pengguna",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="barang/[id]"
        options={{
          title: "Detail Barang",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="lokasi"
        options={{
          title: "Lokasi GPS",
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="notifikasi"
        options={{
          title: "Pusat Notifikasi",
          headerShown: false,
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <RouteGuardLayout />
        <PrivacyImageProcessor />
      </NotificationProvider>
    </AuthProvider>
  );
}

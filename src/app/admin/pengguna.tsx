import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AdminBottomNav from "../../components/AdminBottomNav";
import Loading from "../../components/Loading";
import ErrorMessage from "../../components/ErrorMessage";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { useAuth } from "../../context/AuthContext";
import { UserProfile } from "../../types/barang";
import { colors } from "../../styles/styles";

type RoleChip = "Semua" | "Admin" | "User";

export default function AdminPenggunaScreen() {
  const router = useRouter();
  const { isAdmin, loading: authLoading } = useAuth();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [keyword, setKeyword] = useState<string>("");
  const [roleFilter, setRoleFilter] = useState<RoleChip>("Semua");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAdmin) {
      router.replace("/");
    }
  }, [authLoading, isAdmin, router]);

  const muatPengguna = useCallback(
    async (isRefresh = false) => {
      if (!isAdmin) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        if (!isSupabaseConfigured) {
          setUsers([]);
          return;
        }

        const { data, error: queryErr } = await supabase
          .from("profiles")
          .select("id, email, nama, role, created_at")
          .order("created_at", { ascending: false })
          .limit(200);

        if (queryErr) throw new Error(queryErr.message);
        setUsers((data as UserProfile[]) ?? []);
      } catch (e) {
        if (!isRefresh) {
          setError(
            e instanceof Error
              ? e.message
              : "Gagal memuat daftar pengguna."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    muatPengguna(false);
  }, [muatPengguna]);

  const filteredUsers = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === "Admin" && u.role !== "admin") return false;
      if (roleFilter === "User" && u.role !== "user") return false;
      if (q.length > 0) {
        const nama = (u.nama || "").toLowerCase();
        const email = (u.email || "").toLowerCase();
        return nama.includes(q) || email.includes(q);
      }
      return true;
    });
  }, [users, keyword, roleFilter]);

  return (
    <SafeAreaView style={usrStyles.safe} edges={["top"]}>
      <View style={usrStyles.header}>
        <Text style={usrStyles.title}>Daftar pengguna</Text>
      </View>

      <View style={usrStyles.searchRow}>
        <View style={usrStyles.searchWrap}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={usrStyles.searchInput}
            placeholder="Cari nama atau email..."
            placeholderTextColor={colors.textMuted}
            value={keyword}
            onChangeText={setKeyword}
          />
          {keyword.length > 0 ? (
            <Pressable onPress={() => setKeyword("")} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={usrStyles.chipsRow}>
        {(["Semua", "User", "Admin"] as RoleChip[]).map((c) => {
          const active = roleFilter === c;
          return (
            <Pressable
              key={c}
              onPress={() => setRoleFilter(c)}
              style={[usrStyles.chip, active && usrStyles.chipActive]}
            >
              <Text
                style={[usrStyles.chipText, active && usrStyles.chipTextActive]}
              >
                {c}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat pengguna terdaftar..." />
        </View>
      ) : error ? (
        <View style={{ flex: 1 }}>
          <ErrorMessage pesan={error} onUlangi={() => muatPengguna(false)} />
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.id}
          contentContainerStyle={usrStyles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => muatPengguna(true)}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <Text style={usrStyles.countText}>
              {filteredUsers.length} pengguna terdaftar
            </Text>
          }
          renderItem={({ item }) => {
            const nama = item.nama || item.email?.split("@")[0] || "Pengguna";
            const isItemAdmin = item.role === "admin";
            return (
              <View style={usrStyles.card}>
                <View
                  style={[
                    usrStyles.avatar,
                    isItemAdmin && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      usrStyles.avatarText,
                      isItemAdmin && { color: "#FFFFFF" },
                    ]}
                  >
                    {nama.slice(0, 2).toUpperCase()}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={usrStyles.name} numberOfLines={1}>
                    {nama}
                  </Text>
                  <Text style={usrStyles.email} numberOfLines={1}>
                    {item.email || "-"}
                  </Text>
                </View>

                <View
                  style={[
                    usrStyles.roleBadge,
                    isItemAdmin
                      ? { backgroundColor: colors.primary }
                      : { backgroundColor: colors.secondaryTint },
                  ]}
                >
                  <Text
                    style={[
                      usrStyles.roleText,
                      isItemAdmin
                        ? { color: "#FFFFFF" }
                        : { color: colors.primary },
                    ]}
                  >
                    {item.role.toUpperCase()}
                  </Text>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={usrStyles.emptyBox}>
              <Ionicons name="people-outline" size={30} color={colors.primary} />
              <Text style={usrStyles.emptyTitle}>Tidak Ada Pengguna</Text>
            </View>
          }
        />
      )}

      <AdminBottomNav active="pengguna" />
    </SafeAreaView>
  );
}

const usrStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  title: { fontSize: 21, fontWeight: "900", color: colors.textPrimary },
  searchRow: { paddingHorizontal: 16, marginBottom: 12 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: colors.textPrimary },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.darkHero,
    borderColor: colors.darkHero,
  },
  chipText: { fontSize: 12.5, fontWeight: "700", color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF" },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  countText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.textSecondary,
    marginBottom: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.secondaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 14, fontWeight: "900", color: colors.primary },
  name: { fontSize: 14, fontWeight: "800", color: colors.textPrimary },
  email: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  roleText: { fontSize: 10, fontWeight: "900" },
  emptyBox: { alignItems: "center", paddingVertical: 40 },
  emptyTitle: { fontSize: 15, fontWeight: "800", color: colors.textPrimary, marginTop: 10 },
});

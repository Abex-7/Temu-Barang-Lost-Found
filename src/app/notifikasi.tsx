import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../styles/styles";
import { useAuth } from "../context/AuthContext";
import {
  useNotifications,
  InboxNotificationItem,
} from "../context/NotificationContext";
import Loading from "../components/Loading";

type FilterNotif = "Semua" | "Belum Dibaca";

function formatWaktuRelatif(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin}m lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return "Kemarin";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

function isToday(isoString: string): boolean {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return true;
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
}

function getNotifIcon(item: InboxNotificationItem) {
  if (item.type === "claim_handed_over") {
    return { name: "hand-left" as const, color: "#059669", bg: "#ECFDF5" };
  }
  if (item.type === "claim_submitted") {
    return { name: "chatbubble-ellipses" as const, color: colors.primary, bg: colors.secondaryTint };
  }
  if (item.type === "claim_disputed") {
    return { name: "alert-circle" as const, color: "#DC2626", bg: "#FEF2F2" };
  }
  switch (item.statusVerifikasi) {
    case "Disetujui":
      return { name: "checkmark-circle" as const, color: "#059669", bg: "#ECFDF5" };
    case "Ditolak":
      return { name: "close-circle" as const, color: "#DC2626", bg: "#FEF2F2" };
    case "Diproses":
      return { name: "sync-circle" as const, color: "#2563EB", bg: "#EFF6FF" };
    case "Selesai":
      return { name: "checkmark-done-circle" as const, color: "#374151", bg: "#F3F4F6" };
    default:
      return item.type === "new_report"
        ? { name: "megaphone" as const, color: colors.primary, bg: colors.secondaryTint }
        : { name: "notifications" as const, color: colors.primary, bg: colors.secondaryTint };
  }
}

/**
 * Halaman Notifikasi - Mengadopsi desain referensi 13_notifikasi.png:
 * - Filter Semua & Belum dibaca beserta indikator jumlah
 * - Pengelompokan Hari ini & Sebelumnya
 * - Tombol Tandai dibaca
 * - Empty state bersih
 */
export default function NotifikasiScreen() {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const {
    notifications,
    unreadCount,
    inboxLoading,
    refreshInbox,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  const [filter, setFilter] = useState<FilterNotif>("Semua");

  const filteredList = useMemo(() => {
    if (filter === "Belum Dibaca") {
      return notifications.filter((n) => !n.read);
    }
    return notifications;
  }, [notifications, filter]);

  const todayItems = useMemo(
    () => filteredList.filter((n) => isToday(n.createdAt)),
    [filteredList]
  );
  const olderItems = useMemo(
    () => filteredList.filter((n) => !isToday(n.createdAt)),
    [filteredList]
  );

  const kembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(isAdmin ? ("/admin" as any) : "/");
    }
  };

  const handleTapNotifikasi = (item: InboxNotificationItem) => {
    markAsRead(item.id);
    if (item.reportId) {
      router.push({ pathname: "/barang/[id]", params: { id: item.reportId } });
    }
  };

  const renderItemRow = (item: InboxNotificationItem) => {
    const icon = getNotifIcon(item);
    return (
      <Pressable
        key={item.id}
        onPress={() => handleTapNotifikasi(item)}
        style={[
          notifStyles.card,
          !item.read && notifStyles.cardUnread,
        ]}
      >
        <View style={[notifStyles.iconWrap, { backgroundColor: icon.bg }]}>
          <Ionicons name={icon.name} size={20} color={icon.color} />
        </View>

        <View style={{ flex: 1 }}>
          <View style={notifStyles.cardTopRow}>
            <Text style={notifStyles.cardTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={notifStyles.timeText}>
              {formatWaktuRelatif(item.createdAt)}
            </Text>
          </View>
          <View style={notifStyles.cardBottomRow}>
            <Text style={notifStyles.cardBody} numberOfLines={2}>
              {item.body}
            </Text>
            {!item.read ? <View style={notifStyles.unreadDot} /> : null}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={notifStyles.safe} edges={["top"]}>
      {/* Header */}
      <View style={notifStyles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable onPress={kembali} style={notifStyles.backBtn}>
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <Text style={notifStyles.title}>Notifikasi</Text>
          {unreadCount > 0 ? (
            <View style={notifStyles.countBadge}>
              <Text style={notifStyles.countText}>{unreadCount}</Text>
            </View>
          ) : null}
        </View>

        {unreadCount > 0 ? (
          <Pressable onPress={markAllAsRead} hitSlop={8}>
            <Text style={notifStyles.markAllText}>Tandai dibaca</Text>
          </Pressable>
        ) : (
          <View style={{ width: 38 }} />
        )}
      </View>

      {/* Filter Chips */}
      <View style={notifStyles.chipsRow}>
        <Pressable
          onPress={() => setFilter("Semua")}
          style={[
            notifStyles.chip,
            filter === "Semua" && notifStyles.chipActive,
          ]}
        >
          <Text
            style={[
              notifStyles.chipText,
              filter === "Semua" && notifStyles.chipTextActive,
            ]}
          >
            Semua ({notifications.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setFilter("Belum Dibaca")}
          style={[
            notifStyles.chip,
            filter === "Belum Dibaca" && notifStyles.chipActive,
          ]}
        >
          <Text
            style={[
              notifStyles.chipText,
              filter === "Belum Dibaca" && notifStyles.chipTextActive,
            ]}
          >
            Belum dibaca ({unreadCount})
          </Text>
        </Pressable>
      </View>

      {inboxLoading && notifications.length === 0 ? (
        <View style={{ flex: 1 }}>
          <Loading pesan="Memuat notifikasi..." />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={notifStyles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={inboxLoading}
              onRefresh={refreshInbox}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          {filteredList.length === 0 ? (
            <View style={notifStyles.emptyBox}>
              <View style={notifStyles.emptyIcon}>
                <Ionicons
                  name="notifications-off-outline"
                  size={30}
                  color={colors.primary}
                />
              </View>
              <Text style={notifStyles.emptyTitle}>Belum Ada Notifikasi</Text>
              <Text style={notifStyles.emptySub}>
                {filter === "Belum Dibaca"
                  ? "Semua notifikasi Anda sudah dibaca."
                  : "Pembaruan status laporan, pengajuan klaim, dan serah-terima akan muncul di sini."}
              </Text>
            </View>
          ) : (
            <>
              {todayItems.length > 0 ? (
                <View style={notifStyles.group}>
                  <Text style={notifStyles.groupTitle}>Hari ini</Text>
                  {todayItems.map(renderItemRow)}
                </View>
              ) : null}

              {olderItems.length > 0 ? (
                <View style={notifStyles.group}>
                  <Text style={notifStyles.groupTitle}>Sebelumnya</Text>
                  {olderItems.map(renderItemRow)}
                </View>
              ) : null}
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const notifStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 20, fontWeight: "900", color: colors.textPrimary },
  countBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  countText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  markAllText: { fontSize: 12.5, fontWeight: "800", color: colors.primary },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 12,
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
  scroll: { paddingHorizontal: 16, paddingBottom: 32 },
  group: { marginBottom: 16 },
  groupTitle: {
    fontSize: 13.5,
    fontWeight: "900",
    color: colors.textPrimary,
    marginBottom: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardUnread: {
    borderColor: colors.secondaryTintBorder,
    backgroundColor: "#FFFDFD",
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  timeText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  cardBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 4,
  },
  cardBody: {
    flex: 1,
    fontSize: 12.5,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.secondaryTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 16, fontWeight: "900", color: colors.textPrimary },
  emptySub: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
});

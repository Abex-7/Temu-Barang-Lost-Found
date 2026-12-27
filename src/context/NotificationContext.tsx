import { supabase } from "@/lib/supabase";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert, Platform } from "react-native";
import {
  configureNotificationHandler,
  kirimNotifikasiLokalInstan,
  NotificationPayloadData,
  PushRegistrationResult,
  registerForPushNotificationsAsync,
  resolveNotificationRoute,
} from "../services/notificationService";
import {
  muatBarangAdmin,
  muatLaporanPengguna,
} from "../services/barangService";
import { Barang, StatusVerifikasi } from "../types/barang";

import { useAuth } from "./AuthContext";

// Konfigurasi handler foreground sekali di tingkat modul (Modul 6)
configureNotificationHandler();

export interface ReceivedNotificationLog {
  title: string;
  body: string;
  data: NotificationPayloadData;
  source: "foreground" | "background_tap" | "cold_start";
  receivedAt: string;
}

export interface InboxNotificationItem {
  id: string;
  title: string;
  body: string;
  type: "new_report" | "report_update" | "info";
  reportId?: string;
  statusVerifikasi?: StatusVerifikasi;
  createdAt: string;
  read: boolean;
}

interface NotificationContextType {
  expoPushToken: string | null;
  permissionStatus: string;
  tokenError: string | null;
  savedToSupabase: boolean;
  registeringToken: boolean;
  lastScheduledId: string | null;
  lastNotification: ReceivedNotificationLog | null;
  notifications: InboxNotificationItem[];
  unreadCount: number;
  inboxLoading: boolean;
  setLastScheduledId: (id: string | null) => void;
  registerToken: () => Promise<PushRegistrationResult>;
  refreshInbox: () => Promise<void>;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
}

const NotificationContext = createContext<NotificationContextType>({
  expoPushToken: null,
  permissionStatus: "undetermined",
  tokenError: null,
  savedToSupabase: false,
  registeringToken: false,
  lastScheduledId: null,
  lastNotification: null,
  notifications: [],
  unreadCount: 0,
  inboxLoading: false,
  setLastScheduledId: () => {},
  registerToken: async () => ({
    token: null,
    permissionStatus: "undetermined",
    isPhysicalDevice: false,
    projectId: null,
    savedToSupabase: false,
  }),
  refreshInbox: async () => {},
  markAsRead: () => {},
  markAllAsRead: () => {},
});

export const useNotifications = () => useContext(NotificationContext);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, role, loading: authLoading } = useAuth();

  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] =
    useState<string>("undetermined");
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [savedToSupabase, setSavedToSupabase] = useState<boolean>(false);
  const [registeringToken, setRegisteringToken] = useState<boolean>(false);
  const [lastScheduledId, setLastScheduledId] = useState<string | null>(null);
  const [lastNotification, setLastNotification] =
    useState<ReceivedNotificationLog | null>(null);
  const [notifications, setNotifications] = useState<InboxNotificationItem[]>([]);
  const [inboxLoading, setInboxLoading] = useState<boolean>(false);
  const readIdsRef = useRef<Set<string>>(new Set());

  const mapBarangToInbox = useCallback(
    (item: Barang, forAdmin: boolean): InboxNotificationItem => {
      const sv: StatusVerifikasi = item.status_verifikasi ?? "Menunggu";
      const id = `barang-${item.id}-${sv}`;
      if (forAdmin) {
        return {
          id,
          title: `Laporan ${item.status}: ${item.nama}`,
          body: `${item.lokasi} • ${item.kategori} — Status verifikasi: ${sv}. Ketuk untuk memeriksa.`,
          type: "new_report",
          reportId: item.id,
          statusVerifikasi: sv,
          createdAt: item.updated_at || item.created_at || new Date().toISOString(),
          read: readIdsRef.current.has(id) || (sv !== "Menunggu" && sv !== "Diproses"),
        };
      }
      return {
        id,
        title: `Status Laporan: ${sv}`,
        body: item.catatan_admin
          ? `"${item.nama}" (${sv}) — Catatan Admin: ${item.catatan_admin}`
          : `Laporan "${item.nama}" di ${item.lokasi} saat ini berstatus ${sv}.`,
        type: "report_update",
        reportId: item.id,
        statusVerifikasi: sv,
        createdAt: item.updated_at || item.created_at || new Date().toISOString(),
        read: readIdsRef.current.has(id) || sv === "Menunggu",
      };
    },
    []
  );

  const refreshInbox = useCallback(async () => {
    if (!user?.id) {
      setNotifications([]);
      return;
    }
    setInboxLoading(true);
    try {
      const isAdminRole = role === "admin";
      const rows = isAdminRole
        ? (await muatBarangAdmin({ statusVerifikasi: "Semua", page: 0, pageSize: 20 })).data
        : await muatLaporanPengguna(user.id);

      const mapped = rows.map((item) => mapBarangToInbox(item, isAdminRole));
      setNotifications((prev) => {
        const liveItems = prev.filter((n) => n.id.startsWith("live-"));
        const existingIds = new Set(liveItems.map((n) => n.id));
        return [...liveItems, ...mapped.filter((m) => !existingIds.has(m.id))];
      });
    } catch {
      // Abaikan error muat inbox
    } finally {
      setInboxLoading(false);
    }
  }, [user?.id, role, mapBarangToInbox]);

  useEffect(() => {
    if (!authLoading && user?.id) {
      refreshInbox();
    } else if (!authLoading && !user) {
      setNotifications([]);
    }
  }, [authLoading, user?.id, role, refreshInbox]);

  const markAsRead = useCallback((id: string) => {
    readIdsRef.current.add(id);
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => {
      prev.forEach((item) => readIdsRef.current.add(item.id));
      return prev.map((item) => ({ ...item, read: true }));
    });
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Antrean respons notifikasi yang masuk sebelum session & role selesai diverifikasi
  const [pendingResponse, setPendingResponse] = useState<{
    response: Notifications.NotificationResponse;
    source: "background_tap" | "cold_start";
  } | null>(null);

  const handledResponseIdsRef = useRef<Set<string>>(new Set());

  const registerToken =
    useCallback(async (): Promise<PushRegistrationResult> => {
      setRegisteringToken(true);
      try {
        const result = await registerForPushNotificationsAsync(user?.id, role);
        setExpoPushToken(result.token);
        setPermissionStatus(result.permissionStatus);
        setTokenError(result.error ?? null);
        setSavedToSupabase(result.savedToSupabase);
        return result;
      } finally {
        setRegisteringToken(false);
      }
    }, [user?.id, role]);

  // Otomatis daftarkan / sinkronkan push token ke Supabase saat user login & role diketahui
  useEffect(() => {
    if (authLoading || !user || Platform.OS === "web") return;
    registerToken();
  }, [authLoading, user?.id, role, registerToken]);
  
  useEffect(() => {
    if (!user?.id || Platform.OS === "web") return;

    const channel = supabase
      .channel(`notif-user-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "barang",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const baru = payload.new as {
            id?: string;
            nama?: string;
            status_verifikasi?: string;
          };
          const lama = payload.old as { status_verifikasi?: string };
          if (
            baru?.status_verifikasi &&
            baru.status_verifikasi !== lama?.status_verifikasi
          ) {
            kirimNotifikasiLokalInstan({
              title: `Status Laporan: ${baru.status_verifikasi}`,
              body: `Laporan "${baru.nama ?? "Barang"}" kini berstatus ${baru.status_verifikasi} oleh Admin.`,
              channelId: "status-laporan",
              data: { type: "report_update", reportId: baru.id },
            }).catch(() => {});
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  
  useEffect(() => {
    if (!user?.id || Platform.OS === "web") return;

    const channel = supabase
      .channel(`notiftouser-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "barang",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const baru = payload.new as {
            id?: string;
            nama?: string;
            status_verifikasi?: string;
          };
          const lama = payload.old as { status_verifikasi?: string };
          if (
            baru?.status_verifikasi &&
            baru.status_verifikasi !== lama?.status_verifikasi
          ) {
            kirimNotifikasiLokalInstan({
              title: `Status Laporan: ${baru.status_verifikasi}`,
              body: `Laporan "${baru.nama ?? "Barang"}" kini berstatus ${baru.status_verifikasi} oleh Admin.`,
              channelId: "status-laporan",
              data: { type: "report_update", reportId: baru.id },
            }).catch(() => {});
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);


  
  // Eksekusi navigasi dari notifikasi HANYA setelah session & role pengguna diketahui
  useEffect(() => {
    if (!pendingResponse || authLoading || !user) return;

    const { response, source } = pendingResponse;
    const reqId = response.notification.request.identifier;
    if (handledResponseIdsRef.current.has(reqId)) {
      setPendingResponse(null);
      return;
    }

    handledResponseIdsRef.current.add(reqId);
    const content = response.notification.request.content;
    const rawData = (content.data ?? {}) as NotificationPayloadData;

    setLastNotification({
      title: content.title ?? "Notifikasi",
      body: content.body ?? "",
      data: rawData,
      source,
      receivedAt: new Date().toLocaleTimeString("id-ID"),
    });

    const target = resolveNotificationRoute(rawData, role);
    setPendingResponse(null);

    if (target.pathname === "/barang/[id]" && target.params?.id) {
      router.push({
        pathname: "/barang/[id]",
        params: { id: target.params.id },
      });
    } else if (target.pathname === "/admin") {
      router.replace("/admin" as any);
    } else {
      router.replace("/");
    }
  }, [pendingResponse, authLoading, user, role, router]);

  // Listener lifecycle notifikasi: Foreground, Background Tap, dan Cold-Start
  useEffect(() => {
    if (Platform.OS === "web") return;

    let isMounted = true;
    // Penerima & Perutean
    // 1. Cold-Start: cek apakah aplikasi dibuka dari ketukan notifikasi 
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!isMounted || !response) return;
        const reqId = response.notification.request.identifier;
        if (!handledResponseIdsRef.current.has(reqId)) {
          setPendingResponse({ response, source: "cold_start" });
        }
      })
      .catch(() => {});

    // 2. Foreground: notifikasi tiba saat aplikasi terbuka di layar
    const receivedSub = Notifications.addNotificationReceivedListener(
      (notification) => {
        if (!isMounted) return;
        const content = notification.request.content;
        const rawData = (content.data ?? {}) as NotificationPayloadData;
        setLastNotification({
          title: content.title ?? "Notifikasi",
          body: content.body ?? "",
          data: rawData,
          source: "foreground",
          receivedAt: new Date().toLocaleTimeString("id-ID"),
        });
        setNotifications((prev) => [
          {
            id: `live-${notification.request.identifier || Date.now()}`,
            title: content.title ?? "Notifikasi",
            body: content.body ?? "",
            type: rawData.type === "new_report" ? "new_report" : "report_update",
            reportId: rawData.reportId,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...prev,
        ]);
      }
    );

    // 3. Background / Foreground Tap: pengguna mengetuk banner notifikasi
    const responseSub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        if (!isMounted) return;
        const reqId = response.notification.request.identifier;
        if (!handledResponseIdsRef.current.has(reqId)) {
          setPendingResponse({ response, source: "background_tap" });
        }
      },
    );

    // Pembersihan listener agar tidak terjadi duplikasi / memory leak
    return () => {
      isMounted = false;
      receivedSub.remove();
      responseSub.remove();
    };
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        expoPushToken,
        permissionStatus,
        tokenError,
        savedToSupabase,
        registeringToken,
        lastScheduledId,
        lastNotification,
        notifications,
        unreadCount,
        inboxLoading,
        setLastScheduledId,
        registerToken,
        refreshInbox,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

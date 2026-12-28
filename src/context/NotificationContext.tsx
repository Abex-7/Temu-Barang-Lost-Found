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
import { Alert, AppState, Platform } from "react-native";
import {
  configureNotificationHandler,
  kirimNotifikasiLokalInstan,
  NotificationPayloadData,
  PushRegistrationResult,
  registerForPushNotificationsAsync,
  resolveNotificationRoute,
} from "../services/notificationService";
import {
  muatLaporanPengguna,
} from "../services/barangService";
import {
  muatDaftarSengketaAdmin,
  muatKlaimMasukUntukPelapor,
} from "../services/klaimService";
import { Barang, KlaimBarang, SengketaKlaim, StatusVerifikasi } from "../types/barang";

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
  type:
    | "new_report"
    | "report_update"
    | "claim_submitted"
    | "claim_handed_over"
    | "claim_disputed"
    | "info";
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

  const mapSengketaToInbox = useCallback(
    (item: SengketaKlaim): InboxNotificationItem => {
      const id = `sengketa-${item.id}-${item.status}`;
      return {
        id,
        title: `Sengketa Klaim: ${item.barang?.nama || "Barang"}`,
        body: `${item.alasan} — Status: ${item.status}. Ketuk untuk melihat bukti serah-terima.`,
        type: "claim_disputed",
        reportId: item.barang_id,
        createdAt: item.created_at || new Date().toISOString(),
        read: readIdsRef.current.has(id) || item.status === "Selesai",
      };
    },
    []
  );

  const mapBarangToInbox = useCallback(
    (item: Barang): InboxNotificationItem => {
      const statusKlaim = item.status_klaim ?? "Tersedia";
      const id = `barang-${item.id}-${statusKlaim}`;
      return {
        id,
        title:
          statusKlaim === "Diserahkan"
            ? `Serah-Terima Selesai: ${item.nama}`
            : `Laporan Aktif: ${item.nama}`,
        body:
          statusKlaim === "Diserahkan"
            ? `Barang "${item.nama}" telah diserahkan kepada pengklaim dengan bukti foto.`
            : `Laporan "${item.nama}" di ${item.lokasi} aktif dan tersedia untuk diklaim.`,
        type: statusKlaim === "Diserahkan" ? "claim_handed_over" : "report_update",
        reportId: item.id,
        createdAt: item.updated_at || item.created_at || new Date().toISOString(),
        read: readIdsRef.current.has(id) || statusKlaim === "Tersedia",
      };
    },
    []
  );

  const mapKlaimMasukToInbox = useCallback(
    (
      item: KlaimBarang & { barang?: { id: string; nama: string } | null }
    ): InboxNotificationItem => {
      const id = `klaim-${item.id}-${item.status}`;
      const namaBarang = item.barang?.nama || "Barang Temuan";
      return {
        id,
        title: `Pengajuan Klaim: ${namaBarang}`,
        body:
          item.status === "Menunggu"
            ? `Ada pengguna ingin mengklaim "${namaBarang}". Bukti: ${item.bukti_kepemilikan}. Ketuk untuk verifikasi & foto serah-terima.`
            : `Klaim pada "${namaBarang}" berstatus: ${item.status}.`,
        type: "claim_submitted",
        reportId: item.barang_id,
        createdAt: item.created_at || new Date().toISOString(),
        read: readIdsRef.current.has(id) || item.status !== "Menunggu",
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
      let mapped: InboxNotificationItem[] = [];
      if (isAdminRole) {
        mapped = (await muatDaftarSengketaAdmin()).map(mapSengketaToInbox);
      } else {
        const [klaimMasuk, laporanSaya] = await Promise.all([
          muatKlaimMasukUntukPelapor(user.id).catch(() => []),
          muatLaporanPengguna(user.id).catch(() => []),
        ]);
        mapped = [
          ...klaimMasuk.map(mapKlaimMasukToInbox),
          ...laporanSaya.map(mapBarangToInbox),
        ].sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }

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
  }, [user?.id, role, mapBarangToInbox, mapKlaimMasukToInbox, mapSengketaToInbox]);

  useEffect(() => {
    if (!authLoading && user?.id) {
      refreshInbox();
    } else if (!authLoading && !user) {
      setNotifications([]);
    }
  }, [authLoading, user?.id, role, refreshInbox]);

  // Realtime listener: langsung perbarui inbox & tampilkan banner lokal saat ada klaim / sengketa masuk
  useEffect(() => {
    if (authLoading || !user?.id) return;

    const channel = supabase
      .channel(`notif-realtime-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: role === "admin" ? "sengketa_klaim" : "klaim_barang",
        },
        () => {
          refreshInbox();
          if (Platform.OS !== "web") {
            kirimNotifikasiLokalInstan({
              title:
                role === "admin"
                  ? "Laporan Sengketa Klaim Baru"
                  : "Ada Pengajuan Klaim Baru",
              body:
                role === "admin"
                  ? "Pemilik asli melaporkan barangnya diklaim orang lain. Ketuk untuk memeriksa."
                  : "Seseorang mengajukan klaim pada barang Anda. Buka untuk verifikasi & foto serah-terima.",
              channelId: role === "admin" ? "laporan-baru" : "default",
              data: {
                type: role === "admin" ? "claim_disputed" : "claim_submitted",
              },
            }).catch(() => {});
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [authLoading, user?.id, role, refreshInbox]);

  // Refresh otomatis saat aplikasi kembali ke foreground
  useEffect(() => {
    if (authLoading || !user?.id || Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        refreshInbox();
      }
    });
    return () => sub.remove();
  }, [authLoading, user?.id, refreshInbox]);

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

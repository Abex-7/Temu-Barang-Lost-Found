import { supabase } from "@/lib/supabase";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import {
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

interface NotificationContextType {
  expoPushToken: string | null;
  permissionStatus: string;
  tokenError: string | null;
  savedToSupabase: boolean;
  registeringToken: boolean;
  lastScheduledId: string | null;
  lastNotification: ReceivedNotificationLog | null;
  setLastScheduledId: (id: string | null) => void;
  registerToken: () => Promise<PushRegistrationResult>;
}

const NotificationContext = createContext<NotificationContextType>({
  expoPushToken: null,
  permissionStatus: "undetermined",
  tokenError: null,
  savedToSupabase: false,
  registeringToken: false,
  lastScheduledId: null,
  lastNotification: null,
  setLastScheduledId: () => {},
  registerToken: async () => ({
    token: null,
    permissionStatus: "undetermined",
    isPhysicalDevice: false,
    projectId: null,
    savedToSupabase: false,
  }),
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

    // 1. Cold-Start: cek apakah aplikasi dibuka dari ketukan notifikasi saat mati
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
        setLastNotification({
          title: content.title ?? "Notifikasi",
          body: content.body ?? "",
          data: (content.data ?? {}) as NotificationPayloadData,
          source: "foreground",
          receivedAt: new Date().toLocaleTimeString("id-ID"),
        });
      },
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
        setLastScheduledId,
        registerToken,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

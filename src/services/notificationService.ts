import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { Barang, UserRole } from "../types/barang";

export type NotificationPayloadType =
  | "new_report"
  | "report_update"
  | "claim_submitted"
  | "claim_handed_over"
  | "claim_disputed"
  | "report_reminder"
  | "local_test";

export interface NotificationPayloadData {
  type?: NotificationPayloadType | string;
  reportId?: string;
  statusVerifikasi?: string;
  screen?: string;
  [key: string]: unknown;
}

export interface PushRegistrationResult {
  token: string | null;
  permissionStatus: string;
  isPhysicalDevice: boolean;
  projectId: string | null;
  savedToSupabase: boolean;
  error?: string;
}

export interface ResolvedNotificationRoute {
  pathname: "/barang/[id]" | "/admin" | "/";
  params?: { id: string };
  reason: string;
}

let handlerConfigured = false;

/**
 * Mengonfigurasi handler notifikasi foreground (Modul 6 - Bagian 2.1).
 * Dipanggil sekali di tingkat atas agar banner & suara tetap tampil saat aplikasi aktif.
 */
export function configureNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === "web") return;
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/**
 * Menyiapkan Android Notification Channels (wajib Android 8.0+ / API 26+).
 */
export async function setupAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync("default", {
    name: "Notifikasi Umum Temu Barang",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#581825",
    sound: "default",
  });

  await Notifications.setNotificationChannelAsync("laporan-baru", {
    name: "Laporan Baru (Admin)",
    description:
      "Notifikasi khusus Admin saat ada laporan kehilangan/penemuan baru.",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#581825",
    sound: "default",
  });

  await Notifications.setNotificationChannelAsync("status-laporan", {
    name: "Pembaruan Status Laporan (User)",
    description:
      "Notifikasi khusus User saat Admin memperbarui status laporannya.",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#581825",
    sound: "default",
  });
}

/**
 * Memastikan izin notifikasi telah diberikan oleh OS (dipakai baik lokal maupun remote).
 */
export async function ensureNotificationPermissions(): Promise<string> {
  if (Platform.OS === "web") return "unsupported";

  await setupAndroidNotificationChannels();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  return finalStatus;
}

/**
 * Mengambil Expo Project ID dari app.json / EAS config secara aman via expo-constants.
 */
export function getExpoProjectId(): string | null {
  const extra = Constants?.expoConfig?.extra as
    | { eas?: { projectId?: string } }
    | undefined;
  return extra?.eas?.projectId ?? Constants?.easConfig?.projectId ?? null;
}

/**
 * Menyimpan Expo Push Token milik user yang sedang login ke tabel public.push_tokens di Supabase.
 */
export async function simpanPushTokenKeSupabase(
  userId: string,
  expoPushToken: string,
  role: UserRole,
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || !expoPushToken) return false;

  try {
    const { error } = await supabase.from("push_tokens").upsert(
      {
        user_id: userId,
        expo_push_token: expoPushToken,
        role,
        platform: Platform.OS,
        device_name: Device.deviceName ?? Device.modelName ?? Platform.OS,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "user_id,expo_push_token",
      },
    );

    return !error;
  } catch {
    return false;
  }
}

/**
 * Pendaftaran lengkap Expo Push Token (Modul 6 - Bagian 7):
 * 1. Cek perangkat fisik (Device.isDevice)
 * 2. Konfigurasi Android Notification Channel
 * 3. Cek & minta izin notifikasi
 * 4. Ambil projectId dari expo-constants
 * 5. Ambil ExponentPushToken melalui Notifications.getExpoPushTokenAsync()
 * 6. Simpan ke Supabase push_tokens jika user sudah login
 */
// [UAP - Modul 6] Registrasi Expo Push Token (Device + Android Channel + Permission)
export async function registerForPushNotificationsAsync(
  userId?: string,
  role: UserRole = "user",
): Promise<PushRegistrationResult> {
  const projectId = getExpoProjectId();

  if (Platform.OS === "web") {
    return {
      token: null,
      permissionStatus: "unsupported",
      isPhysicalDevice: false,
      projectId,
      savedToSupabase: false,
      error:
        "Push Notification Expo memerlukan perangkat Android/iOS fisik, bukan browser web.",
    };
  }

  await setupAndroidNotificationChannels();

  if (!Device.isDevice) {
    return {
      token: null,
      permissionStatus: "emulator",
      isPhysicalDevice: false,
      projectId,
      savedToSupabase: false,
      error:
        "Push Notification jarak jauh memerlukan perangkat fisik (Device.isDevice = false). Emulator tidak menghasilkan Expo Push Token yang valid.",
    };
  }

  const finalStatus = await ensureNotificationPermissions();
  if (finalStatus !== "granted") {
    return {
      token: null,
      permissionStatus: finalStatus,
      isPhysicalDevice: true,
      projectId,
      savedToSupabase: false,
      error:
        "Izin notifikasi ditolak oleh pengguna. Aktifkan izin notifikasi pada Pengaturan perangkat.",
    };
  }

  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = tokenResponse.data; // "ExponentPushToken[xxxx]"

    let savedToSupabase = false;
    if (userId && token) {
      savedToSupabase = await simpanPushTokenKeSupabase(userId, token, role);
    }

    return {
      token,
      permissionStatus: finalStatus,
      isPhysicalDevice: true,
      projectId,
      savedToSupabase,
    };
  } catch (err) {
    return {
      token: null,
      permissionStatus: finalStatus,
      isPhysicalDevice: true,
      projectId,
      savedToSupabase: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal mengambil Expo Push Token dari server Expo.",
    };
  }
}

// ============================================================================
// NOTIFIKASI LOKAL & TERJADWAL (MODUL 6 - BAGIAN 6)
// ============================================================================

/**
 * Memicu notifikasi lokal instan (trigger: null).
 */
export async function kirimNotifikasiLokalInstan(params: {
  title: string;
  body: string;
  data?: NotificationPayloadData;
  channelId?: string;
}): Promise<string | null> {
  if (Platform.OS === "web") return null;

  const permission = await ensureNotificationPermissions();
  if (permission !== "granted") {
    throw new Error("Izin notifikasi belum diberikan.");
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: "default",
      data: params.data ?? {},
    },
    trigger: null,
  });
}

/**
 * Menjadwalkan notifikasi lokal tertunda (TIME_INTERVAL dalam detik).
 * Mengembalikan notificationId agar dapat dibatalkan kapan saja.
 */
export async function jadwalkanNotifikasiLokalTertunda(params: {
  title: string;
  body: string;
  seconds: number;
  data?: NotificationPayloadData;
  channelId?: string;
}): Promise<string | null> {
  if (Platform.OS === "web") return null;

  const permission = await ensureNotificationPermissions();
  if (permission !== "granted") {
    throw new Error("Izin notifikasi belum diberikan.");
  }

  const safeSeconds = Math.max(1, Math.round(params.seconds));

  return Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: "default",
      data: params.data ?? {},
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: safeSeconds,
      repeats: false,
      channelId: params.channelId ?? "default",
    },
  });
}

/**
 * Membatalkan satu notifikasi terjadwal berdasarkan notificationId.
 */
export async function batalkanNotifikasiTerjadwal(
  notificationId: string,
): Promise<void> {
  if (Platform.OS === "web" || !notificationId) return;
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}

/**
 * Membatalkan seluruh notifikasi terjadwal yang masih mengantre.
 */
export async function batalkanSemuaNotifikasiTerjadwal(): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

// ============================================================================
// INTEGRASI DOMAIN LOST & FOUND + SUPABASE EDGE FUNCTION
// ============================================================================

/**
 * Notifikasi lokal konfirmasi untuk User segera setelah laporan tersimpan di Supabase.
 */
export async function kirimKonfirmasiLaporanUser(
  barang: Barang,
): Promise<void> {
  try {
    await kirimNotifikasiLokalInstan({
      title: "Laporan Berhasil Dipublikasikan",
      body: `Laporan "${barang.nama}" berhasil disimpan dan langsung tampil di aplikasi.`,
      channelId: "status-laporan",
      data: {
        type: "report_update",
        reportId: barang.id,
      },
    });
  } catch {
    // Jangan gagalkan alur simpan laporan jika izin notifikasi lokal belum aktif
  }
}

export async function picuPushLaporanBaruKeAdmin(
  reportId: string,
): Promise<{ ok: boolean; detail?: string }> {
  if (!isSupabaseConfigured || !reportId) {
    return { ok: false, detail: "Supabase belum dikonfigurasi." };
  }

  try {
    const { data, error } = await supabase.functions.invoke(
      "send-push-notification",
      {
        body: {
          type: "new_report",
          reportId,
        },
      },
    );

    if (error) {
      return { ok: false, detail: error.message };
    }
    return { ok: true, detail: JSON.stringify(data) };
  } catch (err) {
    return {
      ok: false,
      detail:
        err instanceof Error ? err.message : "Edge Function belum dideploy.",
    };
  }
}
export async function picuPushPerubahanStatusKeUser(
  reportId: string,
): Promise<{ ok: boolean; detail?: string }> {
  if (!isSupabaseConfigured || !reportId) {
    return { ok: false, detail: "Supabase belum dikonfigurasi." };
  }

  try {
    // 1. Ambil data laporan untuk tahu siapa pemiliknya (user_id) & status terbaru
    const { data: report, error: reportErr } = await supabase
      .from("barang")
      .select("id, user_id, nama, status_verifikasi, catatan_admin")
      .eq("id", reportId)
      .single();

    if (reportErr || !report?.user_id) {
      return { ok: false, detail: "Pemilik laporan tidak ditemukan." };
    }

    // 2. Ambil Expo Push Token milik user tersebut (Admin diizinkan RLS membaca push_tokens)
    const { data: tokenRows, error: tokenErr } = await supabase
      .from("push_tokens")
      .select("expo_push_token")
      .eq("user_id", report.user_id);

    if (tokenErr || !tokenRows?.length) {
      return {
        ok: false,
        detail: "User belum memiliki push token di database.",
      };
    }

    const tokens = [
      ...new Set(tokenRows.map((r) => r.expo_push_token).filter(Boolean)),
    ].filter(
      (t) =>
        t.startsWith("ExponentPushToken[") || t.startsWith("ExpoPushToken["),
    );

    if (tokens.length === 0) {
      return { ok: false, detail: "Format Expo Push Token tidak valid." };
    }

    // 3. Susun judul & isi notifikasi sesuai status_verifikasi
    const sv = report.status_verifikasi ?? "Diproses";
    let title = "Status Laporan Diperbarui";
    let body = `Status laporan "${report.nama}" sekarang: ${sv}.`;

    if (sv === "Disetujui") {
      title = "Laporan Disetujui Admin";
      body = `Laporan "${report.nama}" telah disetujui dan diverifikasi oleh Admin.`;
    } else if (sv === "Ditolak") {
      title = "Laporan Ditolak Admin";
      body = report.catatan_admin
        ? `Laporan "${report.nama}" ditolak: ${report.catatan_admin}`
        : `Laporan "${report.nama}" ditolak karena belum sesuai ketentuan.`;
    } else if (sv === "Selesai") {
      title = "Laporan Selesai";
      body = `Laporan "${report.nama}" telah ditandai selesai oleh Admin.`;
    }

    // 4. Kirim langsung ke Expo Push API (muncul meski Expo Go di-close / background)
    const messages = tokens.map((to) => ({
      to,
      sound: "default",
      title,
      body,
      channelId: "status-laporan",
      data: {
        type: "report_update",
        reportId: report.id,
        statusVerifikasi: sv,
      },
    }));

    // [Modul 3] Async/Await & Fetch API Eksternal (Expo Push API)
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(messages),
    });

    const json = await res.json();
    return { ok: res.ok, detail: JSON.stringify(json) };
  } catch (err) {
    return {
      ok: false,
      detail:
        err instanceof Error
          ? err.message
          : "Gagal mengirim push notification.",
    };
  }
}

/**
 * Push Notification: Pengklaim mengajukan klaim -> kirim ke pelapor/penemu barang.
 */
export async function picuPushKlaimDiajukanKePelapor(
  barangId: string
): Promise<{ ok: boolean; detail?: string }> {
  if (!isSupabaseConfigured || !barangId) {
    return { ok: false, detail: "Supabase belum dikonfigurasi." };
  }
  try {
    const { data, error } = await supabase.functions.invoke(
      "send-push-notification",
      {
        body: { type: "claim_submitted", reportId: barangId },
      }
    );
    if (__DEV__) {
      console.log("[PUSH_DEBUG claim_submitted]", { data, error });
    }
    if (error) return { ok: false, detail: error.message };
    return { ok: true, detail: JSON.stringify(data) };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : "Gagal invoke Edge Function.",
    };
  }
}

/**
 * Push Notification: Pelapor menyelesaikan serah-terima dengan foto -> kirim ke pengklaim.
 */
export async function picuPushSerahTerimaKePengklaim(
  barangId: string,
  klaimId: string
): Promise<{ ok: boolean; detail?: string }> {
  if (!isSupabaseConfigured || !barangId || !klaimId) {
    return { ok: false, detail: "Parameter tidak lengkap." };
  }
  try {
    const { data, error } = await supabase.functions.invoke(
      "send-push-notification",
      {
        body: { type: "claim_handed_over", reportId: barangId, klaimId },
      }
    );
    if (__DEV__) {
      console.log("[PUSH_DEBUG claim_handed_over]", { data, error });
    }
    if (error) return { ok: false, detail: error.message };
    return { ok: true, detail: JSON.stringify(data) };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : "Gagal invoke Edge Function.",
    };
  }
}

/**
 * Push Notification: Pemilik asli melapor barangnya diklaim orang lain -> kirim ke Admin.
 */
export async function picuPushSengketaKeAdmin(
  barangId: string
): Promise<{ ok: boolean; detail?: string }> {
  if (!isSupabaseConfigured || !barangId) {
    return { ok: false, detail: "Supabase belum dikonfigurasi." };
  }
  try {
    const { data, error } = await supabase.functions.invoke(
      "send-push-notification",
      {
        body: { type: "claim_disputed", reportId: barangId },
      }
    );
    if (__DEV__) {
      console.log("[PUSH_DEBUG claim_disputed]", { data, error });
    }
    if (error) return { ok: false, detail: error.message };
    return { ok: true, detail: JSON.stringify(data) };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : "Gagal invoke Edge Function.",
    };
  }
}
// ============================================================================
// PERUTEAN NOTIFIKASI BERBASIS ROLE & PAYLOAD (MODUL 6 - BAGIAN 9)
// ============================================================================

/**
 * Menentukan rute tujuan yang aman berdasarkan role pengguna terverifikasi & payload notifikasi.
 * - Admin dengan reportId valid -> /barang/[id] (dengan Panel Moderasi Admin)
 * - Admin dengan payload tidak valid -> /admin
 * - User dengan reportId valid -> /barang/[id] (TIDAK PERNAH diarahkan ke /admin)
 * - User yang menerima payload khusus Admin (new_report) atau payload tidak valid -> /
 */

// Halaman Perutean
// [Modul 6] Routing Notifikasi Berbasis Role & Payload
export function resolveNotificationRoute(
  rawData: unknown,
  role: UserRole,
): ResolvedNotificationRoute {
  const data =
    rawData && typeof rawData === "object"
      ? (rawData as NotificationPayloadData)
      : {};

  const type = typeof data.type === "string" ? data.type.trim() : "";
  const reportId =
    typeof data.reportId === "string" && data.reportId.trim().length > 0
      ? data.reportId.trim()
      : null;

  if (role === "admin") {
    if (type === "claim_disputed") {
      return {
        pathname: "/admin",
        reason: "Admin membuka Inbox Sengketa Klaim.",
      };
    }
    if (reportId) {
      return {
        pathname: "/barang/[id]",
        params: { id: reportId },
        reason: `Admin membuka detail laporan (${type || "direct"})`,
      };
    }
    return {
      pathname: "/admin",
      reason:
        "Payload tidak memiliki reportId valid; diarahkan aman ke Dashboard Admin.",
    };
  }

  // Role === 'user': dilarang keras diarahkan ke route Admin atau payload khusus Admin
  if (type === "new_report") {
    return {
      pathname: "/",
      reason:
        "Payload khusus Admin diabaikan untuk role User; diarahkan aman ke Beranda.",
    };
  }

  if (reportId) {
    return {
      pathname: "/barang/[id]",
      params: { id: reportId },
      reason: `User membuka detail laporan (${type || "report_update"})`,
    };
  }

  return {
    pathname: "/",
    reason: "Payload tidak valid; diarahkan aman ke Beranda User.",
  };
}

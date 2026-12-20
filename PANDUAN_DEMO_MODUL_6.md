# Panduan Demo Modul 6 – Push Notification & Sistem Role Admin/User
**Aplikasi: Temu Barang Lost & Found (UMM)**

Dokumen ini disusun berdasarkan implementasi aktual pada proyek **Temu Barang Lost & Found** (Expo SDK 58 / React Native 0.88 / Expo Router / Supabase).

---

## 1. Konsep Push Notification
Push Notification adalah mekanisme pengiriman pesan dari aplikasi atau server langsung ke sistem operasi perangkat (Android/iOS), sehingga pengguna tetap menerima informasi penting meskipun aplikasi sedang diminimalkan (**background**) atau ditutup sepenuhnya (**cold-start**).

Pada aplikasi **Temu Barang Lost & Found**, notifikasi digunakan untuk:
- Memberi konfirmasi kepada **User** saat laporan kehilangan/penemuan berhasil dikirim.
- Memberi tahu **Admin** saat ada laporan baru yang perlu diverifikasi.
- Memberi tahu **User pemilik laporan** saat **Admin** mengubah status verifikasi laporan (`Diproses`, `Disetujui`, `Ditolak`, `Selesai`).
- Memberi pengingat lokal terjadwal untuk memeriksa perkembangan laporan.

---

## 2. Perbedaan Local Notification vs Remote Push Notification

| Aspek | Local Notification | Remote Push Notification |
|---|---|---|
| **Sumber Pemicu** | Dipicu langsung oleh kode di perangkat pengguna | Dipicu oleh server/cloud (Supabase Edge Function atau Expo Push Tool) |
| **Koneksi Internet** | Tidak perlu (100% offline) | Wajib terhubung ke internet |
| **Token Perangkat** | Tidak membutuhkan `ExponentPushToken` | Wajib memiliki `ExponentPushToken` dari perangkat fisik |
| **Contoh di Aplikasi** | Konfirmasi "Laporan Berhasil Dikirim" & pengingat 5 detik | Notifikasi "Laporan Kehilangan Baru" ke Admin & "Status Laporan Diperbarui" ke User |

---

## 3. Fungsi Setiap Library
- **`expo-notifications`**: Library inti untuk mengatur foreground handler (`setNotificationHandler`), membuat Android Notification Channel (`setNotificationChannelAsync`), meminta izin (`requestPermissionsAsync`), menjadwalkan/membatalkan notifikasi lokal (`scheduleNotificationAsync`, `cancelScheduledNotificationAsync`), mengambil Expo Push Token (`getExpoPushTokenAsync`), dan memasang listener lifecycle (`addNotificationReceivedListener`, `addNotificationResponseReceivedListener`, `getLastNotificationResponseAsync`).
- **`expo-device`**: Memeriksa apakah aplikasi berjalan di perangkat fisik asli (`Device.isDevice`) karena emulator/simulator tidak dapat menghasilkan Expo Push Token yang valid.
- **`expo-constants`**: Membaca `projectId` secara aman dari konfigurasi proyek (`Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId`).
- **`expo-clipboard`**: Menyalin `ExponentPushToken` dan contoh payload JSON ke clipboard saat demo.

---

## 4. Alur Permission
Implementasi di `src/services/notificationService.ts` (`ensureNotificationPermissions()`):
1. Jika platform adalah Android, siapkan Android Notification Channels terlebih dahulu.
2. Cek status izin saat ini dengan `Notifications.getPermissionsAsync()`.
3. Jika `existingStatus !== "granted"`, tampilkan dialog izin sistem dengan `Notifications.requestPermissionsAsync()`.
4. Jika pengguna menolak (`finalStatus !== "granted"`), hentikan proses pendaftaran token dan tampilkan pesan error yang jelas tanpa menyebabkan crash.

---

## 5. Proses Mendapatkan Expo Push Token
Implementasi di `src/services/notificationService.ts` (`registerForPushNotificationsAsync()`):
1. Cek `Platform.OS !== "web"` dan `Device.isDevice === true`.
2. Konfigurasi Android Notification Channel (`setupAndroidNotificationChannels()`).
3. Pastikan izin notifikasi sudah `granted`.
4. Ambil `projectId` lewat `getExpoProjectId()`.
5. Panggil `Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)`.
6. Simpan/upsert token ke tabel `public.push_tokens` di Supabase terkait `user_id` pengguna yang sedang login (`simpanPushTokenKeSupabase()`).

---

## 6. Android Notification Channel
Sejak Android 8.0 (API 26+), setiap notifikasi wajib memiliki channel. Implementasi di `setupAndroidNotificationChannels()` membuat 3 channel dengan `Notifications.AndroidImportance.MAX` (agar muncul sebagai Heads-Up Banner dengan suara & getaran):
1. `default` – Notifikasi Umum Temu Barang.
2. `laporan-baru` – Notifikasi khusus Admin saat ada laporan baru.
3. `status-laporan` – Notifikasi khusus User saat status laporan berubah.

---

## 7. Proses Notifikasi Lokal & Terjadwal (Bobot 5%)
Implementasi di `src/services/notificationService.ts` dan UI pengujian di `src/app/notifikasi.tsx`:
- **Foreground Handler**: `configureNotificationHandler()` dipanggil di top-level `src/context/NotificationContext.tsx` dengan `{ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }`.
- **Notifikasi Lokal Instan**: `kirimNotifikasiLokalInstan()` memanggil `Notifications.scheduleNotificationAsync({ content: ..., trigger: null })`.
- **Notifikasi Lokal Tertunda**: `jadwalkanNotifikasiLokalTertunda()` menggunakan trigger:
  ```ts
  trigger: {
    type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
    seconds: 5,
    repeats: false,
    channelId,
  }
  ```
  Fungsi mengembalikan `notificationId` (string unik) yang disimpan ke state `lastScheduledId`.
- **Pembatalan Notifikasi**: `batalkanNotifikasiTerjadwal(notificationId)` memanggil `Notifications.cancelScheduledNotificationAsync(notificationId)` sehingga notifikasi terjadwal tidak jadi muncul.

---

## 8. Proses Notifikasi Jarak Jauh (Bobot 10%)
Tersedia dua jalur pengiriman Remote Push:
1. **Pengujian Manual via Expo Push Tool (`https://expo.dev/notifications`)**:
   - Salin `ExponentPushToken[...]` dari halaman **Pusat Notifikasi** (`src/app/notifikasi.tsx`).
   - Tempel token, isi Title, Body, dan Data (JSON) sesuai role (sudah disediakan tombol **Salin Payload JSON** di aplikasi).
   - Klik **Send a Notification**.
2. **Integrasi Otomatis via Supabase Edge Function (`supabase/functions/send-push-notification/index.ts`)**:
   - Setelah data berhasil tersimpan/diperbarui di Supabase, aplikasi memanggil `supabase.functions.invoke("send-push-notification", { body: { type, reportId } })`.
   - Edge Function memverifikasi JWT pemanggil, mengecek role/kepemilikan di tabel `public.profiles` & `public.barang`, mengambil target token dari `public.push_tokens` menggunakan `SUPABASE_SERVICE_ROLE_KEY` (hanya di server!), lalu mengirim `POST https://exp.host/--/api/v2/push/send`.

---

## 9. Alur Notifikasi Khusus Admin
1. User membuat laporan baru di `src/app/barang/tambah.tsx`.
2. Setelah `tambahBarangBaru()` berhasil menyimpan ke tabel `public.barang`, aplikasi memanggil `picuPushLaporanBaruKeAdmin(laporanBaru.id)`.
3. Edge Function hanya mengambil `expo_push_token` milik akun dengan `role = 'admin'` pada tabel `public.push_tokens`.
4. Contoh notifikasi:
   - Kehilangan (`Dicari`): **Laporan Kehilangan Baru** – *"Ada pengguna yang mengirim laporan kehilangan ... Periksa laporan tersebut."*
   - Penemuan (`Ditemukan`): **Laporan Penemuan Baru** – *"Ada laporan penemuan barang ... yang membutuhkan pemeriksaan."*
5. Saat Admin mengetuk notifikasi, aplikasi membuka `src/app/barang/[id].tsx` lengkap dengan **Panel Moderasi & Verifikasi Admin**.

---

## 10. Alur Notifikasi Khusus User
1. **Saat laporan berhasil dibuat**: `kirimKonfirmasiLaporanUser()` menampilkan notifikasi instan *"Laporan Berhasil Dikirim"*.
2. **Saat Admin mengubah status verifikasi** (`Diproses`, `Disetujui`, `Ditolak`, `Selesai`) di `src/app/barang/[id].tsx`:
   - `verifikasiLaporanAdmin()` menyimpan `status_verifikasi` & `catatan_admin` ke Supabase terlebih dahulu.
   - Setelah berhasil, `picuPushPerubahanStatusKeUser()` memanggil Edge Function.
   - Edge Function hanya mengambil `expo_push_token` milik `report.user_id` (pemilik laporan) — **tidak pernah dikirim ke semua pengguna**.
3. Saat User mengetuk notifikasi, aplikasi membuka detail laporan miliknya di `/barang/[id]`.

---

## 11. Payload & Routing Berbasis Role (Bobot 15%)
Fungsi `resolveNotificationRoute(rawData, role)` di `src/services/notificationService.ts`:

- **Contoh Payload Admin**:
  ```json
  {
    "type": "new_report",
    "reportId": "<UUID_LAPORAN>"
  }
  ```
- **Contoh Payload User**:
  ```json
  {
    "type": "report_update",
    "reportId": "<UUID_LAPORAN>"
  }
  ```
- **Aturan Routing**:
  - Jika `role === "admin"` dan `reportId` valid -> buka `/barang/[id]` (dengan panel moderasi Admin).
  - Jika `role === "admin"` dan payload tidak valid -> buka `/admin`.
  - Jika `role === "user"` dan `type === "new_report"` (payload khusus Admin) -> **ditolak/diabaikan**, diarahkan aman ke `/`.
  - Jika `role === "user"` dan `reportId` valid -> buka `/barang/[id]` (jika laporan berstatus `Ditolak` milik orang lain, halaman detail menampilkan **Akses Terbatas**).
  - Jika `role === "user"` dan payload tidak valid -> diarahkan aman ke `/`.
  - **User tidak pernah bisa diarahkan ke `/admin`** baik lewat payload maupun deep link.

---

## 12. Foreground, Background, dan Cold-Start
Dikelola terpusat di `src/context/NotificationContext.tsx`:
1. **Foreground**: `Notifications.addNotificationReceivedListener()` menangkap notifikasi yang tiba saat aplikasi terbuka (banner muncul berkat `setNotificationHandler`).
2. **Background**: `Notifications.addNotificationResponseReceivedListener()` menangkap interaksi ketukan pengguna saat aplikasi berada di latar belakang.
3. **Cold-Start**: `Notifications.getLastNotificationResponseAsync()` dijalankan saat startup untuk memeriksa apakah aplikasi diluncurkan dari ketukan notifikasi saat mati.
4. **Sinkronisasi Auth & Pembersihan**:
   - Respons ketukan disimpan di `pendingResponse` dan **baru dinavigasikan setelah `!authLoading && user`** (session & role backend sudah diketahui).
   - ID respons dicatat pada `handledResponseIdsRef` agar tidak terjadi navigasi ganda.
   - Listener dibersihkan dengan `receivedSub.remove()` dan `responseSub.remove()` pada cleanup `useEffect`.

---

## 13. Sistem Autentikasi & Role Admin/User
- **Sumber Role Terpercaya**: Tabel `public.profiles` di Supabase (`supabase/migrations/02_roles_verifikasi_and_push_tokens.sql`).
- **Registrasi Aman**: Trigger `on_auth_user_created` **selalu** menetapkan `role = 'user'`. Form `login.tsx` tidak memiliki input pilih role dan tidak menggunakan daftar email hardcoded di frontend.
- **Penetapan Akun Admin**: Dilakukan manual oleh pemilik database melalui Supabase SQL Editor:
  ```sql
  UPDATE public.profiles
  SET role = 'admin'
  WHERE email = 'email_admin@webmail.umm.ac.id';
  ```
- **Route Guard (`src/app/_layout.tsx`)**:
  - Belum login -> `/login`.
  - Login sebagai `admin` -> `/admin`.
  - Login sebagai `user` -> `/`.
  - `user` mencoba membuka `/admin` -> langsung dialihkan kembali ke `/`.
- **Proteksi RLS Database**:
  - Trigger `trg_protect_barang_admin_fields` mencegah User memanipulasi kolom `status_verifikasi` dan `catatan_admin`.
  - Policy RLS memastikan hanya `public.is_admin()` yang bisa memperbarui semua laporan, sedangkan User hanya bisa mengubah/menghapus laporannya sendiri.

---

## 14. File & Fungsi Utama Implementasi
- `supabase/migrations/02_roles_verifikasi_and_push_tokens.sql`: Tabel `profiles`, `push_tokens`, kolom `status_verifikasi` & `catatan_admin`, trigger keamanan, dan policy RLS.
- `supabase/functions/send-push-notification/index.ts`: Server-side push dispatcher via Expo Push API.
- `src/types/barang.ts`: Tipe `UserRole`, `UserProfile`, `StatusVerifikasi`, dan pembaruan interface `Barang`.
- `src/context/AuthContext.tsx`: Rehidrasi session + `fetchVerifiedProfile()` untuk mengambil role dari `public.profiles`.
- `src/services/notificationService.ts`: Handler foreground, Android channel, `registerForPushNotificationsAsync()`, fungsi lokal/terjadwal/batal, pemicu Edge Function, dan `resolveNotificationRoute()`.
- `src/context/NotificationContext.tsx`: Listener Foreground, Background, Cold-Start, antrean `pendingResponse`, dan pembersihan listener.
- `src/app/_layout.tsx`: `RouteGuardLayout` dengan proteksi role Admin/User.
- `src/app/(auth)/login.tsx`: Login & registrasi aman (tanpa input role di frontend).
- `src/app/admin/index.tsx`: Dashboard Admin (KPI status verifikasi, filter, pencarian, antrean moderasi).
- `src/app/notifikasi.tsx`: Layar Pusat Notifikasi (Token Push, Salin Token, Notifikasi Lokal Instan/Tertunda/Batal, Salin Payload JSON, Log Notifikasi Terakhir).
- `src/app/barang/tambah.tsx`: Konfirmasi notifikasi lokal User + pemicu push ke Admin setelah insert sukses.
- `src/app/barang/[id].tsx`: Panel Moderasi & Verifikasi Admin + pemicu push ke User setelah update sukses.
- `src/app/index.tsx` & `src/app/profil.tsx`: Shortcut Pusat Notifikasi, badge role terverifikasi, dan tampilan `status_verifikasi`.

---

## 15. Cara Menjalankan & Menguji Aplikasi
1. Jalankan SQL `supabase/migrations/02_roles_verifikasi_and_push_tokens.sql` di **Supabase SQL Editor**.
2. Daftarkan 2 akun melalui aplikasi (misal 1 akun User biasa dan 1 akun untuk Admin), lalu promosikan akun Admin lewat SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@webmail.umm.ac.id';
   ```
3. *(Opsional untuk push otomatis antar perangkat)* Deploy Edge Function:
   ```bash
   supabase functions deploy send-push-notification
   ```
4. Jalankan aplikasi dengan Expo Go di perangkat Android/iOS fisik:
   ```bash
   npx expo start --go
   ```
5. Uji fitur:
   - Login sebagai **User** -> masuk ke Beranda User -> buka ikon lonceng (**Pusat Notifikasi**) -> uji **Notifikasi Lokal Instan**, **Jadwalkan 5 Detik**, **Batalkan**, dan **Ambil Token**.
   - Salin `ExponentPushToken` & Payload JSON -> kirim notifikasi dari `https://expo.dev/notifications` -> uji kondisi **Foreground**, **Background** (minimize app lalu ketuk), dan **Cold-Start** (tutup paksa app lalu ketuk).
   - Login sebagai **Admin** -> otomatis masuk ke **Dashboard Admin** (`/admin`) -> buka detail laporan -> ubah status verifikasi (`Diproses`/`Disetujui`/`Ditolak`/`Selesai`).

---

## 16. Pertanyaan yang Mungkin Ditanyakan Asisten Lab & Jawaban Sederhana

1. **Apa bedanya Local Notification dan Remote Push Notification?**
   > Local Notification dijadwalkan dan dipicu langsung oleh HP secara offline (seperti alarm), sedangkan Remote Push Notification dikirim dari server cloud (melalui Expo Push Service -> FCM/APNs) ke HP menggunakan `ExponentPushToken` dan membutuhkan internet.

2. **Kenapa perlu `Notifications.setNotificationHandler`?**
   > Karena secara default OS tidak selalu menampilkan banner/suara saat aplikasi sedang terbuka di depan (foreground). `setNotificationHandler` memberi tahu OS agar tetap menampilkan banner (`shouldShowBanner: true`) dan memutar suara (`shouldPlaySound: true`).

3. **Kenapa `Device.isDevice` harus dicek sebelum mengambil push token?**
   > Karena emulator/simulator tidak memiliki layanan push perangkat keras yang valid sehingga tidak bisa menghasilkan `ExponentPushToken` untuk remote push.

4. **Apa fungsi Android Notification Channel?**
   > Wajib sejak Android 8.0 (API 26+) untuk mengelompokkan jenis notifikasi serta mengatur tingkat prioritas (`AndroidImportance.MAX`), suara, dan getaran agar notifikasi bisa muncul sebagai heads-up banner.

5. **Bagaimana cara membatalkan notifikasi terjadwal tertentu?**
   > Saat `scheduleNotificationAsync()` dipanggil, fungsi mengembalikan string `notificationId`. ID itu kita simpan di state (`lastScheduledId`), lalu diteruskan ke `Notifications.cancelScheduledNotificationAsync(notificationId)` agar hanya notifikasi tersebut yang dibatalkan.

6. **Bagaimana aplikasi menangani notifikasi saat aplikasi dalam keadaan mati (Cold-Start)?**
   > Saat aplikasi dibuka kembali lewat ketukan notifikasi, `Notifications.getLastNotificationResponseAsync()` membaca respons notifikasi terakhir. Di `NotificationContext.tsx`, respons itu ditahan di `pendingResponse` sampai session & role selesai diverifikasi, baru kemudian dinavigasikan lewat `resolveNotificationRoute()`.

7. **Bagaimana mencegah User biasa masuk ke Dashboard Admin?**
   > Role diverifikasi dari tabel `public.profiles` di Supabase (bukan dari email frontend). Di frontend, `RouteGuardLayout` di `_layout.tsx` dan `resolveNotificationRoute()` memblokir User dari route `/admin`. Di backend, RLS Supabase & trigger `protect_barang_admin_fields` mencegah User memodifikasi status verifikasi laporan.

---

## 17. Contoh Tantangan Live Coding Berdasarkan Kode Aktual

1. **Ubah durasi notifikasi terjadwal dari 5 detik menjadi 10 detik**:
   - Buka `src/app/notifikasi.tsx`, cari `handleJadwalkanNotifikasi`, ubah `seconds: 5` menjadi `seconds: 10`.
2. **Tambahkan tombol "Batalkan Semua Jadwal"**:
   - Di `src/app/notifikasi.tsx`, impor `batalkanSemuaNotifikasiTerjadwal` dari `src/services/notificationService.ts` dan panggil pada tombol baru, lalu set `setLastScheduledId(null)`.
3. **Tambahkan jenis payload baru (misalnya `type: "profile"` untuk membuka `/profil`)**:
   - Di `src/services/notificationService.ts`, perbarui return type `ResolvedNotificationRoute` dan tambahkan pengecekan `if (type === "profile") return { pathname: "/profil", ... }` di `resolveNotificationRoute()`, lalu tangani di `NotificationContext.tsx`.
4. **Ubah notifikasi lokal saat User mengirim laporan agar menyertakan lokasi barang**:
   - Buka `src/services/notificationService.ts`, cari `kirimKonfirmasiLaporanUser(barang)`, ubah `body` menjadi `` `Laporan "${barang.nama}" di ${barang.lokasi} berhasil dikirim dan menunggu pemeriksaan Admin.` ``.

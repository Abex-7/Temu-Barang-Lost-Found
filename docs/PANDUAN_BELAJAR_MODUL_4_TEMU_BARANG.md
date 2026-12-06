# PANDUAN BELAJAR MODUL 4: DATABASE & AUTENTIKASI
## Project Demo: Temu Barang (Lost & Found Kampus UMM)
**Laboratorium Informatika — Universitas Muhammadiyah Malang**

---

## DAFTAR ISI
1. [Audit Implementasi Project Aktual](#1-audit-implementasi-project-aktual)
2. [Tahap 1: Local Storage & SecureStore (Hardware Keystore)](#tahap-1-local-storage--securestore-hardware-keystore)
3. [Tahap 2: Supabase Client & Cloud Database](#tahap-2-supabase-client--cloud-database)
4. [Tahap 3: Authentication (Sign Up, Sign In, Sign Out)](#tahap-3-authentication-sign-up-sign-in-sign-out)
5. [Tahap 4: AuthContext & Global Authentication State](#tahap-4-authcontext--global-authentication-state)
6. [Tahap 5: Route Protection / Navigation Guard](#tahap-5-route-protection--navigation-guard)
7. [Tahap 6: CRUD Supabase PostgreSQL](#tahap-6-crud-supabase-postgresql)
8. [Tahap 7: Row Level Security (RLS)](#tahap-7-row-level-security-rls)
9. [Peta Lokasi Kode & Arsitektur File](#9-peta-lokasi-kode--arsitektur-file)
10. [Strategi Belajar 5 Hari Menuju Demo](#10-strategi-belajar-5-hari-menuju-demo)

---

## 1. AUDIT IMPLEMENTASI PROJECT AKTUAL

Sebelum mempelajari kode, berikut adalah tabel pencocokan materi Modul 4 dengan file fisik yang ada di project `Temu_Barang_Lost_Found`:

| Materi Modul 4 | File Project Aktual | Fungsi Utama | Status |
| :--- | :--- | :--- | :--- |
| **Codelab 1**: Secure Token Storage | `src/lib/supabase.ts` | `ExpoSecureStoreAdapter` (`getItem`, `setItem`, `removeItem`) via `expo-secure-store` | **SUDAH (100%)** |
| **Codelab 2**: Supabase Cloud Client | `src/lib/supabase.ts`, `.env`, `.env.example` | Inisialisasi `createClient`, pembacaan env variable `EXPO_PUBLIC_*`, konfigurasi persistensi sesi | **SUDAH (100%)** |
| **Codelab 3**: Authentication | `src/app/(auth)/login.tsx` | `signUp()` dengan metadata `callsign`, `signInWithPassword()`, validasi `.trim()`, pembedaan pesan error akun | **SUDAH (100%)** |
| **Codelab 4**: AuthContext | `src/context/AuthContext.tsx` | Global `AuthProvider`, rehidrasi `getSession()`, live subscription `onAuthStateChange()`, `signOut()` | **SUDAH (100%)** |
| **Codelab 4**: Route Guard | `src/app/_layout.tsx` | `RouteGuardLayout` menggunakan `useSegments()`, loading screen prevent-flicker, redirect otomatis | **SUDAH (100%)** |
| **Codelab 5**: Database CRUD | `src/services/barangService.ts`, `src/app/barang/tambah.tsx`, `src/app/barang/[id].tsx` | Operasi SELECT, INSERT, UPDATE, DELETE ke PostgreSQL tabel `public.barang` + Fallback Modul 3 | **SUDAH (100%)** |
| **Codelab 5**: Row Level Security | `supabase/migrations/01_create_barang_and_rls.sql` | `ENABLE ROW LEVEL SECURITY`, 4 Policy RLS (`auth.uid() = user_id`), RPC `check_email_exists` | **SUDAH (100%)** |
| **Tugas Demo**: UI/UX & Profil | `src/app/index.tsx`, `src/app/profil.tsx`, `src/styles/styles.ts` | Feed 16:9, category chips, detail hero image, halaman profil user dengan RLS reports list & logout | **SUDAH (100%)** |

---

## TAHAP 1: LOCAL STORAGE & SECURESTORE (HARDWARE KEYSTORE)

### 1.1 Perbandingan Mekanisme Penyimpanan di React Native / Expo

| Aspek | `AsyncStorage` | `Expo SecureStore` | `Expo SQLite` |
| :--- | :--- | :--- | :--- |
| **Tingkat Keamanan** | **Rendah (Plain Text)** | **Tinggi (Hardware Encrypted)** | Sedang (Tergantung Enkripsi DB) |
| **Teknologi Backend** | File JSON / SQLite tanpa enkripsi | **iOS Keychain** / **Android Keystore (AES-256-GCM)** | File relational SQLite lokal |
| **Penggunaan Ideal** | Tema UI (dark mode), preferensi cache non-sensitif | **JWT Access Token, Refresh Token, Kunci Kredensial** | Data offline berukuran besar, sinkronisasi tabel |
| **Kapasitas** | Tidak terbatas (beberapa MB) | Terbatas (~2048 bytes per key) | Sangat besar (MB hingga GB) |

### 1.2 Mengapa Token Autentikasi DILARANG Disimpan di AsyncStorage?
1. **Penyimpanan Berkas Terbuka**: Pada Android, `AsyncStorage` menyimpan data di berkas XML/SQLite di direktori aplikasi `/data/data/<package>/`. Pada perangkat yang di-root atau melalui backup ADB, berkas ini dapat dibaca langsung oleh pihak ketiga tanpa sandi.
2. **Kerentanan XSS (Cross-Site Scripting)**: Jika ada dependensi pihak ketiga atau injeksi kode berbahaya, skrip tersebut dapat dengan mudah mengeksekusi `AsyncStorage.getItem('token')` dan mencuri sesi pengguna.
3. **Standar Keamanan Industri**: Token JWT bertindak sebagai kunci pengganti kata sandi. Menyimpan token di tempat yang tidak terenkripsi melanggar prinsip OWASP Mobile Security.

### 1.3 Cara Kerja Expo SecureStore di Project Temu Barang
Expo SecureStore memanfaatkan modul enkripsi tingkat perangkat keras (*hardware-backed security module*):
- Pada **iOS**: Menggunakan **Apple Keychain Services**, dienkripsi menggunakan Secure Enclave.
- Pada **Android**: Kunci AES di-generate dan disimpan dalam **Android Keystore System**, di mana kunci enkripsi tidak pernah meninggalkan memori hardware aman (TEE/StrongBox).

### 1.4 Kode Aktual Adapter SecureStore di Project
File: [`src/lib/supabase.ts`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/lib/supabase.ts)

```typescript
const ExpoSecureStoreAdapter = {
  // 1. Mengambil token saat aplikasi dibuka kembali
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (Platform.OS === "web") {
        return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
      }
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  // 2. Menyimpan token saat pengguna berhasil login/register
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (Platform.OS === "web") {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(key, value);
        }
        return;
      }
      await SecureStore.setItemAsync(key, value);
    } catch {
      // Abaikan error penyimpanan
    }
  },
  // 3. Menghapus token saat pengguna logout
  removeItem: async (key: string): Promise<void> => {
    try {
      if (Platform.OS === "web") {
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem(key);
        }
        return;
      }
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Abaikan error penghapusan
    }
  },
};
```

### 1.5 Apa yang Terjadi Saat Aplikasi Ditutup dan Dibuka Kembali? (Session Rehydration)
1. Pengguna membuka aplikasi Temu Barang.
2. `supabase.auth` secara otomatis memanggil `ExpoSecureStoreAdapter.getItem("sb-<project-ref>-auth-token")`.
3. Hardware Keystore mendekripsi data sesi dan mengembalikan JSON token yang valid.
4. `AuthContext` menerima session tersebut melalui `supabase.auth.getSession()`.
5. Pengguna langsung masuk ke Beranda **tanpa perlu login ulang**.

---

## TAHAP 2: SUPABASE CLIENT & CLOUD DATABASE

### 2.1 Pengertian Supabase
Supabase adalah platform *Backend-as-a-Service (BaaS)* sumber terbuka yang dibangun di atas **PostgreSQL Enterprise**. Berbeda dengan Firebase yang menggunakan NoSQL Document, Supabase menggunakan database relasional SQL murni yang mendukung *Foreign Keys, Triggers, Views*, dan *Row Level Security (RLS)*.

### 2.2 Mengapa Client Wajib Dibuat Terpusat (Singleton)?
Supabase Client diinisialisasi **satu kali saja** di [`src/lib/supabase.ts`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/lib/supabase.ts).
- **Mencegah Kebocoran Memori (Memory Leak)**: Supabase mengelola koneksi WebSocket dan event listener autentikasi internal. Jika setiap halaman membuat `createClient` baru, akan tercipta banyak koneksi paralel yang menghabiskan memori HP dan kuota pool server.
- **Konsistensi Status Sesi**: Seluruh aplikasi berbagi status login yang sama persis.

### 2.3 Konfigurasi Environment Variable (`.env`)
Di root project terdapat berkas [`.env`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/.env):
```env
EXPO_PUBLIC_SUPABASE_URL=https://ltwpimpmifjqubbikzmo.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Aturan Penamaan di Expo SDK 50+:**
- Awalan **`EXPO_PUBLIC_`** adalah keharusan agar Expo mengizinkan variable tersebut di-bundling ke sisi klien React Native secara aman.
- `EXPO_PUBLIC_SUPABASE_URL`: Alamat endpoint REST API project Supabase Anda.
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`: Kunci publik yang aman dipakai di aplikasi mobile. Kunci ini memiliki hak akses terbatas yang selalu dijaga oleh aturan Row Level Security (RLS).
- **Service Role Key**: DILARANG KERAS dimasukkan ke aplikasi mobile karena kunci ini dapat membypass seluruh keamanan database!

### 2.4 Diagram Alur Koneksi
```
[Aplikasi React Native]
         │ (Baca EXPO_PUBLIC_SUPABASE_URL & ANON_KEY)
         ▼
[src/lib/supabase.ts : createClient] ◄──► [ExpoSecureStoreAdapter] (Simpan/Baca Token)
         │
         │ (HTTP/HTTPS REST & WebSocket over SSL/TLS)
         ▼
[Supabase Cloud Gateway : PostgREST]
         │
         ▼ (Evaluasi RLS Policy)
[PostgreSQL Database : Table public.barang]
```

---

## TAHAP 3: AUTHENTICATION (SIGN UP, SIGN IN, SIGN OUT)

### 3.1 Konsep Token: Access Token vs Refresh Token
- **Access Token (JWT)**: Masa aktif singkat (~1 jam). Dikirimkan di header HTTP `Authorization: Bearer <token>` pada setiap permintaan data ke Supabase.
- **Refresh Token**: Masa aktif panjang. Digunakan oleh Supabase SDK di latar belakang untuk meminta Access Token baru secara otomatis (`autoRefreshToken: true`) tanpa mengganggu pengguna.

### 3.2 Registrasi (Sign Up) dengan User Metadata
File: [`src/app/(auth)/login.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/%28auth%29/login.tsx)

```typescript
const { data, error } = await supabase.auth.signUp({
  email: cleanEmail,
  password: cleanPassword,
  options: {
    data: {
      callsign: cleanCallsign, // Metadata kustom yang tersimpan di auth.users.raw_user_meta_data
      nama: cleanCallsign,
      role: "student",
    },
  },
});
```
- Input email dibersihkan dengan `.trim()` untuk mencegah spasi tidak sengaja akibat fitur *autofill* keyboard HP.
- Metadata `callsign` disimpan langsung di auth schema Supabase sehingga bisa diakses di halaman Profil atau Beranda melalui `user.user_metadata.callsign`.

### 3.3 Otentikasi (Sign In) & Pembedaan Pesan Error
```typescript
const { error } = await supabase.auth.signInWithPassword({
  email: cleanEmail,
  password: cleanPassword,
});

if (error) {
  // Pengecekan cerdas via RPC database: apakah akun memang belum terdaftar atau hanya salah password
  try {
    const { data: exists } = await supabase.rpc("check_email_exists", {
      email_input: cleanEmail,
    });

    if (exists === false) {
      setErrorMsg("Akun tidak terdaftar di sistem. Anda harus daftar akun terlebih dahulu.");
    } else {
      setErrorMsg("Email atau kata sandi yang Anda masukkan salah.");
    }
  } catch {
    setErrorMsg("Email atau kata sandi yang Anda masukkan salah.");
  }
}
```

### 3.4 Pencegahan Multiple Submission
Pada tombol submit:
```tsx
<Pressable
  onPress={handleAuth}
  disabled={loading} // Nonaktifkan tombol saat proses berlangsung
  style={{
    backgroundColor: loading ? colors.primaryMuted : colors.primary,
    opacity: loading ? 0.7 : 1,
  }}
>
  {loading ? (
    <ActivityIndicator color="#FFFFFF" /> // Tampilkan spinner loading
  ) : (
    <Text style={styles.tombolText}>{isRegistering ? "Daftar Akun Baru" : "Masuk ke Sistem"}</Text>
  )}
</Pressable>
```

---

## TAHAP 4: AUTHCONTEXT & GLOBAL AUTHENTICATION STATE

### 4.1 Mengapa Membutuhkan React Context?
Tanpa Context, setiap kali halaman membutuhkan data user (misal: nama user di Profil atau kepemilikan barang di Detail), halaman tersebut harus memanggil API Supabase berulang kali (*network overhead*). `AuthContext` menyediakan single source of truth yang dapat diakses di mana saja melalui custom hook:
```typescript
const { user, session, loading, signOut } = useAuth();
```

### 4.2 Struktur AuthProvider
File: [`src/context/AuthContext.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/context/AuthContext.tsx)

```typescript
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;

    // 1. Ambil session yang tersimpan saat startup (Rehidrasi Sesi)
    const initSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!error && data?.session && isMounted) {
          setSession(data.session);
          setUser(data.session.user);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    initSession();

    // 2. Berlangganan perubahan status auth secara real-time
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        if (isMounted) {
          setSession(currentSession);
          setUser(currentSession?.user ?? null);
          setLoading(false);
        }
      }
    );

    // Bersihkan listener saat unmount
    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);
```

---

## TAHAP 5: ROUTE PROTECTION / NAVIGATION GUARD

### 5.1 Implementasi Navigation Guard di Root Layout
File: [`src/app/_layout.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/_layout.tsx)

Menggunakan hook `useSegments()` dari Expo Router untuk membaca segmen URL halaman yang sedang dibuka pengguna:

```typescript
function RouteGuardLayout() {
  const { user, loading, isConfigured } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return; // Tunggu hingga pemeriksaan SecureStore selesai

    const segs = segments as string[];
    const inAuthGroup = segs.includes("(auth)") || segs.includes("login");

    if (isConfigured) {
      if (!user && !inAuthGroup) {
        // Tamu yang belum login mencoba membuka halaman privat -> Lempar ke login
        router.replace("/login" as any);
      } else if (user && inAuthGroup) {
        // Pengguna yang sudah login membuka layar login -> Lempar ke beranda
        router.replace("/");
      }
    }
  }, [user, loading, segments, isConfigured]);

  // Loading Shield: Mencegah layar berkedip (flicker)
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return <Stack> ... </Stack>;
}
```

---

## TAHAP 6: CRUD SUPABASE POSTGRESQL

Seluruh interaksi data PostgreSQL dipusatkan di [`src/services/barangService.ts`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/services/barangService.ts):

### 6.1 SELECT (Mengambil Daftar Barang)
```typescript
export async function muatDaftarBarang(): Promise<Barang[]> {
  const { data, error } = await supabase
    .from("barang")
    .select("*")
    .order("created_at", { ascending: false });

  if (!error && data) {
    return data as Barang[];
  }
  // Otomatis fallback ke data API Modul 3 jika offline
  return fallbackKeDummyApi();
}
```

### 6.2 INSERT (Menambah Laporan Barang)
File: [`src/app/barang/tambah.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/barang/tambah.tsx)
```typescript
export async function tambahBarangBaru(dataBarang: {
  nama: string;
  kategori: string;
  lokasi: string;
  status: StatusBarang;
  gambar?: string;
  kontak?: string;
}): Promise<Barang> {
  const { data: { user } } = await supabase.auth.getUser();

  const payload = {
    ...dataBarang,
    user_id: user?.id, // ID pengguna otomatis dikaitkan sesuai auth user login
    gambar: dataBarang.gambar?.trim() || `https://picsum.photos/seed/${encodeURIComponent(dataBarang.nama)}/200`,
  };

  const { data, error } = await supabase
    .from("barang")
    .insert([payload])
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as Barang;
}
```

### 6.3 UPDATE (Memperbarui Status Barang)
File: [`src/app/barang/[id].tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/barang/%5Bid%5D.tsx)
```typescript
export async function perbaruiBarang(id: string, pembaruan: Partial<Barang>): Promise<Barang> {
  const { data, error } = await supabase
    .from("barang")
    .update(pembaruan)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as Barang;
}
```

### 6.4 DELETE (Menghapus Laporan Barang)
```typescript
export async function hapusBarang(id: string): Promise<void> {
  const { error } = await supabase.from("barang").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
```

### 6.5 Pull-to-Refresh
Pada [`src/app/index.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/index.tsx):
```tsx
<ScrollView
  refreshControl={
    <RefreshControl
      refreshing={refreshing}
      onRefresh={handleRefresh}
      colors={[colors.primary]}
      tintColor={colors.primary}
    />
  }
>
```

---

## TAHAP 7: ROW LEVEL SECURITY (RLS)

### 7.1 Mengapa RLS Wajib di Level Database?
Tanpa RLS, siapa saja yang mengetahui `id` barang dapat mengirim permintaan `DELETE` atau `UPDATE` melalui API Supabase dan merusak data pengguna lain. RLS memastikan aturan keamanan dievaluasi langsung oleh mesin kernel PostgreSQL menggunakan fungsi bawaan `auth.uid()`.

### 7.2 Analisis Kebijakan SQL RLS
File: [`supabase/migrations/01_create_barang_and_rls.sql`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/supabase/migrations/01_create_barang_and_rls.sql)

```sql
-- 1. Aktifkan RLS pada tabel barang
ALTER TABLE public.barang ENABLE ROW LEVEL SECURITY;

-- 2. Hak akses tabel dasar untuk role Supabase
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.barang TO anon, authenticated, service_role;

-- 3. Policy SELECT: Publik (Semua orang dapat melihat barang temuan/hilang)
CREATE POLICY "Semua user dapat melihat daftar barang"
  ON public.barang FOR SELECT
  USING (true);

-- 4. Policy INSERT: Hanya user yang login dan user_id harus cocok dengan akunnya
CREATE POLICY "User terautentikasi dapat menambah barang miliknya"
  ON public.barang FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- 5. Policy UPDATE: Hanya pemilik laporan yang boleh mengedit
CREATE POLICY "Pemilik dapat memperbarui barang miliknya"
  ON public.barang FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 6. Policy DELETE: Hanya pemilik laporan yang boleh menghapus
CREATE POLICY "Pemilik dapat menghapus barang miliknya"
  ON public.barang FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
```

### 7.3 Simulasi Dua Akun untuk Pembuktian RLS saat Demo:
1. **Login Akun A** (`abex@webmail.umm.ac.id`):
   - Masuk ke menu Tambah Barang $\rightarrow$ Buat laporan: *"KTM Mahasiswa Abex"*.
   - Buka detail laporan tersebut: Tombol **"Ubah Status"** dan **"Hapus"** akan muncul karena `barang.user_id === user.id`.
2. **Login Akun B** (`shonia@webmail.umm.ac.id`):
   - Di Beranda, Akun B tetap bisa melihat laporan *"KTM Mahasiswa Abex"* (berkat Policy SELECT publik).
   - Namun ketika Akun B membuka detail laporan tersebut: Panel **"Ubah Status"** dan **"Hapus"** otomatis **disembunyikan oleh aplikasi**, dan jika dipaksa lewat API, PostgreSQL akan menolak dengan error permission denied.

---

## 9. PETA LOKASI KODE & ARSITEKTUR FILE

| Komponen / Fitur | Lokasi File | Fungsi Kunci | Risiko Modifikasi |
| :--- | :--- | :--- | :--- |
| **SecureStore Adapter** | `src/lib/supabase.ts` | `ExpoSecureStoreAdapter` | **TINGGI**: Jangan ubah nama method `getItem/setItem/removeItem` karena interface wajib Supabase SDK. |
| **Client Supabase** | `src/lib/supabase.ts` | `createClient` & `isSupabaseConfigured` | **SEDANG**: Kredensial URL & Key diambil dari `process.env`. |
| **AuthContext** | `src/context/AuthContext.tsx` | `getSession()`, `onAuthStateChange()` | **TINGGI**: Mengatur state user global se-aplikasi. |
| **Navigation Guard** | `src/app/_layout.tsx` | `useSegments()`, `router.replace()` | **SEDANG**: Aman jika hanya mengubah rute redirect. |
| **Form Login / Register** | `src/app/(auth)/login.tsx` | `handleAuth()`, `.trim()`, error handling | **RENDAH**: Sangat aman untuk modifikasi live coding (teks, validasi, UI). |
| **Service Database** | `src/services/barangService.ts`| `muatDaftarBarang`, `tambahBarangBaru`, dll | **SEDANG**: Perhatikan struktur payload object. |
| **Lapor Barang Baru** | `src/app/barang/tambah.tsx` | `handleSimpan()`, chip selector | **RENDAH**: Sangat aman untuk menambah field baru saat live coding. |
| **Detail & Aksi RLS** | `src/app/barang/[id].tsx` | `handleToggleStatus()`, `handleHapus()` | **RENDAH**: Tempat mendemokan tombol update/delete pemilik laporan. |
| **Profil Pengguna** | `src/app/profil.tsx` | `handleSignOut()`, daftar laporan user | **RENDAH**: Aman untuk memodifikasi tampilan identitas user. |

---

## 10. STRATEGI BELAJAR 5 HARI MENUJU DEMO

- **HARI 1: SecureStore & Supabase Client**
  - Pelajari berkas `src/lib/supabase.ts`.
  - Pahami mengapa AsyncStorage tidak aman dan bagaimana `ExpoSecureStoreAdapter` bekerja.
  - *Tes Diri*: Jelaskan perbedaan enkripsi hardware Keystore vs file biasa.
- **HARI 2: Alur Autentikasi (Login, Register, Logout)**
  - Buka `src/app/(auth)/login.tsx` dan `src/app/profil.tsx`.
  - Praktikkan login dan perhatikan bagaimana error ditangani jika password salah.
  - *Tes Diri*: Tunjukkan baris kode `callsign` disimpan ke dalam metadata Supabase.
- **HARI 3: AuthContext & Route Guarding**
  - Telusuri alur dari `src/context/AuthContext.tsx` menuju `src/app/_layout.tsx`.
  - Pahami peran `useSegments()` dan fungsi loading spinner pencegah flicker.
  - *Tes Diri*: Ubah rute logout dan pastikan route guard mengunci layar beranda.
- **HARI 4: Operasi CRUD & Row Level Security (RLS)**
  - Buka `src/services/barangService.ts` dan `supabase/migrations/01_create_barang_and_rls.sql`.
  - Lakukan uji coba buat laporan baru, ubah status, dan hapus laporan.
  - *Tes Diri*: Jelaskan arti `auth.uid() = user_id` pada policy RLS.
- **HARI 5: Simulasi Live Coding & Tanya Jawab**
  - Kerjakan latihan di dokumen `SIMULASI_LIVE_CODING_MODUL_4.md`.
  - Baca dan kuasai 30 tanya-jawab di `BANK_PERTANYAAN_DEMO_MODUL_4.md`.

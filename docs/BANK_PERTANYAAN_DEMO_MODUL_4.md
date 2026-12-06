# BANK PERTANYAAN & JAWABAN DEMO MODUL 4
## Persiapan Ujian Lisan Praktikum Pemrograman Mobile
**Project: Temu Barang (Lost & Found Kampus UMM)**

---

Dokumen ini berisi **30 pertanyaan paling sering ditanyakan oleh asisten laboratorium** beserta jawaban berbasis implementasi aktual pada project Temu Barang. Jawaban dirancang sistematis, teknis, dan percaya diri agar Anda mendapat nilai maksimal saat sesi evaluasi lisan.

---

## DAFTAR ISI KATEGORI
1. [Kategori 1: Konsep Dasar](#kategori-1-pertanyaan-konsep-dasar) (No. 1 - 5)
2. [Kategori 2: Lokasi & Struktur Kode](#kategori-2-pertanyaan-lokasi--struktur-kode) (No. 6 - 9)
3. [Kategori 3: Alur Program & Lifecycle](#kategori-3-pertanyaan-alur-program--lifecycle) (No. 10 - 14)
4. [Kategori 4: Keamanan Sistem & Token](#kategori-4-pertanyaan-keamanan-sistem--token) (No. 15 - 19)
5. [Kategori 5: Database PostgreSQL & RLS](#kategori-5-pertanyaan-database-postgresql--rls) (No. 20 - 24)
6. [Kategori 6: Penanganan Error & Debugging](#kategori-6-pertanyaan-penanganan-error--debugging) (No. 25 - 28)
7. [Kategori 7: Modifikasi & Pengembangan Fitur](#kategori-7-pertanyaan-modifikasi--pengembangan-fitur) (No. 29 - 30)

---

## KATEGORI 1: PERTANYAAN KONSEP DASAR

### 1. Apa perbedaan mendasar antara AsyncStorage dan Expo SecureStore?
**Jawaban**:
> *"AsyncStorage menyimpan data secara tidak terenkripsi (plain-text) di berkas XML/SQLite internal perangkat yang rentan dibaca jika perangkat di-root atau terkena serangan injeksi skrip. Sedangkan **Expo SecureStore** menyimpan data menggunakan enkripsi berbasis hardware (Apple Keychain pada iOS dan Android Keystore dengan algoritma AES-256-GCM pada Android), di mana kunci enkripsi dikelola oleh modul keamanan perangkat keras (TEE/Secure Enclave) sehingga aman untuk token JWT."*

### 2. Mengapa aplikasi kita menggunakan Supabase, bukan Firebase?
**Jawaban**:
> *"Supabase berbasis **PostgreSQL**, yaitu database relasional SQL murni yang mendukung integritas data tingkat tinggi, *Foreign Keys*, dan fitur **Row Level Security (RLS)** bawaan mesin basis data. Sementara Firebase Firestore berbasis NoSQL Document. Untuk aplikasi Temu Barang, model relasional PostgreSQL memudahkan relasi antara data barang dengan pengguna (`auth.users`), serta membatasi operasi CRUD secara ketat di level engine database."*

### 3. Apa itu JWT (JSON Web Token) dan bagaimana strukturnya?
**Jawaban**:
> *"JWT adalah standar token terbuka (RFC 7519) untuk transmisi data klaim identitas secara aman antara klien dan server. JWT terdiri dari 3 bagian yang dipisahkan titik:
> 1. **Header**: Algoritma enkripsi (misal HS256).
> 2. **Payload**: Data klaim pengguna (seperti `sub`/User ID, email, masa kedaluwarsa `exp`, dan role).
> 3. **Signature**: Tanda tangan digital untuk memverifikasi bahwa token tidak dimanipulasi oleh pihak ketiga."*

### 4. Apa perbedaan antara Access Token dan Refresh Token pada project ini?
**Jawaban**:
> *"Access Token adalah token jangka pendek (~1 jam) yang disematkan pada setiap request HTTP Authorization header ke database Supabase. Refresh Token memiliki masa berlaku lebih panjang dan disimpan terenkripsi di SecureStore melalui `ExpoSecureStoreAdapter`. Jika Access Token kedaluwarsa, Supabase SDK secara otomatis menggunakan Refresh Token tersebut untuk meminta Access Token baru (`autoRefreshToken: true`) tanpa memaksa pengguna login ulang."*

### 5. Apa fungsi dari React Context (`AuthContext`) pada aplikasi ini?
**Jawaban**:
> *"AuthContext berfungsi sebagai penyimpan status autentikasi global (*single source of truth*). Context ini membungkus seluruh aplikasi melalui `<AuthProvider>` sehingga data pengguna yang login (`user`), sesi (`session`), dan status loading dapat diakses secara instan oleh halaman manapun (seperti Beranda, Detail Barang, dan Profil) tanpa perlu mengoper props dari komponen induk (*prop-drilling*)."*

---

## KATEGORI 2: PERTANYAAN LOKASI & STRUKTUR KODE

### 6. Di mana Supabase Client diinisialisasi dan mengapa dibuat terpusat?
**Jawaban**:
> *"Supabase Client diinisialisasi di berkas [`src/lib/supabase.ts`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/lib/supabase.ts) menggunakan fungsi `createClient()`. Client dibuat secara terpusat (singleton) agar seluruh aplikasi berbagi satu koneksi jaringan dan satu sesi autentikasi yang sama, serta mencegah kebocoran memori akibat inisialisasi listener berulang-ulang."*

### 7. Di file mana adapter penyimpanan SecureStore dikonfigurasikan?
**Jawaban**:
> *"Di berkas [`src/lib/supabase.ts`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/lib/supabase.ts) pada objek `ExpoSecureStoreAdapter`. Objek ini memiliki 3 method: `getItem` yang memanggil `SecureStore.getItemAsync()`, `setItem` yang memanggil `SecureStore.setItemAsync()`, dan `removeItem` yang memanggil `SecureStore.deleteItemAsync()`."*

### 8. Di mana logika Route Guard (pelindung halaman) diimplementasikan?
**Jawaban**:
> *"Di berkas [`src/app/_layout.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/_layout.tsx) pada fungsi `RouteGuardLayout()`. Komponen ini menggunakan hook `useSegments()` dari Expo Router untuk membaca rute aktif dan mengarahkan pengguna yang belum login ke rute `/(auth)/login` secara otomatis."*

### 9. Di mana seluruh fungsi query database (SELECT, INSERT, UPDATE, DELETE) disimpan?
**Jawaban**:
> *"Seluruh query database dipusatkan di berkas [`src/services/barangService.ts`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/services/barangService.ts), yaitu fungsi `muatDaftarBarang()`, `muatDetailBarang()`, `tambahBarangBaru()`, `perbaruiBarang()`, dan `hapusBarang()`."*

---

## KATEGORI 3: PERTANYAAN ALUR PROGRAM & LIFECYCLE

### 10. Jelaskan siklus hidup (lifecycle) saat aplikasi pertama kali dibuka oleh pengguna!
**Jawaban**:
> *"1. File root [`src/app/_layout.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/_layout.tsx) dijalankan, merender `<AuthProvider>` dan `<RouteGuardLayout>`.
> 2. `AuthProvider` menampilkan loading screen spinner (`loading: true`).
> 3. `useEffect` di `AuthContext` menjalankan `supabase.auth.getSession()`, yang membaca token sesi dari SecureStore hardware.
> 4. Jika sesi ditemukan, state `user` dan `session` diisi, lalu `loading` diubah menjadi `false`.
> 5. `RouteGuardLayout` mendeteksi pengguna telah terautentikasi dan mengizinkan navigasi membuka Beranda (`/`)."*

### 11. Apa fungsi method `onAuthStateChange()` di AuthContext?
**Jawaban**:
> *"Method `supabase.auth.onAuthStateChange()` berfungsi sebagai event listener realtime yang mendengarkan perubahan status autentikasi di seluruh siklus aplikasi, seperti event `SIGNED_IN`, `SIGNED_OUT`, atau `TOKEN_REFRESHED`. Saat event terjadi, state context langsung diperbarui seketika tanpa perlu me-reload aplikasi."*

### 12. Mengapa ada return `subscription.unsubscribe()` di dalam `useEffect` AuthContext?
**Jawaban**:
> *"Itu adalah fungsi pembersihan (*cleanup function*). Ketika komponen `AuthProvider` dilepas (*unmounted*), pemanggilan `subscription.unsubscribe()` wajib dilakukan agar listener WebSocket/event internal Supabase dihentikan, sehingga tidak terjadi kebocoran memori (*memory leak*). "*

### 13. Bagaimana alur kerja pendaftaran (Sign Up) hingga pengguna masuk ke Beranda?
**Jawaban**:
> *"1. Pengguna mengisi form nama callsign, email, dan sandi di `src/app/(auth)/login.tsx`.
> 2. Fungsi `handleAuth` memvalidasi input dengan `.trim()`, mengecek minimal 6 karakter sandi, lalu memanggil `supabase.auth.signUp()`.
> 3. Supabase Auth membuat baris pengguna baru di tabel `auth.users` beserta metadata `callsign`.
> 4. Token sesi dikembalikan oleh server dan disimpan oleh `ExpoSecureStoreAdapter` ke hardware Keystore.
> 5. Event `SIGNED_IN` terpicu pada `onAuthStateChange`, dan Route Guard langsung mengarahkan tampilan ke Beranda (`/`)."*

### 14. Apa yang terjadi saat pengguna menekan tombol Sign Out di halaman Profil?
**Jawaban**:
> *"1. Fungsi `handleSignOut()` di `src/app/profil.tsx` memunculkan dialog konfirmasi native.
> 2. Jika disetujui, fungsi `signOut()` dari AuthContext dipanggil.
> 3. `supabase.auth.signOut()` menghapus sesi di server dan memerintahkan `ExpoSecureStoreAdapter.removeItem()` untuk menghapus token di hardware Keystore.
> 4. State `user` dan `session` diubah menjadi `null`.
> 5. Route Guard di `_layout.tsx` mendeteksi `!user` dan secara otomatis mengunci seluruh halaman privat dengan melempar pengguna kembali ke `/(auth)/login`."*

---

## KATEGORI 4: PERTANYAAN KEAMANAN SISTEM & TOKEN

### 15. Mengapa file `.env` tidak boleh di-commit ke repositori GitHub?
**Jawaban**:
> *"File `.env` berisi konfigurasi lingkungan yang bersifat sensitif. Meskipun Anon Key adalah kunci publik, mengekspos berkas environment ke repositori publik dapat memicu eksploitasi URL endpoint, serangan brute-force, serta pelanggaran keamanan otomatis oleh bot crawler GitHub. Oleh karena itu, `.env` wajib dimasukkan ke berkas `.gitignore`, dan hanya template [`.env.example`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/.env.example) yang diunggah."*

### 16. Apa itu Service Role Key dan mengapa TIDAK BOLEH ditaruh di React Native?
**Jawaban**:
> *"Service Role Key adalah kunci akses dengan hak administratif tertinggi yang memiliki kemampuan membypass (melewati) seluruh aturan Row Level Security (RLS) di database PostgreSQL. Jika kunci ini dimasukkan ke dalam aplikasi React Native, siapa saja dapat membongkar berkas APK/bundle JavaScript dan memperoleh akses penuh untuk membaca, mengubah, atau menghapus seluruh database."*

### 17. Bagaimana aplikasi mencegah serangan pengiriman formulir berulang (multiple submission)?
**Jawaban**:
> *"Melalui pengelolaan state boolean `loading`. Sebelum fungsi `handleAuth` atau `handleSimpan` mengirim request ke server, state `loading` diatur menjadi `true`. Komponen tombol `<Pressable>` diberi properti `disabled={loading}` sehingga tombol menjadi tidak aktif dan tidak menerima event sentuhan jempol selama proses jaringan sedang berjalan."*

### 18. Mengapa input email menggunakan `.trim()`, `autoCapitalize="none"`, dan `keyboardType="email-address"`?
**Jawaban**:
> *"1. `.trim()`: Menghapus spasi tidak terlihat di awal atau akhir teks yang sering ditambahkan otomatis oleh fitur autocomplete keyboard HP.
> 2. `autoCapitalize="none"`: Mencegah huruf pertama otomatis kapital karena alamat email bersifat case-insensitive dan standar penulisan huruf kecil.
> 3. `keyboardType="email-address"`: Memunculkan tata letak keyboard yang langsung menyediakan simbol `@` dan domain `.com` untuk mempermudah pengguna."*

### 19. Bagaimana cara aplikasi membedakan pesan kesalahan 'Akun Tidak Terdaftar' dan 'Password Salah'?
**Jawaban**:
> *"Aplikasi memanggil fungsi database khusus (*Stored Procedure*) bernama `check_email_exists` melalui RPC Supabase:
> ```typescript
> const { data: exists } = await supabase.rpc('check_email_exists', { email_input: cleanEmail });
> ```
> Jika fungsi mengembalikan `false`, aplikasi memberikan notifikasi spesifik bahwa akun belum terdaftar dan harus mendaftar terlebih dahulu. Jika `true` (email ada), barulah aplikasi menampilkan pesan bahwa password yang dimasukkan salah."*

---

## KATEGORI 5: DATABASE POSTGRESQL & RLS

### 20. Apa itu Row Level Security (RLS) dan bagaimana cara kerjanya?
**Jawaban**:
> *"RLS adalah fitur keamanan tingkat kernel pada PostgreSQL yang membatasi baris data (*rows*) mana saja yang boleh dibaca, ditambah, diubah, atau dihapus oleh query pengguna tertentu. Setiap kali ada request masuk dari Supabase SDK, mesin PostgreSQL secara otomatis mengevaluasi JWT pengguna dan mencocokkannya dengan klausa `USING` atau `WITH CHECK` pada policy yang aktif."*

### 21. Jelaskan fungsi `auth.uid()` pada policy RLS!
**Jawaban**:
> *"Fungsi `auth.uid()` adalah fungsi internal bawaan Supabase PostgreSQL yang mengekstrak nilai identitas unik pengguna (*User ID*) langsung dari klaim subjek (`sub`) di dalam Access Token JWT yang terverifikasi. Nilai ini tidak dapat dipalsukan oleh pengguna melalui request parameter."*

### 22. Jelaskan perbedaan klausa `USING` dan `WITH CHECK` pada RLS!
**Jawaban**:
> *"1. **`USING`**: Digunakan untuk menyaring baris data yang **sudah ada** di database (berlaku untuk SELECT, UPDATE, dan DELETE). Jika kondisi bernilai false, baris tersebut tidak akan terlihat atau tidak dapat dipilih untuk diubah/dihapus.
> 2. **`WITH CHECK`**: Digunakan untuk memvalidasi baris data **baru yang akan dimasukkan atau hasil perubahan** (berlaku untuk INSERT dan UPDATE). Jika kondisi bernilai false, operasi transaksi database akan digagalkan."*

### 23. Mengapa data barang di Beranda dapat dilihat oleh siapa saja, tetapi hanya pemilik yang bisa mengedit?
**Jawaban**:
> *"Karena di skrip SQL [`01_create_barang_and_rls.sql`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/supabase/migrations/01_create_barang_and_rls.sql), kami memisahkan dua policy yang berbeda:
> 1. Policy SELECT dibuat bersifat publik: `CREATE POLICY ... FOR SELECT USING (true);`.
> 2. Policy UPDATE & DELETE dibatasi khusus pemilik: `CREATE POLICY ... FOR UPDATE USING (auth.uid() = user_id);`."*

### 24. Mengapa pada migrasi SQL dibutuhkan perintah `GRANT ALL ON TABLE public.barang TO anon, authenticated;`?
**Jawaban**:
> *"Di PostgreSQL 15+, skema `public` secara default mencabut hak akses tabel dari role luar. Perintah `GRANT` memberikan izin akses dasar level tabel (*table-level privileges*). Setelah izin tabel diberikan, barulah sistem keamanan **Row Level Security (RLS)** dapat bekerja menyaring baris data per pengguna. Tanpa perintah `GRANT`, server akan menolak dengan error `42501 permission denied for table barang`."*

---

## KATEGORI 6: PENANGANAN ERROR & DEBUGGING

### 25. Apa penyebab error 'permission denied for table barang' dan bagaimana mengatasinya?
**Jawaban**:
> *"Penyebabnya adalah role `authenticated` (user login) atau `anon` di Supabase belum memiliki hak akses operasional ke tabel `barang`. Solusinya adalah menjalankan query SQL pemberian hak akses:
> ```sql
> GRANT USAGE ON SCHEMA public TO anon, authenticated;
> GRANT ALL ON TABLE public.barang TO anon, authenticated, service_role;
> ```"*

### 26. Apa penyebab error 'Could not find the table public.barang in schema cache'?
**Jawaban**:
> *"Error tersebut terjadi pada layer gateway PostgREST Supabase ketika skema tabel `barang` belum dibuat di database atau cache skema PostgREST belum ter-refresh setelah pembuatan tabel baru. Solusinya adalah menjalankan skrip migrasi `CREATE TABLE public.barang` di SQL Editor dan me-reload schema cache."*

### 27. Apa yang terjadi jika pengguna membuka aplikasi saat tidak ada koneksi internet (offline)?
**Jawaban**:
> *"Pada service layer [`src/services/barangService.ts`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/services/barangService.ts), seluruh pemanggilan jaringan dibungkus dalam blok `try/catch`. Jika koneksi Supabase gagal atau offline, fungsi `muatDaftarBarang` otomatis mengaktifkan mekanisme **fallback** ke data lokal (`fallbackBarang`), sehingga aplikasi tidak mengalami force-close (*crash*) dan tetap menampilkan antarmuka yang ramah pengguna."*

### 28. Mengapa saat pertama kali membuka aplikasi tidak terjadi kedipan layar login (screen flicker)?
**Jawaban**:
> *"Karena pada [`src/app/_layout.tsx`](file:///c:/INFORMATIKA%20UMM/SEMESTER%205/Pemograman%20Mobile/Praktikum/Demo/Temu_Barang_Lost_Found/src/app/_layout.tsx), kami memasang **Loading Shield**:
> ```typescript
> if (loading) {
>   return <ActivityIndicator size="large" color={colors.primary} />;
> }
> ```
> Sebelum pemeriksaan sesi token di SecureStore selesai (`loading: true`), aplikasi menahan layar pada indikator putaran, sehingga layout tidak sempat merender form login jika ternyata pengguna sudah memiliki sesi aktif."*

---

## KATEGORI 7: MODIFIKASI & PENGEMBANGAN FITUR

### 29. Bagaimana langkah teknis menambahkan kolom baru 'nomor_wa' pada tabel barang?
**Jawaban**:
> *"Langkah-langkahnya ada 3 tahap:
> 1. **Database**: Jalankan query SQL di Supabase: `ALTER TABLE public.barang ADD COLUMN nomor_wa TEXT;`.
> 2. **TypeScript Interface**: Buka `src/types/barang.ts`, tambahkan properti `nomor_wa?: string;` pada interface `Barang`.
> 3. **Frontend**: Buka `src/app/barang/tambah.tsx`, tambahkan state `const [nomorWa, setNomorWa] = useState('')`, buat input `<TextInput>`, dan kirimkan `nomor_wa: nomorWa` ke fungsi `tambahBarangBaru()`."*

### 30. Bagaimana cara membatasi agar setiap pengguna hanya boleh membuat maksimal 3 laporan barang yang sedang aktif?
**Jawaban**:
> *"Dapat diterapkan pada sisi Frontend maupun Database:
> - **Sisi Database (Paling Aman)**: Membuat fungsi trigger SQL sebelum INSERT yang menghitung `COUNT(*) FROM public.barang WHERE user_id = auth.uid()`. Jika jumlahnya $\ge 3$, gagalkan transaksi dengan `RAISE EXCEPTION 'Maksimal 3 laporan aktif'`.
> - **Sisi Frontend**: Sebelum memanggil `tambahBarangBaru()`, hitung panjang array laporan milik user di halaman profil `laporanSaya.length`. Jika sudah 3, munculkan `Alert.alert('Batas Tercapai', 'Anda hanya dapat membuat maksimal 3 laporan aktif.')`."*

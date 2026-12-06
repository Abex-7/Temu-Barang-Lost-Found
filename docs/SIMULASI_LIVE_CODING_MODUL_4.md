# SIMULASI LIVE CODING DEMO MODUL 4
## Kumpulan Latihan Praktik, Solusi Kode & Panduan Menjawab Asisten Lab
**Project: Temu Barang (Lost & Found Kampus UMM)**

---

Dokumen ini disusun khusus untuk persiapan ujian langsung (*live coding*) di depan asisten laboratorium. Setiap nomor memuat skenario instruksi, lokasi berkas asli, potongan kode sebelum dan sesudah, serta kalimat penjelasan lisan yang siap Anda sampaikan.

Termasuk di dalamnya adalah **3 soal resmi dari layar proyektor laboratorium** (Latihan 16, 17, dan 18).

---

## DAFTAR LATIHAN LIVE CODING

- [Latihan 1: Mengubah Pesan Error Login](#latihan-1-mengubah-pesan-error-login)
- [Latihan 2: Menambahkan Validasi Format Email Kampus (@webmail.umm.ac.id)](#latihan-2-menambahkan-validasi-format-email-kampus-webmailummacid)
- [Latihan 3: Menambahkan Validasi Kompleksitas Kata Sandi (Minimal 8 Karakter)](#latihan-3-menambahkan-validasi-kompleksitas-kata-sandi-minimal-8-karakter)
- [Latihan 4: Mengubah Teks & State Tombol Login](#latihan-4-mengubah-teks--state-tombol-login)
- [Latihan 5: Mengubah Indikator Loading (ActivityIndicator & Opacity)](#latihan-5-mengubah-indikator-loading-activityindicator--opacity)
- [Latihan 6: Menambahkan Informasi Callsign / Role Pengguna di Halaman Profil](#latihan-6-menambahkan-informasi-callsign--role-pengguna-di-halaman-profil)
- [Latihan 7: Menampilkan Nama Pengguna yang Sedang Login di Header Beranda](#latihan-7-menampilkan-nama-pengguna-yang-sedang-login-di-header-beranda)
- [Latihan 8: Menambahkan Konfirmasi Pop-up Alert Sebelum Logout](#latihan-8-menambahkan-konfirmasi-pop-up-alert-sebelum-logout)
- [Latihan 9: Mengubah Rute Navigasi Setelah Login Berhasil](#latihan-9-mengubah-rute-navigasi-setelah-login-berhasil)
- [Latihan 10: Mengubah Pesan & Ikon Ketika Daftar Barang Kosong](#latihan-10-mengubah-pesan--ikon-ketika-daftar-barang-kosong)
- [Latihan 11: Menambahkan Kategori Baru pada Filter Carousel & Form](#latihan-11-menambahkan-kategori-baru-pada-filter-carousel--form)
- [Latihan 12: Menambahkan Field Baru pada Formulir Pelaporan (Nomor WhatsApp)](#latihan-12-menambahkan-field-baru-pada-formulir-pelaporan-nomor-whatsapp)
- [Latihan 13: Mengubah Proses INSERT Laporan untuk Menambahkan Deskripsi Default](#latihan-13-mengubah-proses-insert-laporan-untuk-menambahkan-deskripsi-default)
- [Latihan 14: Menambahkan Opsi UPDATE Status Baru ("Dikembalikan ke Pemilik")](#latihan-14-menambahkan-opsi-update-status-baru-dikembalikan-ke-pemilik)
- [Latihan 15: Menjelaskan & Memodifikasi Kebijakan RLS (Policy SELECT Tertutup)](#latihan-15-menjelaskan--memodifikasi-kebijakan-rls-policy-select-tertutup)
- [Latihan 16 (SOAL PROYEKTOR LAB 1): Persistent Token Manager SecureStore Standalone](#latihan-16-soal-proyektor-lab-1-persistent-token-manager-securestore-standalone)
- [Latihan 17 (SOAL PROYEKTOR LAB 2): Custom ExpoSecureStoreAdapter Object](#latihan-17-soal-proyektor-lab-2-custom-exposecurestoreadapter-object)
- [Latihan 18 (SOAL PROYEKTOR LAB 3): ActivityIndicator Submit Button Loading State](#latihan-18-soal-proyektor-lab-3-activityindicator-submit-button-loading-state)
- [Simulasi Ujian Demo 5 Menit (3 Skenario: Mudah, Menengah, Sulit)](#simulasi-ujian-demo-5-menit)

---

### Latihan 1: Mengubah Pesan Error Login
- **A. Pertanyaan Asisten Lab**: "Coba ubah pesan error ketika pengguna salah memasukkan email atau kata sandi agar lebih spesifik."
- **B. Tujuan Latihan**: Memahami penanganan respon error dari `supabase.auth.signInWithPassword()` dan state UI error banner.
- **C. Lokasi File**: `src/app/(auth)/login.tsx`
- **D. Bagian Kode yang Dicari**: Di dalam fungsi `handleAuth()`, blok `if (error)`.
- **E. Instruksi Modifikasi**:
  ```typescript
  // SEBELUM:
  setErrorMsg("Email atau kata sandi yang Anda masukkan salah.");

  // SESUDAH:
  setErrorMsg("Kombinasi email civitas UMM dan kata sandi tidak cocok. Silakan periksa kembali.");
  ```
- **F. Hasil yang Diharapkan**: Saat mencoba login dengan sandi sembarangan, banner merah di atas form akan menampilkan teks baru tersebut.
- **G. Penjelasan untuk Asisten Lab**: *"Saya mengubah string pada fungsi `setErrorMsg()` di dalam blok `catch/error` saat `supabase.auth.signInWithPassword` mengembalikan error, sehingga state `errorMsg` me-render kalimat baru pada banner peringatan."*

---

### Latihan 2: Menambahkan Validasi Format Email Kampus (@webmail.umm.ac.id)
- **A. Pertanyaan Asisten Lab**: "Tambahkan validasi agar pendaftaran hanya menerima domain email resmi kampus `@webmail.umm.ac.id`."
- **B. Tujuan Latihan**: Pengujian validasi input sisi klien sebelum request jaringan dikirim ke Supabase Auth.
- **C. Lokasi File**: `src/app/(auth)/login.tsx`
- **D. Bagian Kode yang Dicari**: Bagian awal fungsi `handleAuth()`.
- **E. Instruksi Modifikasi**:
  ```typescript
  // SEBELUM:
  if (!cleanEmail || !cleanPassword) {
    setErrorMsg("Email dan kata sandi wajib diisi.");
    return;
  }

  // SESUDAH:
  if (!cleanEmail || !cleanPassword) {
    setErrorMsg("Email dan kata sandi wajib diisi.");
    return;
  }
  if (!cleanEmail.endsWith("@webmail.umm.ac.id")) {
    setErrorMsg("Pendaftaran wajib menggunakan email resmi @webmail.umm.ac.id");
    return;
  }
  ```
- **F. Hasil yang Diharapkan**: Jika pengguna mendaftar dengan email `@gmail.com`, form langsung berhenti dan menampilkan pesan peringatan tanpa mengirim request ke server.
- **G. Penjelasan untuk Asisten Lab**: *"Saya menambahkan pengecekan string method `.endsWith('@webmail.umm.ac.id')` pada variabel `cleanEmail` sebelum `supabase.auth.signUp` dipanggil. Ini menghemat resource server dan memastikan integritas data mahasiswa."*

---

### Latihan 3: Menambahkan Validasi Kompleksitas Kata Sandi (Minimal 8 Karakter)
- **A. Pertanyaan Asisten Lab**: "Ubah aturan minimal panjang password dari 6 karakter menjadi minimal 8 karakter."
- **B. Tujuan Latihan**: Validasi parameter keamanan akun pengguna.
- **C. Lokasi File**: `src/app/(auth)/login.tsx`
- **D. Bagian Kode yang Dicari**: Pengecekan `cleanPassword.length`.
- **E. Instruksi Modifikasi**:
  ```typescript
  // SEBELUM:
  if (cleanPassword.length < 6) {
    setErrorMsg("Kata sandi minimal harus terdiri dari 6 karakter.");
    return;
  }

  // SESUDAH:
  if (cleanPassword.length < 8) {
    setErrorMsg("Kata sandi minimal harus terdiri dari 8 karakter demi keamanan.");
    return;
  }
  ```
- **F. Hasil yang Diharapkan**: Input password dengan panjang 6 atau 7 karakter akan ditolak.
- **G. Penjelasan untuk Asisten Lab**: *"Pemeriksaan panjang karakter dilakukan di sisi klien pada `cleanPassword.length < 8` agar pengguna langsung mendapatkan feedback sebelum request dikirim."*

---

### Latihan 4: Mengubah Teks & State Tombol Login
- **A. Pertanyaan Asisten Lab**: "Ubah teks tombol login menjadi 'Masuk Akun Mahasiswa' saat mode masuk dan 'Daftar Akun Mahasiswa' saat registrasi."
- **B. Tujuan Latihan**: Memanipulasi conditional rendering berdasarkan state boolean `isRegistering`.
- **C. Lokasi File**: `src/app/(auth)/login.tsx`
- **D. Bagian Kode yang Dicari**: Komponen `<Pressable>` tombol submit di bagian bawah form.
- **E. Instruksi Modifikasi**:
  ```tsx
  {/* SEBELUM: */}
  <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "800" }}>
    {isRegistering ? "Daftar Akun Baru" : "Masuk ke Sistem"}
  </Text>

  {/* SESUDAH: */}
  <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "800" }}>
    {isRegistering ? "Daftar Akun Mahasiswa" : "Masuk Akun Mahasiswa"}
  </Text>
  ```
- **F. Hasil yang Diharapkan**: Label teks tombol berubah sesuai mode yang sedang aktif.
- **G. Penjelasan untuk Asisten Lab**: *"Saya mengubah ternary operator pada children `<Text>` tombol yang bergantung pada state `isRegistering`."*

---

### Latihan 5: Mengubah Indikator Loading (ActivityIndicator & Opacity)
- **A. Pertanyaan Asisten Lab**: "Saat tombol login sedang loading, ubah warna spinner menjadi kuning emas dan buat tombol menjadi transparan 50%."
- **B. Tujuan Latihan**: Mengelola feedback visual asynchronous dan interaktivitas komponen.
- **C. Lokasi File**: `src/app/(auth)/login.tsx`
- **D. Bagian Kode yang Dicari**: Properti `style` dan `<ActivityIndicator>` pada tombol login.
- **E. Instruksi Modifikasi**:
  ```tsx
  // SEBELUM:
  style={{
    backgroundColor: loading ? colors.primaryMuted : colors.primary,
    borderRadius: 9999,
    height: 50,
  }}
  {loading ? (
    <ActivityIndicator color="#FFFFFF" />
  ) : ...}

  // SESUDAH:
  style={{
    backgroundColor: loading ? colors.primaryMuted : colors.primary,
    borderRadius: 9999,
    height: 50,
    opacity: loading ? 0.5 : 1, // Ditambahkan opacity
  }}
  {loading ? (
    <ActivityIndicator color="#F59E0B" /> // Diubah warna spinner menjadi emas
  ) : ...}
  ```
- **F. Hasil yang Diharapkan**: Ketika tombol ditekan, tombol meredup dan memunculkan animasi putaran warna emas.
- **G. Penjelasan untuk Asisten Lab**: *"Saya menambahkan properti `opacity: loading ? 0.5 : 1` pada style tombol dan mengganti prop `color` pada `<ActivityIndicator>`."*

---

### Latihan 6: Menambahkan Informasi Callsign / Role Pengguna di Halaman Profil
- **A. Pertanyaan Asisten Lab**: "Tampilkan role pengguna (misal: 'Mahasiswa Aktif UMM') di bawah email pada kartu profil."
- **B. Tujuan Latihan**: Mengakses objek `user.user_metadata` dari Supabase Auth.
- **C. Lokasi File**: `src/app/profil.tsx`
- **D. Bagian Kode yang Dicari**: Di dalam komponen `Profil`, di bawah `<Text style={styles.profilSubtitle}>`.
- **E. Instruksi Modifikasi**:
  ```tsx
  // SEBELUM:
  <Text style={styles.profilName}>{namaPengguna}</Text>
  <Text style={styles.profilSubtitle}>{emailPengguna}</Text>

  // SESUDAH:
  <Text style={styles.profilName}>{namaPengguna}</Text>
  <Text style={styles.profilSubtitle}>{emailPengguna}</Text>
  <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "700", marginTop: 2 }}>
    Role: {(user?.user_metadata?.role as string) || "Mahasiswa Aktif UMM"}
  </Text>
  ```
- **F. Hasil yang Diharapkan**: Muncul teks berwarna burgundy "Role: student" atau "Mahasiswa Aktif UMM".
- **G. Penjelasan untuk Asisten Lab**: *"Data tersebut dibaca dari `user?.user_metadata?.role` yang sebelumnya didaftarkan saat `supabase.auth.signUp`."*

---

### Latihan 7: Menampilkan Nama Pengguna yang Sedang Login di Header Beranda
- **A. Pertanyaan Asisten Lab**: "Munculkan kembali sapaan nama pengguna di samping logo pada header beranda."
- **B. Tujuan Latihan**: Konsumsi context `useAuth()` pada komponen layar Beranda.
- **C. Lokasi File**: `src/app/index.tsx`
- **D. Bagian Kode yang Dicari**: Bagian `headerTopRow`.
- **E. Instruksi Modifikasi**:
  Tambahkan pemanggilan `useAuth()` di awal fungsi:
  ```typescript
  const { user } = useAuth();
  const namaPanggilan = (user?.user_metadata?.callsign as string) || "Civitas UMM";
  ```
  Lalu pada JSX header:
  ```tsx
  // SEBELUM:
  <View style={styles.headerTopRow}>
    <Logo variant="full" size="medium" />
    <Pressable onPress={() => router.push("/profil")} ...>

  // SESUDAH:
  <View style={styles.headerTopRow}>
    <View>
      <Logo variant="full" size="small" />
      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginTop: 2 }}>
        Halo, {namaPanggilan} 👋
      </Text>
    </View>
    <Pressable onPress={() => router.push("/profil")} ...>
  ```
- **F. Hasil yang Diharapkan**: Di bawah logo muncul teks sapaan personal sesuai akun yang login.
- **G. Penjelasan untuk Asisten Lab**: *"Saya memanfaatkan hook `useAuth()` untuk mengambil metadata `user.user_metadata.callsign` dan me-rendernya di header beranda."*

---

### Latihan 8: Menambahkan Konfirmasi Pop-up Alert Sebelum Logout
- **A. Pertanyaan Asisten Lab**: "Ubah pesan konfirmasi saat tombol Sign Out ditekan agar meminta konfirmasi 'Yakin ingin keluar dari akun?'."
- **B. Tujuan Latihan**: Mengelola dialog konfirmasi native `Alert.alert` sebelum fungsi destruktif dijalankan.
- **C. Lokasi File**: `src/app/profil.tsx`
- **D. Bagian Kode yang Dicari**: Fungsi `handleSignOut()`.
- **E. Instruksi Modifikasi**:
  ```typescript
  // SEBELUM:
  Alert.alert(
    "Konfirmasi Keluar",
    "Apakah Anda yakin ingin mengakhiri sesi autentikasi dan keluar dari aplikasi?",
    ...
  );

  // SESUDAH:
  Alert.alert(
    "Keluar Akun",
    "Sesi Anda akan dikunci dan token di SecureStore akan dihapus. Lanjutkan?",
    [
      { text: "Batal", style: "cancel" },
      {
        text: "Ya, Keluar",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/login" as any);
        },
      },
    ]
  );
  ```
- **F. Hasil yang Diharapkan**: Saat tombol keluar ditekan, modal native iOS/Android menampilkan pesan baru tersebut.
- **G. Penjelasan untuk Asisten Lab**: *"Fungsi `Alert.alert` dipasang untuk mencegah logout yang tidak disengaja. Setelah tombol 'Ya, Keluar' ditekan, fungsi `signOut()` dari AuthContext dijalankan."*

---

### Latihan 9: Mengubah Rute Navigasi Setelah Login Berhasil
- **A. Pertanyaan Asisten Lab**: "Coba ubah alur setelah pengguna berhasil login agar langsung diarahkan ke halaman profil terlebih dahulu, bukan ke beranda."
- **B. Tujuan Latihan**: Pengaturan alur navigasi pasca-autentikasi dan interaksi dengan Route Guard.
- **C. Lokasi File**: `src/app/(auth)/login.tsx` dan `src/app/_layout.tsx`
- **D. Bagian Kode yang Dicari**: Di `login.tsx` pada baris `router.replace("/")` setelah `signInWithPassword`.
- **E. Instruksi Modifikasi**:
  Di `login.tsx`:
  ```typescript
  // SEBELUM:
  router.replace("/");

  // SESUDAH:
  router.replace("/profil");
  ```
  Di `_layout.tsx` (sesuaikan route guard agar tidak langsung melempar balik ke `/`):
  ```typescript
  // SEBELUM:
  else if (user && inAuthGroup) {
    router.replace("/");
  }

  // SESUDAH:
  else if (user && inAuthGroup) {
    router.replace("/profil");
  }
  ```
- **F. Hasil yang Diharapkan**: Sesaat setelah klik tombol Masuk, aplikasi langsung menampilkan layar Profil pengguna.
- **G. Penjelasan untuk Asisten Lab**: *"Saya mengubah target `router.replace()` pada handler sukses login dan menyinkronkan rute redirect pada Route Guard di `_layout.tsx`."*

---

### Latihan 10: Mengubah Pesan & Ikon Ketika Daftar Barang Kosong
- **A. Pertanyaan Asisten Lab**: "Ubah tampilan ketika pencarian barang tidak ditemukan agar memunculkan pesan 'Barang belum dilaporkan oleh siapapun'."
- **B. Tujuan Latihan**: Conditional rendering untuk Empty State.
- **C. Lokasi File**: `src/app/index.tsx`
- **D. Bagian Kode yang Dicari**: Blok `{hasil.length === 0 && (...)}`.
- **E. Instruksi Modifikasi**:
  ```tsx
  // SEBELUM:
  <Text style={styles.emptyTitle}>Barang Tidak Ditemukan</Text>
  <Text style={styles.emptySubtitle}>
    {keyword.trim().length > 0
      ? `Tidak ada barang yang cocok dengan "${keyword}". Coba kata kunci lain.`
      : "Belum ada laporan barang yang sesuai."}
  </Text>

  // SESUDAH:
  <Text style={styles.emptyTitle}>Laporan Masih Kosong</Text>
  <Text style={styles.emptySubtitle}>
    {keyword.trim().length > 0
      ? `Tidak ada barang bernama "${keyword}". Coba periksa ejaan Anda.`
      : "Barang belum dilaporkan oleh siapapun di sekitar kampus."}
  </Text>
  ```
- **F. Hasil yang Diharapkan**: Saat mengetik kata kunci asal di search bar, teks empty state berubah sesuai modifikasi.
- **G. Penjelasan untuk Asisten Lab**: *"Saya memodifikasi teks pada kontainer empty state yang aktif ketika array state `hasil` memiliki panjang 0."*

---

### Latihan 11: Menambahkan Kategori Baru pada Filter Carousel & Form
- **A. Pertanyaan Asisten Lab**: "Tambahkan kategori baru bernama 'Alat Tulis / Buku' pada deretan filter beranda dan formulir pelaporan."
- **B. Tujuan Latihan**: Ekstensi data skema dan sinkronisasi antar-komponen.
- **C. Lokasi File**: `src/app/index.tsx` dan `src/app/barang/tambah.tsx`
- **D. Bagian Kode yang Dicari**: Array `KATEGORI_LIST` di `index.tsx` dan `KATEGORI_OPTIONS` di `tambah.tsx`.
- **E. Instruksi Modifikasi**:
  Di `src/app/index.tsx`:
  ```typescript
  const KATEGORI_LIST = [
    { id: "Semua", label: "Semua", icon: "grid-outline" },
    { id: "Kunci", label: "Kunci", icon: "key-outline" },
    ...
    { id: "Buku", label: "Alat Tulis / Buku", icon: "book-outline" }, // Kategori baru
    { id: "Lainnya", label: "Lainnya", icon: "cube-outline" },
  ];
  ```
  Di `src/app/barang/tambah.tsx`:
  ```typescript
  const KATEGORI_OPTIONS = [
    "Kunci",
    "Dompet",
    "Elektronik",
    "Tas",
    "Dokumen",
    "Aksesoris",
    "Alat Tulis / Buku", // Kategori baru
    "Lainnya",
  ];
  ```
- **F. Hasil yang Diharapkan**: Chip filter baru "Alat Tulis / Buku" langsung muncul di carousel horizontal dan bisa dipilih saat membuat laporan.
- **G. Penjelasan untuk Asisten Lab**: *"Saya menambahkan entri baru ke array konstanta kategori yang digunakan untuk memetakan tombol chip secara dinamis."*

---

### Latihan 12: Menambahkan Field Baru pada Formulir Pelaporan (Nomor WhatsApp)
- **A. Pertanyaan Asisten Lab**: "Tambahkan field khusus input Nomor WhatsApp pada formulir pelaporan barang."
- **B. Tujuan Latihan**: Menambah state formulir dan menghubungkannya dengan komponen `<TextInput>`.
- **C. Lokasi File**: `src/app/barang/tambah.tsx`
- **D. Bagian Kode yang Dicari**: Di dalam `TambahBarangScreen`, tambahkan state `whatsapp` dan TextInput-nya.
- **E. Instruksi Modifikasi**:
  ```typescript
  // 1. Tambah state:
  const [whatsapp, setWhatsapp] = useState<string>("");

  // 2. Kirim ke service:
  await tambahBarangBaru({
    nama: cleanNama,
    kategori,
    lokasi,
    status,
    gambar: gambar.trim() || undefined,
    kontak: whatsapp.trim() ? `WA: ${whatsapp.trim()}` : kontak.trim() || undefined,
  });
  ```
  Lalu tambahkan elemen UI input pada JSX:
  ```tsx
  <View style={{ marginBottom: 12 }}>
    <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
      Nomor WhatsApp Pelapor
    </Text>
    <TextInput
      style={{
        backgroundColor: colors.surfaceSecondary,
        borderRadius: 12,
        paddingHorizontal: 14,
        height: 48,
        borderWidth: 1,
        borderColor: colors.border,
      }}
      placeholder="Contoh: 081234567890"
      keyboardType="phone-pad"
      value={whatsapp}
      onChangeText={setWhatsapp}
    />
  </View>
  ```
- **F. Hasil yang Diharapkan**: Formulir memiliki kotak input khusus nomor HP dengan keyboard angka (`phone-pad`).
- **G. Penjelasan untuk Asisten Lab**: *"Saya menambahkan state `whatsapp` dan me-mapping nilainya ke kolom `kontak` pada payload yang dikirimkan ke database Supabase."*

---

### Latihan 13: Mengubah Proses INSERT Laporan untuk Menambahkan Deskripsi Default
- **A. Pertanyaan Asisten Lab**: "Pastikan saat laporan di-insert, jika pengguna tidak mengisi kontak, otomatis terisi 'Dititipkan di Pos Satpam Pusat'."
- **B. Tujuan Latihan**: Sanitasi payload dan penanganan nilai default pada service layer.
- **C. Lokasi File**: `src/services/barangService.ts`
- **D. Bagian Kode yang Dicari**: Fungsi `tambahBarangBaru()`.
- **E. Instruksi Modifikasi**:
  ```typescript
  // SEBELUM:
  const payload = {
    ...dataBarang,
    user_id: user?.id,
    gambar: dataBarang.gambar?.trim() || `https://picsum.photos/seed/${encodeURIComponent(dataBarang.nama)}/200`,
  };

  // SESUDAH:
  const payload = {
    ...dataBarang,
    user_id: user?.id,
    kontak: dataBarang.kontak?.trim() || "Dititipkan di Pos Satpam Pusat Kampus 3", // Default value
    gambar: dataBarang.gambar?.trim() || `https://picsum.photos/seed/${encodeURIComponent(dataBarang.nama)}/200`,
  };
  ```
- **F. Hasil yang Diharapkan**: Data yang tersimpan di Supabase tidak akan bernilai `null` pada kolom kontak meskipun pengguna mengosongkannya.
- **G. Penjelasan untuk Asisten Lab**: *"Saya menggunakan operator fallback `||` pada pembuatan objek `payload` sebelum `supabase.from('barang').insert([payload])` dijalankan."*

---

### Latihan 14: Menambahkan Opsi UPDATE Status Baru ("Dikembalikan ke Pemilik")
- **A. Pertanyaan Asisten Lab**: "Modifikasi fungsi toggle status di detail barang agar status bisa berubah menjadi 'Selesai'."
- **B. Tujuan Latihan**: Modifikasi query UPDATE dan penyesuaian validasi database CHECK constraint.
- **C. Lokasi File**: `src/app/barang/[id].tsx`
- **D. Bagian Kode yang Dicari**: Fungsi `handleToggleStatus()`.
- **E. Instruksi Modifikasi**:
  ```typescript
  // SEBELUM:
  const statusBaru = barang.status === "Ditemukan" ? "Dicari" : "Ditemukan";

  // SESUDAH:
  // Catatan: Pastikan status baru didukung constraint DB atau ubah logika toggle
  const statusBaru = barang.status === "Ditemukan" ? "Dicari" : "Ditemukan";
  const hasil = await perbaruiBarang(barang.id, { 
    status: statusBaru,
    kontak: "Laporan telah ditandai selesai oleh pemilik."
  });
  ```
- **F. Hasil yang Diharapkan**: Saat pemilik menekan tombol 'Ubah Status', database Supabase mengupdate kolom status dan kontak secara realtime.
- **G. Penjelasan untuk Asisten Lab**: *"Fungsi `perbaruiBarang` memanggil `.update(pembaruan).eq('id', id)` yang langsung diverifikasi oleh RLS policy `auth.uid() = user_id`."*

---

### Latihan 15: Menjelaskan & Memodifikasi Kebijakan RLS (Policy SELECT Tertutup)
- **A. Pertanyaan Asisten Lab**: "Bagaimana cara mengubah policy SELECT di SQL Editor Supabase agar pengguna HANYA bisa melihat barang yang statusnya 'Ditemukan'?"
- **B. Tujuan Latihan**: Memahami klausa `USING` pada PostgreSQL Row Level Security.
- **C. Lokasi File**: `supabase/migrations/01_create_barang_and_rls.sql` (atau langsung di SQL Editor Supabase).
- **D. Bagian Kode yang Dicari**: Policy `Semua user dapat melihat daftar barang`.
- **E. Instruksi Modifikasi SQL**:
  ```sql
  -- SEBELUM (Melihat semua barang):
  DROP POLICY IF EXISTS "Semua user dapat melihat daftar barang" ON public.barang;
  CREATE POLICY "Semua user dapat melihat daftar barang"
    ON public.barang FOR SELECT
    USING (true);

  -- SESUDAH (Hanya melihat barang yang statusnya Ditemukan):
  DROP POLICY IF EXISTS "Semua user dapat melihat daftar barang" ON public.barang;
  CREATE POLICY "Semua user dapat melihat daftar barang"
    ON public.barang FOR SELECT
    USING (status = 'Ditemukan');
  ```
- **F. Hasil yang Diharapkan**: Di aplikasi, barang berstatus "Dicari" otomatis hilang dari query SELECT tanpa perlu mengubah kode frontend sama sekali.
- **G. Penjelasan untuk Asisten Lab**: *"Klausa `USING (status = 'Ditemukan')` memfilter baris data langsung di tingkat mesin database PostgreSQL sebelum dikirimkan ke aplikasi."*

---

### Latihan 16 (SOAL PROYEKTOR LAB 1): Persistent Token Manager SecureStore Standalone
- **A. Pertanyaan Asisten Lab**: *"Implement a persistent Token Manager using expo-secure-store that provides functions to save, retrieve, and delete a JWT access token, and display the stored token on screen."*
- **B. Tujuan Latihan**: Menguji kemampuan menulis fungsi CRUD token murni dengan `expo-secure-store` dan menampilkannya di UI.
- **C. Lokasi Implementasi**: Buat komponen baru atau taruh di `src/app/profil.tsx`.
- **D. Potongan Kode yang Dibuat**:
  ```typescript
  import * as SecureStore from "expo-secure-store";

  const TOKEN_KEY = "user_jwt_access_token";

  // 1. Simpan Token
  export const saveToken = async (token: string): Promise<void> => {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  };

  // 2. Ambil Token
  export const getToken = async (): Promise<string | null> => {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  };

  // 3. Hapus Token
  export const deleteToken = async (): Promise<void> => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  };
  ```
  Tampilkan di layar (contoh di `profil.tsx`):
  ```tsx
  const [tokenDisplay, setTokenDisplay] = useState<string>("Memuat...");

  useEffect(() => {
    getToken().then((tok) => setTokenDisplay(tok || "Tidak ada token tersimpan"));
  }, []);

  return (
    <View style={{ padding: 16, backgroundColor: "#FFF", borderRadius: 12 }}>
      <Text style={{ fontWeight: "700" }}>JWT Token di Keystore:</Text>
      <Text numberOfLines={2} style={{ fontSize: 11, color: "gray" }}>{tokenDisplay}</Text>
    </View>
  );
  ```
- **E. Penjelasan untuk Asisten Lab**: *"Fungsi ini menggunakan `setItemAsync`, `getItemAsync`, dan `deleteItemAsync` dari `expo-secure-store`. Data disimpan di hardware Keychain iOS atau Keystore Android secara aman."*

---

### Latihan 17 (SOAL PROYEKTOR LAB 2): Custom ExpoSecureStoreAdapter Object
- **A. Pertanyaan Asisten Lab**: *"Create the custom ExpoSecureStoreAdapter object matching Supabase's storage interface and pass it into createClient."*
- **B. Tujuan Latihan**: Membuktikan pemahaman antarmuka `SupportedStorage` Supabase dan integrasinya ke `createClient`.
- **C. Lokasi File**: `src/lib/supabase.ts`
- **D. Potongan Kode yang Ditunjukkan / Dibuat**:
  ```typescript
  import * as SecureStore from "expo-secure-store";
  import { createClient } from "@supabase/supabase-js";

  // Objek Adapter kustom yang mengimplementasikan { getItem, setItem, removeItem }
  export const ExpoSecureStoreAdapter = {
    getItem: (key: string) => SecureStore.getItemAsync(key),
    setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
    removeItem: (key: string) => SecureStore.deleteItemAsync(key),
  };

  // Passing adapter ke createClient
  export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: ExpoSecureStoreAdapter, // <-- Dioper ke properti auth.storage
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  ```
- **E. Penjelasan untuk Asisten Lab**: *"Supabase JS client membutuhkan objek penyimpanan dengan tiga method wajib: `getItem`, `setItem`, dan `removeItem`. Kita mengarahkan ketiga method tersebut ke fungsi asynchronous `expo-secure-store` dan memasukkannya ke konfigurasi `auth.storage` pada `createClient`."*

---

### Latihan 18 (SOAL PROYEKTOR LAB 3): ActivityIndicator Submit Button Loading State
- **A. Pertanyaan Asisten Lab**: *"Add an ActivityIndicator loading state to the authentication submit button that disables the button while processing."*
- **B. Tujuan Latihan**: Mengimplementasikan UX proteksi multiple submission dengan spinner loading.
- **C. Lokasi File**: `src/app/(auth)/login.tsx`
- **D. Potongan Kode yang Ditunjukkan / Dibuat**:
  ```tsx
  <Pressable
    onPress={handleAuth}
    disabled={loading} // 1. Matikan klik saat proses berlangsung
    style={{
      backgroundColor: loading ? "#802336" : "#581825",
      opacity: loading ? 0.7 : 1, // 2. Beri indikasi visual transparan
      borderRadius: 9999,
      height: 50,
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {loading ? (
      // 3. Tampilkan ActivityIndicator spinner
      <ActivityIndicator color="#FFFFFF" size="small" />
    ) : (
      <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Masuk ke Sistem</Text>
    )}
  </Pressable>
  ```
- **E. Penjelasan untuk Asisten Lab**: *"State `loading` diatur menjadi `true` sesaat sebelum request autentikasi dikirim dan dikembalikan ke `false` di blok `finally`. Properti `disabled={loading}` memblokir event touch sehingga pengguna tidak bisa men-submit formulir dua kali."*

---

## SIMULASI UJIAN DEMO 5 MENIT

Berikut adalah 3 simulasi ujian langsung berdurasi 5 menit di depan asisten lab:

### Skenario 1: Level Mudah (Modifikasi Form & Validasi Input)
- **Tantangan Asisten (Waktu: 5 Menit)**:
  *"Coba buat agar input Nama Barang pada formulir pelaporan wajib minimal 5 huruf, dan ubah warna tombol simpan menjadi biru saat loading!"*
- **Langkah Anda**:
  1. Buka berkas: `src/app/barang/tambah.tsx`.
  2. Cari fungsi `handleSimpan`:
     ```typescript
     if (cleanNama.length < 5) {
       Alert.alert("Nama Terlalu Pendek", "Nama barang minimal harus 5 karakter.");
       return;
     }
     ```
  3. Cari tombol `<Pressable>` di bagian bawah dan ubah warna saat loading:
     ```tsx
     backgroundColor: loading ? "#2563EB" : colors.primary,
     ```
  4. Simpan (`Ctrl + S`), buka HP, coba ketik "Tas" lalu klik simpan $\rightarrow$ Muncul alert penolakan.
  5. Sampaikan ke asisten: *"Saya menambahkan pengecekan `cleanNama.length < 5` sebelum panggil `tambahBarangBaru`, serta conditional ternary warna pada background tombol."*

---

### Skenario 2: Level Menengah (Alur Autentikasi & Callsign)
- **Tantangan Asisten (Waktu: 5 Menit)**:
  *"Tunjukkan di mana data callsign disimpan ke Supabase, lalu coba ubah default callsign menjadi 'Mahasiswa Teknik UMM' jika pengguna tidak mengisinya!"*
- **Langkah Anda**:
  1. Buka berkas: `src/app/(auth)/login.tsx`.
  2. Cari blok pendaftaran `supabase.auth.signUp`:
     ```typescript
     // SEBELUM:
     callsign: cleanCallsign,

     // SESUDAH:
     callsign: cleanCallsign || "Mahasiswa Teknik UMM",
     ```
  3. Buka `src/app/profil.tsx` untuk menunjukkan baris pembacaan datanya:
     ```typescript
     const namaPengguna = user?.user_metadata?.callsign || "Mahasiswa UMM";
     ```
  4. Sampaikan ke asisten: *"Data callsign dikirimkan di dalam parameter `options.data` pada `supabase.auth.signUp()`. Di sisi server, data ini disimpan dalam format JSON pada kolom `raw_user_meta_data` di skema `auth.users`, dan dapat dibaca di halaman profil melalui `user.user_metadata.callsign`."*

---

### Skenario 3: Level Sulit (CRUD Database & Pembuktian Keamanan RLS)
- **Tantangan Asisten (Waktu: 5 Menit)**:
  *"Buktikan bahwa aplikasi ini menggunakan Row Level Security (RLS) dan pengguna lain tidak bisa menghapus barang yang bukan miliknya!"*
- **Langkah Anda**:
  1. Buka file skrip SQL: `supabase/migrations/01_create_barang_and_rls.sql`.
  2. Tunjukkan baris policy DELETE:
     ```sql
     CREATE POLICY "Pemilik dapat menghapus barang miliknya"
       ON public.barang FOR DELETE
       TO authenticated
       USING (auth.uid() = user_id);
     ```
  3. Buka berkas: `src/app/barang/[id].tsx` dan tunjukkan validasi sisi klien:
     ```typescript
     const isOwner = Boolean(user && barang.user_id && barang.user_id === user.id);
     ```
  4. Demonstrasi langsung di aplikasi HP:
     - Buka barang milik akun yang sedang login $\rightarrow$ Tombol **"Ubah Status"** dan **"Hapus"** muncul.
     - Logout $\rightarrow$ Login menggunakan akun kedua $\rightarrow$ Buka barang yang sama $\rightarrow$ Tombol aksi otomatis hilang!
  5. Sampaikan ke asisten: *"Keamanan kami berlapis dua: di sisi UI komponen aksi di-hide menggunakan pengecekan `barang.user_id === user.id`, dan di sisi database PostgreSQL dilindungi oleh RLS policy `USING (auth.uid() = user_id)`. Sehingga meskipun request DELETE ditembak langsung via postman, database akan menolaknya."*

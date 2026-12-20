# Panduan Belajar Project Temu Barang: Modul 5 (Device Access) & Optimasi Skala 100.000 Data

Panduan ini disusun khusus berdasarkan **kode aktual** di dalam project **Temu Barang Lost & Found** agar kamu memahami cara kerja fitur **Modul 5 — Device Access** (untuk demo praktikum di lab bersama aslab) sekaligus **penambahan perintah dosen kelas** (skalabilitas 100.000 data, server-side pagination, indexing, dan feed scroll vertikal responsif).

---

## BAGIAN 1 — PETA FILE & AUDIT IMPLEMENTASI AKTUAL

| Materi / Fitur | File Berkaitan | Fungsi / Simbol Penting | Peran dalam Sistem |
| :--- | :--- | :--- | :--- |
| Konfigurasi Library & Izin Native | `package.json`, `app.json` | `"expo-camera"`, `"expo-image-picker"` | Mendaftarkan plugin & pesan izin `CAMERA` dan `Photos` di Android/iOS pada Expo SDK 58 (`58.0.0`). |
| Kamera Langsung (`expo-camera`) | `src/app/barang/tambah.tsx` | `useCameraPermissions()`, `CameraView`, `handleBukaKamera()`, `handleAmbilFoto()`, `toggleCameraFacing()` | Meminta izin kamera, menampilkan live preview dengan 3 cabang *conditional rendering*, flip depan/belakang, dan menangkap foto. |
| Galeri Perangkat (`expo-image-picker`) | `src/app/barang/tambah.tsx` | `requestMediaLibraryPermissionsAsync()`, `launchImageLibraryAsync()`, `handlePilihDariGaleri()` | Membuka pemilih gambar sistem, memotong rasio 16:9, mengecek `result.canceled`, dan mengambil `assets[0].uri`. |
| Pengelolaan Draft Foto | `src/app/barang/tambah.tsx` | `gambar`, `fotoInfo`, `handleGantiFoto()`, `handleHapusFoto()` | Menampilkan pratinjau gambar, metadata asal foto, tombol ganti, dan tombol hapus sebelum submit. |
| Indeks & Seed 100.000 Data *(Dosen)* | `supabase/migrations/01_create_barang_and_rls.sql`, `supabase/seed_100k_barang.sql` | `CREATE INDEX`, `generate_series(1, 100000)` | Mempercepat query sorting/filter di PostgreSQL & men-generate 100.000 data fiktif untuk uji skala. |
| Pagination, Filter Server, & Count *(Dosen)* | `src/services/barangService.ts` | `muatBarangTerpaginasi()`, `muatRingkasanJumlahBarang()`, `muatLaporanPengguna()` | Mengatasi limit 1.000 baris Supabase dengan `.range()`, `.ilike()`, `.or()`, dan `{ count: "exact", head: true }`. |
| Feed Scroll Vertikal & Grid Responsif *(Dosen)* | `src/app/index.tsx`, `src/components/BarangCard.tsx`, `src/styles/styles.ts` | `<FlatList />`, `numColumns`, `onEndReached`, `debouncedKeyword` | Mengganti scroll horizontal menjadi scroll ke bawah tervirtualisasi (1 kolom HP, 2–3 kolom Tablet/Web). |

---

## BAGIAN 2 — PEMBELAJARAN MODUL 5: NATIVE DEVICE ACCESS

### Tahap 1 — Konsep Native Device Access & Konfigurasi Izin

1. **Mengapa butuh library Expo Device Access?**  
   Kode JavaScript/TypeScript di React Native berjalan di layer JS, sedangkan perangkat keras seperti kamera dan galeri dikontrol oleh sistem operasi Android (CameraX / Photo Picker) dan iOS (AVFoundation / PHPicker). Library `expo-camera` dan `expo-image-picker` bertugas sebagai **jembatan (*bridge*)** agar JavaScript bisa memanggil API native tersebut secara aman.
2. **Kenapa memakai `npx expo install`?**  
   Di project ini kita menggunakan **Expo SDK 58** (`expo: ^58.0.23`, `react-native: 0.88.1`). Jika menginstal memakai `npm install` biasa, versi library bisa tidak cocok dengan runtime Expo Go. Perintah `npx expo install expo-camera expo-image-picker` otomatis memilihkan `expo-camera ~58.0.14` dan `expo-image-picker ~58.0.10`.
3. **Konfigurasi Plugin di `app.json` (Baris 37–51):**
   ```json
   [
     "expo-camera",
     {
       "cameraPermission": "Izinkan Temu Barang mengakses kamera untuk mengambil foto barang hilang atau ditemukan.",
       "recordAudioAndroid": false
     }
   ],
   [
     "expo-image-picker",
     {
       "photosPermission": "Izinkan Temu Barang mengakses galeri foto untuk memilih gambar barang."
     }
   ]
   ```
   `recordAudioAndroid: false` diset agar aplikasi tidak meminta izin mikrofon yang tidak dibutuhkan karena kita hanya mengambil foto, bukan merekam video.

---

### Tahap 2 — Logika Kamera (`expo-camera`) di `src/app/barang/tambah.tsx`

Kamera diintegrasikan langsung di dalam `<Modal visible={showCamera}>` pada `src/app/barang/tambah.tsx` tanpa membuat route/halaman baru agar navigasi tetap sama.

#### 1. Hook Izin & State (`tambah.tsx` baris 75–82)
```typescript
const [cameraPermission, requestCameraPermission] = useCameraPermissions();
const [showCamera, setShowCamera] = useState<boolean>(false);
const [facing, setFacing] = useState<CameraType>("back");
const [cameraReady, setCameraReady] = useState<boolean>(false);
const [takingPhoto, setTakingPhoto] = useState<boolean>(false);
const cameraRef = useRef<CameraView>(null);
```
- `cameraPermission`: objek bernilai `null` saat status izin masih dimuat, atau `{ granted: boolean, canAskAgain: boolean, status: ... }` setelah terbaca.
- `cameraRef`: referensi langsung ke instance komponen `<CameraView />` untuk memanggil metode `.takePictureAsync()`.
- `cameraReady`: flag pengaman dari prop `onCameraReady`. Tombol jepret tidak boleh memanggil `takePictureAsync()` sebelum sensor kamera siap.

#### 2. Tiga Cabang *Conditional Rendering* (`tambah.tsx` baris 982–1219)
Di dalam Modal kamera, UI wajib menangani 3 kemungkinan kondisi izin:
1. **`!cameraPermission` (Loading):** Menampilkan `<ActivityIndicator />` + teks *"Memeriksa izin akses kamera..."*.
2. **`!cameraPermission.granted` (Belum Diizinkan / Ditolak):** Menampilkan tombol **Izinkan Kamera** (`handleMintaIzinKamera`). Jika pengguna sudah menolak permanen (`canAskAgain === false`), tombol akan mengarahkan ke Pengaturan perangkat melalui `Linking.openSettings()`.
3. **`cameraPermission.granted === true` (Diizinkan):** Merender `<View style={{ flex: 1 }}>` berisi `<CameraView style={{ flex: 1 }} facing={facing} />`.

> **Poin Debugging Penting Modul 5:**  
> Mengapa container maupun `<CameraView />` **wajib** diberi `style={{ flex: 1 }}`? Karena `<CameraView />` tidak memiliki ukuran lebar/tinggi bawaan. Tanpa `flex: 1`, izin memang diterima tetapi layar akan tampak hitam/kosong!

#### 3. Flip Kamera & Mengambil Foto (`tambah.tsx` baris 127–169)
```typescript
const toggleCameraFacing = () => {
  setFacing((prev) => (prev === "back" ? "front" : "back"));
};

const handleAmbilFoto = async () => {
  if (!cameraRef.current || !cameraReady || takingPhoto) return;
  setTakingPhoto(true);
  try {
    const photo = await cameraRef.current.takePictureAsync({ quality: 0.75 });
    if (photo && photo.uri) {
      setGambar(photo.uri);
      setFotoInfo({ uri: photo.uri, sumber: "camera", width: photo.width, height: photo.height });
      setShowGantiOpsi(false);
      setShowCamera(false);
    }
  } finally {
    setTakingPhoto(false);
  }
};
```
Blok `try / catch / finally` memastikan state `takingPhoto` selalu kembali menjadi `false` agar tombol shutter tidak macet jika terjadi error perangkat.

---

### Tahap 3 — Logika Galeri (`expo-image-picker`) di `src/app/barang/tambah.tsx`

Dipilih sebagai library kedua (di luar `expo-location`, `expo-camera`, dan `expo-document-picker`).

#### Kode Inti `handlePilihDariGaleri()` (`tambah.tsx` baris 172–240)
```typescript
if (Platform.OS !== "web") {
  const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permissionResult.granted) {
    Alert.alert("Izin Galeri Ditolak", ...);
    return;
  }
}

const result = await ImagePicker.launchImageLibraryAsync({
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [16, 9],
  quality: 0.8,
});

if (result.canceled) {
  return; // Wajib dicek sebelum mengakses assets!
}

if (result.assets && result.assets.length > 0) {
  const asset = result.assets[0];
  setGambar(asset.uri);
  setFotoInfo({
    uri: asset.uri,
    sumber: "gallery",
    width: asset.width,
    height: asset.height,
    fileName: asset.fileName ?? undefined,
    mimeType: asset.mimeType,
  });
}
```
**Konsep Kunci yang Sering Ditanyakan Aslab:**
1. **`mediaTypes: ["images"]`**: Di Expo SDK 58, `MediaTypeOptions.Images` sudah berstatus *deprecated*, sehingga diganti menggunakan array string `["images"]`.
2. **Union Type `ImagePickerResult`**: Mengembalikan salah satu dari dua bentuk:
   - Jika pengguna menekan Cancel/Back: `{ canceled: true, assets: null }`. Itulah sebabnya `if (result.canceled) return;` **wajib ada** agar aplikasi tidak *crash* membaca `null[0]`.
   - Jika pengguna memilih foto: `{ canceled: false, assets: [ImagePickerAsset] }`.

---

### Tahap 4 — Pengelolaan State Draft Foto & Kejujuran Penyimpanan

- Ketika `gambar.trim().length > 0`, UI di `tambah.tsx` (baris 709–897) menampilkan:
  1. `<Image source={{ uri: gambar.trim() }} />` sebagai preview.
  2. Keterangan sumber (`Foto dari Kamera`, `Foto dari Galeri`, atau `Foto dari Tautan URL`) + URI-nya.
  3. Tombol **Ganti Foto** (`handleGantiFoto`: menampilkan dialog Native di Android/iOS, atau menu inline di Web karena `Alert.alert` browser tidak mendukung banyak tombol) dan **Hapus Foto** (`handleHapusFoto`: mengosongkan `gambar` dan `fotoInfo`).
- **Transparansi Arsitektur:** Karena project ini tidak mengubah skema backend menjadi upload binary ke *Supabase Storage Bucket*, foto dari kamera/galeri disimpan sementara sebagai **URI lokal perangkat** (misalnya `file:///...`) pada kolom `gambar`.

---

## BAGIAN 3 — PEMBELAJARAN TUGAS DOSEN: SKALA 100.000 DATA & FEED VERTIKAL

### Tahap 5 — Mengapa Aplikasi Biasa Gagal Saat Diisi 100.000 Data?

Jika dosen meminta database diisi **100.000 data**, ada 3 titik kegagalan pada arsitektur lama:
1. **Batas 1.000 Baris PostgREST Supabase:** Query `supabase.from("barang").select("*")` tanpa `.range()` secara default dipotong maksimal 1.000 baris oleh Supabase. Akibatnya 99.000 data sisanya tidak pernah sampai ke aplikasi.
2. **`ScrollView + .map()` Memicu *Out of Memory* (OOM):** `ScrollView` merender seluruh kartu ke memori RAM sekaligus. Merender ribuan kartu + gambar membuat HP *freeze* dan *force close*.
3. **Pencarian Client-Side Tidak Akurat:** Jika client hanya memegang 1.000 data teratas lalu user mencari `"#95000"` di SearchBar, data tersebut tidak akan ditemukan karena filter dijalankan di array JS yang tidak lengkap.

---

### Tahap 6 — Database Indexing & Generate 100.000 Data (`supabase/seed_100k_barang.sql`)

1. **Database Indexing (`01_create_barang_and_rls.sql` baris 73–77):**
   ```sql
   CREATE INDEX IF NOT EXISTS idx_barang_created_at ON public.barang (created_at DESC);
   CREATE INDEX IF NOT EXISTS idx_barang_status_created_at ON public.barang (status, created_at DESC);
   CREATE INDEX IF NOT EXISTS idx_barang_kategori ON public.barang (kategori);
   CREATE INDEX IF NOT EXISTS idx_barang_user_id ON public.barang (user_id);
   ```
   Tanpa index, PostgreSQL harus melakukan *Sequential Scan* (membaca 100.000 baris satu per satu setiap kali user membuka beranda atau memfilter status). Dengan *B-Tree Index* komposit `(status, created_at DESC)`, query halaman pertama selesai dalam beberapa milidetik.
2. **Generate 100.000 Data Sekaligus (`supabase/seed_100k_barang.sql`):**
   Menggunakan fungsi PostgreSQL `generate_series(1, 100000) AS s(i)` untuk menyisipkan 100.000 baris bervariasi dalam satu transaksi SQL, lengkap dengan variasi `nama`, `kategori`, `lokasi`, `status` (50.000 `Ditemukan`, 50.000 `Dicari`), dan `created_at` berurutan per detik.

---

### Tahap 7 — Pagination, Server-Side Search, & HEAD Count (`src/services/barangService.ts`)

1. **`muatBarangTerpaginasi()` (baris 34–107):**
   - Menghitung rentang halaman: `from = page * pageSize`, `to = from + pageSize - 1`.
   - Memfilter langsung di server PostgreSQL menggunakan `.eq("status", status)`, `.ilike("kategori", ...)`, dan `.or("nama.ilike.%...%,lokasi.ilike.%...%")`.
   - Fungsi `sanitasiKeywordOr()` (baris 24–27) membersihkan karakter koma/tanda kurung agar input user tidak merusak sintaks `.or()` PostgREST.
   - Menggunakan `.range(from, to)` agar tiap request hanya mengunduh **18 item** (bukan 100.000 item!).
2. **`muatRingkasanJumlahBarang()` (baris 113–171):**
   - Menggunakan opsi `{ count: "exact", head: true }`. Artinya server **hanya mengirim angka total di header HTTP** tanpa mengirim isi JSON baris datanya, sehingga badge `Dicari (50.000)` dan `Ditemukan (50.000)` tetap akurat dan super hemat kuota.
3. **`muatLaporanPengguna(userId)` (baris 177–198):**
   - Halaman `src/app/profil.tsx` kini langsung memfilter `.eq("user_id", userId)` di database, tidak lagi menarik seluruh database ke HP hanya untuk memfilter milik user sendiri.

---

### Tahap 8 — Feed Vertikal Responsif dengan `FlatList` (`src/app/index.tsx`)

1. **Mengapa `FlatList` Vertikal Menggantikan `ScrollView` Horizontal?**
   - `FlatList` menggunakan teknik **Virtualization (Windowing)**: hanya komponen kartu yang tampak di layar (+ buffer kecil di atas/bawah) yang dirender ke memori. Kartu yang sudah terlewat di-scroll otomatis didaur ulang (*recycled*).
   - Properti performa di `index.tsx` (baris 351–368):
     - `initialNumToRender={8}`
     - `maxToRenderPerBatch={10}`
     - `windowSize={7}`
     - `onEndReached={muatLebihBanyak}` & `onEndReachedThreshold={0.4}` (otomatis memuat batch ke-2, ke-3, dst. saat user men-scroll ke bawah).
2. **Grid Responsif (`numColumns`) via `useWindowDimensions()` (`index.tsx` baris 47–50):**
   ```typescript
   const { width } = useWindowDimensions();
   const numColumns = width >= 1100 ? 3 : width >= 640 ? 2 : 1;
   ```
   - Di HP (`width < 640`): tampil **1 kolom vertikal** ke bawah.
   - Di Tablet (`width >= 640`) & Web Desktop (`width >= 1100`): tampil **2–3 kolom grid vertikal**.
   - Key `key={\`feed-cols-${numColumns}\`}` dipasang pada `FlatList` agar React Native tidak crash saat lebar layar berubah.
3. **Debounced Search (300ms) (`index.tsx` baris 72–77):**
   Menggunakan `setTimeout` 300ms sebelum memicu `ambilHalamanAwal()`. Tujuannya agar saat pengguna mengetik `"Flashdisk"`, aplikasi tidak menembak PostgreSQL sebanyak 9 kali (per huruf), melainkan hanya 1 kali setelah jari berhenti mengetik sejenak.

---

## BAGIAN 4 — SIMULASI MODIFIKASI KODE & TANYA JAWAB DEMO

### A. Simulasi Modifikasi Kode yang Sering Diminta Aslab (Modul 5)

#### Latihan 1: Menambahkan Tombol Flash (`off` / `on`) di Modal Kamera
* **Target File:** `src/app/barang/tambah.tsx`
* **Langkah:**
  1. Tambahkan state flash (impor `FlashMode` dari `"expo-camera"`):
     ```typescript
     const [flash, setFlash] = useState<FlashMode>("off");
     const toggleFlash = () => setFlash((prev) => (prev === "off" ? "on" : "off"));
     ```
  2. Teruskan prop `flash={flash}` ke komponen `<CameraView />`:
     ```tsx
     <CameraView ref={cameraRef} style={{ flex: 1 }} facing={facing} flash={flash} onCameraReady={() => setCameraReady(true)} />
     ```
  3. Tambahkan `<Pressable onPress={toggleFlash}>` di bar kontrol atas kamera dengan ikon `"flash"` / `"flash-off"`.

#### Latihan 2: Mengubah Rasio Crop atau Kompresi Galeri (`expo-image-picker`)
* **Target File:** `src/app/barang/tambah.tsx` baris 200–205 (`handlePilihDariGaleri`)
* **Jika aslab meminta crop persegi (1:1) atau tanpa cropping:**
  - Ubah `aspect: [16, 9]` menjadi `aspect: [1, 1]`, atau ubah `allowsEditing: false`.
  - Ubah `quality: 0.8` menjadi `0.5` untuk ukuran file lebih kecil.

#### Latihan 3: Mengubah Jumlah Item per Halaman (*Page Size*)
* **Target File:** `src/app/index.tsx` baris 43
* Ubah `const PAGE_SIZE = 18;` menjadi angka yang diminta (misalnya `10` atau `24`).

---

### B. Bank Tanya Jawab Demo (Aslab & Dosen)

1. **Aslab: "Apa bedanya `expo-camera` dan `expo-image-picker` di kodemu?"**  
   *Jawab:* "`expo-camera` mengakses sensor kamera perangkat secara real-time melalui komponen `<CameraView />` dan hook `useCameraPermissions()`. Sedangkan `expo-image-picker` membuka pemilih galeri bawaan OS melalui `launchImageLibraryAsync()` dan mengembalikan union type `ImagePickerResult`."

2. **Aslab: "Kenapa di `tambah.tsx` kamu memeriksa `if (result.canceled)`?"**  
   *Jawab:* "Karena ketika pengguna menekan Batal di galeri, `launchImageLibraryAsync()` mengembalikan `{ canceled: true, assets: null }`. Tanpa pengecekan `result.canceled`, membaca `result.assets[0].uri` akan memicu runtime error pada nilai `null`."

3. **Aslab: "Apa yang terjadi kalau `CameraView` tidak diberi `style={{ flex: 1 }}`?"**  
   *Jawab:* "Komponen kamera tidak punya dimensi lebar dan tinggi bawaan di layout Flexbox React Native, sehingga meskipun izin sudah disetujui, pratinjau kamera akan tampil kosong/blank."

4. **Dosen: "Bagaimana aplikasimu bisa bertahan saat tabel `barang` diisi 100.000 baris?"**  
   *Jawab:* "Pertama, kami memasang B-Tree Index pada `created_at DESC`, `(status, created_at DESC)`, `kategori`, dan `user_id` di PostgreSQL. Kedua, query di `barangService.ts` memakai **server-side filtering** dan **pagination `.range()`** (18 item per halaman) serta `head: true` untuk menghitung total jumlah data tanpa mengunduh seluruh baris—menghindari batas 1.000 baris PostgREST. Ketiga, di UI `index.tsx` kami mengganti `ScrollView` menjadi **`FlatList` vertikal tervirtualisasi** dengan *debounced search* 300ms agar memori HP tetap ringan dan tidak terjadi *Out of Memory*."

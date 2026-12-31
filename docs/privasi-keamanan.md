# Privasi dan keamanan

Halaman ini menjelaskan cara Cell memisahkan data privat, menyimpan kata sandi, mengamankan sambungan, dan memberi peringatan. Setiap bagian juga menyebut apa yang tidak dilindungi.

Kembali ke [daftar isi](README.md).

**Penjelajahan privat**
- [Tab dan jendela privat](#tab-dan-jendela-privat)
- [Pemisahan data privat (sandbox)](#pemisahan-data-privat-sandbox)
- [Kunci privat](#kunci-privat)
- [Kunci privat otomatis](#kunci-privat-otomatis)
- [Sedang Menonton](#sedang-menonton)
- [Kunci seketika dan sembunyikan](#kunci-seketika-dan-sembunyikan)

**Kata sandi**
- [Penyimpanan kata sandi](#penyimpanan-kata-sandi)
- [Pengenalan formulir login](#pengenalan-formulir-login)
- [Tawaran menyimpan kata sandi](#tawaran-menyimpan-kata-sandi)
- [Mengisi kata sandi](#mengisi-kata-sandi)
- [Pembuat kata sandi](#pembuat-kata-sandi)
- [Melihat dan menyalin dengan Touch ID](#melihat-dan-menyalin-dengan-touch-id)
- [Impor dan ekspor kata sandi](#impor-dan-ekspor-kata-sandi)

**Peringatan dan tanda**
- [Mode HTTPS saja](#mode-https-saja)
- [Tanda situs tidak aman](#tanda-situs-tidak-aman)
- [Sertifikat bermasalah](#sertifikat-bermasalah)
- [Alamat tiruan](#alamat-tiruan)
- [Alamat tautan saat disorot](#alamat-tautan-saat-disorot)
- [Tanda kamera dan mikrofon](#tanda-kamera-dan-mikrofon)
- [Peringatan file berbahaya](#peringatan-file-berbahaya)

**Jaringan dan pelacakan**
- [Cookie pihak ketiga](#cookie-pihak-ketiga)
- [Identitas browser (user-agent)](#identitas-browser-user-agent)
- [Fitur Chromium yang dimatikan](#fitur-chromium-yang-dimatikan)
- [DNS over HTTPS](#dns-over-https)
- [Proxy khusus Cell](#proxy-khusus-cell)
- [Perlindungan IP dari WebRTC](#perlindungan-ip-dari-webrtc)

**Izin dan data situs**
- [Izin per situs](#izin-per-situs)
- [Sakelar JavaScript per situs](#sakelar-javascript-per-situs)
- [Hapus data satu situs](#hapus-data-satu-situs)
- [Hapus data saat Cell ditutup](#hapus-data-saat-cell-ditutup)

Popup, pengalihan ke iklan, dan tautan bersih dibahas di [Pemblokir iklan dan pelacak](pemblokir.md).

## Tab dan jendela privat

**Bawaan:** tersedia lewat ⇧⌘N, dan membuka jendela terpisah (`privateMode: 'window'`). Bisa diganti menjadi tab privat di jendela yang sama di Pengaturan → Privasi → Penjelajahan privat.

Kamu bisa menjelajah tanpa meninggalkan riwayat, cookie, dan cache di Cell setelah selesai.

### Cara kerja

1. Tab privat memakai *session* lain. Session adalah wadah cookie, cache, dan penyimpanan situs milik Electron.
2. Session itu dibuat dengan `session.fromPartition('cell-private')`. Karena namanya tidak diawali `persist:`, datanya hanya ada di memori.
3. Session privat mendapat perlindungan yang sama dengan session biasa: proxy, aturan cookie, izin situs, dan pemblokir iklan.
4. Riwayat privat dicatat di memori, terpisah dari `history.json`. ⌘Y di jendela privat hanya menampilkan riwayat ini, dan saran kolom alamat hanya memakai riwayat dari sandbox yang sama.
5. Izin, tingkat pemblokir, dan sakelar JavaScript yang diubah di tab privat juga hanya disimpan di memori.
6. Tautan dan popup dari tab privat tetap memakai session tab asalnya.
7. Saat tab terakhir yang memakai session itu ditutup, Cell memanggil `clearStorageData()`, `clearCache()`, dan `clearAuthCache()`. Riwayat privat dan izin sementaranya ikut dihapus.

Tab privat tidak ikut disimpan dalam sesi, tidak masuk daftar Baru Ditutup, dan toolbarnya berwarna ungu.

### Batasan

- Mode privat tidak menyembunyikan alamat IP-mu. Situs, penyedia internet, dan jaringan kantor tetap bisa melihat sambunganmu.
- File yang kamu unduh tetap ada di komputer. Hanya catatannya yang tidak ditulis ke `downloads.json`, dan catatan itu masih tampil sampai Cell ditutup.
- Izin permanen dari tab biasa tidak dipakai di tab privat, jadi situsnya akan bertanya lagi.

**Kode:** [privacy.js](../src/main/privacy.js), [sandboxes.js](../src/main/sandboxes.js), [index.js](../src/main/index.js), [tabs.js](../src/main/tabs.js), [history.js](../src/main/history.js)

## Pemisahan data privat (sandbox)

**Bawaan:** Bersama (`privateIsolation: 'shared'`). Diatur di Pengaturan → Privasi → Pemisahan data privat.

Kamu menentukan tab privat mana saja yang berbagi login dan cookie.

### Cara kerja

Di bagian ini, sandbox berarti kelompok tab privat yang memakai satu session.

| Pilihan | Pembagian data |
|---|---|
| Bersama | Semua tab dan jendela privat memakai satu sandbox |
| Per jendela | Setiap jendela punya satu sandbox |
| Per tab | Setiap tab baru punya sandbox sendiri |

`assign()` memilih sandbox saat tab dibuat. Kalau tab dibuka dari tab privat lain, sandbox asalnya dipakai lebih dulu, apa pun pilihannya. Dengan begitu, login yang membuka tab baru tetap berjalan.

Sandbox baru mendapat nama partisi berurutan, misalnya `cell-private-2`, dan satu dari delapan warna. Warna yang sama di tab berarti datanya sama. Tab satu sandbox ditaruh berdampingan.

### Batasan

- Pilihan baru hanya berlaku untuk tab dan jendela privat yang dibuka setelahnya.
- Delapan warna dipakai bergiliran, jadi dua sandbox bisa berwarna sama kalau jumlahnya banyak. Nomornya terlihat di keterangan tab.
- Pemisahan ini hanya untuk data situs. Semua sandbox tetap memakai alamat IP yang sama.

**Kode:** [sandboxes.js](../src/main/sandboxes.js), [toolbar.js](../src/renderer/toolbar.js)

## Kunci privat

**Bawaan:** mati (`privateLock: 'off'`). Diatur di Pengaturan → Privasi → Kunci jendela privat. Membuat password pertama kali langsung menyalakannya dengan waktu 5 menit.

Isi jendela dan tab privat ditutup layar kunci sampai password Cell diketik.

### Cara kerja

1. Password minimal 4 karakter. Cell menyimpan hasil `crypto.scryptSync` (32 byte) dan *salt* acak 16 byte di `privateLockHash`. Scrypt adalah pengacak satu arah yang sengaja dibuat lambat, dan salt membuat password yang sama menghasilkan nilai berbeda.
2. Saat jendela kehilangan fokus, Cell mengunci langsung (`blur`) atau setelah 1, 5, 10, 15, atau 30 menit. Hitungannya batal kalau jendelanya difokus lagi.
3. Di jendela privat, seluruh jendela dikunci. Di jendela biasa, hanya tab privatnya yang dikunci, lalu judul, alamat, dan ikonnya disamarkan.
4. Halaman privat disembunyikan dengan `view.setVisible(false)`, baru layar kunci dipasang di atasnya sebagai `WebContentsView`.
5. Video dan audio dijeda di semua frame, suaranya dibisukan, dan Picture-in-Picture ditutup. Setelah kunci dibuka, suaranya kembali tetapi video tidak diputar otomatis.
6. Jendela popup dari tab privat, misalnya jendela login, ikut disembunyikan dan dibisukan. Berpindah ke popup itu tidak dihitung sebagai meninggalkan jendela. Popup ditutup bersama jendela privatnya.
6. Shortcut menu diabaikan selama yang tampil adalah layar kunci, kecuali ⌘;.
7. Password dari layar kunci dikirim lewat pesan `lock:try` dan dibandingkan dengan `crypto.timingSafeEqual`. Setelah 5 kali salah, jendela itu harus menunggu 30 detik.

Mematikan kunci, atau salah satu pemicunya, di Pengaturan membutuhkan password lama. Kamu bisa menutup isi privat dari layar kunci tanpa password. Kalau lupa password, tombol Lupa password di Pengaturan menutup semua jendela dan tab privat, lalu menghapus passwordnya.

### Kenapa begini

- Halaman disembunyikan, bukan hanya ditutupi, supaya tidak terlihat sesaat sebelum layar kunci tergambar.
- Layar kunci hanya mengambil fokus kalau jendelanya sedang aktif. Kalau tidak, macOS akan membawa jendela itu ke depan saat kamu sudah pindah ke jendela lain.
- Hash password tidak ikut dalam backup.

### Batasan

- Ini penutup layar, bukan enkripsi. Data halaman tetap ada di memori selama terkunci.
- Jendela popup dari tab privat tetap terbuka kalau hanya tab asalnya yang ditutup. Selama tidak ada tab privat lain, popup itu tidak ikut terkunci otomatis.
- Tombol Lupa password bisa mematikan kunci tanpa password lama, tetapi semua isi privat ditutup lebih dulu.
- Batas 5 kali salah dihitung per jendela, hanya di memori, dan hanya untuk layar kunci.

**Kode:** [private-lock.js](../src/main/private-lock.js), [lock.js](../src/renderer/lock.js), [preload/lock.js](../src/preload/lock.js), [settings-page.js](../src/main/settings-page.js)

## Kunci privat otomatis

**Bawaan:** mati. Dua pilihannya ada di Pengaturan → Privasi → Kunci jendela privat, dan keduanya perlu password.

Isi privat ikut terkunci saat kamu meninggalkan komputer.

### Cara kerja

- **Saat komputer dikunci atau tidur** (`privateLockScreen`): Cell mendengarkan `lock-screen` dan `suspend` dari `powerMonitor`, lalu mengunci semua jendela yang punya isi privat.
- **Saat komputer diam** (`privateLockIdle`): setiap 15 detik Cell membaca `powerMonitor.getSystemIdleTime()`. Kalau sudah mencapai 1, 3, 5, 10, 15, atau 30 menit, semuanya dikunci. Pemeriksaan ini hanya berjalan selama ada isi privat yang terbuka.

Kedua pilihan tetap bekerja walaupun "Kunci saat tidak dipakai" disetel Mati, asalkan password sudah dibuat.

### Batasan

Waktu diam dihitung dari seluruh komputer, bukan dari Cell saja. Karena diperiksa tiap 15 detik, kuncinya bisa terlambat sampai 15 detik.

**Kode:** [private-lock.js](../src/main/private-lock.js)

## Sedang Menonton

**Bawaan:** mati. Tombol ▶ muncul di toolbar kalau kunci saat diam menyala dan jendelanya punya isi privat yang tidak terkunci.

Tombol ini menahan kunci saat diam ketika kamu menonton video atau presentasi. Menekannya menyimpan batas waktu 4 jam ke depan di memori, dan pemeriksa waktu diam tidak mengunci selama batas itu belum lewat. Komputer yang dikunci atau tidur dan ⌘; tetap mengunci seperti biasa, lalu mematikan mode ini. Kunci karena pindah jendela juga tidak ditahan.

**Kode:** [private-lock.js](../src/main/private-lock.js), [toolbar.js](../src/renderer/toolbar.js)

## Kunci seketika dan sembunyikan

**Bawaan:** shortcut ⌘; tersedia, tetapi baru bekerja setelah password kunci dibuat. Tanpa password, shortcut ini membuka Pengaturan.

Kamu bisa mengunci semua isi privat dengan satu tombol, lalu menyembunyikannya dengan tombol yang sama.

### Cara kerja

1. Tekan pertama: semua jendela dan tab privat dikunci.
2. Tekan kedua: jendela privat yang terkunci disembunyikan dengan `win.hide()`. Tab privat di jendela biasa hilang dari deretan tab.
3. Untuk memunculkannya, buka Pengaturan → Privasi → Jendela privat tersembunyi → Tampilkan. Semuanya muncul dalam keadaan terkunci.

### Kenapa begini

Jendela dimunculkan satu per satu dengan jeda 120 milidetik dan tanpa mengambil fokus. Beberapa jendela yang muncul serentak membuat macOS menggambarnya setengah jadi.

### Batasan

Yang tersembunyi tidak ditutup. Halamannya masih ada di memori, dan jumlahnya terlihat oleh siapa pun yang membuka Pengaturan.

**Kode:** [private-lock.js](../src/main/private-lock.js), [tabs.js](../src/main/tabs.js)

## Penyimpanan kata sandi

**Bawaan:** mati (tidak ada di `DEFAULTS`, dan hanya menyala kalau `passwords` bernilai `true`). Nyalakan di Pengaturan → Kata Sandi.

Nama akun dan kata sandi disimpan di komputermu dalam bentuk terenkripsi.

### Cara kerja

1. Sebelum fitur dinyalakan, Cell mencoba mengenkripsi teks uji. Kalau gagal, fiturnya tidak menyala.
2. Nama akun dan kata sandi digabung, lalu dienkripsi dengan `safeStorage.encryptStringAsync`. Kunci enkripsinya dipegang sistem operasi: Keychain di macOS dan DPAPI di Windows.
3. Hasilnya disimpan di `passwords.json`. Nama akun hanya diingat di memori setelah dibuka.
4. Di Linux tanpa brankas kunci (`basic_text`), Cell menolak menyimpan.

| Data di `passwords.json` | Terenkripsi |
|---|---|
| Nama akun dan kata sandi | Ya |
| Alamat situs | Tidak |
| Waktu dibuat, diubah, dan dipakai | Tidak |
| Daftar situs "jangan pernah simpan" | Tidak |

Kata sandi hanya dilayani di halaman `https` dan alamat lokal seperti router atau `localhost`. Akun dicocokkan dengan alamat yang sama persis dulu, lalu subdomain lain dari domain utama yang sama. Alamat lokal harus sama persis, termasuk portnya.

Di Pengaturan kamu bisa mencari, menambah, mengubah, dan menghapus akun. Kata sandi tidak ikut dalam backup Cell.

### Batasan

- Siapa pun yang bisa membaca `passwords.json` bisa melihat di situs mana kamu punya akun.
- Tidak ada kata sandi utama khusus Cell. Perlindungannya bergantung pada akun komputermu.
- Enkripsi file tidak melindungi dari program jahat yang sudah berjalan di akunmu.
- Daftar situs dan nama akun di Pengaturan tampil tanpa Touch ID, dan satu akun bisa dihapus tanpa Touch ID.
- Subdomain dianggap satu situs. Akun dari `a.contoh.com` juga ditawarkan di `b.contoh.com`, dengan keterangan asalnya.

**Kode:** [passwords.js](../src/main/passwords.js), [password-settings.js](../src/main/password-settings.js), [settings-passwords.js](../src/renderer/settings-passwords.js), [site-data.js](../src/main/site-data.js)

## Pengenalan formulir login

**Bawaan:** mengikuti sakelar kata sandi.

Cell mengenali kolom login di halaman, lalu menampilkan ikon kunci di kolom alamat.

### Cara kerja

1. Setelah halaman siap, skrip dari `login-page.js` dijalankan di dunia terpisah, yaitu lingkungan skrip yang variabelnya tidak terlihat oleh situs.
2. Skrip mencari kolom kata sandi yang terlihat. Kolom CVV, OTP, captcha, dan kartu dilewati.
3. Jenis formulir ditentukan dari atribut `autocomplete` dan jumlah kolomnya:

| Yang ditemukan | Dianggap |
|---|---|
| Satu kolom kata sandi biasa | Login |
| Kolom `new-password`, atau dua kolom | Pendaftaran |
| Lebih dari dua kolom, atau kolom lama dan baru | Ganti kata sandi |
| Hanya kolom nama akun | Langkah pertama login dua langkah |

4. Kolom nama akun dicari dari `autocomplete="username"`, lalu kolom email, lalu kata seperti "user", "akun", atau "ponsel", dan terakhir kolom teks sebelum kata sandi.
5. `MutationObserver` memberi tahu skrip kalau isi halaman berubah. Pemeriksaannya ditunda 400 milidetik supaya tidak terlalu sering.
6. Hanya jenis formulirnya yang dikirim ke proses utama lewat pesan `pw:fields`.

### Batasan

- Formulir di dalam iframe dan di jendela popup belum dikenali.
- Formulir di dalam shadow DOM (bagian halaman yang terpisah) baru dikenali setelah kolomnya difokus.
- Pengenalannya berupa tebakan, jadi formulir yang tidak biasa bisa terlewat atau salah jenis.

**Kode:** [login-page.js](../src/main/login-page.js), [password-tabs.js](../src/main/password-tabs.js), [preload/page.js](../src/preload/page.js)

## Tawaran menyimpan kata sandi

**Bawaan:** mengikuti sakelar kata sandi. Tidak berlaku di tab privat.

Setelah login berhasil, Cell menawarkan menyimpan akun baru atau memperbarui kata sandi yang berubah.

### Cara kerja

```mermaid
flowchart TD
  A["Kamu menekan Masuk"] --> B["Isian dicatat di memori, maksimal 2 menit"]
  B --> C{"Formulir yang sama muncul lagi?"}
  C -->|ya| D["Dianggap gagal, isian dilupakan"]
  C -->|tidak| E{"Sudah tersimpan?"}
  E -->|"ya, sama"| F["Tidak ada tawaran"]
  E -->|"kata sandi beda"| G["Tawaran memperbarui"]
  E -->|belum| H["Tawaran menyimpan"]
```

- Isian dicatat hanya setelah klik, Enter, atau pengiriman formulir yang benar-benar berasal dari pengguna (`isTrusted`). Pengiriman formulir harus terjadi paling lama 3 detik setelah klik atau ketikan.
- Setelah halaman baru siap, Cell menunggu 1,2 detik sebelum memeriksa, supaya formulir yang gagal sempat muncul lagi. Halaman yang tidak pernah siap diperiksa setelah 4 detik.
- Di situs yang tidak berpindah halaman, login dianggap berhasil kalau kolom kata sandinya hilang selama 1,5 detik. Ini dipantau paling lama 1 menit.
- Pada login dua langkah, nama akun dari langkah pertama diingat paling lama 10 menit.
- Panel hanya menerima nama akun dan panjang kata sandi untuk menggambar titik. Kata sandinya tetap di proses utama.
- Tombol "jangan pernah" menambahkan alamat itu ke daftar `never`. Daftarnya bisa dihapus di Pengaturan.

### Batasan

Cell tidak tahu pasti apakah login berhasil. Situs yang menampilkan pesan gagal di halaman tanpa kolom kata sandi bisa tetap memunculkan tawaran.

**Kode:** [password-tabs.js](../src/main/password-tabs.js), [password-panel.js](../src/main/password-panel.js), [login-page.js](../src/main/login-page.js), [pw.js](../src/renderer/pw.js)

## Mengisi kata sandi

**Bawaan:** mengikuti sakelar kata sandi.

Kamu memilih akun dari ikon kunci, dan Cell mengisi kolomnya. Cell tidak pernah mengisi sendiri.

### Cara kerja

1. Klik ikon kunci membuka panel. Panel hanya menerima nama akun, alamat, dan `id`, bukan kata sandi.
2. Setelah kamu memilih, proses utama memastikan akun itu memang milik situs yang terbuka, lalu membuka enkripsinya.
3. Alamat halaman diperiksa sekali lagi setelah enkripsi dibuka, dan sekali lagi di dalam halaman. Kalau halamannya sudah berpindah, pengisian dibatalkan.
4. Skrip mengisi kolom, lalu mengirim event `input` dan `change` supaya situs tahu isinya berubah.

Pengisian juga bisa dibuka dari klik kanan dan ⌘K. Di tab privat, akun tersimpan bisa diisi tetapi akun baru tidak ditawarkan untuk disimpan.

### Batasan

- Mengisi tidak meminta Touch ID. Orang yang memakai komputermu saat tidak terkunci bisa login dengan akunmu.
- Setelah diisi, kata sandi bisa dibaca oleh skrip di halaman itu, seperti kalau kamu mengetiknya sendiri.
- Kolom di iframe dan jendela popup belum bisa diisi.

**Kode:** [password-tabs.js](../src/main/password-tabs.js), [password-panel.js](../src/main/password-panel.js), [login-page.js](../src/main/login-page.js)

## Pembuat kata sandi

**Bawaan:** mengikuti sakelar kata sandi. Muncul di panel ikon kunci pada formulir pendaftaran dan ganti kata sandi.

Cell membuat kata sandi acak 20 karakter dan mengisinya ke semua kolom kata sandi baru.

Setiap karakter dipilih dengan `crypto.randomInt`, pengacak yang aman untuk keperluan kriptografi. Hasilnya pasti memuat huruf kecil, huruf besar, angka, dan satu simbol dari `-_!@#*`, lalu urutannya diacak. Karakter yang mirip, seperti `0`/`O` dan `1`/`l`/`I`, tidak dipakai. Tombolnya tidak muncul di tab privat dan di situs "jangan pernah simpan", karena kata sandinya nanti tidak bisa disimpan.

Panjang dan jenis karakternya belum bisa diatur, jadi situs dengan aturan khusus bisa menolaknya. Kata sandi itu baru tersimpan setelah kamu mendaftar dan menerima tawaran menyimpan.

**Kode:** [passwords.js](../src/main/passwords.js), [password-tabs.js](../src/main/password-tabs.js)

## Melihat dan menyalin dengan Touch ID

**Bawaan:** selalu berlaku di macOS untuk kata sandi tersimpan.

Kata sandi di Pengaturan baru bisa dilihat setelah kamu membuktikan diri dengan Touch ID atau kata sandi Mac.

### Cara kerja

- `systemPreferences.promptTouchID` dipanggil sebelum melihat, menyalin, mengubah, mengekspor, atau menghapus semua kata sandi. Setelah berhasil, izinnya berlaku 1 menit.
- Kata sandi yang ditampilkan disembunyikan lagi setelah 30 detik.
- Kata sandi yang disalin dihapus dari papan klip setelah 1 menit atau saat Cell ditutup, asalkan isinya belum berganti.

### Kenapa begini

Mengubah akun juga perlu izin, karena memindahkan akun ke alamat lain sama saja dengan membukanya.

### Batasan

- Di Windows dan Linux belum ada pemeriksaan ini. Kata sandi langsung tampil.
- Selama belum dihapus, isi papan klip bisa dibaca aplikasi lain. Aplikasi pencatat papan klip bisa menyimpan salinannya.
- Kalau Cell tertutup paksa, papan klip tidak dibersihkan.

**Kode:** [passwords.js](../src/main/passwords.js), [password-settings.js](../src/main/password-settings.js), [settings-passwords.js](../src/renderer/settings-passwords.js)

## Impor dan ekspor kata sandi

**Bawaan:** tersedia di Pengaturan → Kata Sandi setelah fiturnya menyala.

Kamu bisa memindahkan kata sandi dari dan ke browser lain lewat file CSV.

### Cara kerja

- **Impor:** Cell mengenali kolom alamat, nama akun, dan kata sandi dari ekspor Chrome, Safari, Edge, dan Firefox. Batasnya 20 MB dan 10.000 baris. Akun yang sudah ada dilewati karena versi di Cell bisa jadi lebih baru. Setelah selesai, Cell menawarkan memindahkan file CSV ke Sampah.
- **Ekspor:** setelah peringatan dan Touch ID, file ditulis dengan izin `0600`, artinya hanya bisa dibaca akun komputermu.

### Batasan

- File CSV tidak terenkripsi. Hapus setelah dipakai, lalu kosongkan Sampah.
- Akun untuk situs `http` yang bukan alamat lokal dilewati.
- Akun yang enkripsinya tidak bisa dibuka dilewati, lalu disebutkan setelah ekspor selesai. Ekspor gagal hanya kalau tidak ada satu pun yang bisa dibuka.

**Kode:** [passwords.js](../src/main/passwords.js), [password-settings.js](../src/main/password-settings.js)

## Mode HTTPS saja

**Bawaan:** menyala (tidak ada di `DEFAULTS`; kode menganggapnya menyala kecuali `httpsOnly` bernilai `false`). Diatur di Pengaturan → Privasi → Link.

Alamat `http://` dibuka lewat `https://`, dan kamu diberi tahu kalau situsnya tidak mendukung.

### Cara kerja

1. `webRequest.onBeforeRequest` memeriksa setiap halaman utama sebelum dimuat. Alamat `http` dialihkan ke `https`, dan alamat aslinya diingat.
2. Kalau versi `https` gagal, `did-fail-load` menampilkan halaman peringatan dengan tombol "Tetap buka (tidak aman)".
3. Tombol itu menambahkan nama situs ke pengecualian. Pengecualian berlaku sampai Cell ditutup dan terpisah untuk tiap session, termasuk tiap sandbox privat.

Alamat lokal dikecualikan karena biasanya tidak punya sertifikat: `localhost`, `.local`, `.lan`, `.home.arpa`, nama tanpa titik, serta IP jaringan rumah seperti `192.168.x.x` dan `10.x.x.x`.

### Batasan

- Hanya halaman utama yang dinaikkan oleh fitur ini, bukan gambar atau iframe di dalamnya.
- Halaman peringatan hanya dipasang untuk tab. Jendela popup dan Intip tautan tidak menampilkannya.
- HTTPS melindungi isi sambungan, bukan membuktikan bahwa situsnya jujur.

**Kode:** [https-only.js](../src/main/https-only.js), [page-warning.js](../src/main/page-warning.js), [adblock.js](../src/main/adblock.js), [tabs.js](../src/main/tabs.js)

## Tanda situs tidak aman

**Bawaan:** selalu menyala, tidak ada sakelarnya.

Kolom alamat menampilkan "Tidak aman" untuk halaman `http://` dan untuk sertifikat bermasalah yang tetap kamu buka. Halaman `https` tanpa masalah menampilkan gembok. Toolbar menentukannya dari awalan alamat dan data `certBad` dari proses utama.

Tanda ini tidak muncul di alamat lokal. Daftarnya sama dengan yang dikecualikan Mode HTTPS saja (`isLocal`). Gembok hanya berarti sambungannya terenkripsi. Isi halaman yang dimuat lewat `http` di dalam halaman `https` tidak diperiksa oleh tanda ini.

**Kode:** [toolbar.js](../src/renderer/toolbar.js), [tabs.js](../src/main/tabs.js)

## Sertifikat bermasalah

**Bawaan:** selalu menyala, tidak ada sakelarnya.

Cell menjelaskan masalah sertifikat, dan kamu tetap bisa membuka router atau server milikmu. Sertifikat adalah bukti bahwa sebuah server memang pemilik alamatnya.

### Cara kerja

1. Chromium memeriksa sertifikat. Kalau ada masalah, Electron mengirim `certificate-error`, dan Cell mencatat *fingerprint* (sidik) sertifikatnya.
2. Sambungan ditolak, lalu halaman peringatan menjelaskan penyebabnya: milik alamat lain (`-200`), kedaluwarsa atau belum berlaku (`-201`), penerbit tidak dikenal (`-202`), dicabut (`-206`), atau sebab lain.
3. "Tetap buka" mengizinkan alamat dan port itu, hanya untuk sertifikat dengan sidik yang sama. Izinnya berlaku per session sampai Cell ditutup.
4. Selama pengecualian berlaku, kolom alamat menampilkan "Tidak aman".

Sertifikat yang dicabut tidak punya tombol "Tetap buka".

### Batasan

- Setelah kamu memilih "Tetap buka", Cell tidak bisa memastikan siapa yang ada di ujung sambungan.
- Kalau alamat `http` dinaikkan ke `https` lalu sertifikatnya bermasalah, yang muncul adalah peringatan Mode HTTPS saja.
- Di jendela popup dan Intip tautan, sambungannya ditolak tanpa halaman penjelasan.

**Kode:** [certificates.js](../src/main/certificates.js), [page-warning.js](../src/main/page-warning.js), [tabs.js](../src/main/tabs.js)

## Alamat tiruan

**Bawaan:** selalu menyala, tidak ada sakelarnya.

Kolom alamat menampilkan tanda merah seperti "Mirip apple.com" kalau alamatnya dimiripkan dengan situs lain.

### Cara kerja

1. Nama situs diubah ke bentuk yang terbaca dengan `domainToUnicode`, lalu diambil domain utamanya.
2. Huruf dari aksara lain diganti dengan huruf Latin yang bentuknya mirip, misalnya `а` Rusia menjadi `a`.
3. Ejaan yang dimiripkan disamakan: `0` menjadi `o`, `1` menjadi `l`, `rn` menjadi `m`, dan `vv` menjadi `w`.
4. Hasilnya dibandingkan dengan 46 situs terkenal yang ditulis di kode. `paypa1.com` dan `rnicrosoft.com` tertangkap di sini.
5. Di luar daftar itu, alamat dengan huruf Sirilik, Yunani, Armenia, atau Cherokee ditandai kalau seluruhnya terbaca seperti huruf Latin. Kalau aksaranya tercampur dalam satu bagian nama, tandanya "Alamat mencurigakan".

Semua pemeriksaan dilakukan di perangkat. Tidak ada alamat yang dikirim keluar.

### Batasan

- Ini hanya tanda. Halamannya tetap terbuka.
- Yang tidak tertangkap: nama tambahan (`paypal-login.com`), nama asli sebagai subdomain (`paypal.com.contoh.com`), akhiran lain (`google.co`), dan salah ketik biasa (`goggle.com`).
- Tiruan dengan angka atau pasangan huruf hanya dikenali untuk situs di daftar.
- Cell tidak memakai daftar situs penipuan.

**Kode:** [lookalike.js](../src/main/lookalike.js), [toolbar.js](../src/renderer/toolbar.js)

## Alamat tautan saat disorot

**Bawaan:** menyala (`linkStatus: true`). Diatur di Pengaturan → Tab & Jendela.

Arahkan kursor ke tautan untuk melihat tujuannya di kiri bawah halaman.

### Cara kerja

1. Electron mengirim `update-target-url` saat kursor berada di atas tautan.
2. Proses utama memecah alamatnya supaya nama situs bisa ditebalkan. Karakter tak terlihat ditulis sebagai kode, dan bagian setelah nama situs dipotong di 300 karakter.
3. Alamat tiruan diberi tanda merah dan ditampilkan dalam bentuk aslinya, misalnya `xn--…`.
4. Kotaknya digambar di halaman dalam shadow DOM tertutup dan lapisan `popover`. Kotak pindah ke kanan kalau kursor mendekatinya.

Kotak muncul setelah 80 milidetik dan hilang setelah 150 milidetik. Kotak ini disembunyikan sebelum halaman difoto atau disimpan.

### Kenapa begini

Kotaknya digambar di halaman itu sendiri supaya tidak perlu proses tambahan.

### Batasan

- Yang tampil adalah alamat yang tertulis di tautan. Situs bisa mengubah tujuannya saat diklik, atau mengalihkanmu setelahnya.
- Tautan `javascript:`, `data:`, dan `blob:` tidak ditampilkan.
- Jendela popup dan Intip tautan tidak punya kotak ini.

**Kode:** [link-status.js](../src/main/link-status.js), [tabs.js](../src/main/tabs.js)

## Tanda kamera dan mikrofon

**Bawaan:** selalu menyala, tidak ada sakelarnya.

Tab yang sedang memakai kamera atau mikrofon diberi ikon merah. Klik ikonnya untuk menghentikannya atau membuka izin situs.

### Cara kerja

1. Electron tidak memberi tahu kapan kamera dipakai. Karena itu Cell membungkus `getUserMedia`, fungsi yang dipakai situs untuk meminta kamera dan mikrofon.
2. Pembungkus dipasang sebelum skrip situs berjalan di halaman utama, dan setelah dokumennya siap di iframe. Pembungkus mencatat setiap *track*, yaitu aliran gambar atau suara.
3. Setelah izin diberikan, proses utama bertanya ke semua frame setiap detik lewat event dengan nama acak yang berganti tiap Cell dibuka.
4. Pemeriksaan berhenti kalau tidak ada track yang hidup selama lebih dari 30 detik.
5. "Hentikan" memanggil `track.stop()`. Setelah itu permintaan baru ditolak sampai kamu mengklik atau mengetik di halamannya.

Tab yang memegang kamera atau mikrofon tidak ditidurkan, walaupun sedang di-mute.

### Batasan

- Track yang di-mute oleh situsnya tidak ditandai.
- Berbagi layar, jendela popup, dan Intip tautan belum ditandai.
- Pembungkusnya berjalan di lingkungan skrip milik situs, jadi situs yang sengaja mengakalinya mungkin bisa lolos. Untuk memastikan, cabut izinnya atau lihat tanda dari sistem operasi.
- "Hentikan" tidak mencabut izin situs.

**Kode:** [media-use.js](../src/main/media-use.js), [preload/page.js](../src/preload/page.js), [tabs.js](../src/main/tabs.js)

## Peringatan file berbahaya

**Bawaan:** selalu menyala, tidak ada sakelarnya.

Cell bertanya sebelum membuka unduhan yang bisa menjalankan program.

### Cara kerja

| Jenis | Contoh | Yang terjadi |
|---|---|---|
| Program | `.exe`, `.pkg`, `.sh`, `.js` | Ditanya sebelum dibuka |
| Dokumen dengan macro | `.docm`, `.xlsm` | Ditanya sebelum dibuka |
| Menyamar | `faktur.pdf.exe` | Ditanya, dan ditandai merah di daftar unduhan |

- Nama dianggap menyamar kalau jenis berbahaya didahului jenis yang biasa, ada huruf tak terlihat, atau ada tiga spasi berurutan atau lebih pada file berisiko.
- Untuk file dokumen, gambar, media, dan arsip, Cell membaca 4 byte pertama. Kalau itu tanda program Windows, Linux, macOS, atau skrip `#!`, file dianggap menyamar.
- Dialognya menawarkan Batal, Tampilkan di Folder, dan Tetap Buka. Pilihan bawaannya Batal.

### Kenapa begini

File `.dmg`, `.zip`, dan `.iso` tidak ditanyakan karena membukanya hanya menampilkan isinya.

### Batasan

- Ini bukan antivirus. Isi file tidak dipindai, dan dokumen yang memanfaatkan celah keamanan tidak dikenali.
- Peringatan hanya muncul kalau file dibuka dari Cell, bukan dari Finder atau aplikasi lain.
- File tanpa akhiran nama, atau dengan akhiran yang tidak dikenal, dikenali dari tanda di awal isinya. Program dengan format lain tidak dikenali.
- Program di dalam `.zip` atau `.dmg` tidak diperiksa.

**Kode:** [file-risk.js](../src/main/file-risk.js), [downloads.js](../src/main/downloads.js), [renderer/downloads.js](../src/renderer/downloads.js)

## Cookie pihak ketiga

**Bawaan:** diblokir di semua situs. Bisa diizinkan per situs dari popup perisai.

Situs yang ditanam di halaman lain tidak menerima cookie-nya, jadi lebih sulit mengenalimu.

### Cara kerja

`webRequest.onBeforeSendHeaders` memeriksa setiap permintaan selain halaman utama. Kalau domain tujuannya berbeda dari domain halaman yang terbuka, header `Cookie` dihapus sebelum permintaan dikirim.

Kalau login atau komentar tertanam tidak jalan, nyalakan "Cookie pihak ketiga di situs ini" di popup perisai. Izinnya milik situs yang sedang kamu buka, disimpan di `cookieSites`, dan bisa dicabut di Pengaturan → Per Situs. Tab privat tidak memakai izin tersimpan; izin yang diberikan di sana hilang bersama sandbox-nya.

Domain utama diperkirakan oleh `site.js` dari daftar pendek akhiran seperti `co.id`, bukan dari daftar akhiran domain yang lengkap.

### Batasan

- Hanya pengiriman cookie yang ditahan. Situs pihak ketiga masih bisa menyimpan cookie, dan skrip di dalam iframe masih bisa memakai penyimpanannya sendiri.
- Permintaan yang tidak terkait dengan sebuah tab, misalnya dari *service worker* (skrip latar milik situs), bisa lolos karena halaman utamanya tidak diketahui.
- Alamat di layanan hosting bersama, misalnya dua situs `github.io`, dianggap satu situs.
- Pelacakan lewat alamat IP dan *fingerprinting* (ciri perangkat) tidak dicegah oleh fitur ini.
- Izin berlaku untuk semua situs yang ditanam di halaman itu, termasuk pelacak yang tidak tertangkap pemblokir iklan.

**Kode:** [privacy.js](../src/main/privacy.js), [third-party-cookies.js](../src/main/third-party-cookies.js), [site.js](../src/main/site.js)

## Identitas browser (user-agent)

**Bawaan:** selalu menyala, tidak ada sakelarnya.

Situs melihat Cell sebagai Chrome biasa. *User-agent* adalah teks perkenalan yang dikirim browser ke setiap situs.

### Cara kerja

- `cleanUA` membuang bagian `Electron/…` dan nama Cell dari user-agent.
- Khusus `accounts.google.com` dan `accounts.youtube.com`, Cell memperkenalkan diri sebagai Firefox 140 dan membuang header `sec-ch-ua`. Header itu berisi identitas tambahan khas Chromium.
- `wc.setUserAgent` diganti saat navigasi dimulai, supaya nilai yang dibaca skrip situs sama dengan yang dikirim.

[Tampilan HP](tab-jendela.md) memakai identitas ponsel sendiri.

### Kenapa begini

Login Google menolak browser berbasis Electron walaupun user-agent-nya sudah bersih.

### Batasan

Ini untuk kecocokan, bukan penyamaran. Canvas, audio, daftar font, dan ciri perangkat lain tidak dikaburkan. Perlindungan fingerprinting masih menjadi rencana.

**Kode:** [privacy.js](../src/main/privacy.js), [phone-view.js](../src/main/phone-view.js)

## Fitur Chromium yang dimatikan

**Bawaan:** selalu berlaku, tidak ada sakelarnya.

Cell mematikan fitur Chromium yang membuat sambungan di latar belakang. Sebelum aplikasi siap, `applySwitches` memasang pengaturan lewat `app.commandLine.appendSwitch`. Yang dimatikan antara lain pengambilan DNS lebih awal, `<a ping>` (laporan klik tautan), laporan keandalan ke Google, permintaan latar belakang, pelapor crash, dan pembaruan komponen. Fitur `HttpsUpgrades` dinyalakan supaya Chromium mengutamakan HTTPS.

Skrip situs masih bisa mengirim laporan dengan cara lain. Itu tugas [pemblokir](pemblokir.md).

**Kode:** [privacy.js](../src/main/privacy.js)

## DNS over HTTPS

**Bawaan:** Otomatis lewat Cloudflare (`dohMode: 'auto'`, `dohProvider: 'cloudflare'`). Diatur di Pengaturan → Privasi → DNS aman.

Pencarian alamat situs dienkripsi, jadi lebih sulit dilihat atau diubah penyedia internet. DNS adalah layanan yang mengubah nama situs menjadi alamat IP.

### Cara kerja

`app.configureHostResolver` memasang mode dan server yang dipilih. Pemanggilannya diulang setiap pengaturan berubah.

| Mode | Perilaku |
|---|---|
| Mati | Memakai DNS biasa |
| Otomatis | Kembali ke DNS biasa kalau penyedianya gagal |
| Ketat | Situs tidak dibuka kalau penyedianya gagal |

Pilihan penyedianya Cloudflare, Quad9, Google, AdGuard, OpenDNS, atau alamat `https://` sendiri. Memilih DuckDuckGo sebagai mesin pencari mengubah mode Mati menjadi Otomatis, dan kamu bisa mematikannya lagi.

### Kenapa begini

DuckDuckGo sering diblokir lewat DNS oleh penyedia internet di Indonesia. Penyedia di daftar sudah dicek bisa diakses dari jaringan Indonesia.

### Batasan

- Penyedia DNS yang kamu pilih tetap bisa melihat nama situs yang dicari.
- Penyedia internet masih bisa melihat alamat IP tujuan, dan sering kali nama situsnya dari sambungan HTTPS.
- Mode Otomatis tidak memberi tahu saat kembali ke DNS biasa.
- Kalau penyedianya disetel sendiri tetapi alamatnya kosong atau salah, DNS aman mati, termasuk dalam mode Ketat. Pengaturan menampilkan peringatan merah.

**Kode:** [privacy.js](../src/main/privacy.js), [settings.js](../src/main/settings.js), [settings-page.js](../src/main/settings-page.js)

## Proxy khusus Cell

**Bawaan:** mati, mengikuti pengaturan sistem (`proxyMode: 'off'`). Diatur di Pengaturan → Privasi → Proxy.

Semua halaman dibuka lewat server perantara pilihanmu, tanpa mengubah aplikasi lain.

### Cara kerja

1. Alamat harus berbentuk `host:port`. Jenisnya HTTP atau SOCKS5.
2. `ses.setProxy` dipasang di session biasa dan semua session privat, lalu `closeAllConnections()` menutup sambungan lama.
3. Selama proxy sedang dipasang, `onBeforeRequest` menahan permintaan supaya tidak ada yang keluar tanpa proxy.
4. Nama lokal, `.local`, `.lan`, dan IP jaringan rumah tetap dibuka langsung.
5. WebRTC (fitur panggilan video) dipaksa ke `disable_non_proxied_udp`, sehingga tidak keluar di luar proxy.

Kalau proxy HTTP meminta login, Cell menampilkan kotak nama pengguna dan kata sandi.

### Kenapa begini

Kalau proxy-nya mati, halaman gagal dibuka dengan penjelasan. Cell tidak diam-diam memakai sambungan langsung.

### Batasan

- SOCKS5 dengan nama pengguna dan kata sandi tidak didukung Chromium.
- Kalau jenisnya sudah dipilih tetapi alamatnya belum diisi, proxy belum aktif dan Cell mengikuti sistem.
- Sambungan ke proxy HTTP tidak dienkripsi oleh proxy itu sendiri. Pengelola proxy bisa melihat situs tujuanmu dan isi halaman `http`.
- Proxy tidak menghapus cookie atau login, jadi situs masih bisa mengenalimu.

**Kode:** [proxy.js](../src/main/proxy.js), [adblock.js](../src/main/adblock.js), [page-prompts.js](../src/main/page-prompts.js)

## Perlindungan IP dari WebRTC

**Bawaan:** mati (`hideWebrtcIp: false`). Diatur di Pengaturan → Privasi → Link.

Situs tidak bisa memakai fitur panggilan video untuk melihat IP lokalmu atau IP asli di balik VPN.

WebRTC adalah fitur browser untuk panggilan video, dan bisa mencari alamat dari semua sambungan jaringan. Kalau pilihan ini menyala, `setWebRTCIPHandlingPolicy('default_public_interface_only')` membatasinya ke jalur internet utama. Panggilan video tetap bisa. Aturan dipasang ke halaman yang sudah terbuka dan setiap halaman baru. Muat ulang halaman yang terbuka supaya sambungan lamanya berganti. Kalau proxy Cell aktif, aturan yang lebih ketat dari proxy yang dipakai.

Fitur ini tidak menyembunyikan IP publikmu. Tanpa VPN atau proxy, situs tetap melihatnya dari sambungan biasa.

**Kode:** [privacy.js](../src/main/privacy.js)

## Izin per situs

**Bawaan:** selalu bertanya. Diatur di Pengaturan → Privasi → Izin situs dan Izin per situs.

Situs harus meminta persetujuanmu sebelum memakai kamera, mikrofon, lokasi, notifikasi, dan sejenisnya.

### Cara kerja

1. `setPermissionRequestHandler` menerima permintaan dari situs. Kamera dan mikrofon dipisahkan sesuai yang diminta.
2. Cell mencari keputusan untuk *origin* itu, yaitu gabungan `https://`, nama situs, dan port.
3. Kalau ada yang ditolak, permintaan ditolak. Kalau semuanya diizinkan, permintaan diterima. Selain itu Cell melihat bawaan jenis izinnya: Tanya atau Blokir semua.
4. Dialog menawarkan Izinkan atau Tolak, dengan Tolak sebagai pilihan bawaan. "Ingat pilihan ini" sudah tercentang.
5. `setPermissionCheckHandler` menjawab pemeriksaan izin tanpa dialog, dan hanya mengiyakan yang sudah diizinkan.

Jenis yang diatur: kamera, mikrofon, lokasi, notifikasi, rekam layar, membaca clipboard, MIDI, serta USB, serial, dan HID. Popup dan "Klik kanan & salin" memakai penyimpanan yang sama. Keputusan tab biasa disimpan di `sitePermissions`, sedangkan keputusan tab privat hanya di memori.

Layar penuh, menulis ke clipboard, dan mengunci kursor selalu diizinkan. Jenis izin yang tidak dikenal Cell ditolak tanpa bertanya.

### Batasan

- Karena "Ingat pilihan ini" tercentang, sekali mengizinkan berarti permanen sampai kamu mengubahnya.
- Mencabut izin tidak menghentikan kamera yang sudah menyala. Pakai [ikon merah di tab](#tanda-kamera-dan-mikrofon) atau muat ulang halamannya.
- Sistem operasi punya izin sendiri. Kalau Cell belum diizinkan di sana, izin di Cell saja tidak cukup.

**Kode:** [permissions.js](../src/main/permissions.js), [privacy.js](../src/main/privacy.js), [page-prompts.js](../src/main/page-prompts.js)

## Sakelar JavaScript per situs

**Bawaan:** JavaScript menyala di semua situs. Matikan per situs dari popup perisai. Daftarnya ada di Pengaturan → Pengaturan per Situs → JavaScript.

Mematikan JavaScript membuat situs yang berat atau penuh pelacak menjadi lebih ringan.

### Cara kerja

`webRequest.onHeadersReceived` menambahkan `script-src 'none'` ke header `Content-Security-Policy`. Header ini berisi aturan tentang apa yang boleh dijalankan halaman. Aturannya dipasang di halaman utama dan iframe di dalamnya, lalu halaman dimuat ulang.

Situs dicatat di `jsOffSites`. Di tab privat, pilihan ini hanya disimpan di memori.

### Batasan

- Banyak situs tidak berfungsi tanpa JavaScript.
- Situs yang dimatikan dari tab biasa juga mati di tab privat. Kamu bisa menyalakannya dari tab privat, dan itu hanya berlaku sampai sesi privatnya berakhir.
- Fitur ini menumpang pada modul pemblokir. Kalau Cell dijalankan dengan `CELL_ADBLOCK=0`, sakelarnya tidak bekerja.

**Kode:** [adblock.js](../src/main/adblock.js), [shield-panel.js](../src/main/shield-panel.js), [shield.js](../src/renderer/shield.js)

## Hapus data satu situs

**Bawaan:** tersedia di popup perisai, klik kanan halaman atau tab, dan ⌘K.

Cookie dan penyimpanan satu situs dihapus tanpa menyentuh situs lain.

### Cara kerja

1. Setelah kamu setuju, Cell menentukan domain utama dengan `tldts-experimental`. Semua subdomainnya ikut dihapus. Hosting bersama dipisah per pengguna, jadi `budi.github.io` tidak menghapus `ani.github.io`.
2. `localStorage` dan `sessionStorage` dikosongkan dari dalam halaman yang masih terbuka, dengan batas tunggu 1 detik.
3. Alamat lain milik situs itu dikumpulkan dari cookie, riwayat, dan halaman terbuka.
4. Cookie dihapus satu per satu, lalu `clearStorageData` dipanggil untuk setiap alamat.
5. Tulisan belum terkirim dari situs itu juga dihapus, kecuali kamu melakukannya dari tab privat. Terakhir, halaman dimuat ulang.

Penghapusan hanya berlaku di session tab itu.

### Kenapa begini

Cookie login biasanya disimpan di domain utama. Halaman yang terbuka juga menyimpan salinan `localStorage` di memori, sehingga harus dikosongkan dari dalam.

### Batasan

- Riwayat, izin situs, kata sandi tersimpan, dan cache gambar tidak ikut dihapus.
- Subdomain yang tidak punya cookie, tidak ada di riwayat, dan tidak sedang terbuka tidak diketahui, jadi penyimpanannya bisa tertinggal.
- Data yang sudah ada di server situs tidak terhapus.

**Kode:** [site-data.js](../src/main/site-data.js), [tabs.js](../src/main/tabs.js)

## Hapus data saat Cell ditutup

**Bawaan:** mati (`clearOnExit: null`). Diatur di Pengaturan → Privasi → Saat Cell ditutup, hapus.

Data pilihanmu dari tab biasa dihapus setiap kali kamu keluar dari Cell.

### Cara kerja

1. Kamu memilih cookie dan data situs, cache, riwayat, atau daftar unduhan. Situs di daftar pengecualian tetap login.
2. Saat `before-quit`, Cell menunda keluar paling lama 5 detik untuk membersihkan data.
3. Tanpa pengecualian, `clearStorageData()` menghapus semua data situs. Dengan pengecualian, cookie dihapus satu per satu, lalu penyimpanan lain dihapus per alamat yang ditemukan dari cookie dan 5.000 entri riwayat terbaru.

Tombol "Hapus sekarang" menjalankan pembersihan yang sama. Di bagian Data penjelajahan, riwayat, cache, dan semua cookie juga bisa dihapus terpisah.

### Batasan

- Tab terakhir (`session.json`) tetap disimpan kalau "Buka lagi tab terakhir" menyala, karena fitur itu memerlukannya. Kalau mati dan riwayat dipilih untuk dihapus, hanya tab yang disematkan yang disisakan.
- Tidak ada pembersihan kalau Cell crash atau ditutup paksa. Pembersihan yang lebih lama dari 5 detik bisa belum selesai.
- Kalau ada situs pengecualian, penyimpanan situs tanpa cookie dan tanpa riwayat bisa tertinggal.
- Yang dihapus dari unduhan hanya daftarnya, bukan filenya.
- Markah, izin situs, kata sandi, dan catatan tidak ikut dihapus.

**Kode:** [exit-cleaner.js](../src/main/exit-cleaner.js), [settings-page.js](../src/main/settings-page.js)

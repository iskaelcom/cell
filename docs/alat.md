# Alat

Halaman ini menjelaskan cara kerja alat bantu di Cell: screenshot, pengambil teks, warna dan tabel, unduhan, pencarian, catatan, rem situs, dan macro.

Kembali ke [daftar isi](README.md).

**Screenshot**
- [Mengambil screenshot](#mengambil-screenshot)
- [Thumbnail screenshot](#thumbnail-screenshot)
- [Bingkai screenshot](#bingkai-screenshot)
- [Coret dan samarkan screenshot](#coret-dan-samarkan-screenshot)
- [Rekam tab jadi video](#rekam-tab-jadi-video)

**Mengambil sesuatu dari halaman**
- [Potongan melayang](#potongan-melayang)
- [Salin teks dari area](#salin-teks-dari-area)
- [Baca kode QR](#baca-kode-qr)
- [Cari dengan gambar](#cari-dengan-gambar)
- [Ambil warna](#ambil-warna)
- [Simpan tabel ke CSV](#simpan-tabel-ke-csv)
- [Simpan halaman untuk offline](#simpan-halaman-untuk-offline)
- [Unduh semua gambar](#unduh-semua-gambar)

**Unduhan**
- [Unduhan](#unduhan)
- [Jeda dan lanjutkan unduhan](#jeda-dan-lanjutkan-unduhan)
- [Percepat unduhan besar](#percepat-unduhan-besar)
- [Unduh video dari halaman](#unduh-video-dari-halaman)
- [Antrean dan batas kecepatan](#antrean-dan-batas-kecepatan)
- [Progres di Dock](#progres-di-dock)
- [Folder per jenis berkas](#folder-per-jenis-berkas)

**Kolom alamat dan pencarian**
- [Mesin pencari](#mesin-pencari)
- [Tempel dan buka](#tempel-dan-buka)
- [Hitung di kolom alamat](#hitung-di-kolom-alamat)
- [Kata kunci pencarian](#kata-kunci-pencarian)

**Lainnya**
- [Kirim ke HP lewat QR](#kirim-ke-hp-lewat-qr)
- [Login HTTP](#login-http)
- [Berbagi layar](#berbagi-layar)
- [Catatan per situs](#catatan-per-situs)
- [Rem situs](#rem-situs)
- [Macro](#macro)

Hampir semua alat ini juga bisa dijalankan dari command palette (⌘K). Shortcut yang disebut di sini adalah bawaannya dan bisa diubah di Pengaturan → Shortcut.

## Mengambil screenshot

**Bawaan:** selalu tersedia, lewat menu Tampilan, menu ☰, klik kanan halaman, atau shortcut.

Memotret halaman, menyimpannya sebagai PNG, dan menyalinnya ke clipboard.

| Jenis | Shortcut | Metode |
|---|---|---|
| Bagian terlihat | ⇧⌘S | `webContents.capturePage()` |
| Area | ⌥⌘S | pilih kotak, lalu `capturePage(kotak)` |
| Seluruh halaman | ⌥⇧⌘S | DevTools Protocol, `Page.captureScreenshot` |

Ketiganya juga ada di ikon Screenshot di toolbar, bersama pilihan bingkainya. Ikonnya redup di halaman Cell sendiri dan di tab privat yang terkunci.

### Cara kerja

Langkah yang sama untuk ketiganya, di fungsi `take`:

1. Alamat tautan yang sedang disorot di kiri bawah disembunyikan dulu, paling lama 150 ms, supaya tidak ikut terfoto.
2. Gambar diambil. Setelah itu baru ada kilatan putih singkat di halaman, jadi kilatannya tidak masuk gambar.
3. Kalau bingkai dinyalakan, gambar dibingkai.
4. File ditulis ke folder unduhan dengan nama `Cell <situs> <tanggal jam>.png`, ditambah `(area)` atau `(penuh)`.
5. Thumbnail muncul, lalu gambar disalin lewat `ClipboardItem`. Penyalinan dilakukan terakhir karena gambar besar butuh waktu. Kalau penyalinan gagal, filenya tetap ada.

**Area.** Cell menggambar lapisan redup di atas halaman, di dalam shadow DOM tertutup. Kamu menyeret kotak, dan ukurannya tampil di dekat kotak itu. Esc atau klik kanan membatalkan. Kotak di bawah 5 piksel dianggap klik biasa. Setelah selesai, lapisannya dilepas dan Cell menunggu dua gambar layar sebelum memotret. Koordinat kotak lalu dikalikan zoom halaman supaya cocok dengan ukuran di layar.

**Seluruh halaman.** Cell memakai DevTools Protocol, yaitu jalur perintah yang juga dipakai alat pengembang:

1. `Page.getLayoutMetrics` membaca tinggi halaman.
2. `Emulation.setDeviceMetricsOverride` membuat layar halaman sementara setinggi seluruh halaman.
3. Cell menunggu 700 ms supaya gambar yang baru dimuat saat terlihat sempat muncul.
4. Halaman difoto, lalu ukurannya dikembalikan.

Selama proses ini thumbnail sudah tampil dengan tulisan "Menyimpan…".

### Kenapa begini

- Pilihan `captureBeyondViewport` milik Chromium kadang menghasilkan potongan yang tertukar di bagian atas. Karena itu tinggi layarnya yang diperbesar, seperti cara Puppeteer.
- Halaman yang lebih panjang dari 16.000 piksel CSS dipotong karena batas ukuran tekstur Chromium.

### Batasan

- Halaman Cell sendiri, misalnya Pengaturan, tidak bisa difoto.
- Screenshot selalu masuk ke folder unduhan biasa, walaupun [Folder per jenis berkas](#folder-per-jenis-berkas) menyala.
- Halaman yang dipotong diberi tahu lewat pesan "Halaman terlalu panjang". Bagian bawahnya tidak tersimpan.
- Screenshot seluruh halaman gagal kalau jalur DevTools tidak bisa dipakai. Pesan "Screenshot gagal" akan muncul.

**Kode:** [screenshot.js](../src/main/screenshot.js), [area-shot.js](../src/main/area-shot.js), [tabs.js](../src/main/tabs.js)

## Thumbnail screenshot

**Bawaan:** selalu muncul setelah screenshot.

Gambar kecil di kanan atas jendela untuk membuka, mengirim, atau mencoret hasilnya.

### Cara kerja

Thumbnail adalah lapisan `WebContentsView` kecil selebar 220 piksel, ditambah ruang transparan untuk bayangannya. Isinya dikirim dari proses utama sebagai gambar yang sudah dikecilkan.

- **Klik** membuka file dengan aplikasi bawaan (`shell.openPath`).
- **Seret** mengirim file PNG-nya ke aplikasi lain (`webContents.startDrag`).
- **Finder** menunjukkan filenya di folder.
- **Coret** membuka [jendela coret](#coret-dan-samarkan-screenshot).
- **Cari di Google**, atau mesin pilihanmu, mengirim gambarnya tanpa bingkai dan membuka hasilnya di tab baru. Lihat [cari dengan gambar](#cari-dengan-gambar).

Thumbnail hilang sendiri setelah 5 detik. Hitungannya berhenti selama kursor di atasnya, lalu dimulai lagi dari awal. Ia juga ditutup saat kamu pindah tab. Untuk seluruh halaman, tombolnya baru berfungsi setelah file selesai disimpan.

Gambar tanpa bingkai ikut disimpan di memori selama thumbnail ada, supaya jendela coret bisa mengganti bingkainya.

### Batasan

Hanya ada satu thumbnail per jendela. Screenshot baru menggantikan yang lama.

**Kode:** [screenshot-thumb.js](../src/main/screenshot-thumb.js), [thumb.js](../src/renderer/thumb.js)

## Bingkai screenshot

**Bawaan:** mati (`shotFrame: null`). Atur di Pengaturan → Tampilan → Screenshot, atau menu ☰ → Bingkai Screenshot.

Memberi latar warna, sudut membulat, bayangan, dan bilah jendela dengan tiga titik.

### Cara kerja

1. Cell membuat jendela tersembunyi dan mengirim gambarnya ke sana.
2. Skrip preload jendela itu menggambar di canvas: gradasi miring, bayangan, bentuk bersudut bulat, lalu gambarnya.
3. Hasilnya dikirim balik sebagai PNG, dan jendelanya langsung ditutup.

Warna bilah jendela diambil dari satu titik di pojok kiri atas gambar, jadi menyatu dengan halamannya.

| Pengaturan | Pilihan |
|---|---|
| `shotFrame` | 8 latar bawaan (termasuk transparan), warna sendiri `#rrggbb`, atau `null` |
| `shotFrameSize` | `small` 28, `medium` 52 (bawaan), `large` 88 titik layar |
| `shotFrameBar` | bilah tiga titik, bawaannya menyala |

Semua ukuran dikalikan skala layar, supaya bingkai di layar Retina sama tebalnya.

### Batasan

Kalau penggambaran gagal atau lebih dari 20 detik, gambar tanpa bingkai yang disimpan. Ini bisa terjadi pada gambar yang terlalu besar.

**Kode:** [shot-frame.js](../src/main/shot-frame.js), [preload/shot-frame.js](../src/preload/shot-frame.js)

## Coret dan samarkan screenshot

**Bawaan:** selalu tersedia, lewat tombol Coret di thumbnail.

Menambah panah, kotak, dan teks, mengganti bingkai, atau menutupi bagian rahasia.

### Cara kerja

Jendela coret menampilkan gambar asli. Di atasnya ada lapisan SVG (gambar berbasis bentuk) yang koordinatnya sama dengan piksel gambar. Setiap coretan adalah satu data bentuk, jadi masih bisa dipindah, diubah ukurannya, atau dihapus.

- **Urungkan (⌘Z)** menyimpan seluruh daftar coretan sebelum setiap perubahan.
- **Samarkan** membagi area menjadi kotak-kotak sekitar 14 titik. Tiap kotak diisi rata-rata warnanya, ditambah sedikit angka acak.
- **Bingkai** di jendela ini hanya contoh dari CSS. Bingkai sungguhan digambar saat disimpan, dan hanya berlaku untuk gambar itu.

Saat disimpan, gambar dan coretan disatukan di canvas dengan ukuran asli. Area yang disamarkan digambar lebih dulu, sehingga panah dan teks tetap terlihat. Hasilnya ditulis ke file sementara, lalu menggantikan file screenshot dan disalin ke clipboard.

### Kenapa begini

- Angka acak pada Samarkan dipakai supaya tulisan aslinya tidak bisa dihitung balik dari warna kotaknya.
- File lama digantikan, bukan dibuat salinannya, supaya bagian rahasia tidak tertinggal di file lama.
- File sementara dipakai supaya screenshot asli tidak rusak kalau penyimpanan gagal di tengah.

### Batasan

- Urungkan tidak punya pasangan Ulangi, dan tidak mencakup pergantian bingkai.
- Setelah disimpan, coretan menyatu dengan gambar dan tidak bisa diubah lagi.
- Screenshot lama tidak bisa dibuka lagi di sini. Jendela ini hanya bisa dibuka dari thumbnail.

**Kode:** [shot-editor.js](../src/main/shot-editor.js), [shot-edit.js](../src/renderer/shot-edit.js)

## Rekam tab jadi video

**Bawaan:** mati (`tabRecord: false`). Nyalakan di Pengaturan → Tampilan → Screenshot.

Merekam gambar dan suara satu tab menjadi MP4 di folder unduhan. Mulai dari ikon Screenshot, menu ☰, menu Tampilan, atau ⌘K. Selama merekam, tanda merah di toolbar menunjukkan lamanya; klik untuk berhenti.

Menunya membuka panel kecil berisi tombol **Mulai Merekam** (atau tekan Enter) dan dua opsi yang diingat untuk rekaman berikutnya:

- **Suara Tab** (`recordTabSound`, bawaan menyala): kalau dimatikan, videonya tanpa suara tab. Tabnya sendiri tetap berbunyi.
- **Mikrofon** (`recordMic`, bawaan mati): suaramu ikut direkam, misalnya untuk tutorial atau rapat. macOS meminta izin saat pertama kali dipakai, dan tanda merahnya diberi gambar mikrofon.

### Cara kerja

1. Cell membuat halaman perekam yang tidak ditampilkan, dengan session sendiri di memori.
2. Halaman itu meminta `getDisplayMedia()`, dan Cell menjawabnya dengan tab yang direkam. Karena yang diambil tab, bukan layar, macOS tidak meminta izin Perekaman Layar.
3. `MediaRecorder` menyusun MP4 (H.264 dan AAC stereo), atau WebM kalau MP4 tidak didukung.
   Suara tab direkam apa adanya. Peredam bising, penghilang gema, dan pengatur volume otomatis hanya dipakai untuk mikrofon, karena ketiganya akan mengecilkan musik atau suara video. Penghilang gema membuang suara tab yang keluar dari speaker, lalu suara tab dan mikrofon digabung jadi satu jalur.
4. Potongannya langsung ditulis ke file `.part`, lalu file itu diganti namanya setelah selesai.

Rekaman tetap berjalan saat kamu pindah ke tab lain atau halamannya berganti. Tab yang direkam tidak ditidurkan. Rekaman berhenti dan disimpan sendiri kalau tabnya ditutup, tab privatnya terkunci, atau Cell ditutup.

### Batasan

- Kursor, toolbar, dan popup Cell tidak ikut terekam. Mikrofon hanya ikut kalau dipilih, dan yang dipakai mikrofon bawaan sistem.
- Suara tab dan mikrofon tidak bisa dipisah lagi setelah direkam.
- Hanya satu rekaman pada satu waktu.
- Ukuran video ditetapkan saat mulai, paling panjang 2560 piksel. Kalau jendela diubah ukurannya, gambarnya disesuaikan ke ukuran itu.
- Video yang dilindungi DRM bisa tampil hitam.
- File bisa besar, sampai sekitar 80 MB per menit untuk halaman penuh gerakan.

**Kode:** [tab-record.js](../src/main/tab-record.js), [record-panel.js](../src/main/record-panel.js), [renderer/recpanel.js](../src/renderer/recpanel.js), [renderer/record.js](../src/renderer/record.js), [preload/record.js](../src/preload/record.js)

## Potongan melayang

**Bawaan:** mati (`floatPiece: false`). Nyalakan di Pengaturan → Tab & Jendela.

Melepas satu bagian halaman, misalnya skor, chat, atau grafik, ke jendela kecil di atas semua aplikasi. Pilih **Lepas Bagian Halaman…** dari klik kanan halaman, menu Tampilan, atau ⌘K, lalu klik gambar atau video, atau seret kotak.

Seret bilah atasnya untuk memindahkan dan tarik tepinya untuk mengubah ukuran. Tombol kanan atau klik dua kali kembali ke tab. Tombol × atau ⌘W hanya menutup potongannya; tabnya tetap ada.

### Cara kerja

1. Halaman aslinya dipindahkan ke jendela baru, bukan disalin atau difoto. Karena itu halaman tidak dimuat ulang, login tetap ada, dan tombolnya bisa diklik.
2. Halaman digeser di belakang jendela sehingga hanya bagian pilihan yang terlihat. Ukurannya bagi situs tetap seperti semula, dan perbesaran hanya berlaku untuk gambarnya (`enableDeviceEmulation`).
3. Skrip kecil menahan bagian itu di tempatnya saat isi di atasnya bertambah. Kotak yang punya gulir sendiri, seperti chat, tetap bisa digulir.
4. Tabnya tetap di deretan dengan ikon khusus. Membuka tab itu mengembalikan halamannya.

Tab yang potongannya melayang tidak ditidurkan dan dilewati ⌃Tab. Potongan dari tab privat hilang dari layar saat privat terkunci.

### Batasan

- Satu tab hanya bisa punya satu potongan, dan tab yang terbelah harus dipisahkan dulu.
- Selama melayang, halamannya tidak bisa dilihat utuh di tab.
- Potongan tertutup saat jendela Cell asalnya ditutup, dan tidak dibuka lagi saat Cell dijalankan ulang.
- Tombol layar penuh di dalam potongan tidak berlaku.
- Potongan dari tab bertampilan HP tidak bisa diubah ukurannya.
- Setelah pindah ke alamat lain, yang terlihat adalah kotak di posisi yang sama, belum tentu isi yang sama.

**Kode:** [float-piece.js](../src/main/float-piece.js), [renderer/float.js](../src/renderer/float.js)

## Salin teks dari area

**Bawaan:** selalu tersedia di macOS, lewat menu Tampilan, menu ☰, atau ⌘K. Belum punya shortcut bawaan.

Menyalin tulisan di area yang kamu seret, termasuk tulisan di dalam gambar atau video.

### Cara kerja

1. Kamu memilih area dengan alat yang sama seperti [screenshot area](#mengambil-screenshot).
2. Area itu difoto dengan `capturePage`.
3. Cell menjalankan `/usr/bin/osascript` dengan skrip JavaScript yang memanggil Vision, yaitu pembaca gambar bawaan macOS (`VNRecognizeTextRequest`).
4. Vision membaca dengan mode akurat. Bahasa Indonesia dan Inggris diutamakan kalau tersedia.
5. Potongan teks yang sejajar digabung menjadi satu baris, misalnya "Total" dan "Rp5.000". Hasilnya disalin.

Pembacaan dibatasi 30 detik.

### Kenapa begini

`osascript` sudah ada di setiap Mac, jadi tidak perlu program tambahan. Gambar dikirim lewat *stdin* (saluran masukan program) dan tidak pernah ditulis ke disk atau dikirim ke internet.

### Batasan

Belum ada di Windows dan Linux. Hanya bagian yang sedang terlihat yang bisa dibaca.

**Kode:** [ocr.js](../src/main/ocr.js), [grab-tools.js](../src/main/grab-tools.js)

## Baca kode QR

**Bawaan:** selalu tersedia di macOS, lewat klik kanan gambar, menu Tampilan, menu ☰, atau ⌘K.

Menunjukkan isi kode QR di halaman sebelum kamu membukanya.

### Cara kerja

1. Bagian halaman yang terlihat difoto.
2. Gambarnya dikirim ke Vision lewat `osascript`, kali ini dengan `VNDetectBarcodesRequest` khusus QR. Batasnya 20 detik.
3. Kalau kamu mengeklik kanan, kode terdekat dari titik itu yang dipakai. Kalau tidak dan ada beberapa kode, muncul menu untuk memilih.
4. Isinya ditampilkan di dialog. Alamat web mendapat tombol Buka dan Salin, teks lain hanya Salin.

Nama situsnya diperiksa dengan pemeriksa alamat tiruan. Kalau mencurigakan, dialog memberi peringatan dan tombol utamanya menjadi Batal. Alamat dari tab privat dibuka di tab privat juga.

### Kenapa begini

Kode dibaca dari tampilan halaman, bukan dari file gambarnya. Karena itu kode yang berupa canvas, SVG, atau latar CSS juga terbaca.

### Batasan

Hanya untuk macOS. Kode harus terlihat di layar.

**Kode:** [qr-read.js](../src/main/qr-read.js)

## Cari dengan gambar

**Bawaan:** selalu tersedia, lewat klik kanan gambar, menu Tampilan, menu ☰, ⌘K, atau screenshot. Mesin pencarinya Google Lens (`imageSearch: 'google'`). Pilih Yandex atau Keduanya di Pengaturan → Umum → Pencarian. Tidak ada yang dikirim sebelum kamu memilihnya.

Mencari sumber atau isi sebuah gambar.

### Cara kerja

Ada tiga cara, tergantung dari mana kamu memulai:

```mermaid
flowchart TD
  A["Klik kanan gambar"] --> B{"Alamatnya bisa<br>dibuka dari internet?"}
  B -->|ya| C["Hasil di mesin pencari pilihan<br>yang dikirim: alamat gambar"]
  B -->|tidak| D["Gambar dipotong dari layar"]
  E["Cari Area dengan …"] --> F["Klik gambar atau seret area"]
  F --> D
  H["Screenshot, lalu tombol<br>Cari di …"] --> G
  D --> G["Gambar dikirim ke mesin pencari<br>di tab baru"]
```

**Lewat alamat gambar.** Cell membuka alamat pencarian yang berisi alamat gambar itu. Fungsi `isPublic` memeriksa dulu bahwa alamatnya umum. Alamat dengan port, dengan nama pengguna, berupa angka IP, atau berakhiran seperti `.local` tidak lolos.

**Lewat potongan layar.**

1. Lapisan pemilih muncul. Gambar di bawah kursor disorot otomatis, dan satu klik sudah memilihnya. Yang dikenali: `img`, `canvas`, `video`, `svg`, dan latar CSS, juga di dalam shadow DOM yang terbuka.
2. Benda di bawah 24 piksel dilewati. Latar CSS yang menutupi lebih dari 80% layar juga dilewati.
3. Potongannya difoto, lalu dikecilkan sampai luasnya paling besar setara 1.500 × 1.500 piksel.
4. Cell membuka tab baru dan mengirim potongan itu sebagai formulir unggahan. Ke Google Lens, tabnya sendiri yang mengirim (`loadURL` dengan `postData`). Ke Yandex, gambarnya diunggah dulu lewat `session.fetch`, lalu tab membuka halaman hasil memakai nomor gambar dari jawabannya.

Kalau kamu memilih Keduanya, menu menampilkan kedua mesin, dan tombol di thumbnail menjadi "Cari…" yang membuka pilihan. Gambar tetap hanya dikirim ke satu mesin yang kamu klik.

**Lewat screenshot.** Ambil screenshot biasa, lalu tekan "Cari di Google" (atau mesin pilihanmu) di [thumbnail](#thumbnail-screenshot). Bagian halaman apa pun bisa dicari, tidak harus gambar. Gambarnya dikirim dengan langkah 3 dan 4 di atas.

Kalau kamu mengeklik kanan gambar tanpa alamat umum, gambar di titik itu langsung dipotong tanpa memilih lagi.

### Kenapa begini

- Gambar yang tertanam di halaman atau ada di jaringan lokal tidak bisa dibuka mesin pencari. Potongan layar tetap bisa dipakai untuk gambar apa pun yang terlihat.
- Unggahan memakai sesi tab barunya sendiri, sehingga tab privat tetap memakai sesi privatnya.
- Batas ukurannya cukup untuk dikenali dan membuat unggahannya tetap kecil. Yang dibatasi luasnya, bukan sisinya, supaya screenshot seluruh halaman yang panjang tidak menjadi terlalu sempit.

### Batasan

- Cara mengunggah ke kedua mesin bukan layanan resmi untuk aplikasi lain, jadi bisa berhenti bekerja kalau situsnya berubah.
- Potongan mengambil apa yang tampak, jadi benda lain yang menutupi gambar ikut terkirim.
- Gambar yang perlu login bisa saja punya alamat umum, tetapi gagal dibuka oleh mesin pencari.

**Kode:** [image-search.js](../src/main/image-search.js), [area-shot.js](../src/main/area-shot.js), [archive.js](../src/main/archive.js) (`isPublic`)

## Ambil warna

**Bawaan:** selalu tersedia, lewat menu Tampilan, menu ☰, atau ⌘K. Belum punya shortcut bawaan.

Menyalin kode warna satu titik di halaman, misalnya `#0a84ff`.

Cell memotret halaman, lalu menampilkan fotonya tepat di atas halaman aslinya. Jadi halaman terlihat "beku", termasuk video. Kaca pembesar di samping kursor menunjukkan 11 × 11 piksel di sekitarnya. Warna dibaca dari foto itu dengan `getImageData`. Klik menyalin kodenya. Esc atau klik kanan membatalkan. Hanya bagian yang terlihat yang bisa dipilih.

**Kode:** [color-pick.js](../src/main/color-pick.js), [grab-tools.js](../src/main/grab-tools.js)

## Simpan tabel ke CSV

**Bawaan:** selalu tersedia. Pilihannya muncul saat kamu mengeklik kanan sebuah tabel.

Menyimpan isi tabel di halaman ke file CSV, yaitu tabel dalam bentuk teks yang bisa dibuka Excel atau Numbers.

### Cara kerja

1. Saat klik kanan, Cell mencari tabel di titik itu: `<table>`, atau elemen dengan `role="table"` atau `role="grid"`. Tabel harus punya lebih dari satu baris dan satu kolom. Pencarian ini dibatasi 300 ms supaya menu tidak lambat.
2. Saat dipilih, isi tiap sel dibaca. Sel gabungan ditulis sekali dan sisanya kosong. Baris kosong dan baris yang disembunyikan halaman dilewati.
3. Kamu memilih tempat menyimpan.

### Kenapa begini

- **Pemisah kolom mengikuti wilayah komputer.** Excel memakai titik koma di wilayah yang menulis desimal dengan koma, termasuk Indonesia.
- **File diawali tanda BOM** supaya huruf khusus terbaca benar di Excel.
- **Isi yang diawali `=`, `@`, `+`, atau `-`** diberi tanda petik di depan, kecuali kalau memang angka. Tanpa itu, Excel bisa menjalankan teks dari situs sebagai rumus.

### Batasan

Tabel di dalam iframe belum bisa. Tabel yang memuat barisnya sedikit demi sedikit hanya tersimpan sebanyak yang sudah ada di halaman.

**Kode:** [table-csv.js](../src/main/table-csv.js), [grab-tools.js](../src/main/grab-tools.js)

## Simpan halaman untuk offline

**Bawaan:** selalu tersedia, lewat menu Berkas, menu ☰, klik kanan halaman, atau ⌘K. Belum punya shortcut bawaan.

Menyimpan halaman seperti yang sedang tampil menjadi satu file `.html` yang bisa dibuka di browser lain tanpa internet.

### Cara kerja

1. Halaman diperpanjang sementara dengan cara yang sama seperti screenshot seluruh halaman, supaya gambar di bawah ikut dimuat. Cell menunggu gambar paling lama 6 detik, atau berhenti setelah 1 detik tanpa kemajuan.
2. Skrip mencatat gaya di dalam shadow DOM, karena bagian ini tidak ikut di langkah berikutnya.
3. Chromium menyimpan halaman sebagai MHTML dengan `webContents.savePage`. MHTML adalah satu file berisi halaman beserta semua bagiannya. File ini disimpan di folder sementara dan dihapus setelah selesai.
4. `mhtml.js` mengubahnya menjadi HTML biasa. Gambar, gaya, dan font ditanam sebagai alamat `data:`, dan iframe ditanam lewat `srcdoc`.
5. Skrip dibuang, lalu aturan keamanan (CSP) dipasang supaya halaman tidak bisa menghubungi internet.
6. Hasilnya ditulis ke folder unduhan dan muncul di daftar unduhan.

Elemen yang disembunyikan pemblokir iklan dan gaya dari Poles tetap berlaku di file hasilnya. Kalau yang terbuka adalah PDF, gambar, atau video, file aslinya yang diunduh.

### Kenapa begini

MHTML tidak bisa dibuka di Safari, Firefox, atau HP. HTML biasa bisa dibuka di mana saja.

### Batasan

- Video dan isian formulir yang belum dikirim tidak ikut.
- Skrip dibuang, jadi menu atau tombol yang memerlukannya tidak berfungsi.
- Kalau halaman tidak bisa diperpanjang, misalnya karena alat pengembang sedang terbuka, halaman disimpan apa adanya.

**Kode:** [save-page.js](../src/main/save-page.js), [mhtml.js](../src/main/mhtml.js)

## Unduh semua gambar

**Bawaan:** selalu tersedia, lewat menu Berkas, menu ☰, klik kanan gambar, atau ⌘K.

Menampilkan gambar di halaman supaya kamu bisa memilih dan menyimpannya sekaligus.

### Cara kerja

1. Sebuah skrip dijalankan di halaman dan setiap iframe-nya, paling lama 5 detik per bagian. Skrip mengumpulkan alamat dari `<img>`, latar CSS, dan poster video, termasuk di dalam shadow DOM yang terbuka.
2. Kalau gambar punya beberapa ukuran (`srcset`), yang terbesar yang diambil.
3. Panel menampilkan paling banyak 300 gambar. Yang sisi terpendeknya di bawah 100 piksel disembunyikan, dan ini bisa dimatikan di panel.
4. Gambar kecil untuk panel baru diambil saat barisnya hampir terlihat (`IntersectionObserver`).
5. Saat disimpan, lima gambar diunduh bersamaan, masing-masing paling lama 20 detik. Lebih dari satu gambar masuk ke folder baru bernama judul halaman.

### Kenapa begini

Gambar diambil dengan `session.fetch` dari sesi tab asalnya, lengkap dengan cookie dan alamat perujuknya. Karena itu gambar yang perlu login bisa diambil, dan mode privat tetap berlaku.

Alamat `blob:` hanya dikenal di halamannya sendiri. Skrip mengubahnya menjadi `data:` dulu kalau ukurannya di bawah 20 MB.

### Batasan

- Gambar yang baru dimuat saat digulir belum ikut kalau halamannya belum digulir.
- Gambar dari alamat `file:` tidak bisa diambil.
- Di daftar unduhan, satu kumpulan gambar tampil sebagai satu folder. Ukurannya adalah jumlah ukuran semua gambar yang tersimpan.

**Kode:** [images-panel.js](../src/main/images-panel.js), [images.js](../src/renderer/images.js)

## Unduhan

**Bawaan:** menyala. Folder tujuan diatur di Pengaturan → Umum → Unduhan (`downloadDir`, bawaannya folder Downloads). "Tanya lokasi setiap mengunduh" bawaannya mati (`askWhereToSave`).

Mencatat setiap unduhan dan menampilkannya di panel bawah ikon unduhan (⇧⌘J).

### Cara kerja

1. Setiap sesi, biasa maupun privat, didengarkan lewat event `will-download`.
2. Cell menentukan folder, lalu mencari nama yang belum dipakai. File kedua menjadi `nama (1).pdf`. Nama milik unduhan yang masih berjalan juga dihitung.
3. File langsung disimpan dengan `setSavePath`. Kalau kamu memilih "Simpan Gambar Sebagai…" atau menyalakan tanya lokasi, dialog simpan muncul.
4. Kemajuan diterima dari event `updated`. Panel dan toolbar diberi tahu paling sering setiap 250 ms.
5. Setelah selesai, muncul notifikasi. Klik notifikasi menunjukkan filenya di folder.

Daftarnya disimpan di `downloads.json`, paling banyak 300 catatan. Unduhan privat tetap tampil selama Cell terbuka, tetapi tidak ditulis ke file itu.

Ikon di toolbar menunjukkan lingkaran kemajuan. Titik di ikon berarti ada unduhan yang selesai sejak panel terakhir dibuka. Panel ditutup saat kamu mengeklik di luar, kecuali dalam 1,5 detik setelah menekan tombol di panel, karena membuka file atau Finder mengambil fokus.

Membuka file yang bisa menjalankan program akan ditanya dulu. Penjelasannya ada di [Privasi dan keamanan](privasi-keamanan.md).

### Batasan

- Kalau folder pilihanmu tidak ditemukan, misalnya disk eksternal dicabut, Cell memakai folder Downloads.
- Menghapus catatan dari daftar tidak menghapus file yang sudah selesai.

**Kode:** [downloads.js](../src/main/downloads.js), [downloads-panel.js](../src/main/downloads-panel.js), [renderer/downloads.js](../src/renderer/downloads.js)

## Jeda dan lanjutkan unduhan

**Bawaan:** selalu tersedia di panel unduhan.

Menghentikan unduhan sementara, atau melanjutkan yang terputus, bahkan setelah Cell ditutup dan dibuka lagi.

### Cara kerja

Selama Cell terbuka, Cell memakai `pause()` dan `resume()` milik Electron. Koneksi yang putus juga dilanjutkan dengan `resume()`.

Kalau Cell ditutup di tengah unduhan:

1. Pada event `will-quit`, unduhan dijeda. File setengah jadinya diberi nama kedua berakhiran `.cellpart` lewat *hard link*, yaitu nama lain untuk isi file yang sama. Di disk yang tidak mendukungnya, misalnya exFAT, file diganti namanya.
2. Posisi terakhir, alamat, dan tanda versi file dari server (`ETag` dan `Last-Modified`) dicatat di `downloads.json`.
3. Saat kamu menekan lanjut, namanya dikembalikan dan `session.createInterruptedDownload` meminta sisanya dari posisi itu.
4. Server memeriksa tanda versinya. Kalau file di server sudah berganti, unduhan dimulai dari nol.

### Kenapa begini

Electron menghapus file yang belum selesai saat aplikasi ditutup. Nama kedua membuat isinya tetap ada.

### Batasan

- Unduhan privat tidak bisa dilanjutkan setelah Cell ditutup.
- Unduhan yang ukuran totalnya tidak diketahui juga tidak bisa dilanjutkan.
- Setelah Cell crash, unduhan diulang dari awal, karena langkah penyimpanan tadi tidak sempat berjalan. Pengecualiannya unduhan yang dipecah, lihat di bawah.
- Kalau "Daftar unduhan" dipilih untuk dihapus saat Cell ditutup, sisa unduhan tidak disimpan.
- Menghapus unduhan dari daftar ikut menghapus file `.cellpart`-nya.

**Kode:** [downloads.js](../src/main/downloads.js)

## Percepat unduhan besar

**Bawaan:** mati (`downloadSplit: false`). Nyalakan di Pengaturan → Umum → Download.

File di atas 10 MB dipecah menjadi 4 bagian yang diunduh bersamaan. Hasilnya terasa kalau server membatasi kecepatan tiap koneksi. Kalau internetnya sendiri yang sudah penuh, kecepatannya sama saja.

### Cara kerja

1. Unduhan dimulai dengan cara biasa. Sambil jalan, Cell meminta 1 byte dari file yang sama untuk memastikan server mendukung permintaan sebagian (`Range`), dan ukuran serta tanda versinya cocok.
2. Kalau cocok, unduhan biasa dihentikan dan diganti 4 permintaan. Kalau tidak, unduhan biasa diteruskan.
3. Tiap bagian ditulis langsung ke tempatnya di satu file `.cellpart`, jadi tidak ada penggabungan di akhir.
4. Pekerja yang selesai duluan mengambil separuh sisa bagian terpanjang.
5. Posisi tiap bagian dicatat di `downloads.json` setiap beberapa detik, jadi unduhan bisa dilanjutkan juga setelah Cell crash.

Di panel unduhan, bilah progresnya terisi di beberapa tempat sekaligus, dengan keterangan seperti `4 bagian · 8,2 MB/dtk`. Kecepatan dan sisa waktu juga tampil untuk unduhan biasa.

Permintaannya lewat session tab asalnya, sehingga cookie, proxy, DNS aman, dan pemeriksaan sertifikat tetap sama.

### Kalau server bermasalah

- **Menolak koneksi tambahan:** pekerja yang ditolak mundur, bagiannya diteruskan yang lain.
- **Koneksi putus:** bagian itu dilanjutkan dari posisi terakhirnya, sampai 5 kali percobaan tanpa kemajuan.
- **File di server berganti di tengah jalan:** diulang dari awal dengan cara biasa, supaya isinya tidak tercampur.

### Batasan

- Hanya 4 bagian, karena HTTP/1.1 membatasi 6 koneksi per server dan halamannya juga membutuhkannya.
- Unduhan dari formulir (POST) biasanya tidak bisa dipecah.
- Unduhan dari tab privat dipecah juga, tapi tidak bisa dilanjutkan setelah Cell ditutup.

**Kode:** [split-download.js](../src/main/split-download.js), [net-stream.js](../src/main/net-stream.js), [downloads.js](../src/main/downloads.js)

## Unduh video dari halaman

**Bawaan:** mati (`videoGrab: false`). Nyalakan di Pengaturan → Umum → Download.

Kalau halaman memutar video yang bisa diunduh, ikon video muncul di toolbar. Klik untuk memilih kualitasnya. Hasilnya masuk ke daftar unduhan. Bisa juga dari ⌘K.

### Cara kerja

1. Cell memperhatikan jawaban server untuk halaman itu dan mencatat alamat video: file langsung (MP4, WebM), serta daftar potongan HLS (`.m3u8`) dan DASH (`.mpd`). Catatannya hanya di memori, dan hilang saat halaman berganti.
2. File langsung diunduh seperti unduhan biasa, termasuk dipecah kalau fitur itu menyala.
3. Untuk HLS dan DASH, potongannya diunduh 4 sekaligus dan ditulis menurut urutannya. Enkripsi AES-128 biasa dibuka dengan kunci yang memang dibagikan server ke setiap penonton.
   Kalau ada beberapa jenis video dengan tinggi yang sama, H.264 dan AAC didahulukan karena paling luas didukung pemutar video.
   Posisinya dicatat setiap beberapa detik, jadi unduhan bisa dilanjutkan setelah Cell ditutup atau crash. Daftar potongannya dibaca lagi lebih dulu, karena alamat lama bisa sudah kedaluwarsa. Kalau isinya ternyata berbeda, unduhan diulang dari awal.
4. Potongan disusun jadi satu MP4 di thread terpisah memakai [Mediabunny](https://mediabunny.dev) (MPL-2.0). Gambar dan suara disalin apa adanya, jadi kualitasnya tidak turun. Suara yang datang terpisah digabung di sini.

### Batasan

- YouTube tidak didukung: alamat videonya sengaja diacak, dan ketentuannya melarang unduhan seperti ini.
- Video yang dilindungi DRM dan siaran langsung ditolak.
- Unduhan dari tab privat tidak bisa dilanjutkan setelah Cell ditutup.
- Selama disusun, dibutuhkan ruang disk sekitar dua kali ukuran videonya.

**Kode:** [video-grab.js](../src/main/video-grab.js), [hls.js](../src/main/hls.js), [dash.js](../src/main/dash.js), [media-mux.js](../src/main/media-mux.js)

## Antrean dan batas kecepatan

**Bawaan:** tanpa batas (`downloadMax: 0`, `downloadLimit: 0`). Atur di Pengaturan → Umum → Download.

- **Unduhan bersamaan:** 1, 2, 3, atau 5. Yang lain menunggu giliran, dan jalan sendiri begitu ada yang selesai, dijeda, atau terputus. Tombol lanjut di panel memulainya sekarang juga, di luar antrean.
- **Batas kecepatan:** dibagi oleh semua unduhan. Cell membaca data lebih lambat, sehingga server ikut mengirim lebih lambat.

### Batasan

- Batas kecepatan memakai cara yang sama dengan unduhan dipecah, jadi tidak berlaku untuk server yang tidak mendukung permintaan sebagian, dan file di bawah 1 MB.
- Unduhan yang masih menunggu saat Cell ditutup perlu diulang dengan tombol ulangi.

**Kode:** [downloads.js](../src/main/downloads.js), [net-stream.js](../src/main/net-stream.js)

## Progres di Dock

**Bawaan:** selalu menyala selama ada unduhan berjalan.

Menampilkan kemajuan semua unduhan di ikon Cell pada Dock, atau di taskbar pada Windows.

Di macOS, Cell menggambar bilahnya sendiri: piksel ikon 256 × 256 disalin, bilah digambar di atasnya, lalu hasilnya dipasang dengan `app.dock.setIcon`. Bilah bawaan Electron (`setProgressBar`) tidak muncul di sana. Di sistem lain `setProgressBar` yang dipakai. Ikon hanya digambar ulang kalau persentasenya berubah.

Unduhan yang dijeda tidak dihitung. Unduhan yang ukurannya tidak diketahui tidak menampilkan bilah di macOS, sedangkan di Windows tampil sebagai bilah tanpa angka.

**Kode:** [dock-progress.js](../src/main/dock-progress.js)

## Folder per jenis berkas

**Bawaan:** mati (`downloadByType`). Nyalakan di Pengaturan → Umum → Unduhan.

Memasukkan gambar, dokumen, video, dan audio ke foldernya masing-masing.

| Jenis | Folder bawaan |
|---|---|
| Gambar | Pictures |
| Dokumen | Documents |
| Video | Movies (macOS) atau Videos |
| Audio | Music |
| Arsip | folder unduhan biasa |

Setiap folder bisa diganti (`downloadFolders`). Jenis ditentukan dari akhiran nama file, karena lebih bisa dipercaya daripada jenis yang disebut server. Jenis dari server hanya dipakai kalau namanya tidak punya akhiran. Kalau folder tujuannya tidak ada atau tidak bisa ditulisi, folder unduhan biasa yang dipakai.

Aturan ini berlaku untuk unduhan dan [Unduh semua gambar](#unduh-semua-gambar). Screenshot dan halaman offline tetap ke folder unduhan biasa.

**Kode:** [downloads.js](../src/main/downloads.js) (`KINDS`, `dirFor`)

## Mesin pencari

**Bawaan:** Brave Search (`searchEngine: 'brave'`). Ganti di Pengaturan → Umum → Pencarian.

Menentukan tempat mencari kata yang kamu ketik. Pilihannya Brave Search, DuckDuckGo, Startpage, Google, atau mesin pencarimu sendiri.

### Cara kerja

Fungsi `toUrl` membaca isi kolom alamat secara berurutan:

1. Diawali `https:`, `file:`, `cell:`, dan sejenisnya: dibuka apa adanya.
2. Tanpa spasi dan berupa alamat lokal, misalnya `localhost` atau `192.168.…`: dibuka dengan `http://`.
3. Tanpa spasi dan berbentuk domain atau alamat IP: dibuka dengan `https://`.
4. Selain itu: dicari di mesin pencari.

Untuk menambah mesin pencari, pilih "Tambah mesin pencari…" di daftar itu, lalu isi nama dan alamatnya. Tulis `%s` di tempat kata yang dicari, misalnya `https://www.ecosia.org/search?q=%s`. Mesin itu langsung dipakai dan disimpan di `customEngines`. Kalau dihapus saat sedang dipakai, Cell kembali ke Brave Search.

Teks yang diblok di halaman juga bisa dicari lewat klik kanan. Hasilnya terbuka di tab baru, dan tetap privat kalau tab asalnya privat.

### Kenapa begini

DuckDuckGo diblokir penyedia internet di Indonesia, sehingga bawaannya Brave Search. Kalau kamu memilih DuckDuckGo saat DNS aman mati, Cell menyalakan DNS aman ke mode Otomatis. Kamu tetap bisa mematikannya lagi.

### Batasan

Hanya mesin yang menerima kata pencarian di alamatnya yang bisa ditambahkan. Untuk mencari di situs tertentu tanpa mengganti pilihan utama, pakai [Kata kunci pencarian](#kata-kunci-pencarian).

**Kode:** [settings.js](../src/main/settings.js) (`SEARCH_ENGINES`, `engine`, `toUrl`), [search-keywords.js](../src/main/search-keywords.js) (`putEngine`), [suggest-panel.js](../src/main/suggest-panel.js)

## Tempel dan buka

**Bawaan:** selalu tersedia, lewat klik kanan kolom alamat, menu Tampilan, atau ⌘K. Belum punya shortcut bawaan.

Membuka alamat di clipboard, atau mencarinya kalau isinya teks biasa.

Teks dirapikan dulu oleh `pasteText`. Alamat yang terpotong beberapa baris disambung lagi. Kalau ada beberapa alamat, yang pertama dipakai. Teks lain digabung menjadi satu baris, paling panjang 4.000 huruf. Setelah itu teks diperlakukan seperti ketikan biasa. Nama menunya menyesuaikan: "Tempel & Buka" untuk alamat, "Tempel & Cari" untuk teks.

**Kode:** [grab-tools.js](../src/main/grab-tools.js)

## Hitung di kolom alamat

**Bawaan:** menyala (`addressCalc`). Matikan di Pengaturan → Umum → Pencarian.

Menampilkan hasil hitungan saat kamu mengetik, misalnya `250000*12`. Enter menyalin hasilnya.

### Cara kerja

1. Setiap ketikan diperiksa oleh `calc.evaluate` di komputermu, tanpa internet.
2. Teks dipecah menjadi angka dan tanda, lalu dihitung sesuai urutan matematika: kurung, pangkat, kali dan bagi, lalu tambah dan kurang.
3. Angka dibaca menurut bahasa tampilan. Dalam bahasa Indonesia, `1.500` berarti seribu lima ratus dan `2,5` berarti dua setengah.
4. Persen setelah tambah atau kurang dihitung dari angka di depannya. Jadi `200.000-10%` menghasilkan 180.000.

Tanda yang dikenal: `+ - × ÷ ^ %`, kurung, serta `*`, `x`, `/`, dan `:`.

### Kenapa begini

- Penghitungnya ditulis sendiri dan hanya mengenal angka dan tanda, jadi ketikan tidak pernah dijalankan sebagai kode.
- Tanggal, jam, dan nomor telepon dikenali dan tidak dihitung.
- Teks seperti `24/7` lebih mungkin sebuah pencarian. Hasilnya tetap tampil, tetapi bukan pilihan pertama.

### Batasan

Tidak ada fungsi seperti akar atau sinus. Teks lebih dari 200 huruf tidak dihitung.

**Kode:** [calc.js](../src/main/calc.js), [suggest-panel.js](../src/main/suggest-panel.js)

## Kata kunci pencarian

**Bawaan:** mati (`searchKeywords`). Nyalakan di Pengaturan → Umum → Pencarian.

Mencari langsung di sebuah situs. `yt kucing` membuka hasil pencarian YouTube.

| Kata | Situs |
|---|---|
| `yt` | YouTube |
| `tp` | Tokopedia |
| `sh` | Shopee |
| `wk` | Wikipedia |
| `mp` | Google Maps |
| `gh` | GitHub |

### Cara kerja

Kata pertama dicocokkan dengan daftar. Kalau cocok, sisanya dimasukkan ke tempat `%s` di alamat situs itu. Ini berlaku di kolom alamat dan di ⌘K. Pencarian biasa tetap ditawarkan sebagai saran.

Kamu bisa menambah sampai 100 kata kunci sendiri (`searchKeywordList`). Kata kuncinya paling panjang 12 huruf, tanpa spasi, dan tidak boleh kembar. Alamatnya harus `http` atau `https` dan berisi `%s`.

### Batasan

Kata kunci tanpa kata lain, misalnya hanya `yt`, tetap menjadi pencarian biasa.

**Kode:** [search-keywords.js](../src/main/search-keywords.js)

## Kirim ke HP lewat QR

**Bawaan:** menyala. Matikan di Pengaturan → Tab & Jendela (`qrShare`).

Menampilkan kode QR alamat halaman atau tautan untuk dipindai kamera HP.

Kode dibuat di komputermu dengan paket `qrcode-generator` (tingkat koreksi M), lalu digambar di canvas. Warnanya selalu hitam di atas putih supaya mudah dipindai. Kalau pembersih tautan menyala, parameter pelacak dibuang dulu. Panel bisa dibuka dari menu Tampilan, klik kanan halaman atau tautan, dan ⌘K.

Hanya alamat `http` dan `https` yang bisa. Alamat yang terlalu panjang menampilkan pesan. Yang terkirim hanya alamatnya, jadi HP tetap perlu login sendiri.

**Kode:** [qr-panel.js](../src/main/qr-panel.js), [renderer/qr.js](../src/renderer/qr.js)

## Login HTTP

**Bawaan:** selalu menyala.

Menampilkan kotak nama pengguna dan kata sandi untuk router, NAS, situs kantor, atau proxy yang memintanya.

### Cara kerja

1. Electron memberi tahu lewat event `login` pada `app`.
2. Cell membuka jendela kecil yang menempel di jendela asalnya. Kalau ada beberapa pertanyaan, jendelanya muncul bergantian.
3. Jawabannya diteruskan ke Electron. Cell tidak menyimpannya.

Kalau kamu membatalkan, permintaan yang sama tidak muncul lagi sampai halamannya berpindah. Jendela ditutup sendiri kalau tabnya ditutup atau jendela privatnya dikunci. Situs tanpa HTTPS diberi peringatan bahwa kata sandinya bisa terbaca pihak lain di jaringan.

### Kenapa begini

Gambar atau bingkai dari situs lain tidak boleh memunculkan kotak login, karena cara ini umum dipakai untuk mencuri kata sandi. Permintaan seperti itu dibatalkan diam-diam.

**Kode:** [page-prompts.js](../src/main/page-prompts.js), [ask.js](../src/main/ask.js), [renderer/ask.js](../src/renderer/ask.js)

## Berbagi layar

**Bawaan:** tersedia. Setiap situs harus diberi izin "Rekam layar" dulu.

Membagikan layar atau jendela ke situs, misalnya saat rapat video.

### Cara kerja

1. Situs memanggil `getDisplayMedia`, dan Cell menanyakan izin situsnya.
2. Di macOS 15 ke atas, pemilih bawaan sistem yang tampil (`useSystemPicker`).
3. Di sistem lain, `desktopCapturer` mengambil daftar layar dan jendela beserta gambar kecilnya. Kamu memilih satu di jendela tanya milik Cell.
4. Pilihanmu diserahkan ke situs lewat `setDisplayMediaRequestHandler`.

Kalau macOS belum mengizinkan Cell merekam layar, pemilih milik Cell diganti pesan dengan tombol ke Pengaturan Mac.

### Batasan

Pemilih milik Cell hanya membagikan gambar, tanpa suara komputer. Tanda kamera dan mikrofon di tab belum mencakup berbagi layar.

**Kode:** [page-prompts.js](../src/main/page-prompts.js), [ask.js](../src/main/ask.js), [privacy.js](../src/main/privacy.js)

## Catatan per situs

**Bawaan:** mati (`siteNotes`). Nyalakan di Pengaturan → Tab & Jendela.

Menyimpan satu catatan untuk setiap situs. Ikonnya ada di kolom alamat, dan bertanda kalau sudah ada isinya.

### Cara kerja

- Kunci catatannya adalah nama situs tanpa `www.`. Jadi semua halaman di situs itu berbagi satu catatan, sedangkan subdomain punya catatan sendiri.
- Ketikan dikirim ke proses utama 400 ms setelah kamu berhenti mengetik, dan juga saat panel ditutup. Setelah itu ditulis ke `site-notes.json`.
- Catatan yang dikosongkan otomatis dihapus. Panjangnya paling banyak 20.000 huruf.
- Panel bisa digeser. Posisinya disimpan sebagai jarak dari kanan dan atas, sehingga tetap menempel saat ukuran jendela berubah.

Daftar catatan bisa dilihat dan dihapus di Pengaturan. Catatan ikut dalam backup.

### Batasan

Tidak tersedia di tab privat. Isinya disimpan sebagai teks biasa tanpa enkripsi, jadi jangan dipakai untuk kata sandi.

**Kode:** [site-notes.js](../src/main/site-notes.js), [notes-panel.js](../src/main/notes-panel.js), [renderer/notes.js](../src/renderer/notes.js)

## Rem situs

**Bawaan:** mati (`siteLimits`). Nyalakan di Pengaturan → Tab & Jendela → Rem Situs.

Membatasi menit per hari atau jam buka untuk situs yang mengganggu.

### Cara kerja

Setiap situs punya batas menit (0 sampai 180) dan jam blokir dengan pilihan hari. Situs baru mendapat batas 30 menit tanpa jam blokir. Jam blokir boleh melewati tengah malam.

**Menghitung waktu.** Pemantau berjalan setiap 5 detik, dan hanya kalau fiturnya menyala dan daftarnya berisi. Waktu bertambah kalau semua ini terpenuhi:

- Jendela Cell sedang fokus dan tidak terkunci.
- Halaman situs itu sedang aktif, atau sedang dibuka di jendela intip.
- Komputer disentuh dalam 120 detik terakhir, atau halamannya sedang berbunyi.

Yang disimpan di `site-limits.json` hanya jumlah detik per situs hari ini dan pemakaian tombol tambahan.

**Memblokir.** Ada dua lapis:

1. Halaman yang baru dibuka dibatalkan di `webRequest.onBeforeRequest` sebelum dimuat.
2. Halaman yang sedang tampil diganti halaman "Waktu habis" pada pemeriksaan berikutnya.

Satu menit sebelum habis, muncul pesan di atas halaman. Halaman "Waktu habis" punya tombol "+5 menit", sekali sehari per situs. Begitu situsnya boleh dibuka lagi, halamannya dimuat kembali.

### Kenapa begini

- Kalau ada beberapa aturan yang cocok, yang paling spesifik dipakai. Aturan `music.youtube.com` menang atas `youtube.com`.
- Satu pemeriksaan menambah paling banyak 10 detik. Jadi waktu komputer tidur tidak ikut dihitung.
- Kalau kamu memilih tetap di halaman karena ada perubahan yang belum disimpan, Cell menunggu satu menit sebelum mencoba lagi.

### Batasan

Ini pengingat untuk diri sendiri, bukan kunci: batasnya bisa diubah di Pengaturan kapan saja. Aturan ini juga berlaku di tab privat. Situs yang ditanam di halaman lain tidak dihitung.

**Kode:** [site-limits.js](../src/main/site-limits.js), [adblock.js](../src/main/adblock.js), [tabs.js](../src/main/tabs.js)

## Macro

**Bawaan:** mati (`macros`). Nyalakan di Pengaturan → Macro.

Merekam klik dan ketikan di satu tab, lalu mengulanginya. Bisa juga diulang untuk setiap baris file CSV.

### Cara kerja

**Merekam**

1. Skrip perekam dimasukkan ke tab itu di dunia terisolasi nomor 1003, yang tidak terlihat oleh skrip situs. Skrip dimasukkan lagi setiap kali halaman berpindah.
2. Skrip mencatat klik, isian kolom, dan tombol Enter. Hanya tindakan asli pengguna yang dihitung (`isTrusted`).
3. Tiap elemen diberi alamat berupa *selector* CSS, yaitu cara menunjuk elemen di halaman. Yang dicoba berurutan: `id`, atribut seperti `name` dan `aria-label`, lalu urutannya di halaman.
4. Setiap langkah langsung dikirim ke proses utama lewat `console.debug` dengan kode acak yang baru untuk tiap rekaman.

Hasilnya disimpan di `macros.json`.

| Langkah | Isi |
|---|---|
| Buka | alamat halaman |
| Klik | elemen dan tulisannya |
| Ketik | elemen dan isinya |
| Tekan Enter | elemen |
| Jeda | lama menunggu, 100 ms sampai 60 detik, ditambah dari Pengaturan |
| Ambil ke CSV | elemen dan nama kolom, lewat klik kanan saat merekam |

**Memutar**

1. Untuk setiap langkah, Cell menunggu elemennya muncul, dengan 40 percobaan berjarak 250 ms (sekitar 10 detik).
2. Kalau selector tidak cocok, tombol atau tautan dengan tulisan yang sama dicari.
3. Isian dipasang langsung ke kolomnya, lalu event `input` dan `change` dikirim supaya situs menyadarinya.
4. Enter dikirim sebagai tombol sungguhan lewat `sendInputEvent`.
5. Setelah itu Cell menunggu 350 ms dan menunggu halaman selesai dimuat, paling lama 20 detik.

Captcha yang terlihat membuat macro dijeda. Selesaikan captchanya, lalu klik tombol di toolbar untuk melanjutkan.

**Mengulang dengan CSV.** Tulis `{{nama_kolom}}` di isi langkah Ketik atau Buka. Setiap baris CSV menjadi satu putaran, dan `{{nama_kolom}}` diganti isinya. File paling besar 20 MB. Pemisah koma atau titik koma dikenali otomatis. Jeda antarbaris bisa diatur sampai 600 detik. Baris yang gagal dilewati dan bisa disimpan sebagai CSV baru untuk diulang.

**Impor dan ekspor.** Macro bisa dibagikan sebagai file `.json`. Saat diimpor, hanya bentuk langkah yang dikenal yang diterima, dan alamatnya harus `http`, `https`, atau `{{kolom}}`.

### Kenapa begini

- Langkah dikirim seketika supaya tidak hilang saat klik membuat halaman berpindah.
- Kode acak mencegah situs menyisipkan langkah palsu ke rekaman.
- Isi kolom kata sandi tidak direkam, dan tidak ikut diekspor atau dibackup.
- Selama fitur ini mati, tidak ada skrip, timer, atau menu tambahan.

### Batasan

- Kata sandi yang kamu isi sendiri di langkah macro lewat Pengaturan tersimpan di `macros.json` tanpa enkripsi.
- Elemen di dalam iframe belum bisa direkam atau diputar.
- Tab privat tidak bisa direkam.
- Hanya satu macro yang bisa direkam atau diputar pada satu waktu.
- Macro bisa gagal kalau susunan halaman situsnya berubah.
- Hasil putaran terakhir hanya ada di memori. Simpan sebelum Cell ditutup.
- CSV hasil macro selalu memakai koma. Isi dari situs dilindungi dari rumus Excel seperti di [Simpan tabel ke CSV](#simpan-tabel-ke-csv), tetapi CSV berisi baris yang gagal tidak, supaya bisa diputar ulang apa adanya.
- Menutup tab yang sedang memutar macro menghentikan macronya.

**Kode:** [macros.js](../src/main/macros.js), [settings-page.js](../src/main/settings-page.js), [renderer/settings.js](../src/renderer/settings.js), [toolbar.js](../src/renderer/toolbar.js)

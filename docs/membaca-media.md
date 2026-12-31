# Membaca, media, dan tampilan halaman

Halaman ini menjelaskan fitur yang membantu kamu membaca, memutar media, dan mengubah tampilan halaman web. Istilah umum seperti proses utama, IPC, preload, dan dunia terpisah dijelaskan di [daftar isi](README.md#gambaran-umum).

Kembali ke [daftar isi](README.md).

**Membaca**

- [Mode baca](#mode-baca)
- [Stabilo](#stabilo)
- [Bacakan halaman](#bacakan-halaman)
- [Lanjut membaca](#lanjut-membaca)
- [Daftar baca](#daftar-baca)
- [Cari di halaman](#cari-di-halaman)
- [Zoom per situs](#zoom-per-situs)
- [Cetak dan simpan PDF](#cetak-dan-simpan-pdf)

**Media**

- [Picture-in-Picture](#picture-in-picture)
- [Blokir putar otomatis](#blokir-putar-otomatis)

**Isi halaman**

- [Izinkan klik kanan dan salin](#izinkan-klik-kanan-dan-salin)
- [Versi arsip](#versi-arsip)
- [Pulihkan tulisan yang belum terkirim](#pulihkan-tulisan-yang-belum-terkirim)
- [Tampilan JSON rapi](#tampilan-json-rapi)
- [Poles](#poles)

## Mode baca

**Bawaan:** selalu tersedia, tanpa pengaturan untuk mematikannya. Buka lewat ikon buku di kolom alamat, menu Tampilan, ⌘K, atau ⌥⌘R.

Menampilkan artikel tanpa iklan, menu, dan elemen lain di sekitarnya.

### Cara kerja

1. Setelah halaman selesai dimuat (`did-stop-loading`), Cell menjalankan `isProbablyReaderable` dari paket `@mozilla/readability`. Fungsi ini memperkirakan apakah halaman berupa artikel. Kalau ya, ikon buku muncul.
2. Saat mode baca dibuka, `Readability` mengambil isi artikel dari salinan dokumen. Halaman aslinya tidak diubah. Skripnya berjalan di dunia terpisah nomor 1004.
3. Hasilnya dibersihkan. Skrip, iframe, formulir, tombol, atribut `on…` (kode yang jalan saat diklik), dan alamat `javascript:` dibuang.
4. `buildHtml` menyusun halaman baru, lalu Cell membukanya sebagai alamat `data:`, yaitu alamat yang berisi halaman itu sendiri. Kolom alamat tetap menunjukkan alamat artikel aslinya.
5. Lama baca dihitung dari jumlah kata dibagi 220 per menit, paling sedikit 1 menit.
6. Tombol di bilah atas mengirim event DOM `cell-reader`. Preload meneruskannya ke proses utama lewat pesan `page:reader`.

Ukuran huruf bisa 14 sampai 30 piksel (bawaan 19). Hurufnya Serif atau Sans, dan temanya terang, sepia, atau gelap. Pilihanmu disimpan di `readerPrefs` dan berlaku untuk semua artikel.

Untuk keluar, tekan Esc, klik tombol keluar, atau pakai ⌥⌘R lagi. Cell kembali satu langkah di riwayat tab, atau memuat alamat aslinya kalau tidak ada riwayat.

### Kenapa begini

- Skrip dijalankan di dunia terpisah supaya situs tidak bisa mengganggunya.
- Hasil Readability diminta sebagai elemen, bukan teks HTML. Situs yang memakai Trusted Types (aturan browser yang melarang teks diubah menjadi HTML) akan menolak cara teks. Kalau percobaan pertama gagal, bagian `noscript` dibuang lalu dicoba sekali lagi.

### Batasan

- Kalau artikel tidak ditemukan, shortcut dan menunya tidak melakukan apa-apa dan tidak menampilkan pesan.
- Ikon buku hanya perkiraan. Ikon bisa tidak muncul di artikel, atau muncul di halaman lain.
- Isi yang belum dimuat saat mode baca dibuka tidak ikut diambil.

**Kode:** [reader.js](../src/main/reader.js), [tabs.js](../src/main/tabs.js) (`toggleReader`), [preload/page.js](../src/preload/page.js)

## Stabilo

**Bawaan:** mati (`highlights`). Nyalakan di Pengaturan → Tab & Jendela → Membaca.

Menandai teks dengan warna kuning, hijau, biru, atau pink. Tandanya muncul lagi saat halaman dibuka kembali.

### Cara kerja

Menandai:

1. Kamu memblok teks, klik kanan, lalu memilih Stabilo dan warnanya.
2. Skrip di halaman menyusun seluruh teks halaman dengan spasi yang dirapatkan, sambil mencatat letak setiap huruf.
3. Yang disimpan adalah teksnya, 40 huruf sebelum dan sesudahnya, serta urutan kemunculannya. Satu tanda paling panjang 5.000 huruf.
4. Data ditulis ke `highlights.json`, dikelompokkan per alamat halaman. Parameter pelacak dan bagian `#` dibuang dari alamat itu, kecuali `#/` dan `#!` yang dipakai aplikasi web sebagai alamat halaman.

Menampilkan kembali:

1. Pada `dom-ready` (isi halaman siap), Cell memeriksa apakah alamat itu punya tanda. Halaman tanpa tanda tidak disentuh.
2. Teksnya dicari lagi. Kalau muncul beberapa kali, dipilih yang teks sekitarnya paling mirip. Kalau nilainya sama, dipakai urutan kemunculannya.
3. Warnanya digambar dengan CSS Custom Highlight API (`CSS.highlights` dan `::highlight()`), yaitu cara mewarnai teks tanpa menambah elemen.
4. Kalau ada tanda yang belum ditemukan, perubahan halaman dipantau dengan `MutationObserver` selama 15 detik. Ini untuk isi yang datang belakangan.

Untuk menghapus, klik kanan tandanya lalu pilih Hapus Stabilo Ini. Daftar tanda juga ada di Pengaturan, paling banyak 200 halaman yang terbaru. Stabilo ikut masuk ke file backup.

### Kenapa begini

CSS Custom Highlight API dipilih karena hanya mewarnai. Isi halaman (DOM) tidak berubah.

### Batasan

- Tidak tersedia di tab privat.
- Tanda tidak muncul kalau kalimatnya sudah diubah situs. Datanya tetap tersimpan.
- Teks di dalam iframe dan shadow DOM tidak ikut dicari.
- Menghapus riwayat tidak menghapus stabilo.

**Kode:** [highlights.js](../src/main/highlights.js), [page-tools.js](../src/main/page-tools.js), [menu.js](../src/main/menu.js)

## Bacakan halaman

**Bawaan:** mati (`readAloud`). Nyalakan di Pengaturan → Tab & Jendela → Membaca. Kecepatan bawaannya 1× (`readAloudRate`).

Membacakan artikel atau teks yang diblok dengan suara bawaan komputer, tanpa internet.

### Cara kerja

1. Mulai lewat klik kanan, ⌘K, atau tombol Bacakan di mode baca. Memakai perintah yang sama saat sedang membacakan akan menghentikannya.
2. Sumber teksnya dipilih berurutan:
   - teks yang diblok, kalau ada;
   - isi halaman mode baca, kalau sedang dibuka;
   - selain itu, artikel yang diambil dengan Readability seperti di mode baca.
3. Bahasa ditebak dengan menghitung kata umum, misalnya "yang" dan "dengan" untuk Indonesia, atau "the" dan "of" untuk Inggris. Kalau jumlahnya sama, dipakai atribut `lang` halaman.
4. `Intl.Segmenter` memecah teks menjadi kalimat. Setiap kalimat dibacakan dengan `speechSynthesis`, fitur suara bawaan browser.
5. Hanya suara yang ada di perangkat (`localService`) yang dipakai. Suara bernama Premium atau Enhanced didahulukan.
6. Bilah kontrol di bawah halaman berisi kalimat sebelumnya, jeda, kalimat berikutnya, kecepatan (0,8× sampai 2×), dan berhenti.

Di mode baca, kalimat yang sedang dibacakan ditandai kuning dan halaman bergulir mengikutinya. Hanya satu tab yang membacakan pada satu waktu.

### Kenapa begini

- Bahasa dihitung dari kata karena atribut `lang` situs sering salah.
- Jeda menghentikan suara, lalu mengulang kalimat itu saat dilanjutkan. Fungsi `pause()` bawaan tidak bisa diandalkan di semua suara.
- Saat jendela privat dikunci, pembacaan dihentikan secara khusus karena Chromium tidak ikut membisukan suara ini.

### Batasan

- Tanda kalimat hanya ada di mode baca, dan tidak dipakai saat membacakan teks yang diblok.
- Kalau suara untuk bahasanya belum terpasang, Cell menampilkan petunjuk memasangnya.
- Halaman yang bukan artikel perlu diblok dulu teksnya.
- Memulai pembacaan dihitung sebagai klik di halaman, jadi juga membuka [blokir putar otomatis](#blokir-putar-otomatis).

**Kode:** [read-aloud.js](../src/main/read-aloud.js), [page-tools.js](../src/main/page-tools.js)

## Lanjut membaca

**Bawaan:** mati (`resumeReading`). Nyalakan di Pengaturan → Tab & Jendela → Membaca → Lanjut dari posisi terakhir.

Membuka artikel panjang di tempat terakhir kamu membaca.

### Cara kerja

Mengingat:

1. Posisi dicatat 400 milidetik setelah kamu berhenti menggulir.
2. Yang disimpan adalah 80 huruf pertama paragraf yang terlihat, jaraknya dari atas layar, dan persentase posisi halaman.
3. Posisi tidak diingat kalau halamannya lebih pendek dari 3 layar, kamu baru mulai membaca, atau kamu sudah hampir di akhir. Catatan lamanya dihapus.
4. Data masuk ke `reading-spots.json`, paling banyak 500 halaman. Catatan yang lebih tua dari 90 hari tidak dipakai.

Melanjutkan:

1. Cell mencari paragraf yang sama dan menggulir ke sana. Kalau tidak ketemu, dipakai persentasenya.
2. Setelah semua gambar dimuat, posisinya disesuaikan sekali lagi, kecuali kamu sudah menyentuh halaman.
3. Pesan dengan tombol "Dari awal" muncul selama 6 detik.

### Kenapa begini

- Posisi baru tidak dipaksakan saat halaman dimuat ulang atau dibuka dengan tombol Kembali, karena Chromium sudah mengaturnya.
- Halaman depan situs tidak diingat karena isinya selalu berganti.
- Posisi disesuaikan lagi setelah dimuat karena gambar di atasnya bisa mengubah tinggi halaman.

### Batasan

- Halaman baru dipantau kalau dikenali sebagai artikel, dengan pemeriksaan yang sama seperti ikon mode baca.
- Tidak berlaku di tab privat, di mode baca, dan untuk alamat yang mengandung `#`.
- Catatan terhapus kalau seluruh riwayat dihapus. Menghapus satu entri riwayat tidak menghapus catatan posisinya.

**Kode:** [reading-spots.js](../src/main/reading-spots.js), [page-tools.js](../src/main/page-tools.js) (`resumeReading`)

## Daftar baca

**Bawaan:** mati (`readingList`). Nyalakan di Pengaturan → Tab Baru → Widget, atau dari panel pengaturan di halaman tab baru.

Menyimpan halaman untuk dibaca nanti, terpisah dari markah.

### Cara kerja

1. Simpan lewat ⇧⌘D, ⌘K, atau klik kanan halaman maupun tautan. Hanya alamat `http` dan `https` yang diterima.
2. Judul, alamat, ikon, dan waktunya disimpan di `reading-list.json`. Notifikasi sistem muncul sebagai tanda berhasil.
3. Alamat yang sudah ada tidak digandakan. Entrinya naik ke atas dan ditandai belum dibaca.
4. Daftarnya tampil sebagai kartu yang bisa digeser di halaman tab baru, paling banyak 100 entri terbaru.
5. Membuka sebuah entri menandainya sudah dibaca. Kamu juga bisa mengubah tandanya atau menghapusnya.

Kalau daftar berubah, event `changed` mengirim pesan `nt:refresh` ke semua tab baru yang terbuka. Daftar baca ikut masuk ke file backup.

### Batasan

- Yang disimpan hanya alamatnya, bukan isinya. Halamannya tetap butuh internet.
- Tidak tersedia di tab privat, karena daftarnya disimpan di disk.

**Kode:** [reading-list.js](../src/main/reading-list.js), [newtab-page.js](../src/main/newtab-page.js), [widgets.js](../src/renderer/widgets.js)

## Cari di halaman

**Bawaan:** selalu tersedia lewat ⌘F.

Mencari teks di halaman yang sedang dibuka dan menandai semua hasilnya.

### Cara kerja

1. ⌘F menampilkan bilah kecil di kanan atas. Bilah ini lapisan terpisah di atas halaman, jadi tidak mengubah isi situs.
2. Pencarian berjalan 120 milidetik setelah kamu berhenti mengetik. Bilah mengirim pesan `find:query`, lalu proses utama memanggil `findInPage`, pencarian bawaan Chromium.
3. Jumlah hasil datang dari event `found-in-page` dan ditampilkan seperti `3/12`.
4. Enter atau ⌘G menuju hasil berikutnya. Tambahkan ⇧ untuk hasil sebelumnya.
5. Esc menutup bilah. Teks hasil terakhir tetap terblok karena dipakai `stopFindInPage('keepSelection')`.

Di halaman Pengaturan, ⌘F mengarah ke kotak pencarian milik Pengaturan. Hasil dari Cari di Semua Tab (⌥⌘F) juga membuka bilah ini dengan teks yang sudah terisi.

### Batasan

- Bilah tertutup saat kamu berpindah tab.
- Tidak ada pilihan huruf besar-kecil atau kata utuh.
- Halaman Cell selain Pengaturan tidak bisa dicari dengan bilah ini.

**Kode:** [find-bar.js](../src/main/find-bar.js), [find.js](../src/renderer/find.js), [preload/find.js](../src/preload/find.js)

## Zoom per situs

**Bawaan:** selalu aktif, dengan zoom 100% (`defaultZoom`). Ubah di Pengaturan → Tampilan → Zoom.

Mengingat ukuran tampilan untuk setiap situs.

### Cara kerja

1. ⌘+ dan ⌘− berpindah ke langkah berikutnya dari 17 langkah, antara 25% dan 500%. ⌘0 kembali ke zoom bawaan.
2. Cell memanggil `setZoomFactor`, lalu menyimpan angkanya di `siteZoom` per nama host tanpa `www.`. Zoom yang sama dengan bawaan tidak disimpan.
3. Setiap kali tab membuka alamat baru (`did-navigate`), zoom untuk host itu diterapkan.
4. Kalau zoom berbeda dari bawaan, persentasenya tampil di kolom alamat. Klik angkanya untuk kembali.

Zoom bawaan bisa dipilih dari 50% sampai 200%. Daftar situs yang punya zoom sendiri ada di bagian Pengaturan yang sama.

### Batasan

- Subdomain dihitung sebagai situs berbeda, misalnya `mail.contoh.com` dan `contoh.com`.
- Tab privat memakai zoom yang tersimpan, tetapi perubahannya tidak disimpan.
- Mengubah zoom bawaan atau menghapus zoom situs di Pengaturan baru terlihat setelah tab membuka alamat lagi.

**Kode:** [zoom.js](../src/main/zoom.js), [tabs.js](../src/main/tabs.js) (`zoomActive`)

## Cetak dan simpan PDF

**Bawaan:** selalu tersedia lewat ⌘P, menu ☰, klik kanan, atau ⌘K.

Cell memanggil `webContents.print()`, yang membuka dialog cetak sistem. Di macOS, pilih "Simpan sebagai PDF" di dialog itu untuk membuat file PDF. Cell tidak punya pembuat PDF sendiri. Halaman Cell seperti Pengaturan tidak dicetak dari ⌘P. Untuk cetakan yang lebih bersih, buka [mode baca](#mode-baca) dulu.

**Kode:** [tabs.js](../src/main/tabs.js) (`printPage`), [menu.js](../src/main/menu.js)

## Picture-in-Picture

**Bawaan:** selalu tersedia. Tombol di atas video menyala (`pipButton`), diatur di Pengaturan → Tampilan → Video & audio.

Membuat video mengambang di atas jendela lain.

### Cara kerja

Ada dua jalan, dan keduanya memakai `requestPictureInPicture()` bawaan Chromium.

**Tombol di atas video.** Preload menggambar tombol di pojok kanan atas video saat kursor berada di atasnya. Videonya harus sudah punya data dan berukuran minimal 200 × 120 piksel. Tombol hilang 1,2 detik setelah kursor pergi.

**Menu, ⌘K, atau ⌥⌘P.** Proses utama menjalankan skrip di halaman dan memilih video dengan urutan berikut:

1. video di titik yang diklik kanan;
2. video yang sedang diputar;
3. video yang paling besar.

Kalau sudah ada video yang mengambang, perintah yang sama mengembalikannya. Atribut `disablePictureInPicture`, yang dipakai situs untuk menolak fitur ini, dimatikan dulu.

### Kenapa begini

- Skrip dijalankan dengan tanda "klik pengguna", karena browser hanya mengizinkan Picture-in-Picture setelah ada tindakan pengguna.
- Tombolnya disusun elemen demi elemen tanpa `innerHTML`, karena situs seperti YouTube memakai Trusted Types yang melarangnya.

### Batasan

- Video di dalam iframe tidak terjangkau, karena tombol dan skripnya hanya berjalan di halaman utama.
- Kalau tidak ada video, perintahnya tidak menampilkan pesan.
- Perubahan pengaturan tombol berlaku setelah halaman dimuat ulang.

**Kode:** [preload/page.js](../src/preload/page.js) (`setupPipButton`), [tabs.js](../src/main/tabs.js) (`togglePictureInPicture`)

## Blokir putar otomatis

**Bawaan:** mati (`blockAutoplay`). Nyalakan di Pengaturan → Tampilan → Video & audio.

Menahan video dan audio bersuara sampai kamu mengklik halamannya.

### Cara kerja

1. Tab dibuat dengan `autoplayPolicy: 'document-user-activation-required'`. Ini kebijakan bawaan Chromium, dan berlaku juga di dalam iframe. Video tanpa suara tetap berjalan.
2. Untuk mengecualikan sebuah situs, buka popup perisai lalu nyalakan "Putar otomatis di situs ini". Halamannya dimuat ulang.
3. Setiap kali halaman atau iframe dimuat di situs yang dikecualikan (`did-frame-navigate`), Cell menjalankan skrip kosong dengan tanda "klik pengguna". Chromium lalu menganggap halaman itu sudah diklik.

Pengecualian disimpan di `autoplaySites` per domain utama, jadi subdomainnya ikut. Di tab privat, pengecualian hanya ada di memori.

### Kenapa begini

Kebijakan ini ditetapkan saat tab dibuat dan tidak bisa diganti sesudahnya. Karena itu pengecualian memakai tanda klik, bukan mengganti kebijakannya.

### Batasan

- Hanya berlaku untuk tab yang dibuka setelah pengaturannya dinyalakan.
- Satu klik di mana pun di halaman sudah membuka blokirnya, walaupun kamu tidak mengklik videonya.

**Kode:** [autoplay.js](../src/main/autoplay.js), [shield-panel.js](../src/main/shield-panel.js)

## Izinkan klik kanan dan salin

**Bawaan:** mati untuk semua situs. Nyalakan per situs dari menu ☰, menu Tampilan, atau ⌘K.

Mengembalikan klik kanan, blok teks, dan salin di situs yang mematikannya.

### Cara kerja

1. Pilihanmu disimpan sebagai izin situs berjenis `copy`, per origin (skema, nama host, dan port).
2. Skrip dijalankan di semua frame yang sedang terbuka. Setelah itu, skrip dijalankan setiap kali ada frame baru lewat `did-frame-navigate`.
3. Skrip memasang pendengar di `window` pada fase *capture*, yaitu tahap paling awal saat event berjalan. Di sana `stopImmediatePropagation()` mencegah event sampai ke kode situs.
4. Event yang dihentikan adalah `contextmenu`, `copy`, `cut`, `selectstart`, `dragstart`, tombol kanan mouse, serta ⌘C, ⌘X, dan ⌘A.
5. CSS `user-select: text !important` membuat teks bisa diblok lagi.

### Kenapa begini

Penghalang biasanya dipasang di `document` atau `<body>`. Pendengar di `window` pada fase capture berjalan lebih dulu.

### Batasan

- Situs yang menutupi teks dengan lapisan lain, atau menampilkan teks sebagai gambar, belum bisa dibuka.
- Fungsi klik kanan dan salin buatan situs sendiri, misalnya di editor online, ikut berhenti.
- Mematikannya baru berlaku setelah halaman dimuat ulang.
- Di tab privat, pilihannya hanya disimpan di memori.

**Kode:** [unlock-copy.js](../src/main/unlock-copy.js), [permissions.js](../src/main/permissions.js)

## Versi arsip

**Bawaan:** selalu tersedia, tetapi hanya bekerja setelah kamu mengkliknya.

Mencari salinan halaman yang sudah hilang di Wayback Machine (web.archive.org).

### Cara kerja

Tawaran muncul di dua keadaan:

- **Server menjawab 404 atau 410** (halaman tidak ada). Tombol "Lihat versi arsip" muncul di kolom alamat dan di menu klik kanan.
- **Server tidak bisa dihubungi**, misalnya namanya tidak ditemukan, koneksinya ditolak, atau waktunya habis. Tautannya ada di halaman "Halaman tidak bisa dibuka".

Kamu juga bisa membukanya kapan saja dari menu Tampilan atau ⌘K. Cell membuka `https://web.archive.org/web/` ditambah alamat halamannya di tab yang sama.

### Kenapa begini

Alamat baru dikirim ke web.archive.org setelah kamu mengklik. Alamat jaringan lokal tidak ditawarkan, karena tidak ada di arsip dan tidak perlu diketahui pihak lain. Karena itu alamat IP, alamat dengan port atau nama pengguna, dan akhiran seperti `.local` ditolak.

### Batasan

- Cell tidak memeriksa dulu apakah salinannya ada.
- Halaman hilang yang tetap menjawab dengan kode 200 tidak dikenali.

**Kode:** [archive.js](../src/main/archive.js), [tabs.js](../src/main/tabs.js), [toolbar.js](../src/renderer/toolbar.js)

## Pulihkan tulisan yang belum terkirim

**Bawaan:** mati (`drafts`). Nyalakan di Pengaturan → Privasi & Keamanan → Data penjelajahan.

Menawarkan lagi tulisanmu kalau halamannya termuat ulang atau tertutup sebelum terkirim.

### Cara kerja

```mermaid
flowchart TD
  A["Kamu mengetik"] --> B{"Kolom boleh diingat?"}
  B -->|tidak| X["Diabaikan"]
  B -->|ya| C["Tunggu 0,7 detik, lalu kirim ke proses utama"]
  C --> D[("drafts.json terenkripsi")]
  D --> E["Halaman dibuka lagi: tawarkan"]
  C --> F{"Terkirim atau dikosongkan?"}
  F -->|ya| G["Catatan dihapus"]
```

**Mengingat.** Skrip di dunia terpisah mendengarkan event `input` dari kolom teks, `textarea`, dan editor `contenteditable` (bagian halaman yang bisa diketik). Tulisan di bawah 20 huruf tidak diingat. Tulisan yang masih menunggu dikirim saat halaman ditutup atau disembunyikan.

**Menyaring.** Kolom dilewati kalau jenis, `autocomplete`, nama, atau labelnya menunjukkan kata sandi, PIN, kartu, OTP, NIK, rekening, dan sejenisnya. Tulisan yang memuat nomor kartu juga dibuang. Nomor kartu dikenali dengan rumus Luhn, yaitu perhitungan angka pemeriksa pada nomor kartu.

**Menyimpan.** Seluruh isi file, termasuk alamat halamannya, dienkripsi dengan `safeStorage`. Di macOS kuncinya ada di Keychain. Batasnya:

| Batas | Nilai |
|---|---|
| Lama simpan | 7 hari |
| Jumlah halaman | 50 |
| Kolom per halaman | 10 |
| Huruf per kolom | 20.000 |

**Menawarkan.** Saat halaman dibuka lagi, kolomnya dicari lewat nama, id, atau labelnya. Kalau kolomnya ada dan masih kosong, muncul kotak dengan pilihan Pulihkan, Buang, dan Nanti. Kolom yang belum muncul dicoba lagi selama sekitar 10 detik, dan sekali lagi saat kamu mengkliknya.

**Melupakan.** Catatan dihapus dalam keadaan berikut:

- formulir dikirim dan halaman berikutnya terbuka tanpa kode galat dalam 60 detik;
- situs mengosongkan kolomnya setelah kamu mengklik atau menekan Enter;
- riwayat atau data situsnya dihapus;
- fiturnya dimatikan.

### Kenapa begini

- Tulisan hanya ditawarkan, tidak diisi otomatis.
- Keychain baru disentuh kalau fiturnya dinyalakan.
- Situs tidak bisa membaca simpanan ini. Isi kolom baru terlihat oleh situs setelah kamu memilih Pulihkan.

### Batasan

- Tidak berlaku di tab privat, iframe, dan editor seperti Google Docs.
- Kalau situs menghapus kolomnya dari halaman setelah terkirim, bukan mengosongkannya, tulisan itu bisa ditawarkan lagi.
- Penyaring rahasia bergantung pada nama dan label kolom. Rahasia yang kamu tulis di kolom biasa tetap bisa tersimpan, walaupun terenkripsi.
- Kalau enkripsi sistem tidak tersedia, tidak ada yang disimpan. Ini termasuk Linux tanpa penyimpan kunci.
- Tidak ikut masuk ke file backup.

**Kode:** [drafts.js](../src/main/drafts.js), [page-tools.js](../src/main/page-tools.js)

## Tampilan JSON rapi

**Bawaan:** menyala (`jsonView`). Matikan di Pengaturan → Tab & Jendela → Tab.

Menampilkan data JSON sebagai pohon berwarna yang bisa dilipat. JSON adalah format teks untuk data.

### Cara kerja

1. Pada `dom-ready`, skrip memeriksa jenis isi halaman (`document.contentType`). Hanya jenis yang berakhiran `/json` atau `+json` yang diproses.
2. Teksnya diurai dengan `JSON.parse`. Kalau gagal, halaman dibiarkan seperti aslinya.
3. Pohonnya digambar di dalam shadow DOM. Tampilan asli disembunyikan, bukan dihapus.
4. Isi sebuah cabang baru dibuat saat dibuka, 200 baris sekali tampil. Sisanya muncul lewat tombol "Tampilkan {n} lagi".
5. Bilah atas berisi Mentah atau Rapi, Buka semua, Lipat semua, dan Salin. Salin mengambil teks aslinya.

Alamat web di dalam data menjadi tautan. Isinya tidak dikirim ke mana pun.

### Kenapa begini

- Bilangan bulat yang terlalu besar untuk JavaScript ditampilkan persis seperti teks aslinya. Tanpa ini, angka seperti nomor id panjang akan dibulatkan.
- "Buka semua" bekerja tingkat demi tingkat supaya JSON besar tidak membuat halaman macet. Batasnya 12 tingkat, dan berhenti setelah ada 5.000 cabang.

### Batasan

- Teks di atas 8 MB (dihitung dari jumlah hurufnya) ditampilkan biasa.
- JSON yang dikirim server sebagai teks biasa atau HTML tidak dikenali.
- Perubahan pengaturan berlaku setelah halaman dimuat ulang.

**Kode:** [json-view.js](../src/main/json-view.js)

## Poles

**Bawaan:** mati (`poles`). Nyalakan di Pengaturan → Poles. Setelah itu buka panelnya lewat tombol palet di toolbar, klik kanan halaman, ⌘K, atau ⌥⌘L.

Mengubah tampilan sebuah situs, dan perubahannya diingat untuk situs itu.

### Cara kerja

Pengaturan disimpan di `poles.json` per domain utama, jadi subdomainnya ikut. Pada `dom-ready`, Cell menyusun satu CSS dan memasangnya dengan `insertCSS` sebagai gaya pengguna (`cssOrigin: 'user'`). Saat kamu mengubah sesuatu di panel, CSS lama dilepas dan yang baru dipasang di semua tab situs itu, tanpa memuat ulang.

| Pilihan | Metode |
|---|---|
| Gelap, Gelap Hangat | Warna halaman dibalik dengan `filter: invert()`. Gambar, video, dan iframe dibalik lagi supaya warnanya kembali asli |
| Sepia, Hangat, Redup, Abu-abu | Filter CSS pada seluruh halaman |
| Sendiri | Latar dan teks pilihanmu, dihitung per elemen (lihat di bawah) |
| Warna tautan | CSS `color` untuk semua tautan |
| Font | CSS `font-family`, kecuali untuk kode dan ikon |
| Sembunyikan elemen | CSS `display: none`, paling banyak 100 elemen |
| CSS sendiri | Ditambahkan paling akhir, paling panjang 20.000 huruf |

**Nuansa Sendiri.** Skrip di dunia terpisah nomor 1002 membaca warna setiap elemen, paling banyak 20.000 elemen. Warna netral dipetakan menurut jaraknya dari latar asli: yang sama dengan latar menjadi warna latarmu, dan yang paling jauh menjadi warna teksmu. Warna mencolok dibiarkan. Elemen baru ikut diproses lewat `MutationObserver`. Warna aslinya dicatat supaya bisa dikembalikan.

**Sembunyikan elemen.** Panel ditutup dan pemilih elemen muncul di halaman. Klik elemennya, lalu pakai tombol panah atas dan bawah untuk memperluas atau mempersempit pilihan. Hasilnya berupa selector CSS, yaitu pola untuk menunjuk elemen. Selector itu tampil di panel dan bisa dihapus.

Kamu bisa mengembalikan satu situs dari panel, atau semua situs dari Pengaturan → Poles. Data Poles ikut masuk ke file backup.

### Kenapa begini

- Nuansa Sendiri mempertahankan jarak warna dari latar aslinya, supaya garis dan kotak tipis tetap terlihat.
- Teks diberi jarak minimal 0,6 dari latar supaya tidak tenggelam.
- Semua warna dibaca dulu sebelum ada yang diubah. Dengan begitu, warna yang diwariskan dari induknya tidak dipetakan dua kali.

### Batasan

- Mode gelap ini membalik warna, bukan tema gelap buatan situs. Situs yang sudah gelap akan menjadi terang.
- Poles diterapkan setelah isi halaman siap, jadi tampilan asli bisa terlihat sebentar.
- Isi iframe tidak ikut diubah.
- Elemen yang disembunyikan bisa muncul lagi kalau situs mengganti nama kelasnya.
- Poles yang sudah ada tetap tampil di tab privat, tetapi tidak bisa diubah dari sana.

**Kode:** [poles.js](../src/main/poles.js), [poles-panel.js](../src/main/poles-panel.js), [picker.js](../src/main/picker.js), [renderer/poles.js](../src/renderer/poles.js)

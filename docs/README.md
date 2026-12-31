# Cara kerja Cell

Dokumentasi teknis Cell Browser: metode yang dipakai tiap fitur, alasannya, batasannya, dan letak kodenya. Untuk cara memasang dan memakai Cell, lihat [README](../README.id.md).

## Daftar isi

| Halaman | Isi |
|---|---|
| [Pemblokir iklan dan pelacak](pemblokir.md) | Tingkat pemblokiran, daftar filter, iklan YouTube, blokir elemen, tautan bersih, popup, dan pengalihan ke iklan |
| [Privasi dan keamanan](privasi-keamanan.md) | Tab privat, kunci privat, kata sandi, HTTPS, sertifikat, alamat tiruan, DNS, proxy, izin situs, dan file berbahaya |
| [Tab, jendela, dan tampilan](tab-jendela.md) | Tab, sesi, belah layar, workspace, tidurkan tab, tampilan HP, command palette, shortcut, dan toolbar |
| [Membaca, media, dan tampilan halaman](membaca-media.md) | Mode baca, stabilo, bacakan, lanjut membaca, pulihkan tulisan, JSON rapi, dan Poles |
| [Alat](alat.md) | Screenshot, salin teks dari gambar, kode QR, cari dengan gambar, unduhan, simpan halaman, rem situs, dan macro |
| [Data, markah, dan halaman Cell](data.md) | Tempat penyimpanan, riwayat, Jejak, markah, impor, backup, tab baru, dan bahasa |

Sebelum membaca halaman di atas, ada baiknya membaca bagian di bawah ini dulu. Hampir semua fitur memakai pola yang sama.

## Gambaran umum

Cell dibuat dengan [Electron](https://www.electronjs.org): Chromium yang menampilkan halaman, ditambah Node.js yang menjalankan logikanya. Kodenya JavaScript biasa, tanpa kerangka kerja dan tanpa langkah build.

Ada tiga jenis bagian yang berjalan terpisah:

- **Proses utama** ([src/main](../src/main)) mengatur jendela, tab, jaringan, dan penyimpanan. Hanya bagian ini yang bisa membaca dan menulis file.
- **Tampilan Cell** ([src/renderer](../src/renderer)): toolbar, panel, dan halaman seperti Pengaturan. Masing-masing adalah halaman web kecil.
- **Halaman web** yang kamu buka. Setiap tab adalah satu `WebContentsView`, yaitu bidang berisi halaman web yang ditempel di jendela.

```mermaid
flowchart LR
  T["Toolbar dan panel<br>src/renderer"] <-->|"pesan (IPC) lewat src/preload"| M["Proses utama<br>src/main"]
  M <-->|"skrip dan pesan di dunia terpisah"| W["Halaman web di tab"]
  M --> F[("File data di folder Cell")]
  W -->|"permintaan jaringan diperiksa dulu"| M
  M --> I(("Internet"))
```

Tampilan dan halaman web tidak bisa memanggil proses utama secara langsung. Keduanya mengirim pesan yang disebut **IPC**, melalui skrip penghubung di [src/preload](../src/preload).

## Pola yang dipakai berulang

### Batas antara situs dan Cell

Semua halaman dibuka dengan `sandbox: true`, `contextIsolation: true`, dan `nodeIntegration: false`. Artinya halaman web tidak punya akses ke Node.js, file, atau fungsi dalam Cell.

- Halaman web memakai [preload/page.js](../src/preload/page.js). Skrip ini tidak membuka fungsi apa pun untuk situs.
- Toolbar memakai [preload/toolbar.js](../src/preload/toolbar.js), yang hanya meneruskan nama pesan yang ada di daftar `CHANNELS`.
- Halaman Cell seperti `cell://settings` punya preload sendiri. Proses utama memeriksa bahwa pengirim pesannya memang tab halaman itu.

### Skrip di dunia terpisah

Banyak fitur perlu membaca atau menggambar sesuatu di halaman, misalnya stabilo dan pemilih area. Skripnya dijalankan dengan `executeJavaScriptInIsolatedWorld` di "dunia" nomor 999, yaitu dunia milik preload. Skrip di sana melihat halaman yang sama, tetapi variabelnya tidak terlihat oleh situs.

Kotak dan tombol yang digambar di atas halaman biasanya ditaruh di dalam *closed shadow DOM*, yaitu bagian halaman yang gayanya terpisah dan isinya tidak bisa diambil skrip situs lewat `shadowRoot`. Situs masih bisa mengetahui bahwa ada elemen yang ditambahkan.

Fungsi `run` untuk ini ada di [page-tools.js](../src/main/page-tools.js). Skrip hanya berjalan di halaman utama, sehingga banyak fitur belum berlaku di dalam iframe (halaman yang ditanam di halaman lain).

Beberapa fitur memang harus mengubah perilaku situs, misalnya iklan video YouTube dan tanda kamera. Skripnya berjalan di dunia milik situs, jadi secara teori bisa terdeteksi.

### Pengelola tab

`TabManager` di [tabs.js](../src/main/tabs.js) memegang semua tab dalam satu jendela. Fitur yang berkaitan dengan tab ditulis di file sendiri sebagai kumpulan fungsi, lalu digabungkan ke `TabManager` dengan `Object.assign` di akhir file itu.

Setiap kali ada yang berubah, `emit()` mengirim keadaan terbaru ke toolbar, dan toolbar menggambar ulang dirinya.

Menu dan shortcut tidak menunjuk ke satu jendela. Keduanya lewat `tabsProxy` di [index.js](../src/main/index.js), yang meneruskan perintah ke jendela aktif. Perintah diabaikan kalau jendela privatnya sedang terkunci.

### Panel yang dibuat saat dipakai

Panel seperti perisai, unduhan, dan saran alamat adalah lapisan `WebContentsView` di atas halaman. Setiap lapisan memakai proses sendiri, sekitar 60 MB. Karena itu [lazy-view.js](../src/main/lazy-view.js) baru membuatnya saat pertama dibuka, lalu melepasnya setelah satu menit tersembunyi.

[window-scope.js](../src/main/window-scope.js) mencatat semua pendengar milik satu jendela dan melepasnya saat jendela ditutup. Ini mencegah error dan memori yang tertinggal.

### Pengaturan

Nilai bawaan semua pengaturan ada di `DEFAULTS` dalam [settings.js](../src/main/settings.js). Sebagian besar fitur tambahan bawaannya mati. Kalau pengaturan berubah, `settingsChanged` di [index.js](../src/main/index.js) memperbarui semua jendela, menu, dan halaman yang terbuka.

### Penyimpanan

Data disimpan sebagai file JSON di folder data Cell. File ditulis ke nama sementara dulu, baru menggantikan yang lama, supaya data tidak rusak kalau komputer mati di tengah penulisan. Daftar lengkap filenya ada di [Tempat penyimpanan](data.md#tempat-penyimpanan).

### Teks dan bahasa

Teks bahasa Indonesia di dalam kode sekaligus menjadi kunci terjemahan. `t('Buka')` mencari padanannya di [en.json](../src/locales/en.json) kalau bahasa antarmukanya Inggris. Untuk antarmuka bahasa Indonesia, [id.json](../src/locales/id.json) hanya mengganti beberapa istilah, misalnya "Download" menjadi "Unduhan".

## Urutan saat Cell dibuka

Urutannya ada di [index.js](../src/main/index.js):

1. Menandai bahwa Cell sedang berjalan lewat file `running.lock`. Kalau file itu masih ada dari sebelumnya, berarti Cell pernah tertutup tidak wajar.
2. Menyiapkan DNS, lalu proxy, sebelum permintaan jaringan pertama.
3. Memasang perlindungan privasi, pencatat unduhan, dan izin berbagi layar.
4. Mendaftarkan pesan untuk halaman Riwayat, Markah, Tab Baru, dan Pengaturan.
5. Menunggu pemblokir iklan siap, paling lama 2 detik, supaya tab pertama sudah terlindungi.
6. Membuka jendela dan memulihkan sesi sebelumnya.

Saat keluar, Cell menanyakan perubahan yang belum disimpan, lalu menulis semua data yang masih menunggu.

## Paket yang dipakai

| Paket | Kegunaan |
|---|---|
| `electron` | Chromium dan Node.js |
| `@ghostery/adblocker-electron` | Mesin pencocok filter iklan |
| `@mozilla/readability` | Mengambil isi artikel untuk mode baca |
| `qrcode-generator` | Membuat kode QR |
| `tldts-experimental` | Mengenali nama domain utama sebuah alamat |

## Memperbarui dokumentasi ini

Dokumentasi ini ditulis dari kode per 31 Desember 2026. Kalau sebuah fitur berubah, perbarui juga bagiannya di sini. Setiap fitur memakai susunan yang sama: status bawaan, kegunaan, cara kerja, alasan, batasan, dan kode.

<p align="center"><img src="assets/icon.png" width="112" alt="Ikon Cell"></p>

<h1 align="center">Cell Browser</h1>

<p align="center">Browser kecil dan sederhana berbasis Chromium, tanpa telemetry.</p>

<p align="center"><a href="README.md">English</a> · <b>Bahasa Indonesia</b></p>

Cell adalah browser desktop yang dibuat dengan Electron. Tab dan kolom alamat menyatu dalam satu baris toolbar, dan sebagian besar fitur tambahannya opsional: nyalakan yang kamu perlukan saja di Pengaturan. Tampilannya tersedia dalam bahasa Indonesia dan Inggris.

> **Status:** versi awal (0.1.0). Dikembangkan dan diuji di macOS. Dukungan Windows sudah ada di kode, tapi belum diuji di komputer Windows sungguhan. Linux juga belum diuji. Belum ada installer, jadi Cell dijalankan dari kode sumbernya.

<p align="center"><img src="assets/screenshots/main-id.webp" width="840" alt="Membuka situs di Cell, tab dan kolom alamat dalam satu baris"></p>

<table>
  <tr>
    <td width="50%"><img src="assets/screenshots/newtab-id.webp" alt="Tab baru dengan jam, jadwal sholat, tugas, dan catatan"></td>
    <td width="50%"><img src="assets/screenshots/settings-id.webp" alt="Pengaturan pemblokir iklan"></td>
  </tr>
  <tr>
    <td align="center"><b>Tab baru</b> dengan widget dan latar opsional</td>
    <td align="center"><b>Pengaturan:</b> tingkat pemblokir iklan</td>
  </tr>
</table>

<p align="center"><sub>Halaman yang tampil: <a href="https://id.wikipedia.org/wiki/Sel_(biologi)">Sel</a> di Wikipedia, CC BY-SA 4.0.</sub></p>

## Cara menjalankan

Kamu butuh [Node.js](https://nodejs.org) 22.12 atau lebih baru, npm, dan Git.

```bash
git clone https://github.com/iskaelcom/cell.git
cd cell
npm install
npm start
```

## Fitur

Fitur bertanda *(opsional)* bawaannya mati. Nyalakan di Pengaturan.

### Pemblokir iklan dan pelacak
- **Tingkat pemblokiran:** Ringan, Sedang, Ketat, atau Kustom, dan bisa dibedakan per situs
- **Iklan video YouTube:** diblokir mulai tingkat Sedang
- **Blokir elemen:** pilih iklan atau kotak yang mengganggu di halaman, lalu sembunyikan
- **Filter sendiri:** tulis aturan dengan format pemblokir iklan pada umumnya
- **Sembunyikan banner cookie** *(opsional)*
- **Tautan bersih:** parameter pelacak seperti `utm_source`, `fbclid`, dan `gclid` dibuang sebelum halaman dibuka, dan ⇧⌘C menyalin tautan yang sudah bersih

### Privasi dan keamanan
- **Jendela atau tab privat:** riwayat, cookie, dan cache dihapus saat ditutup. Data privat bisa dipakai bersama, terpisah per jendela, atau terpisah per tab
- **Kunci privat** *(opsional)*: jendela privat dikunci dengan password saat kamu pindah jendela, setelah beberapa menit, atau seketika dengan ⌘;
- **Kunci privat otomatis** *(opsional)*: ikut mengunci saat komputer dikunci, tidur, atau lama diam, serta menjeda video dan audio privat
- **Kata sandi** *(opsional)*: tersimpan terenkripsi di perangkatmu dan diisi hanya saat kamu klik. Ada pembuat kata sandi kuat, impor dan ekspor CSV, serta Touch ID di Mac untuk melihat atau menyalin
- **Mode HTTPS saja:** memberi peringatan sebelum membuka situs yang tidak mendukung HTTPS
- **Peringatan situs tidak aman:** kolom alamat menandai situs yang tidak memakai HTTPS
- **Peringatan alamat tiruan:** menandai alamat yang dimiripkan dengan situs terkenal, misalnya memakai huruf dari aksara lain
- **Pemblokir popup:** situs tidak bisa membuka jendela sendiri, kecuali situs terkenal seperti Google. Situs lain bisa diizinkan dengan satu tombol di kolom alamat
- **Penahan pengalihan:** halaman yang mencoba membelokkanmu ke iklan ditahan dulu, dan kamu yang memutuskan untuk lanjut atau tidak
- **Tanda kamera dan mikrofon:** ikon merah di tab yang sedang memakainya, klik untuk menghentikannya
- **Alamat tautan:** arahkan kursor ke tautan untuk melihat ke mana tujuannya
- **Peringatan sertifikat:** menjelaskan masalahnya, dan kamu tetap bisa membuka router atau server lokal milikmu
- **Cookie pihak ketiga** tidak dikirim, jadi situs yang ditanam di halaman tidak bisa melacakmu lewat cookie. Bisa diizinkan per situs
- **Saran kolom alamat** berasal dari riwayat dan markahmu sendiri. Ketikanmu tidak dikirim ke mesin pencari sebelum kamu menekan Enter
- **DNS over HTTPS:** Cloudflare, Quad9, Google, AdGuard, OpenDNS, atau server sendiri
- **Proxy** *(opsional)*: pakai proxy HTTP atau SOCKS5 khusus untuk Cell
- **Perlindungan IP dari WebRTC** *(opsional)*: situs tidak bisa memakai fitur panggilan video untuk melihat IP lokalmu atau IP asli di balik VPN
- **Kendali per situs:** izin kamera, mikrofon, lokasi, dan notifikasi, serta sakelar JavaScript
- **Hapus data:** untuk satu situs, atau otomatis saat Cell ditutup *(opsional)*

### Tab dan jendela
- **Tab di toolbar:** tab dan kolom alamat menyatu dalam satu baris
- **Command palette (⌘K):** cari tab terbuka, perintah, markah, dan riwayat di satu kotak
- **Tab yang disematkan** muncul lagi saat Cell dibuka
- **Ikon suara di tab:** lihat tab mana yang berbunyi, klik untuk membisukannya
- **Geser tab** untuk mengurutkannya, atau seret keluar untuk memindahkannya ke jendela lain
- **Pilih beberapa tab:** ⌘+klik atau ⇧+klik, lalu tutup, sematkan, atau pindahkan ke workspace sekaligus
- **Ganti nama dan kunci tab:** beri nama sendiri, atau kunci supaya tidak tertutup tanpa sengaja
- **Cari di semua tab (⌥⌘F):** temukan teks di isi semua tab yang terbuka
- **Riwayat di tombol Kembali:** klik kanan atau tahan tombolnya untuk melompat ke halaman tertentu
- **⌃Tab ke tab terakhir dipakai** *(opsional)*
- **Baru ditutup dan gandakan:** pilih tab yang baru ditutup dari daftar, atau salin tab beserta riwayat mundurnya
- **Pulihkan sesi,** termasuk setelah crash, serta ukuran dan posisi jendela
- **Peringatan perubahan belum disimpan** sebelum menutup tab, jendela, atau Cell
- **Belah layar** *(opsional)*: dua halaman berdampingan dalam satu tab
- **Workspace** *(opsional)*: kumpulan tab terpisah, misalnya Kerja dan Pribadi
- **Pemakaian memori:** lihat memori tiap tab dan tidurkan yang berat
- **Tidurkan tab** *(opsional)*: tab yang lama tidak dipakai dilepas dari memori
- **Tampilan HP** *(opsional)*: buka sebuah tab seukuran iPhone, Samsung, tablet, atau ukuranmu sendiri, dengan versi HP situsnya
- **Tautan ke teks:** blok teks, klik kanan, lalu salin tautan yang langsung menuju bagian itu
- **Intip tautan** *(opsional)*: ⇧+klik tautan untuk melihatnya di jendela mengambang
- **Peringatan tab ganda** *(opsional)*

### Membaca dan media
- **Mode baca:** artikel tanpa gangguan, dengan ukuran huruf, font, dan tema yang bisa diatur
- **Picture-in-Picture:** video tetap mengambang saat kamu mengerjakan hal lain
- **Potongan melayang** *(opsional)*: lepas satu bagian halaman, seperti skor, chat, atau grafik, jadi jendela kecil di atas semua aplikasi. Tetap hidup dan bisa diklik
- **Blokir putar otomatis** *(opsional)*: video dan audio bersuara menunggu sampai kamu mengklik halamannya, dengan pengecualian per situs
- **Stabilo** *(opsional)*: tandai teks dengan empat warna, dan tandanya muncul lagi saat halaman dibuka kembali
- **Bacakan halaman** *(opsional)*: memakai suara bawaan sistem
- **Lanjut membaca** *(opsional)*: artikel panjang terbuka lagi di tempat terakhir kamu membaca
- **Daftar baca** *(opsional)*: simpan halaman untuk dibaca nanti
- **Zoom** diingat untuk setiap situs
- **Cari di halaman (⌘F)** dan **cetak atau simpan sebagai PDF (⌘P)**
- **Klik kanan dan salin:** izinkan lagi di situs yang mematikannya
- **Versi arsip:** halaman yang sudah hilang bisa dicari salinannya di Wayback Machine
- **Peringatan file berbahaya:** Cell bertanya dulu sebelum membuka unduhan yang bisa menjalankan program, terutama yang namanya menipu seperti `faktur.pdf.exe`
- **Pulihkan tulisan** *(opsional)*: tulisan yang belum terkirim ditawarkan lagi kalau halamannya termuat ulang atau tertutup. Disimpan terenkripsi di perangkatmu, paling lama 7 hari
- **JSON rapi:** data JSON ditampilkan berwarna dan bisa dilipat

### Alat
- **Screenshot:** bagian yang terlihat, area pilihan, atau seluruh halaman, dari ikon di toolbar atau shortcut
- **Bingkai screenshot** *(opsional)*: latar warna, bayangan, dan bilah jendela di sekeliling gambar
- **Coret screenshot:** tambahkan panah, kotak, dan teks, ganti bingkainya, atau samarkan bagian rahasia sebelum dibagikan
- **Rekam tab jadi video** *(opsional)*: gambar dan suara satu tab, bisa ditambah mikrofon atau tanpa suara, disimpan sebagai MP4
- **Salin teks dari area:** seret area untuk menyalin tulisannya, termasuk yang ada di dalam gambar. Dibaca di perangkatmu (hanya macOS)
- **Baca kode QR:** klik kanan kode QR di halaman untuk melihat alamatnya sebelum dibuka. Dibaca di perangkatmu (hanya macOS)
- **Cari dengan gambar:** klik kanan gambar untuk mencari sumbernya di Google Lens, atau klik gambar maupun potong bagian mana pun dari halaman supaya langsung dicari. Hasil screenshot juga bisa dicari. Yandex, atau keduanya, bisa dipilih di Pengaturan
- **Ambil warna:** klik satu titik di halaman untuk menyalin kode warnanya
- **Simpan tabel ke CSV:** klik kanan tabel di halaman, lalu buka di Excel atau Numbers
- **Simpan halaman untuk offline:** satu file HTML lengkap dengan gambarnya, bisa dibuka di browser mana pun tanpa internet
- **Unduh semua gambar:** pilih gambar di sebuah halaman, lalu simpan sekaligus ke satu folder
- **Unduhan:** bisa dijeda dan dilanjutkan, bahkan setelah Cell dibuka lagi, dengan progres dan riwayat dalam satu panel
- **Percepat unduhan besar** *(opsional)*: file dipecah jadi 4 bagian, ditambah antrean dan batas kecepatan
- **Unduh video dari halaman** *(opsional)*: pilih kualitasnya, disimpan sebagai MP4; tidak untuk YouTube dan video yang dilindungi DRM
- **Folder per jenis berkas** *(opsional)*: gambar, dokumen, video, dan audio masuk ke foldernya masing-masing
- **Mesin pencari:** Brave Search, DuckDuckGo, Startpage, Google, atau tambahkan sendiri. Klik kanan teks yang diblok untuk mencarinya
- **Tempel & buka:** klik kanan kolom alamat untuk langsung membuka alamat di clipboard
- **Kirim ke HP:** lewat kode QR yang dibuat di perangkatmu
- **Berbagi layar dan login HTTP:** bagikan layar saat rapat video, dan masuk ke router, NAS, atau situs kantor
- **Catatan per situs** *(opsional)*: catatan kecil untuk tiap situs, tersimpan otomatis
- **Hitung di kolom alamat:** ketik `250000*12` dan hasilnya langsung muncul
- **Kata kunci pencarian** *(opsional)*: `yt kucing` langsung mencari di YouTube, dan kamu bisa menambah sendiri
- **Rem situs** *(opsional)*: batas waktu harian atau jam blokir untuk situs yang mengganggu
- **Macro** *(opsional)*: rekam klik dan ketikan, putar ulang, ulangi untuk tiap baris file CSV, dan simpan teks dari halaman ke CSV

### Tampilan
- **Warna toolbar** mengikuti situs atau memakai warna pilihanmu, dengan tampilan terang dan gelap
- **Toolbar bisa diatur:** pilih tombol dan urutannya
- **Shortcut bisa diubah:** pilih kombinasi tombolmu sendiri di Pengaturan
- **Mode fokus (⇧⌘F):** toolbar tersembunyi sampai kursor digerakkan ke atas
- **Poles** *(opsional)*: ubah warna dan font situs, sembunyikan bagian tertentu, atau tambahkan CSS sendiri
- **Halaman tab baru** *(opsional)*: jam, situs favorit, sticky note, daftar tugas, jadwal sholat kota-kota Indonesia, serta latar warna, gradasi, atau gambar
- **Gestur trackpad** *(opsional)*: geser untuk mundur atau maju, tarik ke bawah untuk memuat ulang

### Markah dan data
- **Markah:** folder bertingkat, seret dan lepas, bilah markah, dan urungkan setelah menghapus
- **Riwayat:** cari dan hapus halaman yang pernah dibuka (⌘Y)
- **Jejak** *(opsional)*: lihat dari halaman mana kamu sampai ke sebuah halaman, dalam bentuk pohon, lalu lanjutkan dari titik mana pun. Jejak bisa diberi nama, disematkan, dan dibuka lagi semua halamannya
- **Mesin Ingatan** *(opsional)*: cari halaman yang pernah kamu baca dari isinya, misalnya "resep rendang minggu lalu". Teksnya hanya disimpan di komputermu
- **Impor** markah dan riwayat dari Chrome, Edge, Brave, Arc, atau Safari, atau markah dari file HTML
- **Ekspor** markah ke file HTML standar
- **Backup dan pulihkan** dalam satu file. Kata sandi tidak ikut

## Shortcut keyboard

Di Windows dan Linux, pakai Ctrl untuk ⌘ dan Alt untuk ⌥.

Sebagian besar bisa diubah di Pengaturan → Shortcut.

| Tindakan | Shortcut |
|---|---|
| Tab baru / jendela baru | ⌘T / ⌘N |
| Jendela privat | ⇧⌘N |
| Buka kembali tab yang ditutup | ⇧⌘T |
| Kolom alamat | ⌘L |
| Command palette | ⌘K |
| Cari di halaman | ⌘F |
| Cari di semua tab | ⌥⌘F |
| Simpan ke markah | ⌘D |
| Salin tautan bersih | ⇧⌘C |
| Mode baca | ⌥⌘R |
| Mode fokus | ⇧⌘F |
| Screenshot: bagian terlihat / area / seluruh halaman | ⇧⌘S / ⌥⌘S / ⌥⇧⌘S |
| Pengaturan | ⌘, |

## Datamu

Cell tidak punya akun, sinkronisasi, atau analitik. Pengaturan, riwayat, markah, dan catatan tetap di komputermu (di macOS: `~/Library/Application Support/Cell`).

**Kata sandi tersimpan** dienkripsi di komputermu. Kunci enkripsinya dipegang sistem operasi (Keychain di macOS), dan kata sandi tidak dikirim ke mana pun selain ke situsnya saat kamu memilih mengisinya. Alamat situsnya disimpan tanpa enkripsi. Kalau kamu mengekspor kata sandi ke CSV, file itu tidak terenkripsi, jadi hapus setelah dipakai.

Selain situs yang kamu buka, Cell membuat koneksi berikut:

- **Daftar filter** pemblokir iklan diunduh dari pengelolanya, misalnya EasyList dan uBlock Origin.
- **DNS over HTTPS** bawaannya Otomatis lewat Cloudflare. Penyedianya bisa diganti atau dimatikan di Pengaturan.
- **web.archive.org** menerima alamat sebuah halaman hanya kalau kamu memilih melihat versi arsipnya.
- **Google Lens atau Yandex** menerima alamat sebuah gambar hanya kalau kamu memilih mencari dengan gambar itu. Kalau kamu memotong bagian halaman atau mencari dari screenshot, gambarnya yang dikirim ke mesin yang kamu pilih.

## Keterbatasan

- Belum mendukung ekstensi Chrome
- Belum mendukung passkey
- Tidak bisa memutar video ber-DRM, jadi layanan seperti Netflix tidak jalan
- Kata sandi tersimpan belum bisa diisi di formulir login dalam iframe atau jendela popup
- Belum ada pembaruan otomatis

## Melaporkan bug dan memberi saran

Buat issue di [GitHub Issues](https://github.com/iskaelcom/cell/issues), dalam bahasa Indonesia atau Inggris. Untuk bug, sertakan:

- sistem operasi dan versinya
- versi Cell (Pengaturan → Tentang Cell)
- langkah sampai masalahnya muncul, dan alamat situsnya kalau hanya terjadi di satu situs

Laporan dari Windows dan Linux sangat membantu, karena Cell belum diuji di sana. Jangan sertakan kata sandi atau data pribadi lain.

## Struktur proyek

| Folder | Isi |
|---|---|
| `src/main` | Proses utama: jendela, tab, pemblokir, penyimpanan |
| `src/preload` | Jembatan antara halaman dan proses utama |
| `src/renderer` | Toolbar, panel, dan halaman milik Cell |
| `src/locales` | Terjemahan |
| `docs` | Penjelasan teknis cara kerja tiap fitur |

Cara kerja tiap fitur dijelaskan di [docs](docs/README.md). Rencana fitur ada di [TODO.md](TODO.md), dan dokumen produknya di [PRD.md](PRD.md).

## Dibuat dengan

[Electron](https://www.electronjs.org) · [Ghostery Adblocker](https://github.com/ghostery/adblocker) · [Mozilla Readability](https://github.com/mozilla/readability) · [Mediabunny](https://mediabunny.dev) · [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) · [tldts](https://github.com/remusao/tldts)

## Lisensi

Hak cipta © 2026 Iskandar Dzulkarnain. Cell adalah perangkat lunak bebas dengan lisensi [GNU General Public License v3.0](LICENSE). Kamu boleh memakai, mengubah, dan membagikannya, tapi kalau menyebarkan versi ubahannya, kode sumbernya harus ikut dibuka dengan lisensi yang sama. Cell disediakan tanpa jaminan.

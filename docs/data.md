# Data, markah, dan halaman Cell

Halaman ini menjelaskan di mana Cell menyimpan datamu, dan cara kerja riwayat, Jejak, markah, impor, backup, halaman tab baru, serta bahasa antarmuka.

Kembali ke [daftar isi](README.md).

**Penyimpanan**
- [Tempat penyimpanan](#tempat-penyimpanan)
- [Cara pengaturan dan data ditulis](#cara-pengaturan-dan-data-ditulis)
- [Halaman internal cell://](#halaman-internal-cell)

**Riwayat dan kolom alamat**
- [Riwayat](#riwayat)
- [Jejak](#jejak)
- [Mesin Ingatan](#mesin-ingatan)
- [Saran kolom alamat](#saran-kolom-alamat)

**Markah**
- [Markah dan folder](#markah-dan-folder)
- [Halaman Markah](#halaman-markah)
- [Bilah markah](#bilah-markah)
- [Popup isi folder](#popup-isi-folder)
- [Popup bintang](#popup-bintang)

**Memindahkan data**
- [Impor dari browser lain](#impor-dari-browser-lain)
- [Ekspor markah](#ekspor-markah)
- [Backup dan pulihkan](#backup-dan-pulihkan)

**Tab baru dan bahasa**
- [Halaman tab baru](#halaman-tab-baru)
- [Jam dan tanggal](#jam-dan-tanggal)
- [Situs favorit](#situs-favorit)
- [Sticky note](#sticky-note)
- [Daftar tugas](#daftar-tugas)
- [Kartu Daftar Baca](#kartu-daftar-baca)
- [Jadwal sholat](#jadwal-sholat)
- [Latar tab baru](#latar-tab-baru)
- [Bahasa antarmuka](#bahasa-antarmuka)

## Tempat penyimpanan

Semua data Cell ada di folder `userData`, yaitu folder data aplikasi yang disediakan Electron lewat `app.getPath('userData')`. Di macOS letaknya `~/Library/Application Support/Cell`. Cell tidak punya akun atau sinkronisasi, jadi data ini hanya ada di komputermu.

### File yang ditulis Cell

"Backup" di tabel berarti [file backup](#backup-dan-pulihkan) yang kamu buat dari Pengaturan.

| File | Isi | Terenkripsi | Ikut backup | Kapan dihapus |
|---|---|---|---|---|
| `settings.json` | Semua pengaturan, termasuk izin situs, tingkat pemblokir dan zoom per situs, filter sendiri, shortcut, daftar workspace, aturan rem situs, dan proxy | Tidak. Password kunci privat hanya disimpan sebagai hash (hasil perhitungan satu arah) | Ya, kecuali `privateLockHash` | Tidak pernah |
| `history.json` | Riwayat: alamat, judul, ikon, waktu, dan hubungan antarhalaman untuk Jejak | Tidak | Hanya kalau "Sertakan riwayat" dinyalakan | Isinya dikosongkan saat riwayat dihapus, atau saat Cell ditutup kalau itu dipilih. Yang melewati 10.000 halaman dibuang |
| `bookmarks.json` | Markah dan folder | Tidak | Ya | Hanya isinya, saat kamu menghapus markah |
| `session.json` | Tab yang terbuka, sematan, nama tab, belah layar, dan tab workspace lain | Tidak | Tidak | Ditimpa terus. Disisakan tab yang disematkan kalau riwayat dihapus saat Cell ditutup dan "Buka lagi tab terakhir" mati. Tab privat tidak dicatat |
| `window.json` | Ukuran dan posisi jendela terakhir | Tidak | Tidak, karena tergantung layar komputernya | Ditimpa terus |
| `downloads.json` | Daftar unduhan, maksimal 300, termasuk posisi tiap bagian untuk unduhan yang dipecah | Tidak | Tidak | Isinya dikosongkan dari panel unduhan, atau saat Cell ditutup kalau itu dipilih. Unduhan privat tidak dicatat |
| `newtab-widgets.json` | Sticky note, daftar tugas, dan posisi kartu di tab baru | Tidak | Ya | Hanya isinya, saat kamu menghapus catatan atau tugas |
| `newtab-bg-<angka>.jpg` | Salinan gambar latar tab baru | Tidak | Ya, sebagai teks base64 | Saat gambarnya diganti atau dihapus |
| `reading-list.json` | Daftar Baca | Tidak | Ya | Hanya isinya, saat kamu menghapus halaman dari daftar |
| `reading-spots.json` | Posisi baca terakhir per halaman, maksimal 500 | Tidak | Tidak | Dikosongkan saat seluruh riwayat dihapus. Satu catatan dihapus saat halamannya selesai dibaca, dihapus dari riwayat, atau data situsnya dihapus, dan tidak dipakai lagi setelah 90 hari |
| `site-notes.json` | Catatan per situs | Tidak | Ya | Hanya isinya, saat catatan dikosongkan |
| `highlights.json` | Kalimat yang distabilo beserta alamat halamannya | Tidak | Ya | Hanya isinya, saat stabilo dihapus |
| `poles.json` | Gaya tampilan per situs | Tidak | Ya | Hanya isinya, saat Poles situs itu atau semuanya dihapus |
| `macros.json` | Macro dan langkahnya | Tidak, termasuk kata sandi yang kamu isi sendiri di langkah macro | Ya, tanpa isi kolom kata sandi | Hanya isinya, saat macro dihapus |
| `site-limits.json` | Pemakaian hari ini untuk rem situs, dalam detik per situs | Tidak | Tidak. Aturannya ada di `settings.json`, jadi ikut | Diganti hitungan baru saat tanggal berganti |
| `passwords.json` | Kata sandi tersimpan dan daftar situs yang tidak ditawari | Ya untuk nama akun dan kata sandi. Nama situsnya tidak | Tidak | Hanya isinya, saat kata sandi dihapus |
| `recall.db` | Teks halaman yang dibaca untuk Mesin Ingatan, maksimal 15.000 halaman dan 180 hari | Tidak | Tidak | Filenya dihapus saat fitur dimatikan, seluruh riwayat dihapus, atau "Hapus semua" ditekan. Satu halaman ikut dihapus saat dihapus dari riwayat atau data situsnya dihapus |
| `drafts.json` | Tulisan yang belum terkirim beserta alamatnya, maksimal 50 halaman | Ya, seluruhnya | Tidak | Filenya dihapus saat fitur dimatikan, seluruh riwayat dihapus, atau tidak ada tulisan tersisa. Tiap tulisan berlaku 7 hari |
| `filters/*.txt`, `filters/resources.json` | Daftar filter iklan yang diunduh | Tidak | Tidak, karena bisa diunduh lagi | Diperbarui setelah lebih dari 4 hari |
| `filters/engine-<tingkat>.bin` dan `.key` | Mesin filter yang sudah disusun, supaya Cell cepat dibuka | Tidak | Tidak | Ditimpa saat filternya berubah |
| `running.lock` | Penanda bahwa Cell sedang berjalan | Tidak | Tidak | Saat Cell keluar dengan wajar |
| `<nama>.json.tmp` | File sementara selama penulisan | Sama dengan file aslinya | Tidak | Langsung berganti nama menjadi file aslinya |
| `<nama>.json.rusak` | File data yang tidak bisa dibaca | Sama dengan file aslinya | Tidak | Tidak otomatis. Ditimpa kalau file yang sama rusak lagi |

Enkripsi memakai `safeStorage` dari Electron. Di macOS, kuncinya disimpan di Keychain, yaitu brankas kata sandi milik sistem.

Sebagian file baru muncul setelah fiturnya dipakai atau setelah Cell ditutup.

### File milik Chromium

Folder yang sama juga berisi `Cookies`, `Cache`, `Local Storage`, `IndexedDB`, dan lainnya. File ini ditulis oleh Chromium, bukan oleh kode Cell, dan tidak ikut backup. Akibatnya, kamu perlu login lagi di situs setelah memulihkan backup di komputer lain.

Cookie, data situs, dan cache bisa dihapus dari Pengaturan → Privasi. Tab privat memakai penyimpanan di memori saja, jadi tidak menulis file di sini.

### File di luar folder data

Unduhan, screenshot, halaman yang disimpan, ekspor, dan backup ditulis ke folder yang berlaku untuk masing-masing atau yang kamu pilih. Beberapa pekerjaan, seperti impor, memakai folder sementara sistem yang dihapus setelah selesai.

**Kode:** [settings.js](../src/main/settings.js), [importer.js](../src/main/importer.js), [exit-cleaner.js](../src/main/exit-cleaner.js), [index.js](../src/main/index.js)

## Cara pengaturan dan data ditulis

**Bawaan:** selalu aktif.

Menjaga data tetap utuh walaupun Cell atau komputer mati mendadak.

### Cara kerja

**Membaca.** `read(nama)` membaca file JSON. Ada tiga kemungkinan:

- File belum ada: hasilnya `null`, lalu fiturnya memakai data kosong.
- File terbaca: isinya dipakai dan disimpan di memori, jadi file hanya dibaca sekali.
- File rusak: namanya diubah menjadi `<nama>.rusak`, lalu fiturnya mulai dari data kosong.

**Menulis.** `write(nama, data)` bekerja dalam dua langkah:

1. Isi lengkap ditulis ke `<nama>.tmp` dengan `writeFileSync` dan `flush: true`. Pilihan ini memaksa sistem benar-benar menulis ke disk.
2. File itu diganti namanya dengan `renameSync`, sehingga menggantikan file lama dalam satu langkah.

**Pengaturan.** Nilai bawaan ada di `DEFAULTS`. Saat pertama dibaca, isi `settings.json` ditumpuk di atas nilai bawaan itu. `set()` mengubah satu nilai lalu langsung menulis seluruh file. Beberapa pengaturan tidak ada di `DEFAULTS`, misalnya `passwords` dan `siteNotes`. Kode yang memakainya menentukan sendiri artinya kalau belum diisi.

**Jeda penulisan.** Data yang sering berubah tidak ditulis setiap saat. Penulisannya ditunda sebentar supaya beberapa perubahan digabung:

| Data | Jeda |
|---|---|
| Markah, Daftar Baca, catatan situs, stabilo, widget tab baru | 300 ms |
| Unduhan | 500 ms |
| Riwayat, sesi | 1 detik |
| Tulisan yang belum terkirim | 1,5 detik |
| Posisi baca | 2 detik |

Saat Cell keluar, peristiwa `before-quit` memanggil `flush()` pada riwayat, markah, unduhan, dan penyimpanan lain yang ditunda. Yang masih menunggu langsung ditulis.

**Bawaan yang berganti.** File pengaturan memuat semua nilai, termasuk yang tidak pernah kamu ubah. Karena itu bawaan baru tidak akan berlaku dengan sendirinya. Fungsi `upgrade()` membuang nilai lama satu kali, ditandai dengan `defaultsVersion`. Saat ini hanya dipakai untuk `addressCalc`.

### Kenapa begini

- Kalau file lama ditimpa langsung dan komputer mati di tengah jalan, isinya bisa terpotong. Dengan file sementara, file lama tetap utuh sampai penggantinya siap.
- File rusak disisihkan supaya tidak langsung tertimpa data kosong. Isinya masih bisa diselamatkan dengan tangan.

### Batasan

- Mati mendadak tetap bisa menghilangkan perubahan beberapa detik terakhir yang belum ditulis.
- Cell tidak memberi tahu di layar saat sebuah file rusak. Pesannya hanya ada di log.
- File sementara bisa tertinggal kalau Cell mati tepat saat menulis. File itu ditimpa pada penulisan berikutnya.

**Kode:** [settings.js](../src/main/settings.js), [index.js](../src/main/index.js)

## Halaman internal cell://

**Bawaan:** selalu aktif.

Pengaturan, Riwayat, Markah, dan tab baru adalah halaman yang dibuka sebagai tab.

### Cara kerja

Alamat `cell://` bukan protokol jaringan. `TabManager` mencocokkan namanya dengan daftar `PAGES`, lalu memuat file HTML dari dalam aplikasi dengan `loadFile`.

| Alamat | File | Preload | Awalan pesan |
|---|---|---|---|
| `cell://settings` | `settings.html` | `settings.js` | `cs:` |
| `cell://history` | `history.html` | `history.js` | `ch:` |
| `cell://bookmarks` | `bookmarks.html` | `bookmarks.js` | `bm:` |
| `cell://newtab` | `newtab.html` | `newtab.js` | `nt:` |

Nama yang tidak dikenal diarahkan ke Pengaturan. Bagian setelah `#` memilih bagian halaman, misalnya `cell://settings#newtab`.

Halaman ini bisa membaca dan mengubah datamu, jadi ada beberapa lapis pembatas:

1. **Preload khusus.** Preload adalah skrip penghubung yang berjalan sebelum halaman. `contextBridge` hanya membuka fungsi yang diperlukan halaman itu. Tab situs biasa memakai preload lain yang tidak membuka fungsi ini.
2. **Pemeriksaan pengirim.** Setiap pesan IPC (pesan antarproses) diperiksa di proses utama. `isPage()` memastikan pengirimnya memang tab halaman tersebut. Selain itu, pesannya ditolak dengan error `ditolak`.
3. **Tidak bisa berpindah ke situs.** `will-navigate` dibatalkan di tab internal. Tautan `http` dan `https` dibuka di tab biasa.
4. **Batas isi halaman.** Semua halaman ini memakai Content Security Policy, yaitu aturan sumber yang boleh dimuat. Skrip dan gaya hanya boleh dari aplikasi. Gambar boleh dari mana saja supaya ikon situs tampil, kecuali di Pengaturan.
5. **Data diperiksa lagi.** Pilihan dari halaman dicocokkan dengan daftar yang diizinkan sebelum disimpan. Alamat yang dibuka dari daftar harus `http` atau `https`.

Mengetik alamat situs di halaman internal membuat tab biasa di posisi yang sama, lalu menutup tab internalnya.

### Kenapa begini

Halaman internal punya akses ke data Cell, sehingga tidak boleh dipakai ulang untuk membuka situs web.

### Batasan

- Halaman internal tidak pernah menjadi tab privat, termasuk saat dibuka di jendela privat.
- Pengaturan, Riwayat, dan Markah dibuka satu kali per jendela. Membukanya lagi akan pindah ke tab yang sudah ada.

**Kode:** [tabs.js](../src/main/tabs.js), [settings-page.js](../src/main/settings-page.js), [history-page.js](../src/main/history-page.js), [bookmarks-page.js](../src/main/bookmarks-page.js), [newtab-page.js](../src/main/newtab-page.js), [preload](../src/preload)

## Riwayat

**Bawaan:** menyala (`saveHistory`). Diatur di Pengaturan → Privasi → Data penjelajahan.

Mencatat halaman yang kamu buka supaya bisa dicari lagi lewat ⌘Y.

### Cara kerja

**Mencatat.** Saat halaman selesai berpindah (`did-navigate`), `history.visit()` menambahkan alamat, judul, ikon, dan waktunya di depan daftar. Hanya alamat `http` dan `https` yang dicatat. Judul dan ikon biasanya baru diketahui belakangan, lalu dilengkapi oleh `history.update()`.

**Tidak dobel.** Kalau alamatnya sama dengan catatan teratas dan jaraknya kurang dari 30 menit, catatan itu hanya diperbarui waktunya. Ini mencegah muat ulang menambah banyak baris.

**Batas.** Yang disimpan adalah 10.000 catatan terbaru, ditambah halaman lama milik jejak yang disematkan.

**Halaman Riwayat.** Catatan dikelompokkan per hari. Pencarian mencocokkan judul dan alamat, dan berjalan 150 ms setelah kamu berhenti mengetik. Klik membuka tab baru, sedangkan ⌘-klik atau klik tengah membukanya di latar belakang.

**Riwayat privat.** Kunjungan dari tab privat disimpan di daftar terpisah di memori, lengkap dengan penanda sandbox-nya (kelompok data privat). Halaman Riwayat di jendela privat hanya menampilkan sandbox milik jendela itu. Isinya hilang saat sandbox-nya tidak dipakai lagi.

**Menghapus.** Menghapus seluruh riwayat biasa memicu peristiwa `cleared`. Posisi baca, tulisan yang belum terkirim, dan daftar tab yang baru ditutup ikut dikosongkan. Menghapus halaman tertentu memicu `removed`, yang ikut menghapus posisi baca dan tulisan belum terkirim di halaman itu.

### Batasan

- Tampilan Daftar memuat paling banyak 300 catatan. Untuk yang lebih lama, pakai pencarian.
- Mematikan "Simpan riwayat" hanya menghentikan pencatatan. Riwayat lama tetap ada sampai dihapus.
- Riwayat tidak terenkripsi, jadi bisa dibaca siapa pun yang punya akses ke file di akun komputermu.
- Ikon disimpan sebagai alamat gambar. Menampilkan daftar bisa membuat Cell mengambil ikon itu dari situsnya lagi.
- Menghapus riwayat tidak menghapus stabilo atau `session.json`. `session.json` hanya dirapikan kalau riwayat dipilih untuk dihapus saat Cell ditutup.
- Kalau kamu memakai tab privat di jendela biasa, riwayat privatnya tidak bisa dilihat di halaman Riwayat jendela itu.

**Kode:** [history.js](../src/main/history.js), [history-page.js](../src/main/history-page.js), [renderer/history.js](../src/renderer/history.js), [tabs.js](../src/main/tabs.js)

## Jejak

**Bawaan:** mati (`trails`). Nyalakan di Pengaturan → Privasi → Data penjelajahan, atau dari tampilan Jejak di halaman Riwayat.

Menampilkan dari halaman mana kamu sampai ke sebuah halaman, dalam bentuk pohon.

### Cara kerja

**Yang disimpan.** Tidak ada file baru. Catatan di `history.json` hanya ditambah dua id:

- `from`: halaman asal.
- `back`: kunjungan pertama ke halaman yang sama, kalau ini kunjungan ulang.

**Menentukan asal.** Setiap tab menyimpan daftar halaman sesuai urutan mundur dan maju, dicocokkan dengan `navigationHistory` milik Chromium. Saat halaman baru dimuat, `trailVisit()` memilih aturan pertama yang cocok:

```mermaid
flowchart TD
  A[Halaman baru dimuat] --> B{Dilanjutkan dari halaman Jejak?}
  B -->|ya| K[Kunjungan ulang: back]
  B -->|tidak| C{Alamat sama di posisi mundur/maju ini?}
  C -->|ya| K
  C -->|tidak| D{Alamat diketik atau dari markah?}
  D -->|ya| R[Awal jejak baru]
  D -->|tidak| E{Muat ulang halaman yang sama?}
  E -->|ya| K
  E -->|tidak| F[Cabang dari halaman asal: from]
```

Tab baru dari sebuah tautan memakai halaman pembukanya sebagai asal.

**Pindah tanpa memuat ulang.** Situs seperti YouTube dan GitHub mengganti alamat tanpa memuat halaman baru. Selama Jejak menyala, `did-navigate-in-page` ikut dicatat supaya jejaknya tidak terputus. Judulnya diperiksa lagi setelah 1,5 detik. Perubahan yang hanya mengganti `#bagian` tidak menjadi halaman baru.

**Menyusun pohon.** Pohon baru disusun saat kamu membukanya:

1. Kunjungan ulang digabung ke halaman pertamanya.
2. Setiap halaman dipasang di bawah asalnya, urut dari yang paling lama.
3. Jejak yang hanya berisi satu halaman tidak ditampilkan.
4. Satu lanjutan tetap di kolom yang sama. Kolom baru dibuat hanya kalau bercabang, maksimal 8 tingkat.

Halaman mengambil 60 jejak sekali tampil. Jejak yang menampilkan lebih dari 15 baris dipotong menjadi 12 baris dulu. Garis penghubungnya digambar dengan SVG. Cabang dan jejak bisa dilipat, tetapi lipatannya tidak disimpan.

**Nama dan sematan.** Keduanya disimpan sebagai `name` (maksimal 80 huruf) dan `pin` di halaman pertama jejak. Nama kosong mengembalikan judul halaman. Jejak yang disematkan selalu di atas dan tidak ikut terpangkas saat riwayat melewati 10.000 catatan.

**Melanjutkan.** Klik sebuah halaman untuk pindah ke tabnya kalau masih terbuka di jendela itu. Kalau tidak, halamannya dibuka lagi dan jejaknya berlanjut dari titik itu. Halaman yang sedang tampil di tab mana pun diberi tanda "Terbuka".

**Buka semua.** Satu jejak atau satu cabang bisa dibuka sekaligus, maksimal 50 tab. Lebih dari 10 halaman akan ditanyakan dulu. Tabnya dibuat dalam keadaan tidur, jadi baru dimuat saat dibuka. Alamat yang masih terbuka di jendela itu dilewati.

**Menghapus halaman di tengah jejak.** `relink()` menyambungkan lanjutannya ke kunjungan ulang yang tersisa, atau ke halaman sebelumnya. Nama dan sematan pindah ke halaman penggantinya.

### Kenapa begini

Dengan hanya menyimpan dua id dan menyusun pohon saat dilihat, Jejak hampir tidak menambah ukuran data dan tidak membebani saat menjelajah.

### Batasan

- Pencatatan mulai setelah dinyalakan. Riwayat sebelumnya tidak punya asal.
- Jejak bergantung pada riwayat. Kalau "Simpan riwayat" mati, kunjungan biasa tidak tercatat di Jejak.
- "Hapus semua" juga menghapus jejak yang bernama atau disematkan.
- Tab yang belum terlacak dicocokkan lewat alamat, yaitu ke kunjungan terakhir dengan alamat yang sama.

**Kode:** [trails.js](../src/main/trails.js), [renderer/trails.js](../src/renderer/trails.js), [history.js](../src/main/history.js), [history-page.js](../src/main/history-page.js), [index.js](../src/main/index.js)

## Mesin Ingatan

**Bawaan:** mati (`recall: false`). Nyalakan di Pengaturan → Privasi → Data penjelajahan, atau dari Riwayat → Isi halaman.

Mencari halaman yang pernah dibaca dari isinya, bukan hanya dari judul dan alamat. Contoh: `resep rendang minggu lalu`. Bisa dibuka dari Riwayat → Isi halaman, menu Tampilan, atau ⌘K.

### Cara kerja

1. Setiap 2 detik Cell memeriksa tab yang sedang dilihat. Setelah sekitar 8 detik, teks halamannya disimpan, lalu diperbarui sekali lagi setelah sekitar satu menit untuk isi yang terlambat muncul.
2. Yang diambil bagian `main` atau `article` kalau isinya cukup banyak, selain itu seluruh teks yang terlihat. Batasnya 50.000 huruf per halaman. Gambar tidak disimpan.
3. Teks masuk ke `recall.db`, yaitu basis data SQLite bawaan Electron dengan indeks pencarian teks (FTS5). Tidak ada paket tambahan atau layanan luar.
4. Saat mencari, kata umum seperti "yang" dan "cara" dibuang, dan keterangan waktu seperti "kemarin", "3 hari lalu", atau "bulan lalu" dijadikan batas tanggal. Halaman yang memuat semua kata tampil dulu, disusul yang memuat paling sedikit separuhnya.

### Yang tidak disimpan

- Tab privat, halaman Cell, mode baca, dan alamat jaringan lokal.
- Email, chat, dan bank yang dikenali dari alamatnya (`SKIP_HOST` di kodenya), serta halaman login dan pembayaran.
- Halaman yang sedang menampilkan kolom kata sandi atau nomor kartu.
- Situs yang kamu pilih lewat tombol "Jangan ingat" di hasil pencarian. Daftarnya ada di bawah halaman itu.
- Semua halaman selama "Simpan riwayat" dimatikan.

### Batasan

- Pencariannya mencocokkan kata, bukan arti. "Mobil" tidak menemukan halaman yang hanya menulis "kendaraan".
- Teksnya tidak dienkripsi, jadi orang yang bisa membuka akun komputermu bisa membacanya.
- Situs email, chat, atau bank yang tidak ada di daftar bisa ikut tersimpan. Pakai "Jangan ingat" untuk situs seperti itu.
- Halaman yang dibaca sebelum fitur dinyalakan tidak bisa dicari.
- Teks di dalam iframe, gambar, PDF, dan canvas (misalnya Google Docs) tidak ikut.

**Kode:** [recall.js](../src/main/recall.js), [history-page.js](../src/main/history-page.js), [renderer/recall.js](../src/renderer/recall.js)

## Saran kolom alamat

**Bawaan:** selalu aktif. Hitungan (`addressCalc`) menyala dan kata kunci pencarian (`searchKeywords`) mati. Keduanya diatur di Pengaturan → Umum → Pencarian.

Menawarkan halaman yang pernah kamu buka atau kamu markahi saat mengetik.

### Cara kerja

1. Toolbar mengirim ketikan ke proses utama lewat pesan `ui:suggest`.
2. Proses utama menyusun paling banyak 8 saran dan mengirimnya ke panel, yaitu lapisan terpisah di bawah kolom alamat.
3. Fokus tetap di kolom alamat. Panel hanya menampilkan dan menerima klik.

**Urutan isi panel:**

1. Pilihan utama: hasil hitungan, kata kunci pencarian, alamat, situs dari riwayat yang cocok di awal nama, atau pencarian biasa.
2. Sampai 3 markah.
3. Sampai 6 halaman dari riwayat.
4. Baris pencarian, kalau pilihan utamanya bukan pencarian biasa.

**Skor riwayat.** Kunjungan dikelompokkan per alamat, lalu diberi nilai:

| Hal yang dinilai | Nilai |
|---|---|
| Cocok di awal alamat atau di awal salah satu bagian nama situs | 100 |
| Cocok di bagian lain alamat | 40 |
| Hanya cocok di judul | 20 |
| Jumlah kunjungan | 3 per kunjungan, dihitung sampai 20 |
| Dibuka dalam 24 jam terakhir | 20 |
| Dibuka dalam 7 hari terakhir | 10 |
| Panjang alamat | dikurangi 1 per 50 huruf |

Contohnya, "wik" cocok di awal salah satu bagian `en.wikipedia.org`.

**Pelengkap otomatis.** Kalau ketikanmu adalah awal dari situs di riwayat, sisanya ditambahkan dan dipilih (diblok). Yang dipakai adalah situs yang paling sering dikunjungi. Pelengkap tidak jalan saat kamu menghapus huruf, supaya Backspace tidak "melawan", atau saat ada spasi, karena itu berarti kata pencarian.

**Keyboard.** Panah atas dan bawah memilih saran dan mengisi kolom alamat. Enter membuka saran yang dipilih kalau isi kolom memang berasal dari saran itu. Hasil hitungan disalin ke papan klip.

### Kenapa begini

Saran disusun hanya dari data di perangkatmu. Ketikan tidak dikirim ke mesin pencari sebelum kamu menekan Enter.

### Batasan

- Tidak ada saran dari internet.
- Pelengkap otomatis hanya memakai riwayat, tidak memakai markah.
- Di tab privat, riwayat yang dipakai hanya milik sandbox itu. Markah biasa tetap muncul.

**Kode:** [suggest-panel.js](../src/main/suggest-panel.js), [renderer/suggest.js](../src/renderer/suggest.js), [history.js](../src/main/history.js), [renderer/toolbar.js](../src/renderer/toolbar.js), [settings.js](../src/main/settings.js)

## Markah dan folder

**Bawaan:** selalu aktif. Simpan dengan ⌘D atau ikon bintang di tab.

Menyimpan halaman supaya mudah dibuka lagi, dengan folder bertingkat.

### Cara kerja

Markah dan folder ada dalam satu daftar di `bookmarks.json`. Folder dibedakan dengan `type: 'folder'`. Setiap item punya `folderId`, yaitu id folder induknya. Nilai `null` berarti paling luar.

```json
[
  { "id": "…", "type": "folder", "title": "Kerja", "folderId": null },
  { "id": "…", "title": "Contoh", "url": "https://contoh.com", "folderId": "…" }
]
```

- **Urutan.** Daftar disimpan dengan yang terbaru di depan. Bilah markah menampilkannya terbalik, jadi markah baru muncul di kanan.
- **Alamat unik.** Alamat yang sama hanya bisa disimpan satu kali. Hanya `http` dan `https` yang diterima.
- **Pindah folder.** Folder tidak bisa dimasukkan ke dirinya sendiri atau ke subfoldernya.
- **Hapus folder.** Seluruh isinya ikut terhapus. Folder yang berisi akan ditanyakan dulu.
- **Urungkan.** 20 penghapusan terakhir disimpan di memori beserta posisinya. `undo()` mengembalikannya ke tempat semula, termasuk folder dan isinya. Ada di halaman Markah (tombol Urungkan atau ⌘Z), menu ☰, menu Tampilan, dan ⌘K.
- **Ikon.** Saat halaman yang dimarkah dibuka lagi di tab biasa, `touch()` memperbarui ikonnya.

Setiap perubahan memicu peristiwa `changed`, sehingga bilah, popup, dan halaman Markah di semua jendela ikut diperbarui.

### Batasan

- Alamat dibandingkan persis. Alamat dengan parameter atau `#bagian` berbeda dianggap halaman lain.
- Penghapusan tidak bisa diurungkan lagi setelah Cell ditutup.

**Kode:** [bookmarks.js](../src/main/bookmarks.js), [tabs.js](../src/main/tabs.js)

## Halaman Markah

**Bawaan:** selalu tersedia, lewat ⌥⌘B atau menu ☰ → Markah.

Tempat mencari dan merapikan semua markah.

### Cara kerja

- **Isi satu tingkat.** Halaman menampilkan subfolder dulu, lalu markah di folder itu. Jalur folder di judul bisa diklik.
- **Cari.** Pencarian memeriksa judul dan alamat di semua folder, lalu menampilkan nama foldernya. Nama folder sendiri tidak ikut dicari.
- **Ubah.** Klik ganda judul atau klik tombol edit untuk mengubah judul dan alamatnya. Enter menyimpan dan Esc membatalkan. Alamat yang bukan `http` atau `https`, atau yang sudah dimarkah, ditolak. Untuk folder, hanya namanya.
- **Pindah.** Seret item ke folder atau ke jalur di judul. Tombol pindah membuka menu berisi pohon folder, dan folder yang tidak boleh dipilih dimatikan.

Seret-lepas memakai fitur bawaan HTML. Id item dibawa lewat `dataTransfer` dengan jenis `text/x-cell-bookmark`, jadi seretan lain tidak diterima.

### Batasan

Menyeret di halaman ini hanya memindahkan ke folder. Untuk mengatur urutan, pakai bilah markah atau popup foldernya.

**Kode:** [bookmarks-page.js](../src/main/bookmarks-page.js), [renderer/bookmarks.js](../src/renderer/bookmarks.js)

## Bilah markah

**Bawaan:** disembunyikan (`bookmarksBar`). Diatur di Pengaturan → Tampilan → Bilah markah, menu ☰, atau ⇧⌘B.

Baris tipis berisi markah dan folder paling luar, di bawah toolbar.

### Cara kerja

Bilah adalah lapisan `WebContentsView` setinggi 30 px di bawah toolbar. Ada tiga mode:

- **Selalu.** Di tab kosong, bilah mendorong halaman ke bawah. Di tab berisi halaman, bilah mengambang dan hanya muncul saat kursor ada di toolbar atau bilah. Bilah hilang 350 ms setelah kursor pergi.
- **Hanya di tab baru.** Bilah muncul di tab kosong dan di halaman tab baru Cell.
- **Sembunyikan.**

⇧⌘B berpindah antara "Selalu" dan mode sebelumnya, yang dicatat di `bookmarksBarPrevious`.

**Seret-lepas.** Posisi kursor menentukan hasilnya. Paruh kiri menaruh sebelum item, dan paruh kanan sesudahnya. Khusus folder, bagian tengah (25–75%) memasukkan item ke folder itu. Id item dibawa lewat `dataTransfer` dengan jenis `text/x-cell-bm`, sehingga item bisa diseret antara bilah dan popup folder walaupun keduanya lapisan terpisah.

Selama menyeret, bilah tidak digambar ulang dan tidak disembunyikan. Kalau elemennya diganti di tengah jalan, seretannya akan batal.

**Tidak muat.** Markah yang melewati tepi kanan disembunyikan dan dipindah ke menu tombol ».

**Klik kanan** membuka menu untuk membuka, menyalin alamat, atau menghapus. Untuk folder tersedia ganti nama dan hapus.

### Kenapa begini

Bilah mengambang di atas halaman supaya halaman tidak bergeser. Bilah hanya muncul saat diperlukan supaya tidak menutupi bagian atas situs.

### Batasan

- Hanya isi paling luar yang tampil langsung di bilah.

**Kode:** [bookmarks-bar.js](../src/main/bookmarks-bar.js), [renderer/bmbar.js](../src/renderer/bmbar.js), [tabs.js](../src/main/tabs.js)

## Popup isi folder

**Bawaan:** muncul saat folder di bilah markah diklik.

Menampilkan isi folder dan membuatnya bisa diseret.

### Cara kerja

Popup ini adalah lapisan selebar 280 px. Klik markah untuk membuka, klik subfolder untuk masuk, dan klik ‹ untuk kembali. Klik ganda judul untuk mengganti nama folder.

Saat menyeret, tepi atas dan bawah item dipakai untuk mengurutkan, dan bagian tengah subfolder untuk memasukkan. Menjatuhkan di ‹ mengeluarkan item ke folder induk. Menjatuhkan di area kosong memasukkannya ke folder yang sedang dibuka.

Popup tertutup saat kehilangan fokus, kecuali selama menyeret, karena macOS memindahkan fokus ketika seretan dimulai. Selama popup terbuka, bilah yang mengambang tetap tampil.

### Kenapa begini

Popup ini menggantikan menu bawaan macOS, yang isinya tidak bisa diseret. Folder di dalam tombol » masih memakai menu bawaan, lengkap dengan "Buka Semua" kalau isinya lebih dari satu halaman.

**Kode:** [bookmark-folder-panel.js](../src/main/bookmark-folder-panel.js), [renderer/bmfolder.js](../src/renderer/bmfolder.js)

## Popup bintang

**Bawaan:** muncul saat bintang diklik atau ⌘D ditekan.

Merapikan nama dan folder markah yang baru disimpan.

### Cara kerja

Markah langsung tersimpan begitu popup muncul. Popup hanya untuk mengubah nama, memilih folder, membuat folder baru, atau menghapusnya. Folder baru dibuat di dalam folder yang sedang terpilih.

- Klik di luar popup atau Enter menyimpan perubahan.
- Esc mengembalikan nama dan folder semula, tetapi markahnya tetap ada.
- Untuk halaman yang sudah dimarkah, popup terbuka dengan judul "Edit markah". Klik bintang tidak langsung menghapusnya.

⌘D dikirim ke toolbar dulu sebagai klik pada bintang, supaya popup muncul tepat di bawahnya. Setelah popup tertutup, klik bintang dalam 250 ms diabaikan. Tanpa jeda itu, klik untuk menutup akan membukanya lagi.

**Kode:** [bookmark-bubble.js](../src/main/bookmark-bubble.js), [renderer/bmbubble.js](../src/renderer/bmbubble.js)

## Impor dari browser lain

**Bawaan:** dijalankan manual di Pengaturan → Impor & Backup.

Memindahkan markah dan riwayat ke Cell. Semuanya dibaca dari file di komputermu.

### Cara kerja

**Sumber yang didukung:**

| Sistem | Sumber |
|---|---|
| macOS | Chrome, Brave, Edge, Arc, Safari |
| Windows | Chrome, Brave, Edge, Arc |
| Linux | Chrome, Brave, Edge |
| Semua | File HTML markah, yang bisa diekspor browser lain |

Cell hanya menampilkan sumber yang foldernya ditemukan. Setiap profil Chrome dan sejenisnya tampil terpisah, dengan nama dari file `Local State`.

**Chrome dan sejenisnya.** Markah dibaca dari file JSON `Bookmarks`. Riwayat ada di database SQLite `History`. File ini terkunci selama browsernya terbuka, jadi Cell menyalinnya ke folder sementara, membukanya sebagai *read-only* dengan `node:sqlite`, lalu menghapus salinannya. Waktu Chrome dihitung sejak tahun 1601, sehingga diubah dulu ke format biasa.

**Safari.** File `Bookmarks.plist` diubah ke XML dengan alat bawaan macOS `/usr/bin/plutil`, lalu diurai. Riwayatnya juga database SQLite, dengan waktu sejak tahun 2001.

**File HTML.** Cell membaca format Netscape, yaitu format ekspor markah yang umum, dan mempertahankan foldernya.

**Penggabungan:**

- Markah masuk ke folder baru, misalnya "Dari Chrome". Alamat yang sudah ada dilewati, dan folder yang akhirnya kosong tidak dibuat.
- Riwayat dibatasi 5.000 kunjungan terbaru per impor. Kunjungan dengan alamat dan waktu yang sama persis dilewati. Hasilnya diurutkan lagi menurut waktu.

### Batasan

- Safari memerlukan izin Akses Disk Penuh di Pengaturan Sistem. Tanpa itu macOS menolak, dan Cell menampilkan cara mengatasinya.
- Di Windows, riwayat tidak bisa disalin selama browser asalnya terbuka. Tutup dulu browsernya.
- Kata sandi, cookie, dan ikon tidak ikut lewat impor ini. Firefox hanya bisa lewat file HTML.

**Kode:** [importer.js](../src/main/importer.js), [bookmarks.js](../src/main/bookmarks.js), [history.js](../src/main/history.js)

## Ekspor markah

**Bawaan:** dijalankan manual di Pengaturan → Impor & Backup → Ekspor.

Menyimpan semua markah ke satu file HTML yang bisa diimpor browser lain. Cell menelusuri folder satu per satu dan menulisnya dalam format Netscape, lengkap dengan susunan folder dan tanggal ditambahkan (`ADD_DATE`). Karakter khusus di judul dan alamat diubah supaya tidak merusak HTML. Ikon tidak ikut.

**Kode:** [importer.js](../src/main/importer.js), [settings-page.js](../src/main/settings-page.js)

## Backup dan pulihkan

**Bawaan:** dijalankan manual di Pengaturan → Impor & Backup. "Sertakan riwayat" mati.

Menyimpan data Cell ke satu file `.json`, lalu memulihkannya di sini atau di komputer lain.

### Cara kerja

**Yang ikut dan tidak:**

| Ikut | Tidak ikut |
|---|---|
| Pengaturan, termasuk izin, pemblokir, dan zoom per situs | Password kunci privat (`privateLockHash`) |
| Markah dan folder | Kata sandi tersimpan |
| Sticky note, daftar tugas, dan gambar latar | Isi kolom kata sandi di macro |
| Daftar Baca, catatan situs, stabilo, Poles, dan macro | Tab yang terbuka, daftar unduhan, posisi baca, dan tulisan belum terkirim |
| Riwayat beserta Jejak, kalau dipilih | Cookie, login, dan cache |

**Membuat.** Perubahan yang masih menunggu ditulis dulu dengan `flush()`. Setelah itu semua file dibaca dan digabung ke satu objek dengan penanda `app: 'Cell'` dan `format: 1`.

**Memulihkan:**

1. File diperiksa. Yang tidak punya penanda Cell, atau formatnya lebih baru dari 1, ditolak.
2. Cell menampilkan tanggal backup serta jumlah markah dan riwayatnya, lalu meminta persetujuan.
3. File data ditimpa. Password kunci privat yang sekarang tetap dipakai. Kata sandi di macro yang sama juga dipertahankan kalau langkahnya cocok.
4. Cell dibuka ulang dengan `app.relaunch()` dan `app.exit(0)`.

Catatan situs, stabilo, dan macro disaring dulu supaya hanya bentuk yang dikenal yang masuk. Data yang tidak ada di backup lama, misalnya macro, dibiarkan seperti sekarang.

### Kenapa begini

`app.exit(0)` dipakai supaya Cell keluar tanpa menyimpan ulang data lama dari memori, yang akan menimpa hasil pemulihan.

### Batasan

- File backup tidak terenkripsi. Simpan di tempat yang aman, terutama kalau berisi riwayat.
- Memulihkan berarti mengganti, bukan menggabungkan. Pengaturan dan markah yang sekarang hilang kalau tidak ada di backup.
- `app.exit(0)` melewati penghapusan `running.lock`, jadi file itu dihapus lebih dulu. Tanpa itu, Cell mengira dirinya tertutup tidak wajar.
- Lokasi folder unduhan ikut dipulihkan, padahal foldernya mungkin tidak ada di komputer lain.
- Belum ada backup otomatis.

**Kode:** [importer.js](../src/main/importer.js), [settings-page.js](../src/main/settings-page.js), [macros.js](../src/main/macros.js), [newtab-bg.js](../src/main/newtab-bg.js)

## Halaman tab baru

**Bawaan:** kosong (`newTabPage: 'blank'`). Pilih "Jam & situs favorit" di Pengaturan → Tab Baru.

Mengganti tab kosong dengan halaman berisi jam, situs favorit, dan widget pilihanmu.

### Cara kerja

Kalau nilainya `speed`, tab tanpa alamat membuka `cell://newtab`. Menyalakan widget dari Pengaturan otomatis mengganti "Kosong" ke halaman ini.

**Tanpa kedip.** Preload mengambil semua data awal sekaligus dengan `sendSync` sebelum halaman digambar. Jadi jam, jadwal, dan widget langsung tampil benar.

**Panel ⚙︎.** Ikon di kanan bawah mengubah pengaturan yang sama dengan halaman Pengaturan. Setiap perubahan dikirim ke tab baru lain dan ke Pengaturan yang sedang terbuka.

**Mengetik langsung.** Fokus dikembalikan ke kolom alamat setelah halaman dimuat. Kalau kamu mengetik saat halaman sempat mengambil fokus, hurufnya diteruskan ke kolom alamat lewat `nt:type`.

**Posisi widget.** Kartu bisa digeser ke mana saja. Posisinya disimpan sebagai pecahan 0–1 dari ruang yang tersedia, jadi tetap pas saat ukuran jendela berubah.

### Batasan

- Tab privat selalu kosong.
- Kalau dua tab baru terbuka, tab yang sedang dipakai mengetik tidak digambar ulang. Perubahan terakhir yang disimpan akan menang.

**Kode:** [newtab-page.js](../src/main/newtab-page.js), [renderer/newtab.js](../src/renderer/newtab.js), [renderer/newtab-panel.js](../src/renderer/newtab-panel.js), [renderer/widgets.js](../src/renderer/widgets.js), [preload/newtab.js](../src/preload/newtab.js)

## Jam dan tanggal

**Bawaan:** menyala di halaman tab baru, format 24 jam, tanpa detik (`newtabClock`, `clockFormat`, `clockSeconds`). Diatur di Pengaturan → Tab Baru atau panel ⚙︎.

Menampilkan waktu dari komputermu. Halaman memperbaruinya setiap detik dengan `toLocaleTimeString` dan `toLocaleDateString`, mengikuti bahasa antarmuka Cell.

**Kode:** [renderer/newtab.js](../src/renderer/newtab.js)

## Situs favorit

**Bawaan:** menyala di halaman tab baru (`newtabSites`). Diatur di Pengaturan → Tab Baru atau panel ⚙︎.

Menampilkan 8 situs yang paling sering kamu buka.

### Cara kerja

`topSites()` mengelompokkan riwayat biasa per nama situs, lalu mengurutkannya menurut jumlah kunjungan. Kalau sama, yang terakhir dibuka didahulukan. Judul diambil hanya dari halaman depan situs, karena judul artikel tidak cocok menjadi nama situs. Judul yang terlalu panjang diganti dengan nama dari alamatnya.

Tombol × menyembunyikan situs dengan mencatat namanya di `newTabHidden`, maksimal 200. Tombol "Tampilkan Lagi" di Pengaturan → Tab Baru mengosongkan catatan itu.

### Batasan

- Daftarnya mengikuti riwayat, jadi kosong setelah riwayat dihapus. Situs tidak bisa ditambahkan atau diurutkan sendiri.
- "Tampilkan Lagi" berlaku untuk semua situs sekaligus, tidak bisa satu per satu.

**Kode:** [history.js](../src/main/history.js), [newtab-page.js](../src/main/newtab-page.js), [renderer/newtab.js](../src/renderer/newtab.js)

## Sticky note

**Bawaan:** mati (`newtabNotes`). Nyalakan di Pengaturan → Tab Baru atau panel ⚙︎.

Catatan kecil di halaman tab baru, dengan lima warna. Tersimpan otomatis 300 ms setelah ketikan terakhir. Batasnya 30 catatan, masing-masing 5.000 huruf, dan kelebihannya dipotong saat disimpan. Catatan yang berisi akan ditanyakan dulu sebelum dihapus. Mematikan fitur ini hanya menyembunyikan catatan, tidak menghapusnya.

**Kode:** [renderer/widgets.js](../src/renderer/widgets.js), [newtab-page.js](../src/main/newtab-page.js)

## Daftar tugas

**Bawaan:** mati (`newtabTodo`). Nyalakan di Pengaturan → Tab Baru atau panel ⚙︎.

Satu daftar tugas dengan kotak centang, jumlah yang belum selesai, dan tombol "Hapus selesai". Disimpan bersama sticky note di `newtab-widgets.json`. Batasnya 200 tugas, masing-masing 300 huruf. Tugas belum bisa diurutkan atau diberi pengingat.

**Kode:** [renderer/widgets.js](../src/renderer/widgets.js), [newtab-page.js](../src/main/newtab-page.js)

## Kartu Daftar Baca

**Bawaan:** mati (`readingList`). Nyalakan di Pengaturan → Tab Baru atau panel ⚙︎.

Menampilkan halaman yang kamu simpan untuk dibaca nanti, lewat ⇧⌘D atau klik kanan. Kartu memuat sampai 100 halaman, dan yang sudah dibaca dilipat di bawah. Membuka halaman dari kartu langsung menandainya sudah dibaca. Menyimpan alamat yang sama lagi menaikkannya ke atas dan menandainya belum dibaca. Yang disimpan hanya alamat, judul, dan ikonnya, bukan isi halaman.

**Kode:** [reading-list.js](../src/main/reading-list.js), [renderer/widgets.js](../src/renderer/widgets.js)

## Jadwal sholat

**Bawaan:** mati (`prayerTimes`). Nyalakan di Pengaturan → Tab Baru atau panel ⚙︎, lalu pilih kota.

Menampilkan waktu sholat hari ini dan sisa waktu menuju sholat berikutnya.

### Cara kerja

**Kota.** Ada 67 kota, masing-masing dengan lintang, bujur, dan zona waktu. Kalau belum dipilih, Cell menebak dari zona waktu komputer dan menampilkan ajakan memilih kota. Tebakan bisa meleset cukup jauh. Seluruh zona WIB ditebak Jakarta, padahal waktu di Surabaya berbeda sekitar 24 menit.

**Perhitungan.** Rumus posisi matahari mengikuti praytimes.org:

1. Tanggal di kota itu diubah menjadi nomor hari astronomi (*julian date*).
2. Dari situ dihitung *deklinasi*, yaitu posisi matahari di utara atau selatan khatulistiwa, dan *equation of time*, yaitu selisih waktu matahari dengan jam.
3. Tengah hari dihitung dari bujur kota: `12 − selisih − bujur / 15`, dalam jam UTC.
4. Waktu lain adalah jarak dari tengah hari sampai matahari berada pada sudut tertentu.

| Waktu | Dasar | Penyesuaian |
|---|---|---|
| Subuh | Matahari 20° di bawah ufuk | +2 menit |
| Terbit | 0,833° di bawah ufuk | −2 menit |
| Dzuhur | Tengah hari | +2 menit |
| Ashar | Panjang bayangan menurut mazhab Syafi'i | +2 menit |
| Maghrib | 0,833° di bawah ufuk | +2 menit |
| Isya | 18° di bawah ufuk | +2 menit |

Sudutnya mengikuti metode Kemenag RI. Penyesuaian 2 menit disebut ihtiyat, yaitu pengaman. Hasilnya dibulatkan ke menit, ditampilkan dalam zona waktu kota, dan diperbarui setiap menit.

**Lintang tinggi.** Di London atau Berlin saat musim panas, matahari tidak turun sampai 18° atau 20° di bawah ufuk. Subuh dan Isya lalu dihitung sebagai bagian dari panjang malam, yaitu sudut dibagi 60 (aturan *angle-based* dari praytimes.org). Aturan ini juga menjadi batas terjauh, dan tidak berpengaruh di Indonesia.

### Kenapa begini

Semua dihitung di perangkat, jadi tidak perlu internet dan lokasimu tidak dikirim ke mana pun.

### Batasan

- Hasilnya bisa berbeda beberapa menit dari jadwal resmi. Ketinggian tempat tidak dihitung.
- Kota di luar daftar tidak bisa ditambahkan.
- Setelah Isya, sisa waktu menuju Subuh besok tidak ditampilkan.
- Di kota lintang tinggi, Subuh dan Isya musim panas adalah perkiraan. Masjid setempat bisa memakai aturan lain.

**Kode:** [renderer/prayer.js](../src/renderer/prayer.js), [prayer-cities.js](../src/main/prayer-cities.js), [renderer/newtab.js](../src/renderer/newtab.js)

## Latar tab baru

**Bawaan:** polos (`newtabBg: null`). Diatur di Pengaturan → Tab Baru atau panel ⚙︎.

Memberi halaman tab baru latar warna, gradasi, atau gambar.

### Cara kerja

Tersedia 7 warna, warna bebas, dan 8 gradasi. Untuk gambar, alurnya seperti ini:

1. Kamu memilih file, maksimal 80 MB. Di macOS, HEIC dan TIFF diubah ke JPEG dulu dengan alat bawaan `/usr/bin/sips`, karena Chromium tidak mengenalnya.
2. Halaman mengecilkan gambar sampai sisi terpanjangnya 2.560 px dengan `OffscreenCanvas`, lalu menyimpannya sebagai JPEG kualitas 85%.
3. Gambar yang sama diperkecil lagi menjadi 16×16 titik untuk menghitung warna rata-ratanya.
4. Proses utama memeriksa bahwa hasilnya memang JPEG dan tidak lebih dari 12 MB, lalu menyimpannya sebagai `newtab-bg-<angka>.jpg`. Gambar sebelumnya dihapus.

**Teks tetap terbaca.** Untuk warna dan gradasi, teks menjadi terang atau gelap sesuai kecerahan latarnya. Untuk gambar, teksnya selalu putih dan gambarnya digelapkan 15–50%. Makin terang gambarnya, makin gelap lapisannya. Warna rata-rata tampil selama gambar dimuat.

### Kenapa begini

Gambar dikecilkan supaya tab baru tetap ringan. Cell memakai salinan, jadi file aslinya tidak disentuh dan boleh dipindahkan.

### Batasan

Bagian transparan menjadi putih, dan gambar bergerak menjadi diam. Hanya satu gambar yang disimpan.

**Kode:** [newtab-bg.js](../src/main/newtab-bg.js), [renderer/nt-bg.js](../src/renderer/nt-bg.js), [renderer/newtab.js](../src/renderer/newtab.js)

## Bahasa antarmuka

**Bawaan:** mengikuti bahasa sistem (`language: null`). Ganti di Pengaturan → Umum → Bahasa.

Menampilkan menu, toolbar, dan halaman Cell dalam bahasa Indonesia atau Inggris.

### Cara kerja

**Memilih bahasa.** Kalau belum dipilih, Cell memeriksa `app.getLocale()`. Sistem berbahasa Indonesia memakai Indonesia, dan selain itu Inggris.

**Kamus.** Teks Indonesia di kode sekaligus menjadi kunci. `t('Buka')` mencari padanannya di `en.json`. Untuk bahasa Indonesia, `id.json` hanya mengganti istilah yang di kode masih Inggris, misalnya "Download" menjadi "Unduhan". Teks yang tidak ada di kamus ditampilkan apa adanya. Bagian seperti `{n}` diisi dengan nilai saat itu.

**Di halaman Cell.** Preload mengambil kamus secara sinkron. Setelah itu `renderer/i18n.js` menelusuri teks, `placeholder`, `title`, dan `aria-label` di HTML, lalu menerjemahkannya. Teks yang dibuat skrip memakai `window.i18n.t()`.

**Shortcut.** Di Windows dan Linux, simbol seperti ⌘ diubah menjadi `Ctrl+`. `MutationObserver`, yaitu pengamat perubahan halaman, ikut mengubah teks yang muncul belakangan. Shortcut yang kamu ganti juga disesuaikan di dalam teks.

**Setelah diganti.** Menu dibangun ulang, lalu toolbar, popup, dan halaman Cell dimuat ulang. Halaman web di tab tidak dimuat ulang.

### Batasan

- Hanya ada dua bahasa. Setelah bahasa dipilih, belum ada pilihan untuk kembali mengikuti sistem.
- Terjemahan yang terlewat akan tampil dalam bahasa Indonesia di antarmuka Inggris.
- Bahasa ini tidak mengubah isi situs web.

**Kode:** [i18n.js](../src/main/i18n.js), [renderer/i18n.js](../src/renderer/i18n.js), [en.json](../src/locales/en.json), [id.json](../src/locales/id.json), [index.js](../src/main/index.js)

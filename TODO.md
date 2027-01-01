# TODO — Cell Browser

Ide fitur berikutnya, dikelompokkan menurut manfaatnya.
Status: `[ ]` belum · `[~]` sedang dikerjakan · `[x]` selesai

## Penting untuk dipakai sehari-hari

- [x] **1. Find in page (⌘F)** — cari teks di halaman lewat bar kecil di bawah toolbar; ⌘G / ⇧⌘G untuk hasil berikutnya/sebelumnya.
- [x] **2. Jendela privat (⇧⌘N)** — jendela terpisah dengan toolbar ungu; tidak menyimpan riwayat, cookie, atau cache, semua dihapus saat ditutup. Opsional: tab privat di jendela yang sama (Pengaturan → Privasi). Cell kini mendukung banyak jendela.
  - [x] **Pemisahan data privat** — Bersama (seperti Chrome), Per jendela, atau Per tab (seperti Safari). Sandbox ditandai warna grup; tab satu grup selalu berdampingan; link & popup ikut sandbox tab asalnya.
  - [x] **Riwayat privat** — ⌘Y di jendela privat hanya menampilkan riwayat sesi privat itu (di memori saja).
  - [x] **Pengaturan situs sementara** — tingkat pemblokir & izin yang diubah di sandbox privat tidak disimpan, hilang saat ditutup.
- [x] **3. Halaman tab baru opsional** — jam dan situs yang paling sering dibuka. Bisa dipilih di Pengaturan (bawaan tetap kosong, sesuai PRD).
- [x] **4. Pulihkan setelah crash** — tab yang crash menampilkan tombol "Muat ulang"; kalau Cell tertutup tidak wajar, tab terakhir dipulihkan saat dibuka lagi.

## Privasi

- [x] **5. Izin situs per situs** — izin kamera, mikrofon, lokasi, notifikasi, dll. disimpan permanen; bisa dilihat, diubah, dan dicabut per situs di Pengaturan → Privasi, plus bawaan "Tanya / Blokir semua" per jenis izin.
- [x] **6. Hapus data saat Cell ditutup** — pilih cookie & data situs, cache, riwayat, dan/atau daftar unduhan; situs pengecualian tetap login; ada tombol "Hapus sekarang".
- [x] **Blokir iklan video YouTube (tingkat Sedang)** — perbaikan khusus ala `json-prune` uBlock, tanpa merusak halaman seperti tingkat Ketat.
- [x] **7. Bersihkan link pelacak** — buang `utm_*`, `fbclid`, `gclid`, dan sejenisnya dari URL sebelum halaman dibuka. **Harus bisa on/off** (kadang parameter dibutuhkan untuk link affiliate).
- [x] **8. Peringatan HTTP** — tanda di bilah alamat untuk situs yang tidak memakai HTTPS.
- [x] **25. Kunci jendela & tab privat** — password Cell (hash scrypt), kunci saat pindah jendela atau setelah 1–30 menit; lupa password hanya lewat Pengaturan.
- [x] **Saran address bar di mode privat** — hanya dari riwayat privat sandbox yang sama.
- [x] **DNS aman otomatis untuk DuckDuckGo** — memilih DuckDuckGo menyalakan DNS over HTTPS (bisa dimatikan manual).
- [x] **32. Poles (opsional; Inggris: Polish)** — gaya tampilan per situs: nuansa (gelap, gelap hangat, sepia, hangat, redup, abu-abu), warna tautan & font, sembunyikan elemen, atau CSS sendiri; diatur per situs (mirip "Boosts" di Arc).
- [x] **33. Mode HTTPS saja** — alamat http:// dibuka lewat https://; kalau tidak didukung muncul peringatan dengan "Tetap buka (tidak aman)" (berlaku per situs sampai Cell ditutup). Alamat lokal dikecualikan. Opsional, Pengaturan → Privasi.
- [ ] **34. Perlindungan fingerprinting** — kaburkan canvas, audio, dan daftar font yang dipakai untuk melacak tanpa cookie.
- [x] **42. Tutup banner cookie otomatis** — banner "Terima cookie?" disembunyikan, dengan sakelar sendiri (tidak tergantung tingkat pemblokir).
- [x] **43. JavaScript mati per situs** — sakelar di popup perisai untuk situs berat atau penuh pelacak.

## Kenyamanan

- [x] **9. Mode baca** — tampilkan artikel tanpa iklan dan elemen lain, dengan pilihan ukuran huruf dan tema terang/sepia/gelap.
- [x] **10. Picture-in-Picture** — video mengambang di pojok layar, lewat tombol atau menu klik kanan.
- [x] **11. Gestur trackpad** — geser dua jari ke kiri/kanan untuk mundur/maju.
  - [x] **Tarik ke bawah untuk muat ulang** — di paling atas halaman, geser dua jari ke bawah lalu lepas (momentum usapan tidak memicu). Semua gestur opsional, bawaan mati.
- [x] **12. Zoom per situs yang diingat**
- [x] **13. Grup tab / Workspace** — misalnya "Kerja" dan "Pribadi" dengan set tab terpisah.
- [x] **18. Jadwal sholat di tab baru** — opsional, dihitung di perangkat (metode Kemenag), kota dipilih di Pengaturan.
- [x] **19. Sticky note & daftar tugas di tab baru** — opsional, bisa digeser ke mana saja di halaman, disimpan lokal.
- [x] **20. Belah layar** — opsional, dua halaman kiri-kanan dalam satu tab (tab privat juga bisa).
- [x] **21. Screenshot halaman** — bagian terlihat (⇧⌘S) atau seluruh halaman (⌥⇧⌘S); disimpan + disalin ke clipboard, thumbnail melayang di kanan atas (klik buka, seret kirim).
- [x] **22. Cetak (⌘P)** — dialog cetak macOS, termasuk Simpan sebagai PDF.
- [x] **23. Folder markah** — folder bertingkat, popup markah ala Chrome dari bintang (nama, folder, folder baru), seret-lepas di bilah markah & popup folder, ganti nama/hapus folder dari bilah.
- [x] **24. Panel pengaturan tab baru** — ikon ⚙︎ di tab baru: jam (24/12 jam, detik), situs favorit, jadwal sholat & kota, sticky note, daftar tugas.
- [x] **27. Tidurkan tab otomatis** — opsional (Mati / 5 menit–2 jam); tab dilepas dari memori, riwayat mundur/maju tetap; tab aktif, bersuara, & privat tidak ditidurkan.
- [x] **28. Ikon suara di tab + mute** — 🔊 di tab yang berbunyi, klik untuk bisukan (juga di klik kanan tab). Opsional, Pengaturan → Tab & Jendela.
- [x] **29. Command palette (⌘K)** — satu kotak untuk mencari tab terbuka, perintah (dengan shortcut), markah, riwayat, atau membuka/mencari alamat; riwayat biasa disembunyikan di mode privat.
- [x] **30. Kirim ke HP lewat QR** — panel QR (qrcode-generator, dibuat di perangkat) dari menu Tampilan, klik kanan halaman/tautan, dan ⌘K. Opsional.
- [x] **31. Daftar Baca (Baca Nanti)** — opsional; ⇧⌘D / klik kanan halaman atau tautan / ⌘K; kartu di tab baru yang bisa digeser, tandai dibaca, hapus.
- [x] **36. Salin tautan bersih (⇧⌘C)** — salin alamat halaman tanpa parameter pelacak, dengan konfirmasi kecil "Tersalin".
- [x] **37. Intip tautan** — ⇧+klik tautan membuka jendela mengambang (session tab asal), Esc/klik di luar/× tutup, "Buka di tab". Opsional.
- [x] **38. Sematkan tab (pin)** — tab penting jadi ikon kecil di kiri, tidak ikut "Tutup Tab Lain", dibuka lagi saat Cell dimulai.
- [ ] **39. Kontrol kecepatan video** — 1× / 1,5× / 2× di dekat tombol PiP, plus shortcut.
- [x] **40. Mode fokus** — sembunyikan toolbar & bilah markah, muncul lagi saat kursor ke atas (⇧⌘F, Pengaturan → Tampilan → Toolbar).
- [x] **44. Atur tombol toolbar** — pilih tombol yang tampil dan ubah urutannya (seret, bisa pindah sisi kiri/kanan) di Pengaturan → Tampilan. Menu ☰ selalu ada.
- [x] **45. Macro (opsional)** — rekam klik, ketikan & alamat di satu tab lalu putar ulang (menu Tampilan, ⌘K, Pengaturan → Macro). Kata sandi tidak direkam. Loop data CSV ({{kolom}}), jeda saat captcha, langkah "Ambil ke CSV" (klik kanan saat merekam) + simpan hasil, simpan baris gagal, impor/ekspor macro (satu, per situs, semua).
- [ ] **46. Macro di dalam iframe** — suntik perekam ke setiap frame (`mainFrame.framesInSubtree`), catat frame di tiap langkah (alamat/`name` iframe), jalankan aksi di frame itu. Catatan: di frame skrip berjalan di dunia halaman (tidak terisolasi); iframe captcha tetap dikecualikan.
- [x] **47. Kunci privat otomatis** — kunci saat Mac dikunci/tidur, saat Mac diam N menit (tombol "Sedang menonton" di toolbar menahannya, maks. 4 jam), dan ⌘; untuk kunci seketika (tekan lagi: yang terkunci disembunyikan, munculkan lewat Pengaturan → Privasi). Saat terkunci, video & audio di tab privat dijeda dan dibisukan. Semua opsional, perlu password kunci.
- [x] **41. Peringatan tab ganda** — pil "Sudah terbuka · Pindah" di toolbar selama 8 detik; tab baru untuk alamat itu ditutup saat pindah. Opsional.

## Performa

- [x] **Lebih ringan dari Chrome saat kosong** — popup & bilah markah dibuat saat dibutuhkan dan dilepas setelah 1 menit tidak dipakai.

## Data

- [x] **14. Impor dari Chrome / Safari** — markah (beserta folder) dan riwayat dari Chrome, Brave, Edge, Arc (semua profil) & Safari, atau dari file HTML markah. Pengaturan → Impor & Backup.
- [x] **15. Ekspor / backup** — ekspor markah ke HTML standar; backup & pulihkan pengaturan, markah, izin/pemblokir per situs, zoom, catatan & tugas (riwayat opsional) ke satu file `.json`.

## Distribusi

- [ ] **16. Cell.app + `.dmg`** — bisa dibuka dari Dock dan Launchpad tanpa `npm start`, lengkap dengan ikon aplikasi.
- [x] **26. Ikon aplikasi** — sel kaca di atas kotak putih (`assets/icon.svg`, `.png`, `.icns`), dipakai di Dock & jendela Tentang.
- [ ] **35. Pembaruan otomatis** — cek versi baru dari GitHub Releases tanpa telemetry; kerjakan bersama poin 16.
- [ ] **17. Dukungan passkey** — login dengan passkey (Touch ID + iCloud Keychain), misalnya di Google. Electron belum mendukungnya, jadi perlu modul native macOS (AuthenticationServices) dan aplikasi yang ditandatangani dengan entitlement; kerjakan bersama poin 16. Sementara ini: pilih "Try another way" di halaman login.

## Windows

- [x] **48. Simbol shortcut sesuai sistem** — teks buatan Cell (tooltip, Pengaturan, palette, pesan) menampilkan ⌘ ⌥ ⇧ ⌃ di Mac dan Ctrl+ / Alt+ / Shift+ di Windows. Shortcut-nya sendiri sudah `CmdOrCtrl`.
- [x] **49. Bingkai jendela Windows** — tombol minimize/maximize/close bawaan di kanan toolbar (title bar overlay, warnanya ikut toolbar); toolbar tidak menyisakan ruang tombol macOS di kiri; menu aplikasi khas macOS tidak dipakai.
- [x] **50. Teks "Mac" → "komputer" di Windows** — misalnya "Kunci saat komputer dikunci (Win+L) atau tidur", "Saat komputer diam".
- [x] **51. Impor dari browser lain di Windows** — jalur profil Chrome/Edge/Brave versi Windows (`%LOCALAPPDATA%`); impor Safari hanya di Mac.
- [x] **55. Catatan per situs** — opsional; ikon catatan di kolom alamat (titik = ada catatan), klik kanan halaman / ⌘K; tersimpan otomatis per situs di perangkat ini, tidak di jendela privat; daftar & hapus di Pengaturan.
- [x] **56. Hapus data situs ini** — tombol "Hapus data" di popup perisai, klik kanan halaman, dan ⌘K; konfirmasi dulu, hapus cookie & penyimpanan situs itu (termasuk subdomain) lalu muat ulang; situs lain tidak tersentuh.
- [x] **57. Penyimpanan & backup lebih aman** — file data ditulis lewat file sementara, file rusak disisihkan sebagai `.rusak`, perubahan yang tertunda ditulis saat keluar; backup berisi catatan situs & macro (tanpa kata sandi).
- [x] **58. Login HTTP, berbagi layar & "Tinggalkan halaman?"** — kotak login untuk router/NAS/situs kantor, getDisplayMedia (pemilih macOS 15+ atau pemilih Cell), konfirmasi saat halaman punya perubahan belum disimpan.
- [x] **59. Konfirmasi saat menutup tab/jendela** — ⌘W, ×, Tutup Tab Lain, tutup jendela, dan ⌘Q bertanya dulu kalau situsnya melaporkan perubahan belum disimpan (beforeunload); satu pertanyaan untuk banyak tab.
- [x] **60. Latar tab baru** — opsional (bawaan polos): warna, gradasi, atau gambar dari komputer (JPG/PNG/WebP/HEIC, dikecilkan ke 2560 px); diatur dari ⚙︎ di tab baru atau Pengaturan → Tab Baru; ikut backup.
- [x] **61. Cari teks yang dipilih** — klik kanan teks yang diblok → "Cari di <search engine>".
- [x] **62. Kata kunci pencarian** — `yt kucing` di kolom alamat langsung mencari di YouTube; daftar kata kunci bisa ditambah sendiri. Opsional.
- [x] **63. Rem situs pengganggu** — batas menit per hari dan/atau jam blokir per situs, juga di tab privat; peringatan 1 menit sebelumnya, +5 menit sekali sehari. Opsional.
- [x] **64. Bacakan halaman** — artikel dibacakan dengan suara bawaan sistem. Opsional.
- [x] **65. Stabilo** — tandai kalimat di halaman, muncul lagi saat halaman dibuka kembali. Opsional.
- [x] **66. Hitung di kolom alamat** — `250000*12` langsung menampilkan hasilnya di saran. Menyala dari awal, bisa dimatikan di Pengaturan → Umum.
- [x] **67. Simpan & isi kata sandi** — opsional (Pengaturan → Kata Sandi). Terenkripsi di perangkat (kunci di Keychain), diisi hanya saat diklik lewat ikon kunci di kolom alamat; menawarkan simpan/perbarui setelah login berhasil, login dua langkah, kata sandi acak saat mendaftar; Touch ID untuk melihat, menyalin & mengekspor; impor/ekspor CSV. Hanya https & alamat lokal, tidak disimpan dari tab privat, tidak ikut backup. Belum: formulir login di dalam iframe dan di jendela popup login.
- [x] **68. Jeda & lanjutkan unduhan** — tombol jeda/lanjut di panel unduhan; koneksi yang putus bisa dilanjutkan, juga setelah Cell ditutup normal lalu dibuka lagi (file sisa `.cellpart`, dihapus kalau unduhannya dihapus dari daftar). Tidak untuk unduhan privat; setelah crash tetap diulang dari awal.
- [x] **69. Batasi alamat IP lewat WebRTC** — opsional (Pengaturan → Privasi → Link): situs hanya melihat IP jalur internet utama, bukan IP lokal atau IP asli di balik VPN; panggilan video tetap jalan.
- [x] **71. Screenshot area (⌥⌘S)** — seret kotak di halaman, hanya bagian itu yang disimpan & disalin; Esc atau klik kanan untuk batal.
- [x] **72. Salin tautan ke teks ini** — blok teks → klik kanan (atau ⌘K); tautannya membuka halaman langsung di teks itu dan menandainya (`#:~:text=`).
- [x] **73. Tampilan HP** — opsional (Pengaturan → Tab & Jendela); satu tab dibuka seukuran ponsel dengan identitas Chrome Android dan sentuhan. Ukurannya dipilih dari daftar iPhone, Samsung, Android lain, dan tablet, diketik sendiri (bisa disimpan ke daftar), diputar, atau diseret dari tepi halaman; yang terakhir diingat. Tidak disimpan setelah Cell ditutup, tab-nya tidak ikut ditidurkan.
- [x] **74. Pemakaian memori per tab** — panel dari menu ☰ atau ⌘K: tab dari semua jendela, terberat di atas, klik untuk pindah, tombol Tidurkan (bertanya dulu kalau ada isian belum disimpan). Di Mac angkanya dari `top` (sama dengan Activity Monitor); hanya dibaca selama panel terbuka.
- [x] **75. Bingkai screenshot** — opsional, mirip carbon.now.sh: latar warna/gradasi (8 pilihan + warna sendiri), sudut membulat, bayangan, bilah tiga titik (bisa dimatikan), tiga lebar. Pengaturan → Tampilan → Screenshot, atau menu ☰.
- [x] **76. Coret & samarkan screenshot** — tombol Coret di thumbnail: panah, kotak, teks, dan samarkan (kotak-kotak acak, tidak bisa dibalik). Semua coretan bisa diseret untuk dipindah (kotak ditarik dari garisnya); klik untuk memilih, lalu ubah ukurannya atau hapus (× atau ⌫); klik teks sekali lagi untuk mengubah tulisannya. Bingkainya bisa diganti atau dilepas di sini, hanya untuk gambar itu. Simpan menggantikan file screenshot itu dan menyalinnya; bertanya dulu sebelum coretan dibuang.
- [x] **77. Blokir putar otomatis** — opsional (Pengaturan → Tampilan → Video & audio): video & audio bersuara menunggu halamannya diklik, juga di dalam iframe; pengecualian per situs di popup perisai (di tab privat hanya sementara). Berlaku untuk tab yang dibuka setelah dinyalakan.
- [x] **78. Ubah shortcut** — Pengaturan → Shortcut: ganti, kosongkan, atau kembalikan; kombinasi yang bentrok ditolak dengan nama pemakainya. Menu, ⌘K, dan tooltip ikut berubah.
- [x] **79. Tempel & buka** — klik kanan kolom alamat (atau ⌘K): alamat di clipboard dibuka, teks lain dicari.
- [x] **80. Ambil warna dari halaman** — kaca pembesar mengikuti kursor, klik menyalin kode warnanya (`#rrggbb`).
- [x] **81. Simpan tabel ke CSV** — klik kanan tabel; pemisah kolom mengikuti wilayah komputer supaya terbuka benar di Excel. Belum: tabel di dalam iframe.
- [x] **82. Salin teks dari area** — seret area, tulisannya (juga di dalam gambar) disalin; dibaca Vision bawaan macOS di perangkat ini. Belum ada di Windows/Linux.
- [ ] **83. Login terpisah per workspace (opsional)** — cookie & login tiap workspace terpisah, mirip profil Chrome tapi markah, riwayat, dan pengaturan tetap satu. Masih dipertimbangkan.
- [x] **84. Peringatan alamat tiruan** — tanda merah "Mirip apple.com" di kolom alamat untuk huruf dari aksara lain (а Rusia) dan ejaan yang dimiripkan dengan situs terkenal (paypa1, rnicrosoft). Diperiksa di perangkat.
- [x] **85. Peringatan sertifikat** — penjelasan per jenis masalah + "Tetap buka", hanya untuk sertifikat yang sama persis dan sampai Cell ditutup; sertifikat yang dicabut tidak bisa dilewati. Kolom alamat tetap menandai "Tidak aman".
- [x] **86. Gandakan tab** — klik kanan tab, menu File, atau ⌘K; riwayat mundur/maju ikut disalin.
- [x] **87. Baru Ditutup** — daftar 25 tab terakhir yang ditutup di menu ☰ dan klik kanan tab, riwayat mundur/majunya ikut kembali. Hanya di memori, tidak untuk tab privat.
- [x] **88. Lanjut dari posisi terakhir** — opsional (Pengaturan → Tab & Jendela → Membaca): artikel panjang dibuka di paragraf terakhir yang dibaca, dengan tombol "Dari awal". Tidak di tab privat, ikut terhapus bersama riwayat.
- [x] **89. Proxy khusus Cell** — opsional (Pengaturan → Privasi → Proxy): HTTP atau SOCKS5, juga untuk tab privat dan WebRTC; alamat lokal tetap langsung. SOCKS5 dengan login tidak didukung Chromium.
- [ ] **90. Minta situs tidak menjual data (opsional)** — kirim sinyal Global Privacy Control (`Sec-GPC`).
- [ ] **91. Salin semua alamat tab** — judul dan tautan semua tab disalin sekaligus.
- [ ] **92. Ingatkan nanti (opsional)** — tab ditutup, lalu muncul lagi pada waktu yang dipilih.
- [ ] **93. Simpan artikel ke Markdown** — hasil Mode Baca disimpan sebagai file `.md`.
- [ ] **94. Volume per tab (opsional)** — kecilkan atau keraskan suara satu tab. Hati-hati: suara di sebagian situs bisa bermasalah.
- [x] **95. Alamat tautan saat disorot** — di kiri bawah halaman, nama situsnya ditebalkan; alamat tiruan ditandai merah dan ditampilkan dalam bentuk aslinya (`xn--…`). Bisa dimatikan di Pengaturan → Tab & Jendela.
- [x] **96. Tanda kamera & mikrofon aktif** — ikon merah di tab (titik merah di tab kecil), klik untuk menghentikan atau membuka izin situs. Juga untuk iframe. Yang di-mute di situsnya tidak ditandai; yang dihentikan dari Cell tidak bisa dinyalakan lagi oleh situs tanpa klik di halamannya. Halaman baru diperiksa setelah izin diberikan; tabnya tidak ditidurkan. Belum: berbagi layar dan jendela popup.
- [x] **97. Riwayat di tombol Kembali/Maju** — klik kanan atau tahan tombolnya, sampai 15 halaman.
- [x] **98. ⌃Tab ke tab yang terakhir dipakai** — opsional (Pengaturan → Tab & Jendela); tahan ⌃ untuk mundur lebih jauh.
- [x] **99. Pilih beberapa tab** — ⌘+klik (Ctrl di Windows) atau ⇧+klik untuk rentang, lalu klik kanan: tutup, sematkan, atau pindahkan ke workspace. Tab terbelah yang dipindah ke workspace tidak lagi kehilangan halaman kanannya.
- [x] **100. Simpan halaman untuk offline** — menu File, klik kanan halaman, atau ⌘K: satu file `.html` berisi gambar, gaya, font, dan iframe; tanpa skrip dan tanpa koneksi internet. Belum: video, dan isian formulir yang belum dikirim.
- [x] **101. Kemajuan unduhan di ikon Dock** — di Windows di taskbar.
- [ ] **102. Tab di samping (opsional)** — deretan tab tegak di sisi kiri.
- [ ] **103. Ukuran huruf minimum (opsional)** — tulisan yang terlalu kecil dibesarkan otomatis.
- [ ] **104. Ambil gambar dari video** — simpan satu frame video dalam ukuran aslinya.
- [ ] **105. Backup otomatis (opsional)** — backup berkala ke folder pilihan.
- [x] **106. Jejak** — opsional: tampilan pohon di halaman Riwayat (Daftar | Jejak), dari halaman mana sebuah halaman dibuka. Alamat yang diketik atau dari markah memulai jejak baru. Selama menyala, perpindahan halaman tanpa muat ulang (YouTube, GitHub) ikut dicatat di riwayat.
- [x] **107. Blokir popup** — menyala dari awal (Pengaturan → Privasi). Situs tidak bisa membuka jendela atau tab sendiri, kecuali situs terkenal (daftarnya di `popups.js`), tautan yang diklik, dan login lewat situs terkenal. Tombol "Popup diblokir" di kolom alamat untuk mengizinkan situs atau membuka sekali. Aturan popup dari EasyList & ABPindo ikut dipakai.
- [x] **108. Tahan pengalihan ke iklan** — ikut sakelar Blokir popup. Pindah ke situs lain ditahan kalau tujuannya ada di aturan popup, atau halamannya baru mencoba membuka popup; tautan yang diklik, alamat yang diketik, dan situs terkenal tidak disentuh. Tombol "Pengalihan ditahan" di kolom alamat untuk melanjutkan.
- [x] **109. Izinkan klik kanan & salin** — per situs, dari menu ☰, Tampilan, atau ⌘K. Juga di dalam iframe. Belum: situs yang menutupi teksnya dengan lapisan lain atau menampilkan teks sebagai gambar.
- [x] **110. Versi arsip** — tombol di kolom alamat saat halamannya 404/410, dan tautan di halaman gagal dibuka. Alamat baru dikirim ke web.archive.org setelah diklik; alamat lokal tidak ditawarkan.
- [x] **111. Cari di semua tab (⌥⌘F)** — isi tab di jendela ini, hasil terbanyak di atas. Tab yang tertidur tidak dibangunkan, jadi tidak ikut dicari. Belum: isi iframe.
- [x] **112. Nama & sematan jejak** — yang disematkan selalu di atas dan tidak ikut terpangkas saat riwayat melewati 10.000 halaman. "Hapus semua" tetap menghapusnya.
- [x] **113. Buka semua halaman jejak** — satu jejak atau satu cabang, jadi tab tidur (maksimal 50, bertanya dulu di atas 10); yang masih terbuka dilewati.
- [x] **114. Ganti nama tab** — klik kanan tab atau ⌘K; ikut tersimpan di sesi dan workspace.
- [x] **115. Kunci tab** — ×, klik tengah, ⌘W, dan Tutup Tab Lain tidak menutupnya. Menutup jendela atau keluar dari Cell tetap bisa.
- [x] **116. Folder unduhan per jenis** — opsional (Pengaturan → Umum): gambar, dokumen, video, audio, arsip; foldernya bisa diganti. Kalau folder itu tidak bisa ditulisi, dipakai folder unduhan biasa.
- [x] **117. Unduh semua gambar** — menu File, ☰, klik kanan gambar, atau ⌘K: pilih, lalu simpan ke satu folder. Termasuk srcset terbesar, latar CSS, dan iframe; maksimal 300. Gambar yang baru dimuat saat digulir belum ikut kalau belum digulir.
- [x] **118. Tampilan JSON rapi** — menyala dari awal (Pengaturan → Tab & Jendela), sampai 8 MB. Angka besar ditampilkan persis seperti aslinya.
- [ ] **119. Kode 2FA (opsional)** — metodenya masih ditinjau. Usulan: disimpan terpisah dari kata sandi dengan kunci enkripsi sendiri, Touch ID setiap kali, tidak ikut backup dan tidak di tab privat.
- [x] **120. Pulihkan tulisan yang belum terkirim** — opsional (Pengaturan → Privasi). Disimpan terenkripsi (`drafts.json`, kuncinya di Keychain), paling lama 7 hari, dan hanya ditawarkan, tidak diisi otomatis. Tidak pernah: kata sandi, kartu, OTP, tab privat. Terhapus setelah terkirim, atau saat riwayat/data situsnya dihapus. Belum: iframe dan editor seperti Google Docs.
- [x] **121. Peringatan file berbahaya** — bertanya sebelum membuka unduhan yang bisa menjalankan program; nama yang menipu (`faktur.pdf.exe`, huruf tersembunyi, program yang diberi nama .pdf) ditandai merah di daftar unduhan. Hanya untuk file yang dibuka dari Cell, bukan dari Finder.
- [x] **122. Baca kode QR di halaman** — klik kanan gambarnya, menu ☰, atau ⌘K. Alamatnya ditampilkan dulu, alamat tiruan diberi peringatan. Dibaca Vision di perangkat (hanya macOS), dari bagian halaman yang terlihat.
- [x] **123. Cari dengan gambar** — klik kanan gambar: Google Lens atau Yandex. Hanya alamat gambarnya yang dikirim, setelah diklik; gambar tanpa alamat publik tidak ditawarkan.
- [x] **124. Cari area halaman dengan Google Lens** — menu ☰, menu aplikasi, atau ⌘K: klik gambarnya (atau seret sebagian halaman), lalu potongannya (maksimal 1500 px) langsung dicari di Google Lens di tab baru. Klik kanan gambar yang tidak punya alamat publik langsung mencarinya tanpa memilih.
- [x] **125. Jadwal sholat di lintang tinggi** — di London, Berlin, dan sekitarnya, Subuh atau Isya tidak bisa dihitung saat musim panas karena matahari tidak turun cukup jauh (`renderer/prayer.js`). Perlu aturan pengganti untuk lintang tinggi.
- [x] **126. Setelah memulihkan backup, Cell mengira dirinya crash** — `app.exit(0)` tidak menghapus `running.lock` (`settings-page.js`). Perlu dicoba dulu.
- [x] **127. Sematan tab hilang** — saat pindah workspace (`tab-keep.js`), dan saat menukar atau menutup halaman kiri di tab terbelah (`split.js`).
- [x] **128. Pindah workspace tidak menanyakan perubahan yang belum disimpan** — begitu juga saat tab ditidurkan otomatis.
- [x] **129. Posisi baca tidak ikut terhapus** — saat satu halaman dihapus dari riwayat atau data situsnya dihapus (`reading-spots.js`); baru terhapus kalau seluruh riwayat dikosongkan.
- [x] **130. Alamat tab terakhir tetap di `session.json`** — walaupun "hapus riwayat saat Cell ditutup" menyala.
- [x] **131. Tingkat pemblokir khusus situs hilang** — setelah pemblokir dimatikan lalu dinyalakan lagi dari perisai (`toggleSite`).
- [x] **132. Daftar filter hanya diperiksa saat Cell dibuka** — jadi tidak diperbarui kalau Cell dibiarkan terbuka berhari-hari.
- [x] **133. Teks "Tutup banner cookie otomatis"** — menyebut semua tingkat, padahal di Ringan hanya sebagian yang bekerja.
- [x] **134. JavaScript yang dimatikan dari tab biasa** — tidak bisa dinyalakan lagi dari tab privat (`adblock.js`).
- [x] **135. DNS mode Ketat dengan server sendiri yang salah tulis** — diam-diam menjadi mati; perlu peringatan (`privacy.js`).
- [x] **136. Mematikan kunci privat tidak meminta password** — dan jendela popup dari tab privat tidak ikut terkunci.
- [x] **137. Tanda "Tidak aman"** — tetap muncul di alamat lokal `172.16.*` dan `.local`.
- [x] **138. File unduhan tanpa akhiran nama** — dibuka tanpa pertanyaan, termasuk program Unix (`file-risk.js`).
- [x] **139. Ekspor kata sandi gagal seluruhnya** — kalau satu akun tidak bisa dibuka.
- [x] **140. Bilah markah "Hanya di tab baru"** — tidak muncul di halaman tab baru Cell. Perlu dicoba dulu.
- [x] **141. Situs favorit yang disembunyikan di tab baru** — tidak bisa dimunculkan lagi.
- [x] **142. Screenshot halaman di atas 16.000 px terpotong** — tanpa pemberitahuan (`screenshot.js`).
- [x] **143. CSV hasil macro** — belum dilindungi dari rumus Excel seperti simpan tabel ke CSV; macro yang tabnya ditutup saat dijeda juga dianggap masih berjalan (`macros.js`).
- [x] **144. Ukuran di daftar unduhan salah** — untuk unduh semua gambar, dan simpan tabel tidak kembali ke folder Downloads kalau folder pilihan sudah hilang.
- [x] **145. Picture-in-Picture lewat klik kanan** — bisa memilih video yang salah saat halaman di-zoom (`tabs.js`).
- [x] **146. Petunjuk shortcut workspace di Windows** — tertulis Ctrl+angka, seharusnya Alt+angka (`tabs.js`).
- [x] **147. Cari di Google dari screenshot** — tombol di thumbnail setelah screenshot (area, bagian terlihat, atau seluruh halaman); gambarnya baru dikirim ke Google Lens setelah tombolnya ditekan.
- [x] **148. Ikon screenshot di toolbar** — klik membuka menu bagian terlihat, area, seluruh halaman, dan bingkai; bisa digeser atau disembunyikan di Pengaturan → Tampilan → Toolbar.
- [x] **149. Pilih mesin pencari gambar** — Google Lens (bawaan), Yandex, atau keduanya, di Pengaturan → Umum → Pencarian; berlaku untuk klik kanan, area halaman, dan screenshot.
- [x] **150. Geser tab untuk mengurutkan** — tab aktif juga bisa diseret dari kolom alamatnya; tab yang disematkan tetap di kiri; Esc membatalkan.
- [x] **151. Ingat ukuran dan posisi jendela** — di `window.json`; kalau layarnya sudah dicabut, jendela muncul di layar utama.
- [x] **152. Pindahkan tab ke jendela lain** — seret tab keluar dari toolbar, atau klik kanan tab: jendela baru atau jendela yang sudah ada; halamannya tidak dimuat ulang, jadi video dan isian tetap utuh.
- [x] **153. Urungkan hapus markah, dan edit alamatnya** — di halaman Markah (tombol Urungkan atau ⌘Z), menu ☰, dan ⌘K.
- [x] **154. Izinkan cookie pihak ketiga per situs** — dari popup perisai, supaya login atau komentar tertanam bisa jalan; daftarnya di Pengaturan → Per Situs.
- [x] **155. Tambah mesin pencari sendiri** — Pengaturan → Umum → Pencarian → Tambah mesin pencari…
- [x] **156. Rekam tab jadi video** *(opsional)* — MP4 dengan suara tab (bisa ditambah mikrofon, atau tanpa suara); dinyalakan di Pengaturan → Tampilan → Screenshot.
- [ ] **157. Terjemahkan halaman atau teks terpilih** *(opsional)* — teksnya dikirim ke layanan luar, dan hanya setelah diklik.
- [ ] **158. Cari dengan gambar dari file atau clipboard** — sekarang baru dari halaman dan screenshot.
- [ ] **159. Pantau perubahan halaman** *(opsional)* — beri tahu kalau isi halaman berubah, misalnya harga atau pengumuman.
- [ ] **160. Klik tautan dengan keyboard** *(opsional)* — huruf muncul di tiap tautan; ketik hurufnya untuk membukanya.
- [ ] **161. Cek markah mati** — cari markah yang halamannya sudah tidak ada.
- [x] **162. Percepat unduhan besar** *(opsional)* — file di atas 10 MB dipecah jadi 4 bagian; bisa dilanjutkan juga setelah crash. Pengaturan → Umum → Download.
- [x] **163. Unduh video dari halaman** *(opsional)* — file langsung, HLS, dan DASH; pilih kualitas, disusun jadi MP4. Bukan untuk YouTube, DRM, dan siaran langsung.
- [x] **164. Antrean dan batas kecepatan unduhan** — bawaannya tanpa batas.
- [x] **165. Unduh video DASH (`.mpd`)** — gambar dan suaranya digabung otomatis.
- [x] **166. Lanjutkan unduhan video setelah Cell ditutup** — untuk HLS dan DASH, juga setelah crash.
- [ ] **167. Rekam siaran langsung** *(opsional)* — simpan sejak diklik sampai dihentikan; sementara bisa dengan Rekam Tab.
- [x] **168. Potongan melayang** *(opsional)* — bagian halaman yang dipilih lepas jadi jendela kecil yang tetap hidup di atas semua aplikasi. Pengaturan → Tab & Jendela.
- [x] **169. Mesin Ingatan** *(opsional)* — cari halaman yang pernah dibaca dari isinya, di Riwayat → Isi halaman. Mencocokkan kata, bukan arti.
- [ ] **70. Jadikan browser utama** — tautan dari aplikasi lain dibuka di Cell; butuh poin 16.
- [ ] **52. AltGr di keyboard Eropa** — di Windows Ctrl+Alt = AltGr (untuk mengetik ł, €, …), jadi shortcut Ctrl+Alt+huruf bisa mengganggu layout Polandia/Jerman. Belum dikerjakan (keyboard Indonesia memakai layout US).
- [x] **53. Paket instalasi Windows** — target installer NSIS di konfigurasi build, ikon dari `assets/icon.png` (konfigurasi sudah ada; electron-builder belum dipasang — kerjakan bersama poin 16). Semua poin Windows belum diuji di mesin Windows sungguhan.
- [x] **54. Mode Fokus di Windows** — tombol minimize/maximize/close bawaan tidak bisa disembunyikan, jadi di Windows/Linux Mode Fokus sekaligus membuat jendela layar penuh (seperti Zen Mode VS Code). Keluar layar penuh (F11/Esc) ikut mematikan Mode Fokus.

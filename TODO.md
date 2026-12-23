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
- [ ] **32. Mode gelap paksa per situs** — situs tanpa mode gelap ditampilkan gelap, dinyalakan per situs dari popup perisai.
- [ ] **33. Mode HTTPS saja** — tolak koneksi HTTP biasa, dengan peringatan dan tombol "Tetap buka".
- [ ] **34. Perlindungan fingerprinting** — kaburkan canvas, audio, dan daftar font yang dipakai untuk melacak tanpa cookie.

## Kenyamanan

- [x] **9. Mode baca** — tampilkan artikel tanpa iklan dan elemen lain, dengan pilihan ukuran huruf dan tema terang/sepia/gelap.
- [x] **10. Picture-in-Picture** — video mengambang di pojok layar, lewat tombol atau menu klik kanan.
- [x] **11. Gestur trackpad** — geser dua jari ke kiri/kanan untuk mundur/maju.
- [x] **12. Zoom per situs yang diingat**
- [x] **13. Grup tab / Workspace** — misalnya "Kerja" dan "Pribadi" dengan set tab terpisah.
- [x] **18. Jadwal sholat di tab baru** — opsional, dihitung di perangkat (metode Kemenag), kota dipilih di Pengaturan.
- [x] **19. Sticky note & daftar tugas di tab baru** — opsional, bisa digeser ke mana saja di halaman, disimpan lokal.
- [x] **20. Belah layar** — opsional, dua halaman kiri-kanan dalam satu tab (tab privat juga bisa).
- [x] **21. Screenshot halaman** — bagian terlihat (⇧⌘S) atau seluruh halaman (⌥⇧⌘S); disimpan + disalin ke clipboard, thumbnail melayang di kanan atas (klik buka, seret kirim).
- [x] **22. Cetak (⌘P)** — dialog cetak macOS, termasuk Simpan sebagai PDF.
- [x] **23. Folder markah** — folder bertingkat, popup markah ala Chrome dari bintang (nama, folder, folder baru), seret-lepas di bilah markah & popup folder, ganti nama/hapus folder dari bilah.
- [x] **24. Panel pengaturan tab baru** — ikon ⚙︎ di tab baru: jam (24/12 jam, detik), situs favorit, jadwal sholat & kota, sticky note, daftar tugas.
- [ ] **27. Tidurkan tab otomatis** — tab yang lama tidak dibuka ditidurkan supaya hemat RAM, dimuat lagi saat diklik.
- [ ] **28. Ikon suara di tab + mute** — tanda 🔊 di tab yang berbunyi, klik untuk mute.
- [ ] **29. Command palette (⌘K)** — satu kotak untuk mencari tab, markah, riwayat, dan perintah.
- [ ] **30. Kirim ke HP lewat QR** — QR alamat halaman dibuat di perangkat, dipindai kamera HP.
- [ ] **31. Daftar baca (Baca Nanti)** — simpan halaman untuk dibaca nanti, terpisah dari markah, bisa langsung dalam mode baca.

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

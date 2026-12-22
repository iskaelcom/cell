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

## Kenyamanan

- [x] **9. Mode baca** — tampilkan artikel tanpa iklan dan elemen lain, dengan pilihan ukuran huruf dan tema terang/sepia/gelap.
- [x] **10. Picture-in-Picture** — video mengambang di pojok layar, lewat tombol atau menu klik kanan.
- [x] **11. Gestur trackpad** — geser dua jari ke kiri/kanan untuk mundur/maju.
- [x] **12. Zoom per situs yang diingat**
- [x] **13. Grup tab / Workspace** — misalnya "Kerja" dan "Pribadi" dengan set tab terpisah.
- [x] **18. Jadwal sholat di tab baru** — opsional, dihitung di perangkat (metode Kemenag), kota dipilih di Pengaturan.
- [x] **19. Sticky note & daftar tugas di tab baru** — opsional, bisa digeser ke mana saja di halaman, disimpan lokal.
- [x] **20. Belah layar** — opsional, dua halaman kiri-kanan dalam satu tab (tab privat juga bisa).

## Data

- [ ] **14. Impor dari Chrome / Safari** — markah dan riwayat.
- [ ] **15. Ekspor / backup** — markah dan pengaturan ke file.

## Distribusi

- [ ] **16. Cell.app + `.dmg`** — bisa dibuka dari Dock dan Launchpad tanpa `npm start`, lengkap dengan ikon aplikasi.
- [ ] **17. Dukungan passkey** — login dengan passkey (Touch ID + iCloud Keychain), misalnya di Google. Electron belum mendukungnya, jadi perlu modul native macOS (AuthenticationServices) dan aplikasi yang ditandatangani dengan entitlement; kerjakan bersama poin 16. Sementara ini: pilih "Try another way" di halaman login.

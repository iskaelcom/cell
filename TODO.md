# TODO — Cell Browser

Ide fitur berikutnya, dikelompokkan menurut manfaatnya.
Status: `[ ]` belum · `[~]` sedang dikerjakan · `[x]` selesai

## Penting untuk dipakai sehari-hari

- [x] **1. Find in page (⌘F)** — cari teks di halaman lewat bar kecil di bawah toolbar; ⌘G / ⇧⌘G untuk hasil berikutnya/sebelumnya.
- [x] **2. Tab privat (⇧⌘N)** — tidak menyimpan riwayat, cookie, atau cache; semua dihapus saat tab privat terakhir ditutup. Toolbar berwarna gelap sebagai penanda.
  - [x] Bawaan: **jendela privat terpisah**. Opsional: tab privat di jendela yang sama (Pengaturan → Privasi).
- [x] **3. Halaman tab baru opsional** — jam dan situs yang paling sering dibuka. Bisa dipilih di Pengaturan (bawaan tetap kosong, sesuai PRD).
- [x] **4. Pulihkan setelah crash** — tab yang crash menampilkan tombol "Muat ulang"; kalau Cell tertutup tidak wajar, tab terakhir dipulihkan saat dibuka lagi.

## Privasi

- [x] **5. Izin situs per situs** — halaman di Pengaturan untuk melihat dan mencabut izin kamera, mikrofon, lokasi, dan notifikasi (sekarang hanya diingat selama Cell terbuka).
- [x] **6. Hapus data saat Cell ditutup** — otomatis bersihkan cookie, riwayat, atau cache saat keluar, dengan pengecualian situs tertentu.
- [ ] **7. Bersihkan link pelacak** — buang `utm_*`, `fbclid`, `gclid`, dan sejenisnya dari URL sebelum halaman dibuka.
- [ ] **8. Peringatan HTTP** — tanda di bilah alamat untuk situs yang tidak memakai HTTPS.

## Kenyamanan

- [ ] **9. Mode baca** — tampilkan artikel tanpa iklan dan elemen lain, dengan pilihan ukuran huruf dan tema terang/sepia/gelap.
- [ ] **10. Picture-in-Picture** — video mengambang di pojok layar, lewat tombol atau menu klik kanan.
- [ ] **11. Gestur trackpad** — geser dua jari ke kiri/kanan untuk mundur/maju.
- [ ] **12. Zoom per situs yang diingat**
- [ ] **13. Grup tab / Workspace** — misalnya "Kerja" dan "Pribadi" dengan set tab terpisah.

## Data

- [ ] **14. Impor dari Chrome / Safari** — markah dan riwayat.
- [ ] **15. Ekspor / backup** — markah dan pengaturan ke file.

## Distribusi

- [ ] **16. Cell.app + `.dmg`** — bisa dibuka dari Dock dan Launchpad tanpa `npm start`, lengkap dengan ikon aplikasi.

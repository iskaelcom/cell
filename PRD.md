# PRD — Cell Browser

> Browser kecil dan sederhana berbasis Chromium, tanpa telemetry.

| | |
|---|---|
| Status | Draft v0.1 |
| Tanggal | 21 Desember 2026 |
| Platform awal | macOS |
| Teknologi | Electron (engine Chromium) |

---

## 1. Latar Belakang

Browser populer berbasis Chromium (Chrome, Edge) mengirim telemetry dan terikat ke layanan pemiliknya. Fork penuh Chromium terlalu berat untuk dibuat sendiri: butuh disk ±100 GB dan build berjam-jam. **Cell Browser** memakai Electron supaya tetap memakai engine Chromium, tetapi tanpa layanan Google dan tanpa telemetry, dengan UI yang sangat minimal.

Nama "Cell" dipilih karena browser ini **kecil dan sederhana**, seperti sel.

## 2. Tujuan

1. Browsing harian yang nyaman: web modern, banyak tab, video.
2. **Nol telemetry**: aplikasi tidak mengirim data apa pun ke pembuat browser atau ke pihak ketiga.
3. UI super minimal: **satu baris toolbar** saja.
4. Mudah dikembangkan dengan HTML/CSS/JS (cocok untuk vibe coding).

### Bukan Tujuan (v1)

- Sinkronisasi akun antar perangkat
- Dukungan penuh Chrome Web Store
- DRM/Widevine (Netflix, Disney+, dan sejenisnya)
- Windows dan Linux (menyusul)
- Versi mobile

## 3. Target Pengguna

Pengguna Mac yang menginginkan browser ringan secara visual, peduli privasi, dan tidak butuh fitur berlebihan.

## 4. Desain UI

### 4.1 Layout: Satu Baris (Opsi C, tab menyatu dengan address bar)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ ● ● ●  ‹ › ↻   [▶ YouTube] [ 🔒 google.com/search?q=... ] [🐙 GitHub]   ＋ ☰ │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│                          (isi halaman tab aktif)                           │
│                                                                            │
└────────────────────────────────────────────────────────────────────────────┘
```

| Area | Isi |
|---|---|
| Kiri | Traffic light macOS (bawaan, `titleBarStyle: hiddenInset`), Back, Forward, Reload/Stop |
| Tengah | Tab kecil di kiri, **tab aktif sebagai address bar** (rata tengah), tab kecil di kanan |
| Kanan | Tab baru (＋), Menu (☰) |

Seluruh toolbar menjadi area drag window, kecuali tombol dan tab.

### 4.2 Perilaku Tab

- **Tab aktif = address bar.** Tab ini paling lebar, berada di tengah, dan menampilkan domain (rata tengah) beserta ikon gembok.
- **Fokus address bar** (klik atau `⌘L`): teks berubah jadi URL penuh yang bisa diedit, dengan teks langsung terseleksi.
- **Tab lain** tampil kecil (favicon dan judul pendek) di kiri dan kanan tab aktif, sesuai urutan.
- **Klik tab kecil:** tab itu menjadi aktif dan melebar menjadi address bar, dengan animasi halus.
- **Hover tab kecil:** muncul tombol × untuk menutup.
- **Banyak tab:** tab kecil menyempit sampai tinggal ikon. Jika masih tidak muat, sisanya diringkas menjadi `+N` yang bisa diklik untuk melihat daftar.
- **Klik tengah (middle click)** pada tab: menutup tab.
- Saat halaman sedang dimuat, tampil indikator loading tipis di tab aktif.

### 4.3 Gaya Visual

- Mengikuti tema sistem macOS (terang/gelap).
- Tinggi toolbar ±40 px.
- Tidak ada bookmark bar, status bar, atau sidebar.
- Font sistem (`-apple-system`).

## 5. Fitur

### 5.1 Wajib (v1 / MVP)

| # | Fitur | Keterangan |
|---|---|---|
| F1 | Multi-tab | Buka, tutup, dan pindah tab; satu `WebContentsView` per tab |
| F2 | Address bar pintar | Input berupa URL dibuka langsung, selain itu dicari di search engine |
| F3 | Navigasi | Back, Forward, Reload/Stop |
| F4 | Search engine default | Brave Search (bisa diganti: DuckDuckGo, Startpage, Google) |
| F5 | Shortcut keyboard | Lihat bagian 6 |
| F6 | Download | Disimpan ke `~/Downloads`, dengan notifikasi sederhana |
| F7 | Popup / `target=_blank` | Dibuka sebagai tab baru |
| F8 | Izin situs | Prompt untuk kamera, mikrofon, lokasi, dan notifikasi (default: tanya) |
| F9 | Tema terang/gelap | Mengikuti sistem |
| F10 | Pulihkan sesi | Tab terakhir dibuka kembali saat aplikasi dijalankan (bisa dimatikan) |

### 5.2 Privasi (wajib v1)

| # | Fitur | Keterangan |
|---|---|---|
| P1 | Tanpa telemetry | Tidak ada analytics, crash reporter, atau ping ke server mana pun |
| P2 | Blokir tracker dan iklan | Memakai `@ghostery/adblocker-electron` (EasyList dan EasyPrivacy) |
| P3 | Tanpa prefetch | Prefetch DNS dan preload halaman dimatikan |
| P4 | Spellcheck lokal | Tanpa layanan spellcheck online |
| P5 | User-agent netral | UA Chrome standar tanpa token "Electron" |
| P6 | Cookie pihak ketiga | Diblokir secara default |
| P7 | HTTPS diutamakan | Upgrade otomatis ke HTTPS jika tersedia |

### 5.3 Nanti (v2+)

- Riwayat (history) dan bookmark sederhana
- Mode privat (session in-memory)
- Find in page (`⌘F`)
- Zoom per situs
- Container/profil terisolasi
- Dukungan ekstensi dasar
- Auto-update
- Windows dan Linux

## 6. Shortcut Keyboard

| Shortcut | Aksi |
|---|---|
| `⌘T` | Tab baru (fokus ke address bar) |
| `⌘W` | Tutup tab |
| `⌘⇧T` | Buka kembali tab yang baru ditutup |
| `⌘L` | Fokus ke address bar |
| `⌘R` | Reload |
| `⌘[` / `⌘]` | Back / Forward |
| `⌘1`–`⌘8` | Pindah ke tab ke-n |
| `⌘9` | Pindah ke tab terakhir |
| `⌃Tab` / `⌃⇧Tab` | Tab berikutnya / sebelumnya |
| `⌘⌥I` | DevTools |
| `⌘+` / `⌘-` / `⌘0` | Zoom |

## 7. Arsitektur Teknis

```
cell-browser/
├── package.json
├── src/
│   ├── main/            # Proses utama Electron
│   │   ├── index.js     # BrowserWindow, lifecycle
│   │   ├── tabs.js      # Manajemen WebContentsView per tab
│   │   ├── privacy.js   # Adblock, header, izin, flag Chromium
│   │   └── menu.js      # Menu aplikasi dan shortcut
│   ├── preload/
│   │   └── toolbar.js   # contextBridge: API aman untuk UI toolbar
│   └── renderer/        # UI toolbar (HTML/CSS/JS)
│       ├── index.html
│       ├── toolbar.css
│       └── toolbar.js
└── PRD.md
```

- **Main process:** menyimpan state tab dan mengatur posisi setiap `WebContentsView` di bawah toolbar.
- **Toolbar renderer:** hanya menampilkan state dan mengirim aksi lewat IPC.
- **Keamanan:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` untuk semua konten web.
- **Flag Chromium:** matikan fitur yang terkoneksi ke luar (misalnya `--disable-features=...` untuk prefetch dan sejenisnya), dan jangan aktifkan `crashReporter`.

## 8. Kriteria Sukses v1

- [ ] Aplikasi terbuka dalam waktu kurang dari 1,5 detik di Mac M1.
- [ ] 20 tab terbuka tanpa UI patah; tab kecil menyempit sesuai aturan.
- [ ] Situs utama berfungsi: Google, YouTube, GitHub, X, Gmail, WhatsApp Web.
- [ ] **Nol request keluar** saat idle (diverifikasi dengan Little Snitch atau proxy).
- [ ] Semua shortcut di bagian 6 berfungsi.
- [ ] Ukuran `.dmg` kurang dari 150 MB.

## 9. Risiko dan Keterbatasan

| Risiko | Mitigasi |
|---|---|
| Login Google menolak "browser tidak aman" | User-agent Chrome standar, tanpa token Electron |
| Netflix dan layanan DRM tidak jalan | Di luar scope v1; opsi nanti: build Electron dari Castlabs |
| Update keamanan Chromium | Ikuti rilis Electron stabil secara rutin |
| Penggunaan RAM tinggi | Tab yang lama tidak aktif di-discard (v2) |

## 10. Keputusan

1. **Search engine default:** Brave Search. (Awalnya DuckDuckGo, tapi DuckDuckGo diblokir ISP di Indonesia. Google memunculkan captcha untuk browser berbasis Electron.)
2. **Isi menu ☰:** Settings, Downloads, dan About (cukup ini dulu).
3. **Halaman tab baru:** kosong, dengan fokus langsung ke address bar.
4. **Ikon aplikasi:** ditunda; v1 memakai ikon bawaan Electron.

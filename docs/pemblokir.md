# Pemblokir iklan dan pelacak

Halaman ini menjelaskan cara Cell memblokir iklan dan pelacak, membersihkan tautan, serta menahan popup dan pengalihan ke iklan.

Kembali ke [daftar isi](README.md).

- [Istilah dan dasar](#istilah-dan-dasar)
- [Tingkat pemblokiran](#tingkat-pemblokiran)
- [Tingkat per situs](#tingkat-per-situs)
- [Daftar filter dan pembaruannya](#daftar-filter-dan-pembaruannya)
- [Iklan video YouTube](#iklan-video-youtube)
- [Blokir elemen](#blokir-elemen)
- [Filter sendiri](#filter-sendiri)
- [Sembunyikan banner cookie](#sembunyikan-banner-cookie)
- [Popup perisai](#popup-perisai)
- [Tautan bersih](#tautan-bersih)
- [Salin tautan bersih](#salin-tautan-bersih)
- [Pemblokir popup](#pemblokir-popup)
- [Penahan pengalihan ke iklan](#penahan-pengalihan-ke-iklan)

## Istilah dan dasar

- **Permintaan**: setiap berkas yang diambil halaman dari internet, misalnya gambar, skrip, atau iframe (halaman yang ditanam di halaman lain).
- **Filter**: satu baris aturan. `||iklan.com^` memblokir permintaan ke `iklan.com`. `contoh.com##.banner` menyembunyikan elemen `.banner` di `contoh.com`.
- **Engine**: hasil olahan ribuan filter supaya pencocokannya cepat. Cell memakai pustaka `@ghostery/adblocker-electron`.
- **Session**: wadah cookie, cache, dan aturan jaringan di Electron. Tab biasa memakai satu session, sandbox privat memakai session sendiri.
- **Situs**: nama domain utama, misalnya `news.detik.co.id` menjadi `detik.co.id`. Fungsi `site()` menebaknya dari daftar pendek akhiran seperti `co`, `com`, dan `go`, bukan dari daftar akhiran domain yang lengkap. Akibatnya, semua blog di `github.io` dianggap satu situs.

Setiap permintaan melewati satu pendengar `webRequest.onBeforeRequest`. Electron hanya mengizinkan satu pendengar per session, jadi beberapa fitur digabung di sana dengan urutan tetap:

```mermaid
flowchart TD
  A[Permintaan] --> P{Proxy masih dipasang?}
  P -->|ya| W[Tunggu] --> L
  P -->|tidak| L{Halaman utama yang kena rem situs?}
  L -->|ya| X[Batalkan]
  L -->|tidak| H{Perlu dinaikkan ke HTTPS?}
  H -->|ya| R[Alihkan ke https]
  H -->|tidak| C{Halaman atau iframe dengan parameter pelacak?}
  C -->|ya| B[Alihkan ke alamat bersih]
  C -->|tidak| E{Pemblokir aktif di situs ini?}
  E -->|tidak| O[Lanjutkan]
  E -->|ya| M[Engine: lanjutkan, batalkan, atau ganti dengan berkas pengganti]
```

**Kode:** [adblock.js](../src/main/adblock.js), [site.js](../src/main/site.js)

## Tingkat pemblokiran

**Bawaan:** Sedang (`adblockLevel: 'medium'`). Diatur di Pengaturan → Tingkat & Daftar Filter, atau dari popup perisai.

Kamu memilih seberapa keras Cell memblokir iklan, dengan risiko situs rusak yang berbeda.

### Cara kerja

| Tingkat | Nama di kode | Daftar filter | Sembunyikan kotak iklan (CSS) | Scriptlet |
|---|---|---|---|---|
| Ringan | `soft` | 5 daftar | tidak | tidak |
| Sedang | `medium` | 9 daftar | ya | tidak |
| Ketat | `hard` | semua 11 daftar | ya | ya |
| Kustom | `custom` | pilihanmu | bisa diatur | bisa diatur |

Ada tiga lapisan pemblokiran:

1. **Jaringan.** `engine.onBeforeRequest` mencocokkan permintaan dengan filter. Yang cocok dibatalkan, atau diganti berkas tiruan kalau filternya meminta. Filter juga bisa menambah aturan keamanan (CSP) pada jawaban server lewat `onHeadersReceived`.
2. **CSS.** Preload (skrip kecil yang berjalan sebelum halaman) dari Ghostery dipasang di setiap frame dengan `registerPreloadScript`. Skrip itu meminta aturan ke proses utama lewat pesan `@ghostery/adblocker/inject-cosmetic-filters`. Jawabannya dipasang dengan `insertCSS`, sehingga kotak iklan hilang.
3. **Scriptlet.** Ini skrip kecil dari daftar filter yang mengubah perilaku situs. Skripnya dijalankan dengan `executeJavaScript`. Kalau lapisan ini mati, Cell mengganti fungsi itu dengan fungsi kosong.

Setiap tingkat yang sedang dipakai punya engine sendiri. Engine untuk tingkat yang tidak dipakai lagi dibuang dari memori.

Kustom memakai `filterLists`, `customCss`, dan `customScripts`. Selama belum diubah, isinya sama dengan Sedang. Perubahan di Pengaturan baru berlaku setelah kamu menekan "Terapkan".

### Kenapa begini

Scriptlet adalah lapisan paling ampuh, tetapi juga paling sering merusak situs. Dalam pengujian, YouTube menjadi kosong dan tombol Enter di beranda Bing tidak berfungsi. Karena itu scriptlet hanya menyala di Ketat, atau di Kustom kalau kamu menyalakannya.

### Batasan

- Permintaan halaman utama tidak pernah diblokir engine. Daftar situs berbahaya hanya memblokir berkas di dalam halaman, tidak mencegah kamu membuka alamatnya.
- Mengganti tingkat dari Pengaturan tidak memuat ulang tab yang sudah terbuka. Dari popup perisai, tab aktif dimuat ulang.
- Cell menunggu pemblokir paling lama 2 detik saat dibuka. Kalau belum siap, halaman pertama bisa dimuat tanpa pemblokiran.
- Untuk pengembang: `CELL_ADBLOCK=0` mematikan mesin pemblokir. Pembersih tautan, mode HTTPS, dan rem situs tetap jalan.

**Kode:** [adblock.js](../src/main/adblock.js), [settings.js](../src/main/settings.js), [index.js](../src/main/index.js), [renderer/settings.js](../src/renderer/settings.js)

## Tingkat per situs

**Bawaan:** kosong (`siteLevels: {}`), semua situs mengikuti tingkat global. Diatur dari popup perisai atau Pengaturan → Pengaturan per Situs.

Satu situs bisa memakai tingkat yang berbeda, atau mematikan pemblokir sama sekali.

### Cara kerja

1. Pilihan disimpan sebagai pasangan situs dan tingkat, misalnya `{ 'youtube.com': 'soft', 'bing.com': 'off' }`. Nilainya `off`, `soft`, `medium`, atau `hard`.
2. Untuk setiap permintaan, `topUrlOf` mencari alamat halaman utamanya. Jadi iframe mengikuti pengaturan situs yang sedang kamu buka, bukan situs iframe itu.
3. `levelFor` mengambil tingkat situs itu, atau tingkat global kalau tidak ada.
4. `setSiteLevel` memanggil `build()`, yang menyiapkan engine kalau tingkatnya belum dipakai.

Di sandbox privat, pilihannya hanya disimpan di memori (`privateOverrides`) dan hilang saat sandbox dilepas.

Situs dari pengaturan versi lama (`adblockOff`) dipindahkan ke `siteLevels` sebagai `off` saat Cell dibuka.

### Batasan

- Kustom tidak bisa dipilih untuk satu situs.
- Pengaturan berlaku untuk seluruh domain utama, termasuk semua subdomainnya.
- Tingkat khusus situs diingat saat pemblokir dimatikan dari sakelar perisai (`siteLevelsBefore`), lalu dipakai lagi saat dinyalakan. Memilih tingkat sendiri membuang ingatan itu.
- Selama engine tingkat itu belum siap, Cell memakai engine tingkat global.

**Kode:** [adblock.js](../src/main/adblock.js), [shield-panel.js](../src/main/shield-panel.js)

## Daftar filter dan pembaruannya

**Bawaan:** 9 daftar aktif (tingkat Sedang). Pilihannya bisa diubah di Pengaturan → Tingkat & Daftar Filter dengan tingkat Kustom.

Aturan pemblokiran diambil dari daftar yang dirawat komunitas, lalu disimpan di komputermu.

| Daftar | Kelompok | Ringan | Sedang | Ketat |
|---|---|---|---|---|
| EasyList | Iklan | ya | ya | ya |
| uBlock filters | Iklan | - | ya | ya |
| uBlock filters – Quick fixes | Iklan | - | ya | ya |
| ABPindo (situs Indonesia) | Regional | ya | ya | ya |
| EasyPrivacy | Privasi | ya | ya | ya |
| uBlock filters – Privacy | Privasi | - | ya | ya |
| Peter Lowe's Ad and tracking server list | Privasi | ya | ya | ya |
| uBlock filters – Badware risks | Keamanan | - | ya | ya |
| uBlock filters – Unbreak | Lainnya | ya | ya | ya |
| EasyList Cookie | Gangguan | - | - | ya |
| Fanboy's Annoyance | Gangguan | - | - | ya |

### Cara kerja

1. `cached` membaca daftar dari folder `filters` di folder data Cell. Kalau berkasnya berumur 4 hari atau lebih, daftar diunduh ulang dengan `net.fetch`.
2. Baris `!#include` berarti "sertakan berkas lain". Berkas itu ikut diunduh, paling dalam dua tingkat.
3. `usable` membuang aturan yang salah dibaca mesin Ghostery.
4. Semua daftar, filter sendiri, dan `resources.json` (berkas pengganti dan scriptlet) digabung lalu dihitung sidik jarinya dengan SHA-1.
5. Kalau sidik jarinya sama dengan `engine-<tingkat>.key`, engine dibaca langsung dari `engine-<tingkat>.bin`. Kalau berbeda, engine disusun ulang dengan `ElectronBlocker.parse` lalu disimpan.

Tombol "Perbarui daftar" mengunduh semua daftar yang sedang dipakai tanpa melihat umurnya. Kalau pengaturan berubah saat engine sedang disusun, penyusunan diulang sekali setelahnya supaya perubahan terakhir ikut terpakai.

### Kenapa begini

- `net.fetch` memakai jaringan Chromium, yang otomatis pindah ke IPv4 kalau IPv6 gagal. `fetch` bawaan Node pernah kehabisan waktu saat menghubungi `pgl.yoyo.org`.
- Aturan berisi `ipaddress=`, `header=`, atau nilai regex (pola teks) yang berakhir `$/` dibuang karena bisa memblokir terlalu luas. Skrip utama Google Meet pernah ikut terblokir.

### Batasan

- Umur daftar diperiksa saat Cell dibuka, saat pengaturan pemblokir berubah, dan setiap 6 jam (`refreshIfOld`). Saat engine disusun ulang di tengah pemakaian, Cell bisa terasa berat sesaat.
- Kalau unduhan gagal, Cell memakai salinan lama. Kalau salinannya belum ada, daftar itu dianggap kosong dan kegagalannya hanya tercatat di log.

**Kode:** [adblock.js](../src/main/adblock.js), [settings-page.js](../src/main/settings-page.js)

## Iklan video YouTube

**Bawaan:** menyala, karena tingkat bawaannya Sedang. Tidak punya sakelar sendiri: aktif kalau tingkat di YouTube bukan Mati atau Ringan.

Iklan sebelum dan di tengah video YouTube dihilangkan tanpa scriptlet tingkat Ketat.

### Cara kerja

1. YouTube mengirim jadwal iklan bersama data video, dalam format JSON.
2. Saat halaman `youtube.com` mulai dimuat, [page.js](../src/preload/page.js) bertanya ke proses utama lewat pesan `page:ytAdFix`. Pesannya memakai `sendSync`, yang menunggu jawaban, supaya skrip terpasang sebelum halaman berjalan.
3. Kalau aktif, `webFrame.executeJavaScript` memasang skrip di dunia milik halaman.
4. Skrip itu membungkus tiga jalur data: `JSON.parse`, `Response.prototype.json`, dan variabel `ytInitialPlayerResponse`.
5. Setiap data yang lewat dibuang kunci iklannya: `adPlacements`, `adSlots`, `playerAds`, dan `adBreakHeartbeatParams`. Pemutar YouTube tidak menemukan iklan untuk diputar.

### Kenapa begini

Cara ini meniru scriptlet `json-prune` milik uBlock. Hanya perbaikan ini yang dipakai, karena scriptlet lengkap di tingkat Ketat bisa merusak YouTube.

### Batasan

- Kalau YouTube mengganti nama kunci atau cara mengirim iklan, daftar `KEYS` harus diperbarui di kode. Pembaruan daftar filter tidak mengubahnya.
- Hanya berlaku di halaman utama tab. Video YouTube yang ditanam di situs lain dan jendela popup tidak mendapat skrip ini.
- Skrip berjalan di dunia milik halaman, jadi YouTube bisa mendeteksinya.

**Kode:** [preload/page.js](../src/preload/page.js), [tabs.js](../src/main/tabs.js)

## Blokir elemen

**Bawaan:** selalu tersedia. Dibuka dari popup perisai, menu Cell, klik kanan halaman, atau command palette.

Kamu menunjuk iklan atau kotak yang mengganggu, lalu Cell menyembunyikannya di situs itu seterusnya.

### Cara kerja

1. Skrip pemilih dijalankan dengan `executeJavaScriptInIsolatedWorld` di dunia nomor 1001. Skrip situs tidak bisa membaca atau mengganggu variabelnya.
2. Sorotan dan bilah tombol digambar di dalam *closed shadow DOM*, yaitu bagian halaman yang terpisah dari gaya situs.
3. Saat kamu mengklik, kliknya ditahan supaya tidak membuka tautan. `selectorFor` lalu menyusun selector, yaitu alamat CSS elemen itu.
4. Selector disusun dari `id` atau nama tag dengan paling banyak tiga kelas, lalu naik ke elemen induk sampai hanya cocok dengan satu elemen. Nama yang berisi tiga angka berurutan atau lebih dan kelas keadaan seperti `active` dilewati.
5. Tombol panah atas memperluas pilihan ke elemen induk, dan panah bawah kembali. Selector juga bisa diketik sendiri. Kalau cocok dengan beberapa elemen, jumlahnya tampil di tombol. Enter memblokir, Esc membatalkan.
6. Proses utama menanyakan hasilnya setiap 200 milidetik, karena `executeJavaScriptInIsolatedWorld` tidak menunggu Promise (hasil yang datang belakangan).
7. Elemen langsung disembunyikan dengan `insertCSS`, lalu aturan `host##selector` ditambahkan ke [Filter sendiri](#filter-sendiri). Di sandbox privat, aturannya hanya disimpan di memori (`privateHides`) dan hilang saat sandbox dilepas.
8. Kalau lapisan CSS pemblokir mati (Ringan, Mati, atau Kustom tanpa CSS), `ownCss` memasang aturan itu sendiri setiap kali halaman dibuka.

[Poles](membaca-media.md) memakai pemilih yang sama, dengan tombol "Sembunyikan".

### Batasan

- Elemen yang kamu blokir sendiri tetap tersembunyi walaupun pemblokir dimatikan di situs itu.
- Elemen di dalam iframe tidak bisa dipilih satu per satu. Yang terpilih adalah seluruh iframe.
- Kalau situs mengganti nama kelas atau susunan halamannya, aturan bisa berhenti cocok.
- Untuk membatalkan, hapus barisnya di Pengaturan → Filter Saya.

**Kode:** [picker.js](../src/main/picker.js), [tabs.js](../src/main/tabs.js), [adblock.js](../src/main/adblock.js)

## Filter sendiri

**Bawaan:** kosong (`customFilters: ''`). Diatur di Pengaturan → Filter Saya.

Kamu bisa menulis aturan sendiri dengan sintaks uBlock Origin atau Adblock Plus, satu aturan per baris.

```
||iklan.example.com^
example.com##.banner-iklan
@@||situs-penting.com^$document
```

Baris pertama memblokir sebuah server. Baris kedua menyembunyikan elemen. Awalan `@@` berarti pengecualian.

### Cara kerja

Setelah kamu menekan "Terapkan", teksnya disimpan dan `build()` menggabungkannya dengan daftar filter di setiap engine yang dipakai. Aturan `$popup` ikut dipakai oleh [Pemblokir popup](#pemblokir-popup).

### Batasan

- Aturan dengan `ipaddress=`, `header=`, atau nilai regex yang berakhir `$/` dibuang tanpa pemberitahuan. Kesalahan penulisan juga tidak ditandai.
- Aturan `situs##selector` biasa berlaku di semua tingkat, tetapi tanpa lapisan CSS hanya di halaman utama, tidak di iframe. Aturan `##` lainnya butuh lapisan CSS, dan aturan scriptlet (`##+js`) butuh lapisan scriptlet.
- Selain aturan `situs##selector`, filter tidak berlaku di situs yang pemblokirnya dimatikan.
- Tab yang sudah terbuka perlu dimuat ulang.

**Kode:** [adblock.js](../src/main/adblock.js), [renderer/settings.js](../src/renderer/settings.js)

## Sembunyikan banner cookie

**Bawaan:** mati (`hideCookieBanners`, belum ada di `DEFAULTS` sehingga dianggap mati). Dinyalakan di Pengaturan → Tingkat & Daftar Filter → Tambahan.

Banner "Terima cookie?" disembunyikan supaya tidak menutupi halaman.

### Cara kerja

Sakelar ini menambahkan daftar EasyList Cookie ke tingkat apa pun lewat `configFor`, lalu engine disusun ulang. Setelah itu daftarnya bekerja seperti daftar lain. Di Ketat daftar ini selalu ikut, walaupun sakelarnya mati.

### Batasan

- Cell tidak menekan "Terima" atau "Tolak". Bannernya hanya diblokir atau disembunyikan.
- Di Ringan, atau di Kustom tanpa CSS, aturan penyembunyi elemen tidak dipasang. Hanya aturan jaringannya yang bekerja, jadi sebagian banner tetap tampil.

**Kode:** [adblock.js](../src/main/adblock.js), [settings-page.js](../src/main/settings-page.js)

## Popup perisai

**Bawaan:** selalu tersedia lewat tombol perisai di toolbar.

Panel ini menunjukkan apa yang diblokir di halaman aktif dan mengatur pemblokir untuk situs itu.

### Cara kerja

1. Tombol perisai mengirim posisinya lewat pesan `ui:shield`. `ShieldPanel` lalu menampilkan `shield.html` sebagai lapisan di atas halaman, selebar 320 piksel. Tingginya mengikuti isi.
2. Setiap engine mengirim kejadian seperti `request-blocked` dan `request-allowed`. `record` menghitungnya per tab dan per domain.
3. Angka di tombol dan isi panel diperbarui paling sering setiap 250 milidetik. Angka di atas 99 ditulis "99+". Hitungan kembali ke nol saat tab membuka halaman baru.
4. Perubahan dari panel dikirim lewat [preload/panel.js](../src/preload/panel.js), yang hanya meneruskan pesan yang ada di daftarnya. Setelah itu halaman dimuat ulang.

Isi panel:

| Bagian | Fungsi |
|---|---|
| Sakelar utama | Mematikan atau menyalakan pemblokir di situs ini |
| Penggeser tingkat | Ringan, Sedang, atau Ketat, untuk "Situs ini" atau "Semua situs" |
| Ikuti global | Menghapus tingkat khusus situs ini |
| JavaScript di situs ini | Mematikan semua skrip dengan menambahkan CSP `script-src 'none'` ke jawaban server; daftarnya di `jsOffSites` |
| Putar otomatis di situs ini | Hanya tampil kalau pemblokir putar otomatis dinyalakan |
| Domain di halaman ini | Paling banyak 40 domain, yang paling banyak diblokir di atas |
| Blokir elemen, Hapus data, Pengaturan | Jalan pintas ke fitur lain |

### Kenapa begini

Panel menutup saat kehilangan fokus. Memuat ulang halaman sempat merebut fokus dan menutup panel, jadi panel ditahan terbuka selama 2 detik setelah perubahan.

### Batasan

- Tombolnya tidak aktif di halaman Cell, tab kosong, dan selama belum ada engine yang siap.
- Angkanya adalah jumlah permintaan jaringan. Elemen yang disembunyikan lewat CSS dan iklan video YouTube yang dibuang tidak dihitung.
- "Semua situs" mengubah pengaturan permanen, juga kalau dibuka dari tab privat.

**Kode:** [shield-panel.js](../src/main/shield-panel.js), [renderer/shield.js](../src/renderer/shield.js), [shield.html](../src/renderer/shield.html), [shield.css](../src/renderer/shield.css), [toolbar.js](../src/renderer/toolbar.js)

## Tautan bersih

**Bawaan:** menyala (`stripTracking: true`). Diatur di Pengaturan → Privasi → Link → "Bersihkan link pelacak".

Bagian alamat yang dipakai untuk melacak kunjungan dibuang sebelum halaman dibuka.

### Cara kerja

1. Sebelum halaman utama atau iframe dimuat, `urlCleaner.clean` memeriksa parameter alamatnya, yaitu bagian setelah tanda `?`.
2. Parameter dibuang kalau cocok dengan salah satu dari tiga daftar:
   - awalan, misalnya `utm_`, `pk_`, dan `mtm_`;
   - nama yang selalu pelacak, misalnya `fbclid`, `gclid`, dan `msclkid`;
   - nama yang hanya pelacak di situs tertentu, misalnya `si` di YouTube dan Spotify.
3. Kalau ada yang dibuang, permintaan dialihkan ke alamat bersih dengan `redirectURL`.

"Salin Alamat Tautan" di menu klik kanan dan kode QR juga memakai alamat bersih selama fitur ini menyala.

### Kenapa begini

Parameter afiliasi umum seperti `tag`, `ref`, dan `aff_id` tidak ada di daftar, jadi tidak disentuh. Fitur ini bisa dimatikan karena tautan afiliasi atau kampanye kadang perlu utuh. Daftar per situs dipisah karena nama yang sama bisa punya arti lain di situs lain.

### Batasan

- Permintaan data di dalam halaman, seperti gambar dan skrip, tidak dibersihkan.
- Daftarnya tertulis di kode dan tidak diperbarui otomatis.
- Fitur ini tetap berlaku walaupun pemblokir dimatikan di situs itu. Tidak ada pengecualian per situs.

**Kode:** [url-cleaner.js](../src/main/url-cleaner.js), [adblock.js](../src/main/adblock.js), [menu.js](../src/main/menu.js), [qr-panel.js](../src/main/qr-panel.js)

## Salin tautan bersih

**Bawaan:** selalu tersedia dengan ⇧⌘C. Shortcut-nya bisa diganti di Pengaturan.

Perintah ini menyalin alamat halaman aktif tanpa parameter pelacak, lalu menampilkan "Tautan bersih tersalin". `copyCleanLink` memakai fungsi `clean` yang sama dengan [Tautan bersih](#tautan-bersih), tetapi selalu membersihkan walaupun `stripTracking` dimatikan. Perintahnya juga ada di menu aplikasi, menu klik kanan, dan command palette. Halaman Cell dan alamat selain `http` atau `https` diabaikan.

**Kode:** [tabs.js](../src/main/tabs.js), [url-cleaner.js](../src/main/url-cleaner.js), [shortcuts.js](../src/main/shortcuts.js)

## Pemblokir popup

**Bawaan:** menyala (`blockPopups: true`). Diatur di Pengaturan → Privasi → Popup.

Situs tidak bisa membuka tab atau jendela sendiri, kecuali kamu memang memintanya.

### Cara kerja

Setiap `window.open` dan tautan ke tab baru melewati `setWindowOpenHandler`, yang memanggil `popups.check`. Pemeriksaannya berurutan:

1. Klik yang dijalankan [macro](alat.md) diizinkan, satu popup per klik.
2. Situs yang kamu izinkan boleh membuka popup. Situs di daftar `TRUSTED` juga boleh, kecuali kamu menolaknya. Daftar ini berisi situs terkenal seperti Google, GitHub, dan beberapa bank, dan hanya berlaku untuk `https`.
3. Di situs lain, popup dibuka hanya kalau semua syarat ini terpenuhi:
   - kamu mengklik atau menekan tombol dalam 5 detik terakhir;
   - klik itu belum dipakai untuk membuka popup lain;
   - tujuannya adalah tautan yang kamu klik, atau situs terkenal (misalnya "Masuk dengan Google");
   - alamatnya tidak cocok dengan daftar filter iklan.

Cell tahu tautan mana yang diklik dari `update-target-url`, yaitu kejadian yang memberi alamat di bawah kursor. Klik dan ketikan dicatat dari `before-mouse-event` dan `before-input-event`, yang berasal dari masukan asli, bukan dari skrip situs. Tautan `href="#"` tidak dihitung sebagai tautan.

**Aturan filter popup.** Pustaka Ghostery membuang aturan berjenis `$popup`. Karena itu `popupRules` mengambilnya sendiri dari teks daftar filter dan menyusunnya menjadi engine kecil, yang baru dibuat saat pertama dibutuhkan. Untuk tautan yang kamu klik, hanya aturan popup yang diperiksa. Untuk popup lain, semua aturan jaringan ikut diperiksa.

**Saat diblokir.** Alamatnya dicatat di tab, paling banyak 10, dan tombol "Popup diblokir" muncul di kolom alamat. Dari sana kamu bisa selalu mengizinkan situs itu atau membuka satu popup sekali saja. Kalau kamu baru saja mengklik, muncul juga pemberitahuan singkat, sekali per halaman.

Izin disimpan per alamat asal (misalnya `https://contoh.com`) di `sitePermissions` dan bisa diubah di Pengaturan → Privasi. Di sandbox privat, izinnya hanya di memori.

### Kenapa begini

- Electron tidak punya pemblokir popup bawaan seperti Chrome. Batas 5 detik disamakan dengan batas Chromium.
- `sites.google.com` dan `script.google.com` tidak ikut dipercaya karena isinya buatan pengguna.
- Popup login yang diizinkan tetap dibuka sebagai jendela, karena halaman login butuh `window.opener` (penghubung ke halaman asal). Popup dari jendela itu diperiksa dengan aturan yang sama.

### Batasan

- Popup yang sah bisa ikut terblokir, misalnya jendela pembayaran di situs yang tidak ada di daftar. Kamu perlu mengizinkannya lalu mengklik lagi.
- Daftar situs terkenal tertulis di kode.
- Kalau pemblokir iklan dimatikan di sebuah situs, aturan filter popup tidak diperiksa di sana. Aturan klik tetap berlaku.

**Kode:** [popups.js](../src/main/popups.js), [adblock.js](../src/main/adblock.js), [tabs.js](../src/main/tabs.js), [permissions.js](../src/main/permissions.js), [toolbar.js](../src/renderer/toolbar.js)

## Penahan pengalihan ke iklan

**Bawaan:** menyala, mengikuti sakelar "Blokir popup" (`blockPopups`).

Halaman yang tiba-tiba membelokkan tabmu ke situs iklan ditahan, dan kamu yang memutuskan untuk lanjut atau tidak.

### Cara kerja

Cell memeriksa dua kejadian di tab:

- `will-navigate`: halaman mau berpindah ke alamat lain;
- `will-redirect`: server mengalihkan di tengah perpindahan yang dimulai halaman itu sendiri.

`holdRedirect` hanya memeriksa perpindahan ke situs lain. Perpindahan dibiarkan kalau situs asalnya diizinkan atau terkenal, kalau tujuannya situs terkenal, atau kalau tujuannya adalah tautan yang baru kamu klik. Selain itu, perpindahan ditahan kalau salah satu ini benar:

- alamatnya cocok dengan aturan popup di daftar filter;
- situs asalnya baru saja mencoba membuka popup yang diblokir.

Lama sebuah situs dicurigai tergantung popup yang dicobanya:

| Popup yang diblokir | Situs dicurigai selama |
|---|---|
| Popup biasa setelah kamu mengklik | 5 detik |
| Popup tanpa klik, menumpang di tautan lain, atau cocok dengan filter iklan | sampai Cell ditutup |

Kalau ditahan, perpindahan dibatalkan dengan `preventDefault()` dan tombol "Pengalihan ditahan" muncul di kolom alamat. Menunya berisi "Lanjutkan ke" situs tujuan dan "Selalu Izinkan Popup & Pengalihan". Izinnya sama dengan izin popup.

### Kenapa begini

Pengalihan biasa sengaja tidak disentuh, begitu juga alamat yang kamu ketik. Yang ditahan hanya tujuan di daftar filter popup, atau pengalihan dari halaman yang baru mencoba membuka popup.

### Batasan

- Iklan yang tidak ada di daftar filter tetap lolos kalau situsnya belum pernah mencoba membuka popup.
- Pengalihan sah dari situs yang sedang dicurigai bisa ikut tertahan.
- Server yang mengalihkan tautan yang kamu klik tidak diperiksa.
- Hanya berlaku di tab, tidak di jendela popup.

**Kode:** [popups.js](../src/main/popups.js), [tabs.js](../src/main/tabs.js), [toolbar.js](../src/renderer/toolbar.js)

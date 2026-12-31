# Tab, jendela, dan tampilan

Halaman ini menjelaskan cara Cell mengelola tab dan jendela, serta cara kerja toolbar, shortcut, dan gestur. Shortcut ditulis untuk Mac; di Windows dan Linux, ⌘ berarti Ctrl dan ⌥ berarti Alt.

Kembali ke [daftar isi](README.md).

**Dasar dan toolbar**
- [Tab di toolbar](#tab-di-toolbar)
- [Command palette](#command-palette)
- [Cari di semua tab](#cari-di-semua-tab)
- [Warna toolbar](#warna-toolbar)
- [Toolbar bisa diatur](#toolbar-bisa-diatur)
- [Shortcut bisa diubah](#shortcut-bisa-diubah)
- [Mode fokus](#mode-fokus)
- [Gestur trackpad](#gestur-trackpad)

**Mengelola tab**
- [Tab disematkan](#tab-disematkan)
- [Geser tab](#geser-tab)
- [Ikon suara tab](#ikon-suara-tab)
- [Pilih beberapa tab](#pilih-beberapa-tab)
- [Ganti nama dan kunci tab](#ganti-nama-dan-kunci-tab)
- [Riwayat di tombol Kembali](#riwayat-di-tombol-kembali)
- [Pindah tab dengan keyboard](#pindah-tab-dengan-keyboard)
- [Baru ditutup dan gandakan](#baru-ditutup-dan-gandakan)
- [Peringatan tab ganda](#peringatan-tab-ganda)

**Jendela, sesi, dan memori**
- [Jendela baru](#jendela-baru)
- [Pindahkan tab ke jendela lain](#pindahkan-tab-ke-jendela-lain)
- [Pulihkan sesi](#pulihkan-sesi)
- [Tab yang crash](#tab-yang-crash)
- [Peringatan belum disimpan](#peringatan-belum-disimpan)
- [Workspace](#workspace)
- [Tidurkan tab](#tidurkan-tab)
- [Pemakaian memori](#pemakaian-memori)

**Cara lain melihat halaman**
- [Belah layar](#belah-layar)
- [Intip tautan](#intip-tautan)
- [Tampilan HP](#tampilan-hp)
- [Tautan ke teks](#tautan-ke-teks)

## Tab di toolbar

**Bawaan:** selalu ada.

Tab dan kolom alamat menyatu dalam satu baris. Tab yang aktif sekaligus menjadi kolom alamat.

### Cara kerja

1. Setiap jendela punya satu `TabManager`. Setiap halaman adalah satu `WebContentsView`, yaitu bidang berisi halaman web yang ditempel di jendela. Halaman biasa ditaruh di bawah toolbar setinggi 40 piksel.
2. Hanya halaman tab aktif yang ditempel. Saat kamu pindah tab, `activate()` melepas halaman lama dengan `removeChildView`, lalu menempel yang baru dengan `addChildView`. Halaman lama tidak ditutup.
3. Setiap ada perubahan, `emit()` mengirim keadaan lengkap (daftar tab, judul, ikon, warna, dan lainnya) ke toolbar lewat pesan `state`. Toolbar lalu menggambar ulang.
4. Klik di toolbar dikirim balik sebagai pesan, misalnya `tab:activate` atau `tab:close`. Pesan hanya diterima kalau pengirimnya toolbar jendela itu sendiri.
5. Toolbar menghitung lebar yang tersedia. Tab aktif minimal 160 piksel. Tab lain mengecil menjadi ikon 28 piksel kalau jatah lebarnya kurang dari 80 piksel. Kalau tetap tidak muat, sisanya menjadi tombol "+N" yang membuka daftar semua tab.

Elemen tiap tab dipakai ulang, bukan dibuat baru setiap kali. Dengan begitu kolom alamat tidak kehilangan fokus saat toolbar digambar ulang.

Ketikan yang belum dikirim juga dijaga. Kalau kamu pindah tab atau jendela saat sedang mengetik alamat, teks dan posisi kursornya disimpan, lalu dipulihkan saat kamu kembali ke tab itu.

### Batasan

- Hanya satu ketikan yang diingat per jendela.
- Menutup tab terakhir ikut menutup jendelanya.

**Kode:** [tabs.js](../src/main/tabs.js), [toolbar.js](../src/renderer/toolbar.js), [toolbar.css](../src/renderer/toolbar.css), [preload/toolbar.js](../src/preload/toolbar.js)

## Command palette

**Bawaan:** selalu ada, dibuka dengan ⌘K.

Satu kotak untuk mencari tab terbuka, perintah, markah, dan riwayat.

### Cara kerja

1. Palette adalah halaman kecil selebar maksimal 600 piksel yang ditempel di atas halaman. Halaman ini baru dibuat saat pertama dipakai, dan prosesnya dilepas setelah 1 menit tersembunyi (`lazyView`).
2. Ketikan dikirim ke proses utama setelah jeda 60 milidetik (`cp:query`).
3. Proses utama menyusun hasil dengan urutan tetap: buka alamat atau cari di web, tab, perintah, markah, lalu riwayat. Setiap kata yang kamu ketik harus ada di judul atau alamat; urutannya bebas.
4. Jumlah hasil dibatasi: 6 tab, 8 perintah, 5 markah, dan 5 riwayat. Kalau kotaknya kosong, yang tampil 8 tab dan 6 perintah.
5. Hasil dikirim bersama teks yang dicari. Halaman palette mengabaikan hasil untuk ketikan yang sudah berubah.
6. Enter mengirim nomor barisnya (`cp:run`), dan proses utama yang menjalankannya.

Daftar perintah ada di `COMMANDS`. Perintah bertanda `page` hanya muncul di halaman web, dan `when` menyembunyikan perintah yang fiturnya mati. Kalau [Macro](alat.md) menyala, macro tersimpan ikut dicari.

Markah dan riwayat dibuka di tab baru, kecuali tab aktifnya kosong atau berisi halaman Cell. Di tab privat, riwayat biasa tidak ditampilkan; yang dicari hanya riwayat privat dari kelompok data yang sama.

### Batasan

- Tab yang dicari hanya yang ada di jendela ini, tidak termasuk tab di workspace lain.
- Palette tertutup sendiri begitu kehilangan fokus.
- Tab privat yang sedang terkunci tidak ditampilkan.

**Kode:** [command-palette.js](../src/main/command-palette.js), [palette.js](../src/renderer/palette.js), [lazy-view.js](../src/main/lazy-view.js)

## Cari di semua tab

**Bawaan:** selalu ada, dibuka dengan ⌥⌘F.

Menemukan teks di isi semua tab yang terbuka.

### Cara kerja

1. Command palette dibuka dalam mode `text`. Pencarian dimulai dari 2 huruf, setelah jeda 250 milidetik.
2. Cell menjalankan skrip kecil di semua tab yang sedang hidup secara bersamaan. Skrip membaca `document.body.innerText`, yaitu teks yang terlihat, paling banyak 3 juta karakter pertama.
3. Skrip menghitung kemunculan teks sampai 999 dan mengambil potongan kalimat di sekitar yang pertama. Huruf besar dan kecil dianggap sama.
4. Tab yang tidak menjawab dalam 2 detik dilewati.
5. Hasil diurutkan dari yang terbanyak. Memilih satu hasil akan membuka tabnya dan menjalankan "Cari di halaman" dengan teks yang sama.

### Batasan

- Tab yang tertidur tidak dibangunkan, jadi isinya tidak dicari. Jumlahnya disebut di bawah hasil.
- Isi iframe (halaman yang ditanam di halaman lain) belum ikut dicari.
- Hanya tab di jendela ini. Tab privat yang terkunci dilewati.

**Kode:** [command-palette.js](../src/main/command-palette.js) (`SEARCH` dan `searchPages`)

## Warna toolbar

**Bawaan:** mengikuti situs (`tintToolbar` menyala), dengan warna dasar abu-abu. Atur di Pengaturan → Tampilan → Toolbar & tema.

Toolbar memakai warna situs yang sedang dibuka, atau warna pilihanmu.

### Cara kerja

Warna dipilih dengan urutan berikut:

1. Tab atau jendela privat selalu ungu gelap (`#3b2f63`).
2. Situs web: warna dari `<meta name="theme-color">`, yang dilaporkan Electron lewat `did-change-theme-color`.
3. Kalau tidak ada: warna bagian atas halaman. Preload halaman memeriksa elemen di tengah lebar layar pada ketinggian 1, 8, dan 16 piksel, lalu mengirim warna latarnya (`page:topColor`). Ini diulang saat halaman digulir, paling sering tiap 90 milidetik.
4. Tab kosong, halaman Cell, atau `tintToolbar` mati: warna pilihanmu (`toolbarColor`), dari 12 warna palet atau warna bebas.

Toolbar menghitung kecerahan warna itu. Di bawah 0,6 teksnya menjadi terang; selain itu gelap.

**Efek kaca buram.** Di situs web, Cell memotret 64 piksel teratas halaman dengan `capturePage`, mengecilkannya, lalu mengirimnya ke toolbar sebagai gambar latar yang diburamkan dengan CSS. Potret diperbarui saat halaman digulir, paling banyak sekitar 10 kali per detik. Tab privat tidak dipotret.

**Popup dan halaman Cell.** Kalau `themeUi` menyala (bawaan), warna pilihanmu juga dipakai sebagai warna aksen dan semburat tipis di popup dan halaman Cell. Warna yang sangat terang digelapkan supaya teks putih di atasnya terbaca. Warna situs tidak dipakai di sini.

Di Windows dan Linux, tombol jendela bawaan ikut diwarnai lewat `setTitleBarOverlay`.

### Batasan

Mematikan "Warna toolbar mengikuti situs" juga mematikan efek kaca buram.

**Kode:** [tabs.js](../src/main/tabs.js) (`toolbarTint`, `captureBackdrop`, `syncTitleBar`), [theme.js](../src/main/theme.js), [renderer/theme.js](../src/renderer/theme.js), [preload/page.js](../src/preload/page.js)

## Toolbar bisa diatur

**Bawaan:** semua tombol tampil. Atur di Pengaturan → Tampilan → Toolbar.

Kamu bisa memilih tombol yang tampil dan mengubah urutannya.

Tombol yang bisa diatur adalah Kembali, Maju, Muat ulang, Download, Screenshot, Poles, Pemblokir iklan, dan Tab Baru. Seret tombol untuk memindahkannya, juga ke sisi lain, atau klik untuk menyembunyikannya. Susunannya disimpan di `toolbarLayout` sebagai tiga daftar: `left`, `right`, dan `hidden`.

Sebelum dipakai, daftar itu dibersihkan oleh `toolbarLayout()`: nama yang tidak dikenal dibuang, dan tombol yang belum tercatat ditambahkan di sebelah tombol yang mendahuluinya di susunan bawaan. Jadi tombol baru di versi berikutnya tetap muncul. Toolbar kemudian memindahkan elemen tombolnya dan menyembunyikan yang ada di `hidden`.

Menu ☰ selalu ada. Tombol workspace dan belah layar mengikuti fiturnya dan tidak bisa dipindah. Tombol Poles hanya tampil kalau fitur Poles menyala.

**Kode:** [settings.js](../src/main/settings.js), [toolbar.js](../src/renderer/toolbar.js) (`renderLayout`), [renderer/settings.js](../src/renderer/settings.js)

## Shortcut bisa diubah

**Bawaan:** kombinasi bawaan Cell. Atur di Pengaturan → Shortcut.

Kamu bisa mengganti atau mengosongkan kombinasi tombol untuk sebagian besar perintah.

### Cara kerja

1. `GROUPS` di `shortcuts.js` berisi daftar perintah dan kombinasi bawaannya. Pengaturan `shortcuts` hanya menyimpan yang kamu ubah; `null` berarti tanpa shortcut.
2. Saat merekam, halaman Pengaturan menangkap `keydown`. Selama itu shortcut menu dimatikan dengan `setIgnoreMenuShortcuts`, supaya ⌘W misalnya tidak menutup tab. Esc membatalkan.
3. Proses utama memeriksa kombinasinya. Kombinasi harus memakai ⌘ (Ctrl di Windows), kecuali F1–F12. Kombinasi yang dipakai sistem atau perintah lain ditolak.
4. Setelah disimpan, menu aplikasi dibangun ulang. Shortcut sebenarnya berjalan sebagai `accelerator`, yaitu tombol pintas milik menu.
5. Tampilan Cell dimuat ulang supaya teks seperti "Muat ulang (⌘R)" memakai kombinasi baru. `rewrite()` yang menggantinya.

Menu aplikasi hanya dibuat satu kali untuk semua jendela. Isinya memanggil sebuah `Proxy`, yaitu objek perantara, yang meneruskan perintah ke jendela yang sedang aktif. Perantara ini juga menahan perintah saat layar kunci privat atau jendela tanya sedang tampil.

### Kenapa begini

Huruf biasa dan ⌥+huruf dipakai untuk mengetik, jadi tidak boleh menjadi shortcut.

### Batasan

- Zoom, pindah ke tab nomor sekian, ⌃Tab, dan shortcut workspace tidak bisa diubah.
- Tombol yang diterima hanya huruf, angka, F1–F12, dan beberapa tanda baca.

**Kode:** [shortcuts.js](../src/main/shortcuts.js), [settings-shortcuts.js](../src/renderer/settings-shortcuts.js), [menu.js](../src/main/menu.js), [index.js](../src/main/index.js)

## Mode fokus

**Bawaan:** mati (`focusMode`). Nyalakan dengan ⇧⌘F atau di Pengaturan → Tampilan → Toolbar.

Toolbar disembunyikan sampai kursor digerakkan ke tepi atas jendela. Berlaku untuk semua jendela sekaligus.

### Cara kerja

1. Tinggi toolbar dianggap 0, sehingga halaman menutupi seluruh jendela. Di Mac, tombol merah-kuning-hijau ikut disembunyikan.
2. Cell memeriksa posisi kursor tiap 100 milidetik dengan `screen.getCursorScreenPoint()`.
3. Toolbar muncul kalau kursor berada di sekitar 4 piksel teratas dan jendelanya sedang aktif.
4. Toolbar sembunyi lagi setelah kursor menjauh selama 5 pemeriksaan, yaitu sekitar setengah detik. Selama kamu mengetik alamat atau ada popup terbuka, toolbar tetap tampil.

### Kenapa begini

Halaman menutupi seluruh jendela, jadi toolbar di belakangnya tidak menerima gerakan mouse. Karena itu posisi kursor diperiksa berkala. Pemeriksaan hanya berjalan selama mode ini menyala.

Di Windows dan Linux, tombol jendela bawaan tidak bisa disembunyikan. Karena itu mode fokus sekaligus membuat jendela layar penuh, dan keluar dari layar penuh ikut mematikannya. Bagian ini belum diuji di Windows sungguhan.

**Kode:** [tabs.js](../src/main/tabs.js) (`focusTick`, `applyFocusMode`, `syncFocusFullScreen`)

## Gestur trackpad

**Bawaan:** mati. Nyalakan di Pengaturan → Tab & Jendela → Gestur (`swipeNavigation` dan `pullRefresh`).

Geser dua jari ke samping untuk mundur atau maju, dan tarik ke bawah untuk memuat ulang.

### Cara kerja

Electron tidak menyediakan gestur mundur/maju seperti di Chrome, jadi Cell menghitungnya sendiri dari event `wheel` (gerakan gulir) di preload halaman.

**Mundur dan maju**

1. Hanya gerakan yang jelas mendatar yang dihitung, yaitu lebih dari 1,5 kali gerakan tegaknya.
2. Kalau elemen di bawah kursor masih bisa digulir ke samping, misalnya tabel lebar, elemen itu didahulukan.
3. Jaraknya dijumlahkan sambil panah digambar di tepi halaman. Panah menjadi biru setelah 160 satuan.
4. Setelah 180 milidetik tanpa gerakan, jari dianggap berhenti. Kalau batasnya tercapai, preload mengirim `page:swipe` dan proses utama memanggil `goBack()` atau `goForward()`.

**Tarik untuk memuat ulang**

1. Hanya berlaku kalau halaman dan elemen di bawah kursor sudah berada di paling atas.
2. Kalau halaman baru saja sampai di atas, Cell menunggu jeda 450 milidetik dulu. Tanpa itu, sisa dorongan dari usapan akan dianggap tarikan.
3. Halaman ikut turun paling jauh sekitar 90 piksel. Batas untuk memuat ulang adalah 240 satuan.
4. Menggeser balik ke atas mengurangi tarikan. Kalau dilepas di bawah batas, halaman tidak dimuat ulang.

### Batasan

- Pengaturan dibaca saat halaman dimuat. Tab yang sudah terbuka perlu dimuat ulang dulu.
- Akhir geseran ditebak dari jeda gerakan, bukan dari jari yang benar-benar diangkat.

**Kode:** [preload/page.js](../src/preload/page.js) (`setupSwipe`, `setupPullRefresh`), [tabs.js](../src/main/tabs.js) (`page:swipe`)

## Tab disematkan

**Bawaan:** selalu ada, lewat klik kanan tab → Sematkan Tab.

Tab penting menjadi ikon kecil di sisi kiri dan muncul lagi saat Cell dibuka.

`togglePin()` memberi tanda `pinned` pada tab dan memindahkannya ke belakang tab lain yang sudah disematkan. Posisinya dicatat di `session.json`. Walaupun "Buka lagi tab terakhir" dimatikan, tab yang disematkan tetap dibuka saat Cell dimulai. "Tutup Tab Lain" dan "Tutup Tab di Kanan" melewatinya.

### Batasan

- Tab privat dan halaman Cell tidak bisa disematkan.
- ⌘W tetap menutup tab yang disematkan. Untuk mencegahnya, [kunci tabnya](#ganti-nama-dan-kunci-tab).
- Sematan lepas kalau halaman kiri tab terbelah ditutup dan yang tersisa adalah halaman privat.

**Kode:** [tabs.js](../src/main/tabs.js) (`togglePin`, `restoreOrNew`), [tab-keep.js](../src/main/tab-keep.js) (`tabData`)

## Geser tab

**Bawaan:** selalu ada.

Seret tab ke kiri atau kanan untuk mengubah urutannya. Tab aktif bisa diseret dari bagian mana saja, termasuk kolom alamatnya, selama alamatnya tidak sedang diedit. Esc membatalkan. Kalau diseret keluar dari toolbar, tabnya [pindah jendela](#pindahkan-tab-ke-jendela-lain).

### Cara kerja

- Seretan baru dimulai setelah kursor bergerak 6 piksel, jadi klik biasa tetap memindahkan tab.
- Kolom alamat baru diberi fokus saat kliknya selesai. Dengan begitu, menekan lalu menggeser berarti menyeret tab, bukan memilih teks.
- Ikon situs bagian dari tab. Diseret, tabnya yang pindah. Diklik di tab aktif, alamatnya bisa diedit.
- Selama diseret, urutannya hanya berubah di toolbar. Saat dilepas, toolbar mengirim `tab:move` berisi id tab dan id tab di kanannya, lalu `moveTab()` menyusun ulang daftar yang sebenarnya.
- Tab yang disematkan tetap berkumpul di kiri. Tab lain tidak bisa melewatinya.

### Batasan

- Kalau tabnya sangat banyak, seretan hanya menjangkau tab yang terlihat, bukan yang ada di balik "+N".
- Di dalam toolbar, beberapa tab yang dipilih digeser satu per satu.

**Kode:** [toolbar.js](../src/renderer/toolbar.js) (`startDrag`, `moveDrag`), [tab-move.js](../src/main/tab-move.js) (`moveTab`)

## Ikon suara tab

**Bawaan:** menyala (`tabAudio`). Atur di Pengaturan → Tab & Jendela → Tab.

Menunjukkan tab yang sedang berbunyi. Klik ikonnya untuk membisukan tab itu.

Electron mengirim `audio-state-changed` saat suara mulai atau berhenti. Cell lalu membaca `isCurrentlyAudible()` dan `isAudioMuted()` untuk memilih ikon berbunyi atau bisu. Klik memanggil `setAudioMuted()`. Di tab terbelah, kedua halamannya dibisukan bersama. Tab privat yang terkunci tidak menampilkan ikon ini.

**Batasan:** suara hanya bisa dimatikan atau dinyalakan, belum bisa dikecilkan per tab.

**Kode:** [tabs.js](../src/main/tabs.js) (`audioState`, `toggleMute`), [toolbar.js](../src/renderer/toolbar.js)

## Pilih beberapa tab

**Bawaan:** selalu ada.

Pilih beberapa tab, lalu tutup, sematkan, atau pindahkan ke workspace sekaligus.

⌘+klik (Ctrl di Windows) menambah atau melepas satu tab. ⇧+klik memilih semua tab dari yang aktif sampai yang diklik. Pilihan disimpan sebagai kumpulan nomor tab (`picked`), dan tab aktif selalu ikut. Klik kanan salah satunya untuk membuka menu.

Saat ditutup bersama, tab yang dikunci dilewati. Cell lebih dulu mencari tab terdekat yang tidak ikut ditutup untuk dijadikan tab aktif. Pertanyaan soal perubahan belum disimpan hanya muncul satu kali untuk semuanya.

**Batasan:** pilihan hilang begitu kamu pindah tab. Tab privat dan halaman Cell tidak ikut disematkan atau dipindah.

**Kode:** [tab-pick.js](../src/main/tab-pick.js), [tabs.js](../src/main/tabs.js) (`closeMany`)

## Ganti nama dan kunci tab

**Bawaan:** selalu ada, lewat klik kanan tab atau ⌘K.

Beri nama sendiri pada tab, atau kunci supaya tidak tertutup tanpa sengaja.

**Nama** ditanyakan di jendela kecil, dirapikan, dan dipotong sampai 60 karakter (`customName`). Nama itu dipakai menggantikan judul halaman di deretan tab. Mengosongkannya mengembalikan judul asli.

**Kunci** (`keep`) mengganti tanda × dengan gembok. Tombol ×, klik tengah, dan ⌘W melewati `refuseClose()`, yang menolak dan menampilkan pesan singkat. Penutupan massal melewati tab yang dikunci.

Keduanya milik tab di deretan, bukan halamannya. Jadi keduanya tetap ada saat halaman kiri tab terbelah berganti, dan ikut tersimpan di sesi serta workspace.

**Batasan:** menutup jendela atau keluar dari Cell tetap menutup tab yang dikunci. Halaman Cell tidak bisa dinamai atau dikunci.

**Kode:** [tab-keep.js](../src/main/tab-keep.js), [ask.js](../src/main/ask.js)

## Riwayat di tombol Kembali

**Bawaan:** selalu ada.

Klik kanan atau tahan tombol Kembali atau Maju untuk melompat ke halaman tertentu.

Menahan tombol selama 450 milidetik dihitung sama dengan klik kanan. Cell membaca daftar halaman tab itu dari `navigationHistory.getAllEntries()` dan menampilkan paling banyak 15, yang terdekat di atas. Memilih satu memanggil `goToIndex()`. Halaman buatan Cell yang beralamat `data:`, misalnya peringatan dan mode baca, tidak ditampilkan.

**Kode:** [tab-order.js](../src/main/tab-order.js) (`navHistoryMenu`), [toolbar.js](../src/renderer/toolbar.js)

## Pindah tab dengan keyboard

**Bawaan:** ⌃Tab mengikuti urutan deretan. Urutan terakhir dipakai mati (`tabMru`); nyalakan di Pengaturan → Tab & Jendela → Tab.

⌃Tab dan ⌃⇧Tab berpindah ke tab berikutnya atau sebelumnya. ⌘1 sampai ⌘8 membuka tab ke-1 sampai ke-8, dan ⌘9 membuka tab terakhir.

### Cara kerja

Kalau `tabMru` menyala:

1. Setiap tab yang dibuka diberi nomor urut pemakaian (`usedAt`).
2. ⌃Tab pertama membuat daftar tab dari yang terakhir dipakai, lalu membekukannya selama ⌃ ditahan.
3. Menekan Tab lagi maju ke tab yang lebih lama dipakai.
4. Saat ⌃ dilepas, tab yang sedang tampil dicatat sebagai yang terakhir dipakai. Pelepasan tombol dibaca dari `before-input-event`, baik di halaman maupun toolbar.

### Kenapa begini

Tanpa daftar yang dibekukan, ⌃Tab hanya akan bolak-balik di antara dua tab.

### Batasan

Kalau ⌃ dilepas di luar Cell, pelepasannya tidak terbaca. Karena itu perpindahan juga dianggap selesai saat jendela kehilangan fokus atau setelah 10 detik.

**Kode:** [tab-order.js](../src/main/tab-order.js) (`cycle`), [menu.js](../src/main/menu.js)

## Baru ditutup dan gandakan

**Bawaan:** selalu ada. ⇧⌘T membuka lagi tab terakhir; daftarnya ada di menu ☰ dan klik kanan tab.

Membuka lagi tab yang baru ditutup, atau menyalin tab beserta riwayat mundurnya.

### Cara kerja

1. Saat tab ditutup, alamat, judul, ikon, nama, dan daftar mundur/majunya disimpan di memori. Paling banyak 25 per jendela.
2. Saat dibuka lagi, Cell membuat tab yang dianggap tertidur, lalu membangunkannya. Jalurnya sama dengan [tidurkan tab](#tidurkan-tab): `navigationHistory.restore()` memulihkan riwayat dan memuat halamannya.
3. Gandakan Tab memakai cara yang sama, tetapi datanya diambil dari tab yang masih terbuka. Salinannya diletakkan di sebelahnya, atau setelah deretan tab yang disematkan.

### Batasan

- Tab privat tidak dicatat, tetapi bisa digandakan.
- Daftar hilang saat jendela ditutup, dan dikosongkan saat riwayat dihapus.
- Tab terbelah yang ditutup tercatat sebagai dua tab. Yang digandakan hanya halaman aktifnya.
- Kunci dan sematan tidak ikut kembali.

**Kode:** [closed-tabs.js](../src/main/closed-tabs.js)

## Peringatan tab ganda

**Bawaan:** mati (`dupTabs`). Nyalakan di Pengaturan → Tab & Jendela → Tab.

Memberi tahu kalau alamat yang kamu buka sudah terbuka di tab lain.

Setelah kamu mengetik alamat atau memilih saran, Cell membandingkannya dengan semua tab di jendela itu. Bagian `#`, garis miring di akhir, `www.`, `http`/`https`, dan besar-kecil huruf diabaikan. Halaman tetap dimuat, tetapi tombol "Sudah terbuka · Pindah" muncul di toolbar selama 8 detik.

Kalau diklik, Cell pindah ke tab lama. Tab yang baru dibuat untuk alamat itu ditutup. Kalau alamatnya diketik di tab yang sudah berisi halaman, tab itu mundur ke halaman sebelumnya.

**Batasan:** tautan yang diklik di halaman tidak diperiksa, dan jendela lain tidak dicari. Tab privat hanya dibandingkan dengan tab privat.

**Kode:** [tabs.js](../src/main/tabs.js) (`findDuplicate`, `offerDuplicate`, `switchToDuplicate`)

## Jendela baru

**Bawaan:** selalu ada. ⌘N untuk jendela biasa, ⇧⌘N untuk jendela privat.

Setiap jendela punya deretan tab dan panelnya sendiri. Jendela privat dijelaskan di [Privasi dan keamanan](privasi-keamanan.md).

### Cara kerja

1. `createWindow()` membuat `BrowserWindow` dengan ukuran dan posisi dari `window-bounds.js`, minimal 640 × 400. Jendela pertama memakai yang terakhir dicatat, atau 1280 × 820 kalau belum ada. Jendela berikutnya mengikuti ukuran jendela aktif dan bergeser 28 piksel.
2. Jendela mendapat `TabManager` dan panel-panelnya. Panel baru benar-benar dimuat saat pertama dipakai.
3. Semua pendengar event milik jendela dicatat oleh `windowScope`, lalu dilepas saat jendela ditutup. Ini mencegah error dan memori yang tertinggal.

Di Mac, latar jendela memakai efek kaca sistem (`vibrancy`). Di Windows dan Linux, toolbar menjadi bilah judul, dan tombol jendela bawaan digambar di atasnya.

Ukuran dan posisi dicatat di `window.json` sesaat setelah jendela digeser, diubah ukurannya, atau ditutup. Kalau layarnya sudah dicabut, hanya ukurannya yang dipakai dan jendela muncul di tengah layar utama.

### Batasan

- Hanya satu ukuran yang dicatat, yaitu jendela biasa yang terakhir diubah. Jendela privat tidak dicatat.
- Layar penuh tidak dipulihkan.
- Hanya satu jendela biasa yang sesinya disimpan. Lihat [Pulihkan sesi](#pulihkan-sesi).

**Kode:** [index.js](../src/main/index.js) (`createWindow`), [window-bounds.js](../src/main/window-bounds.js), [window-scope.js](../src/main/window-scope.js)

## Pindahkan tab ke jendela lain

**Bawaan:** selalu ada. Beberapa tab yang dipilih bisa dipindah sekaligus.

- **Seret:** tarik tab keluar dari toolbar. Lepaskan di jendela Cell lain untuk pindah ke sana, atau di tempat lain untuk menjadikannya jendela baru.
- **Klik kanan tab:** pilih jendela baru atau jendela yang sudah ada.

### Cara kerja

Selama tab diseret, `tab-drag.js` membaca letak kursor di layar. Begitu kursor keluar dari toolbar, label kecil mengikutinya dan menyebut apa yang terjadi kalau tab dilepas. Dilepas di deretan tab jendela lain, tab ditaruh di posisi kursor. Dilepas di bagian lain jendela itu, tab ditaruh paling kanan.

Pemindahannya sendiri:

1. `release()` melepas tab dari jendela asal tanpa menutup halamannya, beserta semua pendengar event yang dipasang `wire()` untuk jendela itu.
2. `adopt()` menyambungkan halaman yang sama ke jendela tujuan.
3. Kalau itu tab terakhir, jendela asalnya tertutup.

Halamannya tidak dimuat ulang. Video, isian formulir, posisi gulir, riwayat mundur dan maju, serta rekaman yang sedang berjalan tetap utuh.

Tab privat tetap memakai sandbox yang sama, jadi login di dalamnya tidak hilang. Tab biasa tidak ditawari jendela privat. Jendela yang terkunci atau tersembunyi tidak muncul di daftar.

Setelah pindah, jendela tujuan yang diberi fokus. Jendela asal mengaktifkan tab sebelahnya tanpa meminta fokus, karena di macOS itu akan menariknya ke depan.

### Batasan

- Tab yang sedang merekam atau menjalankan macro tidak bisa dipindahkan.
- Dilepas di atas jendela asalnya sendiri, di luar toolbar, tab menjadi jendela baru, walaupun ada jendela lain di belakangnya.

**Kode:** [tab-move.js](../src/main/tab-move.js), [tab-drag.js](../src/main/tab-drag.js), [tabs.js](../src/main/tabs.js) (`wire`)

## Pulihkan sesi

**Bawaan:** menyala (`restoreSession`). Atur di Pengaturan → Umum → Saat Cell dibuka.

Tab terakhir dibuka lagi saat Cell dimulai, termasuk setelah crash.

### Cara kerja

1. Satu detik setelah ada perubahan, dan saat jendela ditutup, `saveSession()` menulis `session.json`. Isinya alamat tab, tab aktif, sematan, nama, kunci, belahan layar, dan tab di workspace lain.
2. File ditulis ke nama sementara dulu, lalu menggantikan yang lama. Kalau komputer mati di tengah penulisan, file lama tetap utuh.
3. Saat dimulai, Cell membuat file `running.lock` dan menghapusnya saat keluar dengan wajar. Kalau file itu masih ada di awal, berarti sebelumnya Cell tertutup tidak wajar.
4. Setelah crash, tab dipulihkan walaupun `restoreSession` mati, dan notifikasi menyebut jumlahnya.

Kalau jendela penyimpan sesi ditutup sementara jendela biasa lain masih terbuka, tugas menyimpan pindah ke jendela itu.

### Batasan

- Tab di jendela biasa lainnya tidak dipulihkan.
- Tab privat, tab kosong, dan halaman Tab Baru tidak disimpan.
- Yang disimpan hanya alamatnya, jadi daftar mundur/maju tidak kembali.
- Semua tab di workspace yang tampil langsung dimuat. Tab di workspace lain dimuat saat dibuka.

**Kode:** [tabs.js](../src/main/tabs.js) (`saveSession`, `restoreOrNew`), [index.js](../src/main/index.js) (`markRunning`), [settings.js](../src/main/settings.js) (`write`)

## Tab yang crash

**Bawaan:** selalu ada.

Kalau sebuah halaman berhenti bekerja, misalnya karena kehabisan memori, tabnya menampilkan pesan dan tombol "Muat ulang".

Electron mengirim `render-process-gone` saat proses halaman mati. Cell lalu memuat halaman pesan buatan sendiri di tab itu, dan kolom alamat tetap menunjukkan alamat aslinya. Halaman yang berjalan di proses lain tidak terpengaruh.

**Kode:** [tabs.js](../src/main/tabs.js) (`wire`)

## Peringatan belum disimpan

**Bawaan:** selalu ada.

Cell bertanya dulu sebelum menutup tab, jendela, atau Cell, dan sebelum pindah workspace, kalau ada perubahan yang belum disimpan.

### Cara kerja

1. Saat kamu mau menutup, Cell mengirim event `beforeunload` buatan ke halaman dan semua iframe-nya. Event ini cara baku situs untuk berkata "jangan ditutup dulu".
2. Kalau situs menolak, berarti ada yang belum disimpan. Situsnya yang menentukan, bukan Cell.
3. Halaman yang belum pernah kamu klik atau ketik dilewati, sama seperti di browser lain.
4. Cell menampilkan satu dialog untuk semua halaman yang belum disimpan, dengan paling banyak 5 judul. Tombol bawaannya "Batal".

Untuk jendela dan ⌘Q, penutupannya ditahan dulu dengan `preventDefault()`, lalu diulang setelah kamu setuju. Judul halaman privat yang terkunci tidak disebut.

### Kenapa begini

Tidak ada skrip atau pemeriksaan berkala sebelumnya. Halaman baru ditanya saat mau ditutup.

### Batasan

- Situs yang tidak memakai `beforeunload` tidak terdeteksi.
- Halaman yang tidak menjawab dalam 1 detik dianggap boleh ditutup, supaya tab yang macet tetap bisa ditutup.
- Saat komputer dimatikan, Cell tidak bertanya supaya prosesnya tidak tertahan.

**Kode:** [unsaved.js](../src/main/unsaved.js)

## Workspace

**Bawaan:** mati (`workspaces`). Nyalakan di Pengaturan → Tab & Jendela → Workspace.

Memisahkan tab ke beberapa kumpulan, misalnya Kerja dan Pribadi.

### Cara kerja

1. Daftar workspace (nama dan warna) disimpan di `workspaceList`. Satu jendela menampilkan satu workspace.
2. Saat kamu pindah, `stashCurrent()` mencatat alamat, judul, ikon, nama, kunci, dan sematan tiap tab ke `stash`, lalu menutup halamannya.
3. `unstash()` membuat tab workspace tujuan dalam keadaan tidur. Halamannya baru dimuat saat tabnya dibuka.
4. `stash` ikut ditulis ke `session.json`.

Pindah lewat tombol di toolbar, atau ⌃1 sampai ⌃9 di Mac dan Alt+1 sampai Alt+9 di Windows dan Linux. Tab bisa dikirim ke workspace lain lewat klik kanan. Workspace yang dihapus memindahkan tabnya ke workspace pertama. Kalau fiturnya dimatikan, semua tab kembali ke jendela.

### Batasan

- Cookie dan login tetap sama di semua workspace.
- Daftar mundur/maju dan isian formulir hilang saat berpindah. Kalau ada perubahan yang belum disimpan, Cell [bertanya dulu](#peringatan-belum-disimpan).
- Tab terbelah dipisah menjadi dua tab.
- Tab privat tidak ikut, dan jendela privat tidak punya workspace. Kalau tab biasa dibelah dengan tab privat lalu dipindah ke workspace lain, halaman privatnya tetap di jendela ini sebagai tab sendiri.

**Kode:** [workspaces.js](../src/main/workspaces.js), [tabs.js](../src/main/tabs.js) (`stashCurrent`, `unstash`, `syncWorkspaces`)

## Tidurkan tab

**Bawaan:** mati (`tabSleep` bernilai 0). Atur di Pengaturan → Tab & Jendela → Hemat Memori: 5, 15, 30, 60, atau 120 menit.

Tab yang lama tidak dibuka dilepas dari memori, tetapi tetap ada di deretan.

### Cara kerja

1. Tiap 30 detik, Cell mencari tab yang tidak dibuka lebih lama dari batasnya.
2. `sleepTab()` menyimpan daftar mundur/maju, mengganti halaman dengan `WebContentsView` kosong, lalu menutup yang lama. Memori halaman itu ikut lepas.
3. Saat tab diklik, `wakeTab()` memanggil `navigationHistory.restore()`. Riwayat kembali dan halaman terakhir dimuat ulang.

Yang tidak ditidurkan: tab aktif, tab yang bersuara, tab yang memegang kamera atau mikrofon, tab privat, halaman Cell, video layar penuh, dan tab bertampilan HP.

### Batasan

- Halaman dimuat ulang dari awal, jadi isian formulir bisa hilang. Penidur otomatis melewati tab yang menurut situsnya belum disimpan; tombol Tidurkan di panel memori bertanya dulu.
- Halaman bisa membutuhkan internet untuk tampil lagi.

**Kode:** [tab-sleep.js](../src/main/tab-sleep.js)

## Pemakaian memori

**Bawaan:** selalu ada, lewat menu ☰ atau ⌘K.

Melihat memori tiap tab dari semua jendela dan menidurkan yang berat.

### Cara kerja

1. Cell membaca memori semua prosesnya dengan `app.getAppMetrics()`. Di Mac, angkanya diganti dengan hasil perintah `top`.
2. Setiap tab dicocokkan dengan prosesnya lewat `getOSProcessId()`. Tab yang berbagi satu proses tampil sebagai satu kelompok.
3. Iframe dari situs lain bisa berjalan di proses sendiri. Memorinya dihitung ke tab yang memakainya, dibagi rata kalau dipakai beberapa kelompok.
4. Proses yang bukan milik tab dijumlahkan sebagai "Cell & lainnya".
5. Angka diperbarui tiap 3 detik, hanya selama panel terbuka.

Yang terberat ada di atas saat panel dibuka. Setelah itu urutannya ditahan, supaya baris tidak berpindah saat kamu mau mengkliknya.

### Kenapa begini

Di Mac, angka dari Electron tidak memuat memori yang dimampatkan sistem. Tab 200 MB bisa terbaca 80 MB. Angka `top` sama dengan Activity Monitor.

### Batasan

- Memori satu tab tidak bisa dipisahkan kalau prosesnya dipakai bersama.
- Tab privat yang terkunci tidak disebut; memorinya masuk ke "Cell & lainnya". Judul tab privat dari jendela lain disamarkan.

**Kode:** [memory-panel.js](../src/main/memory-panel.js), [memory.js](../src/renderer/memory.js)

## Belah layar

**Bawaan:** mati (`splitView`). Nyalakan di Pengaturan → Tab & Jendela → Belah Layar.

Menampilkan dua halaman berdampingan di dalam satu tab.

### Cara kerja

1. Tab di deretan tetap satu. Halaman kanannya disimpan di `pane2`, dan `focus` mencatat sisi yang terakhir diklik.
2. Kolom alamat, Kembali, zoom, dan alat lain selalu memakai halaman aktif, yaitu sisi yang dicatat `focus`.
3. Lebarnya diatur oleh `ratio`, antara 15% dan 85%. Ada celah 6 piksel di tengah yang digambar toolbar dari belakang halaman.
4. Saat celah digeser, kursor sering berada di atas halaman, bukan toolbar. Cell membaca posisinya dari `before-mouse-event` milik halaman dan menahan event itu supaya situs tidak ikut bereaksi.

Belahan dibuat dari tombol di toolbar, klik kanan tab → Belah dengan Tab, atau klik kanan tautan → Buka di Samping. Kamu juga bisa menukar sisi atau memisahkannya menjadi dua tab. ⌘W hanya menutup halaman yang aktif. Alamat halaman kanan dan rasionya ikut disimpan di sesi.

### Batasan

- Hanya dua halaman, kiri dan kanan.
- Kalau satu halaman masuk layar penuh, halaman lainnya disembunyikan sementara.
- Berpindah workspace memisahkan belahannya.

**Kode:** [split.js](../src/main/split.js), [toolbar.js](../src/renderer/toolbar.js) (`renderSplit`)

## Intip tautan

**Bawaan:** mati (`linkPeek`). Nyalakan di Pengaturan → Tab & Jendela → Tab.

⇧+klik tautan untuk melihat halamannya di jendela mengambang, tanpa meninggalkan halaman sekarang.

### Cara kerja

1. ⇧+klik membuat Chromium meminta jendela baru. Cell menangkapnya di `setWindowOpenHandler`: `disposition` bernilai `new-window` tanpa ukuran jendela berarti ⇧+klik, bukan popup dari situs.
2. Permintaan itu ditolak, lalu Cell menempel dua lapisan: latar gelap dengan bilah judul, dan halaman tautannya di atasnya.
3. Lebarnya sekitar 86% jendela.
4. Esc, tanda ×, atau klik di luar menutupnya. "Buka di tab" membuka alamatnya di tab biasa.

Halaman intip memakai data login tab asalnya. Kalau tab asalnya privat, halaman intip juga privat.

### Batasan

- "Buka di tab" memuat ulang halamannya, bukan memindahkan yang sudah terbuka.
- Pindah tab menutup jendela intip.
- Situs yang waktunya habis di Rem situs tidak bisa diintip.

**Kode:** [peek.js](../src/main/peek.js), [renderer/peek.js](../src/renderer/peek.js), [tabs.js](../src/main/tabs.js) (`setWindowOpenHandler`)

## Tampilan HP

**Bawaan:** mati (`phoneView`). Nyalakan di Pengaturan → Tab & Jendela → Tab, lalu pakai lewat klik kanan halaman atau ⌘K.

Membuka sebuah tab seukuran layar HP, dengan versi HP dari situsnya.

### Cara kerja

1. Cell menyambung ke halaman lewat DevTools Protocol, yaitu jalur yang juga dipakai mode perangkat di Developer Tools (`webContents.debugger`).
2. Tiga hal dipalsukan: ukuran layar (`setDeviceMetricsOverride`), sentuhan (`setTouchEmulationEnabled`), dan identitas browser (`setUserAgentOverride`) menjadi Chrome Android.
3. Halaman dimuat ulang, karena situs memilih versi HP atau komputer saat dimuat.
4. Halaman ditaruh di tengah ruangnya dengan sudut membulat. Pilihan ukuran dan pegangan di sekelilingnya digambar toolbar.

Ukuran bisa dipilih dari daftar iPhone, Samsung, Android lain, dan tablet, diketik, diputar, atau diseret dari tepinya. Batasnya 240 × 240 sampai 1600 × 2000. Ukuran terakhir disimpan di `phoneSize`, dan kamu bisa menyimpan sampai 10 ukuran sendiri. Ukuran pertama kali adalah 390 × 844.

### Kenapa begini

Halaman login Google tetap memakai identitas khusus dari `privacy.js`, supaya loginnya tidak ditolak.

### Batasan

- Mesinnya tetap Chromium. Memilih iPhone hanya mengubah ukuran; hasilnya bisa berbeda dari Safari, dan identitasnya tetap Android.
- Tidak disimpan setelah Cell ditutup.
- Kalau jendela terlalu kecil, halaman tampil terpotong, tetapi ukurannya tetap diingat.
- Kalau sambungan DevTools Protocol terputus, tab kembali ke tampilan biasa.

**Kode:** [phone-view.js](../src/main/phone-view.js), [toolbar.js](../src/renderer/toolbar.js) (`createPhone`)

## Tautan ke teks

**Bawaan:** selalu ada. Blok teks, klik kanan, lalu pilih Salin Tautan ke Teks Ini.

Membuat tautan yang langsung menuju kalimat tertentu di sebuah halaman.

### Cara kerja

Cell memakai *Text Fragments*, yaitu akhiran alamat berbentuk `#:~:text=…`. Browser penerima yang menggulir dan menandai teksnya.

1. Skrip di halaman membaca teks yang diblok. Kata yang terpotong dilengkapi, karena browser hanya mencocokkan kata utuh.
2. Teks yang lebih dari 120 karakter atau lebih dari satu baris ditulis sebagai beberapa kata awal dan 6 kata akhir.
3. Kalau teks awalnya muncul lebih dari sekali di halaman, 3, 6, atau 12 kata di sekitarnya ditambahkan sampai hasilnya unik.
4. Parameter pelacak di alamat dibuang, lalu tautannya disalin.

Contoh hasil:

```
https://contoh.com/artikel#:~:text=kata%20awal,kata%20akhir
```

### Batasan

- Browser penerima harus mendukung Text Fragments. Kalau tidak, halamannya tetap terbuka dari atas.
- Kalau isi halaman berubah, teksnya bisa tidak ditemukan.
- Teks yang sangat sering berulang bisa tetap tidak unik setelah 12 kata.

**Kode:** [text-link.js](../src/main/text-link.js), [page-tools.js](../src/main/page-tools.js) (`copyTextLink`)

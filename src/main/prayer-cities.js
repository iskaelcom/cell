// Daftar kota untuk jadwal sholat di halaman tab baru. Jadwal dihitung di perangkat (lihat renderer/prayer.js),
// jadi lokasi tidak pernah dikirim ke mana pun. [nama, lintang, bujur, zona waktu]
const CITIES = [
  // Indonesia: WIB
  ['Banda Aceh', 5.55, 95.32, 'Asia/Jakarta'], ['Medan', 3.59, 98.67, 'Asia/Jakarta'], ['Padang', -0.95, 100.35, 'Asia/Jakarta'],
  ['Pekanbaru', 0.51, 101.45, 'Asia/Jakarta'], ['Batam', 1.13, 104.05, 'Asia/Jakarta'], ['Tanjung Pinang', 0.92, 104.45, 'Asia/Jakarta'],
  ['Jambi', -1.61, 103.61, 'Asia/Jakarta'], ['Palembang', -2.98, 104.76, 'Asia/Jakarta'], ['Pangkal Pinang', -2.13, 106.11, 'Asia/Jakarta'],
  ['Bengkulu', -3.80, 102.27, 'Asia/Jakarta'], ['Bandar Lampung', -5.43, 105.26, 'Asia/Jakarta'], ['Serang', -6.12, 106.15, 'Asia/Jakarta'],
  ['Tangerang', -6.18, 106.63, 'Asia/Jakarta'], ['Jakarta', -6.20, 106.82, 'Asia/Jakarta'], ['Depok', -6.40, 106.82, 'Asia/Jakarta'],
  ['Bogor', -6.60, 106.80, 'Asia/Jakarta'], ['Bekasi', -6.24, 107.00, 'Asia/Jakarta'], ['Bandung', -6.92, 107.61, 'Asia/Jakarta'],
  ['Cirebon', -6.71, 108.56, 'Asia/Jakarta'], ['Tasikmalaya', -7.33, 108.22, 'Asia/Jakarta'], ['Semarang', -6.97, 110.42, 'Asia/Jakarta'],
  ['Solo', -7.57, 110.82, 'Asia/Jakarta'], ['Yogyakarta', -7.80, 110.36, 'Asia/Jakarta'], ['Purwokerto', -7.43, 109.24, 'Asia/Jakarta'],
  ['Surabaya', -7.25, 112.75, 'Asia/Jakarta'], ['Malang', -7.98, 112.63, 'Asia/Jakarta'], ['Kediri', -7.82, 112.01, 'Asia/Jakarta'],
  ['Jember', -8.17, 113.70, 'Asia/Jakarta'], ['Pontianak', -0.03, 109.33, 'Asia/Pontianak'], ['Palangka Raya', -2.21, 113.92, 'Asia/Jakarta'],
  // WITA
  ['Denpasar', -8.65, 115.22, 'Asia/Makassar'], ['Mataram', -8.58, 116.12, 'Asia/Makassar'], ['Kupang', -10.18, 123.60, 'Asia/Makassar'],
  ['Banjarmasin', -3.32, 114.59, 'Asia/Makassar'], ['Balikpapan', -1.27, 116.83, 'Asia/Makassar'], ['Samarinda', -0.50, 117.15, 'Asia/Makassar'],
  ['Tanjung Selor', 2.84, 117.37, 'Asia/Makassar'], ['Makassar', -5.15, 119.43, 'Asia/Makassar'], ['Kendari', -3.99, 122.51, 'Asia/Makassar'],
  ['Palu', -0.90, 119.87, 'Asia/Makassar'], ['Gorontalo', 0.54, 123.06, 'Asia/Makassar'], ['Manado', 1.47, 124.84, 'Asia/Makassar'],
  ['Mamuju', -2.68, 118.89, 'Asia/Makassar'],
  // WIT
  ['Ambon', -3.70, 128.18, 'Asia/Jayapura'], ['Ternate', 0.79, 127.38, 'Asia/Jayapura'], ['Sorong', -0.88, 131.25, 'Asia/Jayapura'],
  ['Manokwari', -0.86, 134.06, 'Asia/Jayapura'], ['Jayapura', -2.53, 140.72, 'Asia/Jayapura'], ['Merauke', -8.49, 140.40, 'Asia/Jayapura'],
  // Luar negeri
  ['Kuala Lumpur', 3.14, 101.69, 'Asia/Kuala_Lumpur'], ['Singapura', 1.35, 103.82, 'Asia/Singapore'], ['Bandar Seri Begawan', 4.89, 114.94, 'Asia/Brunei'],
  ['Makkah', 21.42, 39.83, 'Asia/Riyadh'], ['Madinah', 24.47, 39.61, 'Asia/Riyadh'], ['Kairo', 30.04, 31.24, 'Africa/Cairo'],
  ['Istanbul', 41.01, 28.98, 'Europe/Istanbul'], ['Dubai', 25.20, 55.27, 'Asia/Dubai'], ['Tokyo', 35.68, 139.69, 'Asia/Tokyo'],
  ['Seoul', 37.57, 126.98, 'Asia/Seoul'], ['Sydney', -33.87, 151.21, 'Australia/Sydney'], ['Melbourne', -37.81, 144.96, 'Australia/Melbourne'],
  ['London', 51.51, -0.13, 'Europe/London'], ['Amsterdam', 52.37, 4.90, 'Europe/Amsterdam'], ['Berlin', 52.52, 13.40, 'Europe/Berlin'],
  ['Paris', 48.86, 2.35, 'Europe/Paris'], ['New York', 40.71, -74.01, 'America/New_York'], ['Los Angeles', 34.05, -118.24, 'America/Los_Angeles'],
].map(([name, lat, lng, tz]) => ({ name, lat, lng, tz }));

// Kota pilihan, atau tebakan dari zona waktu Mac (Asia/Jakarta → Jakarta, Asia/Makassar → Makassar, …).
function resolve(name) {
  const chosen = CITIES.find((c) => c.name === name);
  if (chosen) return chosen;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const guess = { 'Asia/Jakarta': 'Jakarta', 'Asia/Pontianak': 'Pontianak', 'Asia/Makassar': 'Makassar', 'Asia/Jayapura': 'Jayapura' }[tz];
  return CITIES.find((c) => c.name === guess) || CITIES.find((c) => c.tz === tz) || CITIES.find((c) => c.name === 'Jakarta');
}

module.exports = { CITIES, resolve };

// Jadwal sholat dihitung di perangkat (tanpa internet), metode Kemenag RI:
// Subuh 20°, Isya 18°, Ashar mazhab Syafi'i, ihtiyat +2 menit (terbit −2 menit).
// Rumus posisi matahari mengikuti praytimes.org.
(() => {
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  const fix = (a, b) => ((a % b) + b) % b;

  // Deklinasi matahari & equation of time untuk julian date jd.
  function sun(jd) {
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360);
    const q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)), 360);
    const e = 23.439 - 0.00000036 * D;
    const RA = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15, 24);
    return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L)))), eqt: q / 15 - RA };
  }

  // Waktu (jam UTC) untuk tanggal { y, m, d } di koordinat lat/lng.
  function times({ y, m, d }, lat, lng) {
    const jd = Date.UTC(y, m - 1, d) / 86400000 + 2440587.5;
    const { decl, eqt } = sun(jd + 0.5);
    const noon = 12 - eqt - lng / 15; // UTC
    const T = (angle) => deg(Math.acos((-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat))))) / 15;
    const asrAngle = -deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(lat - decl))))));
    const ih = 2 / 60;
    // Lintang tinggi di musim panas: matahari tidak turun sampai 18–20° di bawah ufuk, jadi Subuh & Isya dihitung sebagai
    // bagian dari panjang malam (sudut/60, metode "angle-based" praytimes.org). Di Indonesia batas ini tidak pernah tercapai.
    const night = 24 - 2 * T(0.833);
    const beyond = (angle) => { const limit = T(0.833) + (angle / 60) * night; const t = T(angle); return t <= limit ? t : limit; };
    return {
      fajr: noon - beyond(20) + ih,
      sunrise: noon - T(0.833) - ih,
      dhuhr: noon + ih,
      asr: noon + T(asrAngle) + ih,
      maghrib: noon + T(0.833) + ih,
      isha: noon + beyond(18) + ih,
    };
  }

  // Jadwal hari ini di zona waktu kota: daftar { key, at: Date }.
  function today(city, now = new Date()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: city.tz, year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(now).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
    const date = { y: parts.year, m: parts.month, d: parts.day };
    // Jam UTC dihitung dari tengah malam UTC tanggal setempat. Jam negatif atau lewat 24 tetap benar
    // (misalnya Subuh Jakarta ≈ −2,6 jam UTC = 04.24 WIB di tanggal yang sama).
    const base = Date.UTC(date.y, date.m - 1, date.d);
    const t = times(date, city.lat, city.lng);
    return Object.entries(t).map(([key, h]) => {
      const at = new Date(base + Math.round(h * 60) * 60000);
      return { key, at };
    });
  }

  window.prayerTimes = { times, today };
})();

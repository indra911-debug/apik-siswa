// Grafik naik/turun kehadiran dan papan peringkat tepat waktu (halaman Rekap).
// Hanya membaca data rekap yang sudah ada. Tidak mengubah data maupun server.
function bulanBerjalan() {
  const hariIni = hariIniWita();
  // 12 periode pertama adalah bulan Juli - Juni
  return daftarPeriode().slice(0, 12).filter((p) => p.dari <= hariIni);
}

// Persen hadir (termasuk terlambat) untuk sekumpulan baris siswa dalam satu bulan
function persenHadir(baris, hari) {
  if (!hari || !baris.length) return null;
  return Math.round(baris.reduce((n, s) => n + s.H + s.T, 0) * 1000 / (hari * baris.length)) / 10;
}

// Urutan: paling banyak tepat waktu, lalu paling sedikit terlambat. Nilai sama = peringkat sama.
function susunPeringkat(daftar) {
  const urut = daftar.filter((s) => s.H > 0)
    .sort((a, b) => b.H - a.H || a.T - b.T || a.nama.localeCompare(b.nama));
  let nomor = 0;
  urut.forEach((s, i) => {
    if (!i || s.H !== urut[i - 1].H || s.T !== urut[i - 1].T) nomor = i + 1;
    s.nomor = nomor;
  });
  return urut.filter((s) => s.nomor <= 10);
}

// Grafik garis seperti grafik saham: ruas hijau = naik, merah = turun
function garisSaham(nilai, label) {
  const NS = 'http://www.w3.org/2000/svg';
  const buat = (tag, atribut, teks) => {
    const e = document.createElementNS(NS, tag);
    Object.entries(atribut).forEach(([k, v]) => e.setAttribute(k, v));
    if (teks !== undefined) e.textContent = teks;
    return e;
  };
  const L = 320, T = 190, kiri = 34, kanan = 16, atas = 20, bawah = 24;
  const x = (i) => nilai.length < 2 ? (kiri + L - kanan) / 2 : kiri + i * (L - kiri - kanan) / (nilai.length - 1);
  const y = (n) => atas + (100 - n) * (T - atas - bawah) / 100;
  const svg = buat('svg', { viewBox: `0 0 ${L} ${T}`, width: '100%', role: 'img',
    'aria-label': 'Grafik kehadiran: ' + nilai.map((n, i) => label[i] + (n === null ? ' kosong' : ` ${n}%`)).join(', ') });
  svg.style.maxWidth = '640px';
  const tulis = (px, py, teks, rata, warna) => svg.append(buat('text',
    { x: px, y: py, 'text-anchor': rata, 'font-size': 10, 'font-weight': 700, fill: warna || '#64748b' }, teks));
  [0, 25, 50, 75, 100].forEach((n) => {
    svg.append(buat('line', { x1: kiri, x2: L - kanan, y1: y(n), y2: y(n), stroke: '#e2e8f0' }));
    tulis(kiri - 5, y(n) + 3, n + '%', 'end');
  });
  label.forEach((t, i) => tulis(x(i), T - 6, t, 'middle'));
  const titik = nilai.map((n, i) => n === null ? null : { x: x(i), y: y(n), n }).filter(Boolean);
  const warna = (a, b) => b.n > a.n ? '#12b76a' : b.n < a.n ? '#f0446c' : '#1677f2';
  titik.slice(1).forEach((b, i) => {
    const a = titik[i], w = warna(a, b);
    svg.append(buat('path', { d: `M${a.x} ${a.y}L${b.x} ${b.y}L${b.x} ${y(0)}L${a.x} ${y(0)}Z`, fill: w, opacity: 0.12 }),
      buat('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: w, 'stroke-width': 3, 'stroke-linecap': 'round' }));
  });
  titik.forEach((t, i) => {
    const w = i ? warna(titik[i - 1], t) : '#1677f2';
    svg.append(buat('circle', { cx: t.x, cy: t.y, r: 4, fill: '#fff', stroke: w, 'stroke-width': 2.5 }));
    tulis(t.x, t.y - 8, Math.round(t.n) + '%', 'middle', '#0f2a4a');
  });
  return svg;
}

function kartuGrafik(kelas) {
  const kartu = el('div', 'kartu tanpa-cetak');
  const daftarKelas = kelas.map((k) => [k.id, k.nama]);
  if (user.role === 'ADMIN' && kelas.length > 1) daftarKelas.push(['*', 'Semua kelas']);
  const pk = pilihan('Kelas', 'kelasGrafik', daftarKelas);
  const tampil = tombol('Tampilkan grafik dan peringkat');
  const wadah = el('div');
  wadah.setAttribute('aria-live', 'polite');
  kartu.append(el('strong', '', 'Grafik & Peringkat Tepat Waktu'), pk, tampil, wadah);
  const sk = pk.querySelector('select');
  sk.onchange = () => wadah.replaceChildren();

  tampil.onclick = () => jalankan(tampil, async () => {
    const id = sk.value, bulan = bulanBerjalan();
    const dipilih = id === '*' ? kelas : kelas.filter((k) => k.id === id);
    wadah.replaceChildren(el('div', '', 'Memuat...'));
    const data = await Promise.all(bulan.map((p) => Promise.all(
      dipilih.map((k) => api('rekap', { idKelas: k.id, dari: p.dari, sampai: p.sampai })))));
    if (sk.value !== id) return;
    gambarGrafik(wadah, bulan, data);
  });
  return kartu;
}

// data[bulan][kelas] = hasil api rekap
function gambarGrafik(wadah, bulan, data) {
  const kunci = (kls, s) => kls + '|' + s.nis + '|' + s.nama;
  const siswa = new Map();
  data.forEach((b) => b.forEach((r) => r.siswa.forEach((s) => siswa.set(kunci(r.kelas, s), `${s.nama} (${r.kelas})`))));

  const ps = pilihan('Grafik untuk', 'siswaGrafik',
    [['', 'Seluruh siswa'], ...[...siswa].sort((a, b) => a[1].localeCompare(b[1]))]);
  const ss = ps.querySelector('select');
  const grafik = el('div');

  const gambarBatang = () => {
    const nilai = data.map((b) => {
      // hari efektif tiap kelas bisa berbeda, jadi dijumlahkan per kelas
      let hadir = 0, maks = 0;
      b.forEach((r) => {
        const baris = ss.value ? r.siswa.filter((s) => kunci(r.kelas, s) === ss.value) : r.siswa;
        const p = persenHadir(baris, r.hari);
        if (p === null) return;
        hadir += p * r.hari * baris.length;
        maks += r.hari * baris.length;
      });
      return maks ? Math.round(hadir * 10 / maks) / 10 : null;
    });
    const kotak = garisSaham(nilai, bulan.map((p) => p.label.slice(0, 3)));
    const ada = nilai.map((n, i) => [n, bulan[i].label]).filter((x) => x[0] !== null);
    let teks = 'Belum ada catatan absensi.';
    if (ada.length === 1) teks = 'Baru ada data satu bulan, naik/turun belum bisa dibandingkan.';
    if (ada.length > 1) {
      const [lalu, kini] = ada.slice(-2);
      const beda = Math.round((kini[0] - lalu[0]) * 10) / 10;
      teks = (beda > 0 ? `▲ Naik ${beda} poin` : beda < 0 ? `▼ Turun ${-beda} poin` : '● Tetap') +
        ` (${lalu[1]} → ${kini[1]})`;
    }
    grafik.replaceChildren(el('strong', '', teks), kotak);
  };
  ss.onchange = gambarBatang;

  const pp = pilihan('Peringkat untuk', 'periodePeringkat', [['bulan', 'Bulan ini'], ['semester', 'Semester ini']]);
  const sp = pp.querySelector('select');
  const papan = el('div', 'daftar');
  const gambarPapan = () => {
    const kini = bulan[bulan.length - 1].dari.slice(5, 7);
    const awalSemester = (p) => (Number(p.dari.slice(5, 7)) >= 7) === (Number(kini) >= 7);
    const total = new Map();
    data.forEach((b, i) => {
      if (sp.value === 'bulan' ? i !== bulan.length - 1 : !awalSemester(bulan[i])) return;
      b.forEach((r) => r.siswa.forEach((s) => {
        const k = kunci(r.kelas, s);
        const t = total.get(k) || { nama: s.nama, kelas: r.kelas, H: 0, T: 0 };
        t.H += s.H;
        t.T += s.T;
        total.set(k, t);
      }));
    });
    const juara = susunPeringkat([...total.values()]);
    papan.replaceChildren(...(juara.length ? juara.map((s) => {
      const baris = el('div', 'kartu baris');
      const medali = ['🥇', '🥈', '🥉'][s.nomor - 1] || s.nomor + '.';
      baris.append(el('span', '', `${medali} ${s.nama} · ${s.kelas}`),
        el('span', 'label-role', `${s.H}x tepat, ${s.T}x telat`));
      return baris;
    }) : [el('div', '', 'Belum ada siswa yang tercatat hadir tepat waktu.')]));
  };
  sp.onchange = gambarPapan;

  wadah.replaceChildren(ps, grafik, el('strong', '', '🏆 Papan peringkat tepat waktu (10 besar)'), pp, papan);
  gambarBatang();
  gambarPapan();
}

const rekapAsli = HALAMAN.rekap;
HALAMAN.rekap = async function () {
  await rekapAsli();
  if (halamanAktif !== 'rekap') return;
  const kepala = $('isi').querySelector('.kepala');
  const kelas = await api('kelasDaftar');
  if (halamanAktif === 'rekap' && kepala && kepala.isConnected && kelas.length) kepala.after(kartuGrafik(kelas));
};

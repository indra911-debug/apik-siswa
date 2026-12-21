// Tampilan baru: ikon menu, menu "Lainnya" di HP, beranda, dan petunjuk awal.
// Hanya menambah hiasan; logika di berkas lain tidak diubah.
const IKON = {
  beranda: 'M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10',
  absen: 'M9 4h6v3H9zM7 5H5v15h14V5h-2M8 13l3 3 5-6',
  siswa: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  pengguna: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 0 0 0-6M22 20c0-3-2-5-4-5.5',
  pindai: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10',
  kartu: 'M3 5h18v14H3zM7 9h4v4H7zM14 10h4M14 14h4',
  rekap: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  profil: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 19c1-3 3-4 6-4s5 1 6 4',
  lain: 'M5 12h.01M12 12h.01M19 12h.01'
};
const UTAMA = { ADMIN: ['beranda', 'absen', 'pindai', 'rekap'], GURU: ['beranda', 'absen', 'pindai', 'rekap'], PETUGAS: ['pindai', 'profil'] };

function ikon(nama) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ikon');
  s.setAttribute('width', 24);
  s.setAttribute('height', 24);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', 2);
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', IKON[nama]);
  s.append(p);
  return s;
}

const masukAsli = masuk;
masuk = function (u) {
  masukAsli(u);
  const menu = $('menu');
  menu.classList.remove('buka');
  menu.querySelectorAll('.menu-btn').forEach((b) => {
    b.prepend(ikon(b.dataset.id));
    if (!UTAMA[u.role].includes(b.dataset.id)) b.classList.add('sekunder');
  });
  const merek = el('div', 'merek');
  const teks = el('div');
  teks.append(el('strong', '', 'Apik Siswa'), el('small', '', 'SMAN 2 Karang Intan'));
  merek.append(el('span', 'logo', 'AS'), teks);
  menu.prepend(merek);
  if (menu.querySelector('.sekunder')) {
    const lain = el('button', 'menu-lain');
    lain.type = 'button';
    lain.append(ikon('lain'), 'Lainnya');
    lain.onclick = () => menu.classList.toggle('buka');
    menu.append(lain);
  }
};
const bukaSebelum = buka;
buka = function (id) { $('menu').classList.remove('buka'); window.scrollTo(0, 0); return bukaSebelum(id); };

const galatAsli = tanganiGalat;
tanganiGalat = function (err) {
  galatAsli(err);
  if (err.message === 'Failed to fetch') {
    pesan('Tidak bisa terhubung ke server. Cek internet, atau buka lewat jendela samaran / profil Chrome lain (ekstensi browser bisa memblokir).');
  }
};

function tanggalPanjang(t) {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(t + 'T00:00:00Z'));
}
function ubin(id, label, ket) {
  const b = el('button', 'ubin');
  b.type = 'button';
  b.append(ikon(id), el('strong', '', label), el('small', '', ket));
  b.onclick = () => buka(id);
  return b;
}

HALAMAN.beranda = async function () {
  const [d, kelas] = await Promise.all([api('dashboard'), api('kelasDaftar')]);
  if (halamanAktif !== 'beranda') return;
  const total = d.hadir + d.terlambat + d.izin + d.alpa;
  const persen = total ? Math.round((d.hadir + d.terlambat) * 100 / total) : 0;

  const hero = el('header', 'hero');
  const kiri = el('div');
  kiri.append(el('small', '', tanggalPanjang(d.tanggal)), el('h1', '', 'Halo, ' + user.nama),
    el('div', '', total ? total + ' siswa sudah tercatat hari ini' : 'Belum ada absensi hari ini'));
  const cincin = el('div', 'cincin');
  cincin.style.setProperty('--p', persen);
  cincin.append(el('span', '', total ? persen + '%' : '-'), el('small', '', 'hadir'));
  hero.append(kiri, cincin);

  const grid = el('div', 'kartu-grid');
  [['Hadir', d.hadir, 'hijau'], ['Terlambat', d.terlambat, 'kuning'], ['Izin / sakit', d.izin, 'biru'], ['Alpa', d.alpa, 'merah']]
    .forEach(([label, n, warna]) => {
      const k = el('div', 'kartu statistik ' + warna);
      k.append(el('div', 'angka', n), el('div', '', label));
      grid.append(k);
    });

  const pintasan = el('div', 'kartu-grid');
  pintasan.append(ubin('pindai', 'Pindai QR', 'Absen masuk'), ubin('absen', 'Absensi', 'Isi manual per kelas'),
    ubin('rekap', 'Rekap', 'Excel dan PDF'),
    user.role === 'ADMIN' ? ubin('siswa', 'Siswa', 'Data siswa dan kelas') : ubin('profil', 'Profil', 'Akun Anda'));

  const bagian = [hero];
  if (!kelas.length) bagian.push(petunjukAwal());
  bagian.push(grid, el('h2', 'sub', 'Menu cepat'), pintasan);
  $('isi').replaceChildren(...bagian);
};

function petunjukAwal() {
  const k = el('div', 'kartu mulai');
  k.append(el('strong', '', 'Mulai di sini'));
  if (user.role !== 'ADMIN') {
    k.append(el('div', '', 'Anda bukan wali kelas, jadi tidak ada data kelas di akun ini. Untuk absen piket, gunakan menu Pindai QR atau Wajah.'));
    return k;
  }
  const daftar = el('ol');
  ['Tambah kelas dan siswa (atau impor dari spreadsheet)', 'Cetak kartu QR', 'Pindai kartu atau isi absensi', 'Lihat rekap']
    .forEach((t) => daftar.append(el('li', '', t)));
  const b = el('button', 'btn btn-utama', 'Tambah kelas dan siswa');
  b.type = 'button';
  b.onclick = () => buka('siswa');
  k.append(daftar, b);
  return k;
}

// Halaman yang masih kosong karena belum ada kelas diberi petunjuk
['absen', 'kartu', 'rekap'].forEach((id) => {
  const asli = HALAMAN[id];
  HALAMAN[id] = async function () {
    await asli();
    if (halamanAktif !== id) return;
    const kelas = await api('kelasDaftar');
    if (halamanAktif !== id || kelas.length) return;
    const kosong = [...$('isi').children].find((e) => e.textContent.startsWith('Belum ada kelas') && !e.classList.contains('kepala'));
    if (kosong) kosong.replaceWith(petunjukAwal());
    else $('isi').append(petunjukAwal());
  };
});

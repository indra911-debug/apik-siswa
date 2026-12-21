// Tema baru: hanya tampilan. Tidak mengubah data, server, atau cara kerja menu.
const NAMA_MENU = { pindai: 'Pindai QR', siswa: 'Siswa & Kelas', rekap: 'Rekap & Laporan', kartu: 'Kartu QR' };

const masukSebelumTema = masuk;
masuk = function (u) {
  masukSebelumTema(u);
  $('menu').querySelectorAll('.menu-btn').forEach((b) => {
    if (NAMA_MENU[b.dataset.id]) b.lastChild.textContent = NAMA_MENU[b.dataset.id];
  });
};

const bukaSebelumTema = buka;
buka = function (id) { $('isi').dataset.hal = id; return bukaSebelumTema(id); };

// Kepala halaman: jejak "Beranda / ...", ikon, judul, dan keterangan
judul = function (teks, sub) {
  const d = el('header', 'kepala');
  const nama = NAMA_MENU[halamanAktif] || teks;
  const baris = el('div', 'judul-baris');
  const isi = el('div');
  isi.append(el('h1', '', nama), el('div', '', sub || ''));
  if (IKON[halamanAktif]) baris.append(ikon(halamanAktif));
  baris.append(isi);
  d.append(el('div', 'remah', 'Beranda / ' + nama), baris);
  return d;
};

// Rekap: kartu ringkasan dan grafik, dihitung dari tabel yang sedang tampil
function ringkasanRekap() {
  const isi = $('isi');
  if (isi.dataset.hal !== 'rekap') return;
  const tabel = isi.querySelector('.tabel-rekap tbody');
  if (!tabel || isi.querySelector('.ringkasan-rekap')) return;
  const jumlah = [3, 4, 5, 6, 7].map((k) => [...tabel.rows].reduce((n, r) => n + (Number(r.cells[k].textContent) || 0), 0));
  const kotak = el('div', 'ringkasan-rekap tanpa-cetak');
  const grid = el('div', 'kartu-grid');
  const semua = jumlah.reduce((a, n) => a + n, 0);
  const persen = (n) => semua ? (Math.round(n * 1000 / semua) / 10).toLocaleString('id-ID') + '%' : '';
  const total = el('div', 'kartu statistik ungu');
  total.append(el('div', 'angka', tabel.rows.length), el('div', '', 'Total siswa'));
  grid.append(total);
  [['Hadir', jumlah[0], 'hijau'], ['Terlambat', jumlah[1], 'kuning'], ['Izin / sakit', jumlah[2] + jumlah[3], 'biru'], ['Alpa', jumlah[4], 'merah']]
    .forEach(([label, n, warna]) => {
      const k = el('div', 'kartu statistik ' + warna);
      const ket = el('div', '', label);
      if (persen(n)) ket.append(el('span', 'persen', persen(n))); // persen dari semua catatan
      k.append(el('div', 'angka', n), ket);
      grid.append(k);
    });
  const grafik = el('div', 'grafik');
  const puncak = Math.max(1, ...jumlah);
  ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa'].forEach((label, i) => {
    const kolom = el('div');
    const batang = el('i');
    batang.style.height = (jumlah[i] * 70 / puncak) + '%';
    batang.style.background = ['#12b76a', '#f5a300', '#1677f2', '#06b6d4', '#f0446c'][i];
    kolom.append(el('span', '', jumlah[i]), batang, el('span', '', label));
    grafik.append(kolom);
  });
  const kartu = el('div', 'kartu');
  kartu.append(el('strong', '', 'Grafik kehadiran (jumlah catatan)'), grafik);
  kotak.append(grid, kartu);
  isi.querySelector('.geser').before(kotak);
}
new MutationObserver(ringkasanRekap).observe($('isi'), { childList: true, subtree: true });

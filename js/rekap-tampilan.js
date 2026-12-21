// Hanya tampilan halaman Rekap & Laporan: kotak-kotak disusun seperti dasbor.
// Isi, tombol, dan cara kerja tetap sama; elemen yang sudah ada hanya dipindah atau diberi kelas.
const rekapSebelumTata = HALAMAN.rekap;
HALAMAN.rekap = async function () {
  await rekapSebelumTata();
  if (halamanAktif !== 'rekap') return;
  const isi = $('isi');
  const anak = [...isi.children];
  const ambil = (cek) => anak.find(cek);

  // Grafik (dibuat grafik.js) dan kotak peringkat di sebelahnya
  const kGrafik = ambil((e) => e.querySelector && e.querySelector('select[name="kelasGrafik"]'));
  const kFilter = ambil((e) => e.querySelector && e.querySelector('select[name="periode"]'));
  const wadah = kFilter && kFilter.nextElementSibling;
  if (kFilter) {
    kFilter.classList.add('r-filter');
    kFilter.prepend(el('strong', '', '🔎 Filter Rekap'));
  }
  if (wadah && wadah.classList.contains('daftar')) wadah.classList.add('r-wadah');

  if (kGrafik) {
    kGrafik.classList.add('r-grafik');
    kGrafik.querySelector('strong').textContent = '📈 Grafik Kehadiran';
    const kPeringkat = el('div', 'kartu tanpa-cetak r-peringkat');
    const kosong = el('small', '', 'Peringkat muncul setelah grafik tampil.');
    kPeringkat.append(el('strong', '', '🏆 Peringkat Kehadiran'), kosong);
    kGrafik.after(kPeringkat);
    // Bagian peringkat dari grafik.js dipindah ke kotak kanan setiap kali digambar ulang
    const isiGrafik = kGrafik.lastElementChild;
    new MutationObserver(() => {
      const judulPapan = [...isiGrafik.children].find((e) => e.tagName === 'STRONG' && e.textContent.includes('Papan peringkat'));
      if (!judulPapan) return;
      const pp = judulPapan.nextElementSibling, papan = pp && pp.nextElementSibling;
      judulPapan.remove();
      kosong.remove();
      kPeringkat.querySelectorAll(':scope > label, :scope > .daftar').forEach((e) => e.remove());
      if (pp && papan) kPeringkat.append(pp, papan);
    }).observe(isiGrafik, { childList: true });

    // Grafik langsung tampil untuk kelas yang sama dengan filter rekap
    const sg = kGrafik.querySelector('select[name="kelasGrafik"]');
    const tampil = kGrafik.querySelector('button');
    const sk = kFilter && kFilter.querySelector('select[name="kelas"]');
    const ikut = () => {
      if (sk && [...sg.options].some((o) => o.value === sk.value)) sg.value = sk.value;
      if (!tampil.disabled) tampil.click();
    };
    if (sk) sk.addEventListener('change', ikut);
    ikut();
  }

  // Hari libur: formulir dan daftar disatukan dalam satu kotak berbentuk tabel
  const form = ambil((e) => e.tagName === 'FORM' && e.querySelector('input[name="tanggal"]'));
  if (form) {
    const daftar = form.nextElementSibling;
    const kotak = el('div', 'kartu tanpa-cetak r-libur');
    form.before(kotak);
    form.classList.remove('kartu');
    form.querySelector('strong').remove();
    const kepalaTabel = el('div', 'r-libur-kepala');
    kepalaTabel.append(el('span', '', 'Tanggal'), el('span', '', 'Keterangan'), el('span', '', ''));
    kotak.append(el('strong', '', '🗓️ Data Hari Libur & Kegiatan'), form, kepalaTabel);
    if (daftar && daftar.classList.contains('daftar')) {
      daftar.classList.add('r-libur-daftar');
      kotak.append(daftar);
      // "2027-06-30 · Libur semester genap" dipecah jadi dua kolom
      const pecah = () => daftar.querySelectorAll('.kartu.baris > span:first-child').forEach((sp) => {
        const i = sp.textContent.indexOf(' · ');
        if (i < 0) return;
        const ket = el('span', 'r-ket', sp.textContent.slice(i + 3));
        sp.textContent = sp.textContent.slice(0, i);
        sp.after(ket);
      });
      new MutationObserver(pecah).observe(daftar, { childList: true });
      pecah();
    }
  }
  const kaldik = ambil((e) => e.classList && e.classList.contains('kaldik'));
  if (kaldik) kaldik.classList.add('r-kaldik');
};

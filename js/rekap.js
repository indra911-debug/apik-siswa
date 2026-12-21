// Tahap 6: rekap, ekspor Excel/PDF, hari libur (admin.js, data.js, qr.js tidak diubah)
const KOLOM_REKAP = ['No', 'NIS', 'Nama', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa', 'Belum diisi', '% Hadir'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function hariIniWita() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date());
}
const dua = (n) => String(n).padStart(2, '0');

// Daftar periode tahun ajaran berjalan: 2 semester dan 12 bulan (Juli - Juni)
function daftarPeriode() {
  const [y, m] = hariIniWita().split('-').map(Number);
  const awal = m >= 7 ? y : y - 1;
  const p = [];
  for (let i = 0; i < 12; i++) {
    const bln = ((6 + i) % 12) + 1, th = i < 6 ? awal : awal + 1;
    const akhir = new Date(th, bln, 0).getDate();
    p.push({ label: BULAN[bln - 1] + ' ' + th, dari: `${th}-${dua(bln)}-01`, sampai: `${th}-${dua(bln)}-${akhir}` });
  }
  p.push({ label: `Semester Ganjil ${awal}/${awal + 1}`, dari: `${awal}-07-01`, sampai: `${awal}-12-31` });
  p.push({ label: `Semester Genap ${awal}/${awal + 1}`, dari: `${awal + 1}-01-01`, sampai: `${awal + 1}-06-30` });
  return p;
}

function barisRekap(d) {
  return d.siswa.map((s, i) => [i + 1, s.nis, s.nama, s.H, s.T, s.I, s.S, s.A, s.kosong, s.persen === null ? '-' : s.persen]);
}

function unduhExcel(d, label) {
  if (!window.XLSX) throw new Error('Pustaka Excel gagal dimuat, muat ulang halaman');
  const lembar = XLSX.utils.aoa_to_sheet([
    ['Rekap Absensi SMAN 2 Karang Intan'],
    [`Kelas ${d.kelas} - ${label} - Hari efektif: ${d.hari}`],
    [], KOLOM_REKAP, ...barisRekap(d)
  ]);
  lembar['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 30 }, ...Array(7).fill({ wch: 11 })];
  const buku = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(buku, lembar, 'Rekap');
  XLSX.writeFile(buku, `Rekap ${d.kelas} ${label}.xlsx`.replace(/[^\w .-]/g, '-'));
}

HALAMAN.rekap = async function () {
  const kelas = await api('kelasDaftar');
  if (halamanAktif !== 'rekap') return;
  const kepala = judul('Rekap', 'Bulanan dan semester');
  const bagian = [kepala];

  if (!kelas.length) bagian.push(el('div', 'kartu', 'Belum ada kelas untuk Anda.'));
  else {
    const periode = daftarPeriode();
    const atas = el('div', 'kartu tanpa-cetak');
    const pk = pilihan('Kelas', 'kelas', kelas.map((k) => [k.id, k.nama]));
    const pp = pilihan('Periode', 'periode', periode.map((p, i) => [i, p.label]));
    atas.append(pk, pp);
    const sk = pk.querySelector('select'), sp = pp.querySelector('select');
    const bln = Number(hariIniWita().slice(5, 7));
    sp.value = (bln + 5) % 12; // bulan berjalan
    const wadah = el('div', 'daftar');

    async function muat() {
      const id = sk.value, i = sp.value, p = periode[i];
      wadah.replaceChildren(el('div', '', 'Memuat...'));
      const d = await api('rekap', { idKelas: id, dari: p.dari, sampai: p.sampai });
      if (sk.value !== id || sp.value !== i) return;
      gambar(d, p.label);
    }

    function gambar(d, label) {
      const info = el('div', 'kartu');
      info.append(el('strong', '', `SMAN 2 Karang Intan - Kelas ${d.kelas}`),
        el('div', '', `${label} · hari efektif: ${d.hari}`));
      const tabel = el('table', 'table table-sm table-bordered tabel-rekap');
      const tr = (isi, tag) => {
        const r = el('tr');
        r.append(...isi.map((v) => el(tag, '', v)));
        return r;
      };
      const kepalaTabel = el('thead'), isi = el('tbody');
      kepalaTabel.append(tr(KOLOM_REKAP, 'th'));
      isi.append(...barisRekap(d).map((b) => tr(b, 'td')));
      tabel.append(kepalaTabel, isi);
      const geser = el('div', 'geser');
      geser.append(tabel);

      const excel = tombol('Unduh Excel');
      excel.onclick = () => jalankan(excel, async () => unduhExcel(d, label));
      const pdf = tombol('Cetak / simpan PDF');
      pdf.onclick = () => window.print();
      const aksi = el('div', 'aksi tanpa-cetak');
      aksi.append(excel, pdf);
      wadah.replaceChildren(info, ...(d.siswa.length ? [aksi, geser] : [el('div', 'kartu', 'Belum ada siswa.')]));
    }

    sk.onchange = sp.onchange = () => muat().catch(tanganiGalat);
    bagian.push(atas, wadah);
    $('isi').replaceChildren(...bagian);
    await muat();
  }

  if (user.role === 'ADMIN') {
    const libur = await api('liburDaftar');
    if (halamanAktif !== 'rekap') return;
    const daftar = el('div', 'daftar tanpa-cetak');
    const gambarLibur = (list) => daftar.replaceChildren(...list.map((h) => {
      const b = el('button', 'kartu baris');
      b.type = 'button';
      b.append(el('span', '', `${h.tanggal} · ${h.ket}`), el('span', 'label-role', 'hapus'));
      b.onclick = () => {
        if (!confirm('Hapus hari libur ' + h.tanggal + '?')) return;
        jalankan(b, async () => {
          gambarLibur(await api('liburHapus', { tanggal: h.tanggal }));
          pesan('Hari libur dihapus. Pilih ulang periode untuk memperbarui rekap.');
        });
      };
      return b;
    }));
    const form = formulir('Hari libur', [isian('Tanggal', 'tanggal', 'date'), isian('Keterangan', 'ket')], 'Tambah libur', async (x, f) => {
      gambarLibur(await api('liburSimpan', x));
      f.reset();
      pesan('Hari libur tersimpan. Pilih ulang periode untuk memperbarui rekap.');
    });
    form.classList.add('tanpa-cetak');
    gambarLibur(libur);
    if (!kelas.length) $('isi').replaceChildren(...bagian);
    $('isi').append(form, daftar);
  } else if (!kelas.length) $('isi').replaceChildren(...bagian);
};

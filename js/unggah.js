// Unggah file Excel/CSV data siswa: kolom dikenali otomatis, ada pratinjau, lalu diimpor.
// File dibaca di browser; yang dikirim ke server hanya NIS, Nama, dan Kelas.
const JUDUL_KOLOM = {
  nis: ['nis', 'nipd', 'no induk', 'nomor induk', 'nomor induk siswa', 'nisn'], // urutan = prioritas
  nama: ['nama', 'nama siswa', 'nama lengkap', 'nama peserta didik', 'nama murid'],
  kelas: ['kelas', 'rombel', 'rombel saat ini', 'rombongan belajar', 'nama rombel']
};
const rapi = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const kunciJudul = (v) => rapi(v).toLowerCase().replace(/[.:_]/g, ' ').replace(/\s+/g, ' ').trim();

// Cari baris judul di 30 baris pertama (file Dapodik punya kepala di atasnya)
function cariKolom(baris) {
  for (let i = 0; i < Math.min(baris.length, 30); i++) {
    const sel = Array.from(baris[i] || [], kunciJudul);
    const cari = (daftar) => {
      for (const j of daftar) { const k = sel.indexOf(j); if (k > -1) return k; }
      return -1;
    };
    const nis = cari(JUDUL_KOLOM.nis), nama = cari(JUDUL_KOLOM.nama);
    if (nis > -1 && nama > -1) return { judul: i, nis, nama, kelas: cari(JUDUL_KOLOM.kelas) };
  }
  return null;
}

// lembar = [{nama, baris: [[...]]}]; kelasCadangan dipakai bila file tidak punya kolom kelas
function olahData(lembar, kelasCadangan) {
  const data = [], lewati = [], sudah = new Set();
  let ketemu = false, tanpaKelas = false;
  lembar.forEach((l) => {
    const k = cariKolom(l.baris);
    if (!k) return;
    ketemu = true;
    l.baris.slice(k.judul + 1).forEach((b, i) => {
      const nis = rapi(b[k.nis]), nama = rapi(b[k.nama]).replace(/;/g, ',');
      const dariFile = k.kelas > -1 ? rapi(b[k.kelas]) : '';
      const kelas = (dariFile || rapi(kelasCadangan)).toUpperCase().replace(/;/g, ' ');
      if (!nis && !nama) return;
      const tempat = `${l.nama} baris ${k.judul + i + 2}`;
      if (!/^\d{3,20}$/.test(nis)) lewati.push(`${tempat}: NIS kosong atau bukan angka (${nama || '-'})`);
      else if (!nama) lewati.push(`${tempat}: nama kosong`);
      else if (!kelas) { tanpaKelas = true; lewati.push(`${tempat}: kelas kosong (${nama})`); }
      else if (sudah.has(nis)) lewati.push(`${tempat}: NIS ${nis} ganda`);
      else { sudah.add(nis); data.push({ nis, nama, kelas }); }
    });
  });
  return { ketemu, tanpaKelas, data, lewati };
}

async function bacaBerkas(berkas) {
  if (!window.XLSX) throw new Error('Pustaka Excel gagal dimuat, muat ulang halaman');
  if (berkas.size > 5 * 1024 * 1024) throw new Error('File terlalu besar (maksimal 5 MB)');
  // CSV dibaca sebagai teks apa adanya agar angka nol di depan NIS tidak hilang
  const buku = /\.csv$/i.test(berkas.name)
    ? XLSX.read(await berkas.text(), { type: 'string', raw: true })
    : XLSX.read(await berkas.arrayBuffer(), { type: 'array' });
  return buku.SheetNames.map((n) => ({
    nama: n, baris: XLSX.utils.sheet_to_json(buku.Sheets[n], { header: 1, raw: false, defval: '' })
  }));
}

function unduhContoh() {
  const lembar = XLSX.utils.aoa_to_sheet([['NIS', 'Nama', 'Kelas'], ['1001', 'Siswa Contoh Satu', 'X-1'], ['1002', 'Siswa Contoh Dua', 'X-1']]);
  lembar['!cols'] = [{ wch: 14 }, { wch: 30 }, { wch: 10 }];
  const buku = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(buku, lembar, 'Siswa');
  XLSX.writeFile(buku, 'Contoh data siswa.xlsx');
}

function kartuUnggah() {
  const kartu = el('div', 'kartu unggah');
  const pf = isian('Pilih file Excel atau CSV', 'berkas', 'file');
  const input = pf.querySelector('input');
  input.accept = '.xlsx,.xls,.csv';
  const pk = isian('Kelas (hanya bila file tidak punya kolom Kelas)', 'kelasFile');
  const inputKelas = pk.querySelector('input');
  const contoh = el('button', 'btn btn-garis', 'Unduh contoh file');
  contoh.type = 'button';
  contoh.onclick = () => jalankan(contoh, async () => unduhContoh());
  const hasil = el('div', 'daftar');
  let lembar = null, giliran = 0;

  function gambar() {
    hasil.replaceChildren();
    if (!lembar) return;
    const h = olahData(lembar, inputKelas.value);
    if (!h.ketemu) {
      hasil.append(el('div', 'hasil gagal', 'Judul kolom tidak ditemukan. File harus punya kolom NIS (atau NIPD) dan Nama.'));
      return;
    }
    const kelasSet = new Set(h.data.map((s) => s.kelas));
    hasil.append(el('strong', '', `Terbaca ${h.data.length} siswa, ${kelasSet.size} kelas`));
    if (h.lewati.length) {
      const d = el('details');
      d.append(el('summary', '', `${h.lewati.length} baris dilewati`), ...h.lewati.slice(0, 50).map((t) => el('small', 'd-block', t)));
      hasil.append(d);
    }
    if (!h.data.length) return;
    const tabel = el('table', 'table table-sm tabel-rekap');
    const tr = (isi, tag) => { const r = el('tr'); r.append(...isi.map((v) => el(tag, '', v))); return r; };
    tabel.append(tr(['NIS', 'Nama', 'Kelas'], 'th'), ...h.data.slice(0, 5).map((s) => tr([s.nis, s.nama, s.kelas], 'td')));
    const geser = el('div', 'geser');
    geser.append(tabel);
    const b = tombol(`Impor ${h.data.length} siswa`);
    b.onclick = () => jalankan(b, async () => {
      input.disabled = inputKelas.disabled = true;
      let baru = 0, ubah = 0, kelasBaru = 0, masuk = 0;
      try {
        for (let i = 0; i < h.data.length; i += 500) {
          const potong = h.data.slice(i, i + 500);
          const r = await api('siswaImpor', { teks: potong.map((s) => [s.nis, s.nama, s.kelas].join('\t')).join('\n') });
          baru += r.baru; ubah += r.ubah; kelasBaru += r.kelasBaru; masuk += potong.length;
        }
      } catch (err) {
        if (masuk) err.message += ` (${masuk} siswa sudah masuk; aman untuk diimpor ulang)`;
        throw err;
      } finally {
        input.disabled = inputKelas.disabled = false;
      }
      if (halamanAktif !== 'siswa') return;
      await HALAMAN.siswa();
      pesan(`Impor selesai: ${baru} baru, ${ubah} diperbarui, ${kelasBaru} kelas baru.`);
    });
    hasil.append(el('small', '', 'Contoh 5 baris pertama:'), geser, b);
  }

  input.onchange = async () => {
    const ini = ++giliran;
    lembar = null;
    hasil.replaceChildren(el('div', '', 'Membaca file...'));
    pesan('');
    try {
      const baca = input.files[0] ? await bacaBerkas(input.files[0]) : null;
      if (ini !== giliran) return;
      lembar = baca;
      gambar();
    } catch (err) {
      if (ini !== giliran) return;
      hasil.replaceChildren(el('div', 'hasil gagal', 'File tidak bisa dibaca: ' + err.message));
    }
  };
  inputKelas.oninput = gambar;

  kartu.append(el('strong', '', 'Unggah file data siswa'),
    el('small', '', 'Kolom NIS/NIPD, Nama, dan Kelas/Rombel dikenali otomatis.'), pf, pk, hasil, contoh);
  return kartu;
}

const siswaAsli = HALAMAN.siswa;
HALAMAN.siswa = async function (idAwal) {
  await siswaAsli(idAwal);
  if (halamanAktif !== 'siswa' || $('isi').querySelector('.unggah')) return;
  const kepala = $('isi').querySelector('.kepala');
  if (kepala) kepala.after(kartuUnggah());
};

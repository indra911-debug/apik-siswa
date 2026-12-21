// Tahap 3: menu Siswa dan Absensi (admin.js tidak diubah)
MENU.ADMIN.splice(1, 0, ['absen', 'Absensi'], ['siswa', 'Siswa']);
MENU.GURU.splice(1, 0, ['absen', 'Absensi']);

const STATUS = ['', 'HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'];

// Pembantu: isian berlabel, pilihan, dan tombol
function isian(label, nama, tipe) {
  const l = el('label', '', label);
  const i = el(tipe === 'textarea' ? 'textarea' : 'input', 'form-control');
  if (tipe !== 'textarea') i.type = tipe || 'text';
  i.name = nama;
  l.append(i);
  return l;
}
function pilihan(label, nama, opsi) {
  const l = el('label', '', label);
  const s = el('select', 'form-select');
  s.name = nama;
  opsi.forEach(([v, t]) => s.add(new Option(t, v)));
  l.append(s);
  return l;
}
function tombol(teks, tipe) {
  const b = el('button', 'btn btn-utama', teks);
  b.type = tipe || 'button';
  return b;
}
// Jalankan aksi: tombol dikunci agar tidak terkirim dua kali
async function jalankan(b, fn) {
  b.disabled = true; pesan(''); memuat(true);
  try { await fn(); } catch (err) { tanganiGalat(err); }
  b.disabled = false; memuat(false);
}
function formulir(judulKartu, bagian, teksTombol, saatKirim) {
  const f = el('form', 'kartu');
  const b = tombol(teksTombol, 'submit');
  f.append(el('strong', '', judulKartu), ...bagian, b);
  f.onsubmit = (ev) => {
    ev.preventDefault();
    jalankan(b, () => saatKirim(Object.fromEntries(new FormData(f)), f));
  };
  return f;
}

// ---------- Siswa dan kelas (Admin) ----------
HALAMAN.siswa = async function (idAwal) {
  const kelas = await api('kelasDaftar');
  if (halamanAktif !== 'siswa') return;

  const impor = formulir('Impor dari spreadsheet', [
    el('small', '', 'Salin 3 kolom (NIS, NAMA, KELAS) lalu tempel di sini.'),
    isian('Data siswa', 'teks', 'textarea')
  ], 'Impor', async (d) => {
    const h = await api('siswaImpor', d);
    if (halamanAktif !== 'siswa') return;
    await HALAMAN.siswa();
    pesan(`Impor selesai: ${h.baru} baru, ${h.ubah} diperbarui, ${h.kelasBaru} kelas baru.`);
  });

  const formKelas = formulir('Kelas dan wali kelas', [
    isian('Nama kelas (misal X-1)', 'nama'), isian('Email wali kelas', 'wali', 'email')
  ], 'Simpan kelas', async (d) => {
    await api('kelasSimpan', d);
    if (halamanAktif === 'siswa') await HALAMAN.siswa();
  });

  const bagian = [judul('Siswa', kelas.length + ' kelas'), impor, formKelas];
  if (!kelas.length) { $('isi').replaceChildren(...bagian); return; }

  const pilih = pilihan('Lihat kelas', 'kelas', kelas.map((k) => [k.id, k.nama]));
  const select = pilih.querySelector('select');
  if (idAwal) select.value = idAwal;
  const wadah = el('div', 'daftar');

  const form = formulir('Tambah atau ubah siswa', [
    isian('NIS', 'nis'), isian('Nama', 'nama'),
    pilihan('Kelas', 'idKelas', kelas.map((k) => [k.id, k.nama])),
    pilihan('Status', 'status', [['AKTIF', 'AKTIF'], ['NONAKTIF', 'NONAKTIF']])
  ], 'Simpan siswa', async (d, f) => {
    await api('siswaSimpan', d);
    f.elements.nis.value = ''; f.elements.nama.value = '';
    select.value = d.idKelas;
    await tampil();
  });

  async function tampil() {
    const id = select.value;
    form.elements.idKelas.value = id;
    const kelasIni = kelas.find((k) => k.id === id);
    formKelas.elements.nama.value = kelasIni.nama;
    formKelas.elements.wali.value = kelasIni.wali;
    wadah.replaceChildren(el('div', '', 'Memuat...'));
    const siswa = await api('siswaDaftar', { idKelas: id });
    if (select.value !== id) return;
    wadah.replaceChildren(el('div', '', siswa.length + ' siswa'), ...siswa.map((s) => {
      const b = el('button', 'kartu baris');
      b.type = 'button';
      const kiri = el('span');
      kiri.append(el('strong', '', s.nama), el('small', '', 'NIS ' + s.nis));
      b.append(kiri, el('span', 'label-role', s.status === 'AKTIF' ? '' : 'nonaktif'));
      b.onclick = () => {
        form.elements.nis.value = s.nis;
        form.elements.nama.value = s.nama;
        form.elements.status.value = s.status;
        form.scrollIntoView({ behavior: 'smooth' });
      };
      return b;
    }));
  }
  select.onchange = () => tampil().catch(tanganiGalat);
  $('isi').replaceChildren(...bagian, form, pilih, wadah);
  await tampil();
};

// ---------- Absensi manual (Admin dan wali kelas) ----------
HALAMAN.absen = async function () {
  const kelas = await api('kelasDaftar');
  if (halamanAktif !== 'absen') return;
  if (!kelas.length) {
    $('isi').replaceChildren(judul('Absensi', user.role === 'ADMIN' ? 'Belum ada kelas.' : 'Anda bukan wali kelas.'));
    return;
  }
  const atas = el('div', 'kartu');
  const pk = pilihan('Kelas', 'kelas', kelas.map((k) => [k.id, k.nama]));
  const pt = isian('Tanggal', 'tanggal', 'date');
  atas.append(pk, pt);
  const sk = pk.querySelector('select'), it = pt.querySelector('input');
  const wadah = el('div', 'daftar');

  async function muat() {
    const minta = { idKelas: sk.value, tanggal: it.value };
    wadah.replaceChildren(el('div', '', 'Memuat...'));
    const d = await api('absenLihat', minta);
    if (sk.value !== minta.idKelas || it.value !== minta.tanggal) return;
    gambar(d, minta.idKelas);
  }

  function gambar(d, idKelas) {
    it.value = d.tanggal;
    if (d.libur) { wadah.replaceChildren(el('div', 'kartu', 'Hari libur: ' + d.libur)); return; }
    if (!d.siswa.length) { wadah.replaceChildren(el('div', 'kartu', 'Belum ada siswa di kelas ini.')); return; }
    const baris = d.siswa.map((s) => {
      const p = pilihan(s.nama, s.id, STATUS.map((v) => [v, v || '- belum diisi -']));
      p.className = 'kartu';
      p.querySelector('select').value = s.status;
      return p;
    });
    const semua = tombol('Isi yang kosong: HADIR');
    semua.onclick = () => baris.forEach((p) => {
      const s = p.querySelector('select');
      if (!s.value) s.value = 'HADIR';
    });
    const alasan = isian('Alasan koreksi (wajib bila mengubah)', 'alasan');
    const simpan = tombol('Simpan absensi');
    simpan.onclick = () => jalankan(simpan, async () => {
      const isi = baris.map((p) => p.querySelector('select'))
        .filter((s) => s.value).map((s) => ({ id: s.name, status: s.value }));
      const baru = await api('absenSimpan', {
        idKelas, tanggal: d.tanggal, isian: isi, alasan: alasan.querySelector('input').value
      });
      if (sk.value !== idKelas || it.value !== d.tanggal) return;
      gambar(baru, idKelas);
      pesan('Absensi tersimpan.');
    });
    wadah.replaceChildren(semua, ...baris, alasan, simpan);
  }

  sk.onchange = it.onchange = () => muat().catch(tanganiGalat);
  $('isi').replaceChildren(judul('Absensi', 'Isi manual per kelas'), atas, wadah);
  await muat();
};

// Kenaikan kelas & kelulusan (Siswa & Kelas), hapus catatan absen (Absensi),
// dan arsip rekap tahun lalu (Rekap). Semua khusus Admin; hak akses diperiksa lagi di server.

const tabelKecil = (judulKolom, baris) => {
  const t = el('table', 'table table-sm tabel-arsip');
  const tr = (isi, tag) => { const r = el('tr'); r.append(...isi.map((v) => el(tag, '', v))); return r; };
  const kepala = el('thead'), badan = el('tbody');
  kepala.append(tr(judulKolom, 'th'));
  badan.append(...baris.map((b) => tr(b, 'td')));
  t.append(kepala, badan);
  const g = el('div', 'geser-kecil');
  g.append(t);
  return g;
};

// ---------- 1. Kenaikan kelas & kelulusan ----------
function kartuKenaikan() {
  const kartu = el('div', 'kartu kenaikan');
  const pf = isian('Pilih file Excel daftar siswa tahun ajaran baru', 'berkasNaik', 'file');
  const input = pf.querySelector('input');
  input.accept = '.xlsx,.xls,.csv';
  const hasil = el('div', 'daftar');
  let giliran = 0;

  const langkah = el('ol', 'langkah-naik');
  ['Jalankan sekali di awal tahun ajaran baru (Juli - September).',
    'Siapkan file berisi SEMUA siswa tahun ajaran baru: kelas X yang baru masuk, XI, dan XII, dengan kolom NIS, Nama, Kelas (misal dari Dapodik).',
    'Siswa lama dikenali dari NIS: pindah ke kelas barunya, kartu QR dan data wajah tetap.',
    'Siswa yang TIDAK ada di file (lulus/pindah) dinonaktifkan dan data wajahnya dihapus. Riwayat absennya tetap tersimpan.',
    'Periksa pratinjau, pilih wali kelas, lalu jalankan.']
    .forEach((t) => langkah.append(el('li', '', t)));

  function pratinjau(r, teks, guru) {
    const kotak = el('div', 'ringkas-naik');
    [['⬆️', 'Naik / pindah kelas', r.naik.length], ['🆕', 'Siswa baru', r.baru.length], ['✔️', 'Kelas tetap', r.tetap], ['🎓', 'Lulus / keluar', r.keluar.length]]
      .forEach(([i, t, n]) => { const b = el('div'); b.append(el('b', '', i + ' ' + n), el('small', '', t)); kotak.append(b); });
    const bagian = [el('strong', '', 'Pratinjau tahun ajaran ' + r.tahun), kotak];
    if (r.aktifSekarang && r.keluar.length > r.aktifSekarang * 0.4) {
      bagian.push(el('div', 'hasil gagal', `Hati-hati: ${r.keluar.length} dari ${r.aktifSekarang} siswa aktif akan dinonaktifkan. ` +
        'Pastikan file berisi SEMUA siswa (kelas X, XI, dan XII), bukan satu kelas saja.'));
    }
    const rincian = (judulR, kolom, baris, buka) => {
      if (!baris.length) return;
      const d = el('details');
      d.open = !!buka;
      d.append(el('summary', '', `${judulR} (${baris.length})`), tabelKecil(kolom, baris));
      bagian.push(d);
    };
    rincian('🎓 Lulus / keluar: dinonaktifkan', ['NIS', 'Nama', 'Kelas lama', 'Data wajah'],
      r.keluar.map((s) => [s.nis, s.nama, s.dari, s.wajah ? 'dihapus' : '-']), true);
    rincian('⬆️ Naik / pindah kelas', ['NIS', 'Nama', 'Dari', 'Ke'], r.naik.map((s) => [s.nis, s.nama, s.dari, s.ke]));
    rincian('🆕 Siswa baru (kartu QR baru)', ['NIS', 'Nama', 'Kelas'], r.baru.map((s) => [s.nis, s.nama, s.ke]));

    // Wali kelas tiap kelas tahun ajaran baru
    const waliKotak = el('div', 'wali-naik');
    waliKotak.append(el('strong', '', 'Wali kelas ' + r.tahun));
    const pilihWali = r.kelas.map((k) => {
      const p = pilihan(k.nama + (k.baru ? ' (kelas baru)' : ''), 'wali', [['', '- belum ada -'], ...guru]);
      p.querySelector('select').value = guru.some((g) => g[0] === k.wali.toLowerCase()) ? k.wali.toLowerCase() : '';
      p.dataset.kelas = k.nama;
      waliKotak.append(p);
      return p;
    });
    bagian.push(waliKotak);

    const cek = el('label', 'centang');
    const kotakCek = el('input');
    kotakCek.type = 'checkbox';
    cek.append(kotakCek, ' Saya sudah memeriksa daftar di atas. Siswa yang tidak ada di file akan dinonaktifkan dan data wajahnya dihapus.');
    const jalan = tombol('Jalankan kenaikan kelas');
    jalan.classList.add('bahaya');
    jalan.onclick = () => {
      if (!kotakCek.checked) { pesan('Centang dulu pernyataan sudah memeriksa daftar.'); return; }
      if (!confirm(`Jalankan kenaikan kelas ${r.tahun}?\n${r.naik.length} naik/pindah, ${r.baru.length} baru, ${r.keluar.length} lulus/keluar.`)) return;
      jalankan(jalan, async () => {
        const wali = {};
        pilihWali.forEach((p) => { wali[p.dataset.kelas] = p.querySelector('select').value; });
        const h = await api('kenaikanSimpan', { teks, wali, yakin: true });
        if (halamanAktif !== 'siswa') return;
        await HALAMAN.siswa();
        pesan(`Kenaikan kelas ${h.tahun} selesai: ${h.naik} naik/pindah, ${h.baru} baru, ${h.keluar} lulus/keluar, ` +
          `${h.kelasBaru} kelas baru, ${h.wajah} data wajah dihapus.`);
      });
    };
    bagian.push(cek, jalan);
    hasil.replaceChildren(...bagian);
  }

  input.onchange = async () => {
    const ini = ++giliran;
    pesan('');
    hasil.replaceChildren(el('div', '', 'Membaca file...'));
    try {
      if (!input.files[0]) { hasil.replaceChildren(); return; }
      const h = olahData(await bacaBerkas(input.files[0]), '');
      if (!h.ketemu) throw new Error('Judul kolom tidak ditemukan. File harus punya kolom NIS (atau NIPD), Nama, dan Kelas.');
      if (!h.data.length) throw new Error('Tidak ada siswa yang terbaca. ' + (h.lewati[0] || ''));
      const teks = h.data.map((s) => [s.nis, s.nama, s.kelas].join('\t')).join('\n');
      const [r, pengguna] = await Promise.all([api('kenaikanCek', { teks }), api('penggunaDaftar')]);
      if (ini !== giliran) return;
      const guru = pengguna.filter((p) => p.status === 'AKTIF' && p.role !== 'PETUGAS')
        .map((p) => [p.email.toLowerCase(), p.nama]).sort((a, b) => a[1].localeCompare(b[1]));
      pratinjau(r, teks, guru);
      if (h.lewati.length) {
        const d = el('details');
        d.append(el('summary', '', `${h.lewati.length} baris file dilewati`), ...h.lewati.slice(0, 50).map((t) => el('small', 'd-block', t)));
        hasil.prepend(d);
      }
    } catch (err) {
      if (ini !== giliran) return;
      hasil.replaceChildren(el('div', 'hasil gagal', err.message === 'SESI_HABIS' ? 'Sesi habis, silakan masuk lagi.' : err.message));
    }
  };

  kartu.append(el('strong', '', '🎓 Kenaikan Kelas & Kelulusan'), langkah, pf, hasil);
  return kartu;
}

const siswaSebelumNaik = HALAMAN.siswa;
HALAMAN.siswa = async function (idAwal) {
  await siswaSebelumNaik(idAwal);
  if (halamanAktif !== 'siswa' || user.role !== 'ADMIN' || $('isi').querySelector('.kenaikan')) return;
  const acuan = $('isi').querySelector('.unggah') || $('isi').querySelector('.kepala');
  if (acuan) acuan.after(kartuKenaikan());
};

// ---------- 2. Hapus catatan absen (Admin) ----------
const absenSebelumHapus = HALAMAN.absen;
HALAMAN.absen = async function () {
  await absenSebelumHapus();
  if (halamanAktif !== 'absen' || user.role !== 'ADMIN') return;
  const isi = $('isi');
  const sk = isi.querySelector('select[name="kelas"]'), it = isi.querySelector('input[name="tanggal"]');
  const wadah = isi.querySelector('.daftar');
  if (!sk || !it || !wadah) return;
  const pasang = () => {
    const alasan = wadah.querySelector('input[name="alasan"]');
    wadah.querySelectorAll(':scope > label.kartu').forEach((lb) => {
      const s = lb.querySelector('select');
      if (!s || !s.value || lb.querySelector('.hapus-absen')) return; // hanya yang sudah tercatat
      const nama = lb.firstChild.textContent;
      const b = el('button', 'btn hapus-absen', '🗑️ Hapus catatan');
      b.type = 'button';
      b.onclick = (ev) => {
        ev.preventDefault();
        const teks = alasan ? alasan.value.trim() : '';
        if (teks.length < 3) {
          pesan('Isi dulu kolom "Alasan koreksi" di bawah (misal: uji coba), lalu klik Hapus catatan lagi.');
          if (alasan) alasan.focus();
          return;
        }
        if (!confirm(`Hapus catatan absen ${nama} tanggal ${it.value}?`)) return;
        jalankan(b, async () => {
          await api('absenHapus', { idKelas: sk.value, tanggal: it.value, idSiswa: s.name, alasan: teks });
          sk.dispatchEvent(new Event('change'));
          pesan(`Catatan absen ${nama} dihapus.`);
        });
      };
      lb.append(b);
    });
  };
  new MutationObserver(pasang).observe(wadah, { childList: true });
  pasang();
};

// ---------- 3. Arsip rekap tahun lalu (Admin) ----------
function periodeTahun(tahun) {
  const awal = Number(String(tahun).slice(0, 4)), p = [];
  for (let i = 0; i < 12; i++) {
    const bln = ((6 + i) % 12) + 1, th = i < 6 ? awal : awal + 1;
    p.push({ label: BULAN[bln - 1] + ' ' + th, dari: `${th}-${dua(bln)}-01`, sampai: `${th}-${dua(bln)}-${new Date(th, bln, 0).getDate()}` });
  }
  p.push({ label: `Semester Ganjil ${awal}/${awal + 1}`, dari: `${awal}-07-01`, sampai: `${awal}-12-31` });
  p.push({ label: `Semester Genap ${awal}/${awal + 1}`, dari: `${awal + 1}-01-01`, sampai: `${awal + 1}-06-30` });
  p.push({ label: `Setahun ${awal}/${awal + 1}`, dari: `${awal}-07-01`, sampai: `${awal + 1}-06-30` });
  return p;
}

function kartuArsip(a) {
  const kartu = el('div', 'kartu tanpa-cetak r-arsip');
  const pt = pilihan('Tahun ajaran', 'tahunArsip', a.tahun.map((t) => [t, t]));
  const pk = pilihan('Kelas', 'kelasArsip', []);
  const pp = pilihan('Periode', 'periodeArsip', []);
  const st = pt.querySelector('select'), sk = pk.querySelector('select'), sp = pp.querySelector('select');
  const tampil = tombol('Tampilkan rekap arsip');
  const hasil = el('div', 'daftar');
  let periode = [];
  const isiPilihan = (data) => {
    st.value = data.dipilih;
    sk.replaceChildren(...data.kelas.map((k) => new Option(k.nama, k.id)));
    periode = periodeTahun(data.dipilih);
    sp.replaceChildren(...periode.map((p, i) => new Option(p.label, i)));
    sp.value = periode.length - 1;
    hasil.replaceChildren();
  };
  st.onchange = () => jalankan(tampil, async () => isiPilihan(await api('arsipKelas', { tahun: st.value })));
  sk.onchange = sp.onchange = () => hasil.replaceChildren();
  tampil.onclick = () => jalankan(tampil, async () => {
    if (!sk.value) { hasil.replaceChildren(el('div', '', 'Tidak ada kelas di tahun ajaran ini.')); return; }
    const p = periode[sp.value], label = p.label;
    const d = await api('rekap', { idKelas: sk.value, dari: p.dari, sampai: p.sampai });
    const excel = tombol('Unduh Excel');
    excel.onclick = () => jalankan(excel, async () => unduhExcel(d, label));
    hasil.replaceChildren(el('strong', '', `Kelas ${d.kelas} · ${label} · hari efektif: ${d.hari}`),
      ...(d.siswa.length ? [tabelKecil(KOLOM_REKAP, barisRekap(d)), excel] : [el('div', '', 'Tidak ada data.')]));
  });
  isiPilihan(a);
  const filter = el('div', 'filter-arsip');
  filter.append(pt, pk, pp, tampil);
  kartu.append(el('strong', '', '🗄️ Arsip Rekap Tahun Lalu'),
    el('small', '', 'Rekap kelas dari tahun ajaran sebelumnya (setelah kenaikan kelas).'), filter, hasil);
  return kartu;
}

const rekapSebelumArsip = HALAMAN.rekap;
HALAMAN.rekap = async function () {
  await rekapSebelumArsip();
  if (halamanAktif !== 'rekap' || user.role !== 'ADMIN') return;
  const a = await api('arsipKelas', {});
  if (halamanAktif !== 'rekap' || !a.tahun.length || $('isi').querySelector('.r-arsip')) return;
  $('isi').append(kartuArsip(a));
};

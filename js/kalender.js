// Unggah kalender pendidikan (Excel format sekolah) di halaman Rekap, khusus Admin.
// Membaca tabel "TANGGAL | URAIAN KEGIATAN", menampilkan pratinjau, lalu menyimpan hari libur
// lewat aksi liburSimpan/liburHapus yang sudah ada. Server tidak diubah.
const BULAN_KALDIK = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
const KATA_LIBUR = /libur|cuti|natal|tahun baru|isra|imlek|nyepi|idul|wafat|kenaikan|waisak|pancasila|maulid|kemerdekaan|buruh|paskah|jum.?at agung/i;
const BUKAN_LIBUR = /upacara|tahun pelajaran|tahun ajaran/i;

const isoTanggal = (t, b, h) => {
  const d = new Date(Date.UTC(t, b, h));
  return d.getUTCMonth() === b && d.getUTCDate() === h ? d.toISOString().slice(0, 10) : null;
};

// "01 - 03 Juli 2025", "25 & 26 Desember 2025", "22 Desember 2025 - 03 Januari 2026", "01 - 13 Desember"
// tahunAwal = tahun pertama tahun pelajaran, dipakai bila tahun tidak ditulis
function bacaTanggalKaldik(nilai, tahunAwal) {
  if (typeof nilai === 'number') {
    const d = new Date(Math.round((nilai - 25569) * 86400000));
    return nilai > 36526 && nilai < 73051 ? [d.toISOString().slice(0, 10)] : null;
  }
  const teks = String(nilai).toLowerCase().replace(/s\s*[./]\s*d\.?|sampai|[–—]/g, '-').replace(/\bdan\b|,/g, '&');
  const bagian = teks.split('-').map((s) => s.trim());
  if (bagian.length > 2) return null;
  const urai = (s) => {
    const hari = [], cocok = s.match(/^([\d\s&]+)\s*([a-z]+)?\.?\s*(\d{4})?$/);
    if (!cocok) return null;
    cocok[1].split(/[&\s]+/).filter(Boolean).forEach((h) => hari.push(Number(h)));
    const bulan = cocok[2] ? BULAN_KALDIK.indexOf(cocok[2].slice(0, 3).replace('agt', 'agu').replace('ags', 'agu').replace('nop', 'nov')) : -1;
    if (cocok[2] && bulan < 0) return null;
    return { hari, bulan, tahun: cocok[3] ? Number(cocok[3]) : 0 };
  };
  const akhir = urai(bagian[bagian.length - 1]), awal = urai(bagian[0]);
  if (!awal || !akhir || akhir.bulan < 0 || !akhir.hari.length || !awal.hari.length) return null;
  const tahunDari = (bulan) => tahunAwal ? (bulan >= 6 ? tahunAwal : tahunAwal + 1) : 0;
  akhir.tahun = akhir.tahun || tahunDari(akhir.bulan);
  if (!akhir.tahun) return null;
  if (bagian.length === 1) {
    const hasil = akhir.hari.map((h) => isoTanggal(akhir.tahun, akhir.bulan, h));
    return hasil.every(Boolean) ? hasil : null;
  }
  const bulanAwal = awal.bulan < 0 ? akhir.bulan : awal.bulan;
  const tahunMulai = awal.tahun || (bulanAwal > akhir.bulan ? akhir.tahun - 1 : akhir.tahun);
  const dari = isoTanggal(tahunMulai, bulanAwal, awal.hari[0]);
  const sampai = isoTanggal(akhir.tahun, akhir.bulan, akhir.hari[akhir.hari.length - 1]);
  if (!dari || !sampai || sampai < dari) return null;
  const hasil = [];
  for (let d = new Date(dari + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= sampai; d.setUTCDate(d.getUTCDate() + 1)) {
    if (hasil.length > 62) return null; // rentang lebih dari 2 bulan dianggap salah ketik
    hasil.push(d.toISOString().slice(0, 10));
  }
  return hasil;
}

// baris = isi satu lembar; hasil null bila tabel agenda tidak ditemukan
function bacaAgendaKaldik(baris) {
  const rapiSel = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  let tahunAwal = 0, judulBaris = -1, kt = -1, ku = -1;
  for (let i = 0; i < Math.min(baris.length, 60) && judulBaris < 0; i++) {
    const sel = Array.from(baris[i] || [], rapiSel);
    const th = sel.join(' ').match(/tahun (?:pelajaran|ajaran)\D*(20\d\d)\s*\/\s*20\d\d/i);
    if (th && !tahunAwal) tahunAwal = Number(th[1]);
    const t = sel.findIndex((s) => /^tanggal$/i.test(s));
    const u = sel.findIndex((s) => /^(uraian( kegiatan)?|keterangan|kegiatan)$/i.test(s));
    if (t > -1 && u > -1) { judulBaris = i; kt = t; ku = u; }
  }
  if (judulBaris < 0) return null;
  const agenda = [], gagal = [];
  let kosong = 0;
  for (let i = judulBaris + 1; i < baris.length && kosong < 5; i++) {
    const b = baris[i] || [];
    const tgl = typeof b[kt] === 'number' ? b[kt] : rapiSel(b[kt]), ket = rapiSel(b[ku]);
    if (tgl === '' && !ket) { kosong++; continue; }
    kosong = 0;
    const tanggal = tgl !== '' && ket ? bacaTanggalKaldik(tgl, tahunAwal) : null;
    if (tanggal) agenda.push({ tanggal, ket: ket.slice(0, 100), libur: KATA_LIBUR.test(ket) && !BUKAN_LIBUR.test(ket) });
    else gagal.push(`Baris ${i + 1}: ${tgl} ${ket}`);
  }
  return { agenda, gagal };
}

async function bukaKaldik(berkas) {
  if (!window.XLSX) throw new Error('Pustaka Excel gagal dimuat, muat ulang halaman');
  if (berkas.size > 5 * 1024 * 1024) throw new Error('File terlalu besar (maksimal 5 MB)');
  const buku = XLSX.read(await berkas.arrayBuffer(), { type: 'array' });
  const info = (buku.Workbook && buku.Workbook.Sheets) || [];
  for (let i = 0; i < buku.SheetNames.length; i++) {
    if (info[i] && info[i].Hidden) continue;
    const hasil = bacaAgendaKaldik(XLSX.utils.sheet_to_json(buku.Sheets[buku.SheetNames[i]], { header: 1, raw: true, defval: '' }));
    if (hasil && hasil.agenda.length) return hasil;
  }
  return null;
}

const tglPendek = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function kartuKaldik() {
  const kartu = el('div', 'kartu unggah kaldik tanpa-cetak');
  const pf = isian('Pilih file Excel kalender sekolah', 'kaldik', 'file');
  const input = pf.querySelector('input');
  input.accept = '.xlsx,.xls';
  const hasil = el('div', 'daftar');
  let giliran = 0;

  const centang = (teks, aktif) => {
    const l = el('label', 'd-flex gap-2 align-items-start');
    const c = el('input', 'form-check-input flex-shrink-0');
    c.type = 'checkbox';
    c.checked = aktif;
    l.append(c, el('span', '', teks));
    return { l, c };
  };

  function pratinjau(data, lama) {
    hasil.replaceChildren();
    const baris = data.agenda.map((a) => {
      const rentang = a.tanggal.length > 1 ? ` s.d. ${tglPendek(a.tanggal[a.tanggal.length - 1])}` : '';
      return { a, ...centang(`${tglPendek(a.tanggal[0])}${rentang} · ${a.ket}`, a.libur) };
    });
    const daftar = el('div', 'daftar');
    daftar.style.cssText = 'max-height:320px;overflow:auto';
    daftar.append(...baris.map((b) => b.l));
    hasil.append(el('strong', '', `Terbaca ${data.agenda.length} agenda`),
      el('small', '', 'Yang dicentang akan disimpan sebagai HARI LIBUR. Periksa dulu, sesuaikan bila perlu.'), daftar);
    if (data.gagal.length) {
      const d = el('details');
      d.append(el('summary', '', `${data.gagal.length} baris tidak terbaca (tambahkan manual)`),
        ...data.gagal.map((t) => el('small', 'd-block', t)));
      hasil.append(d);
    }
    const semua = data.agenda.flatMap((a) => a.tanggal).sort();
    const bersih = centang('', false);
    const b = tombol('Simpan hari libur');
    // Libur lama dalam rentang file yang tidak lagi tercantum
    const sisa = () => {
      const pilih = new Set(baris.filter((x) => x.c.checked).flatMap((x) => x.a.tanggal));
      return lama.filter((h) => h.tanggal >= semua[0] && h.tanggal <= semua[semua.length - 1] && !pilih.has(h.tanggal));
    };
    const perbarui = () => {
      const s = sisa();
      bersih.l.hidden = !s.length;
      bersih.l.lastChild.textContent = `Hapus juga ${s.length} libur lama yang tidak ada di pilihan ini (${s.slice(0, 5).map((h) => tglPendek(h.tanggal)).join(', ')}${s.length > 5 ? ', ...' : ''})`;
      const n = new Set(baris.filter((x) => x.c.checked).flatMap((x) => x.a.tanggal)).size;
      b.textContent = `Simpan ${n} hari libur`;
    };
    baris.forEach((x) => { x.c.onchange = perbarui; });
    perbarui();
    b.onclick = () => {
      const pilih = new Map();
      baris.filter((x) => x.c.checked).forEach((x) => x.a.tanggal.forEach((t) => { if (!pilih.has(t)) pilih.set(t, x.a.ket); }));
      const hapus = bersih.c.checked && !bersih.l.hidden ? sisa() : [];
      if (!pilih.size) { pesan('Belum ada yang dicentang.'); return; }
      if (!confirm(`Simpan ${pilih.size} hari libur${hapus.length ? ` dan HAPUS ${hapus.length} libur lama` : ''}?`)) return;
      jalankan(b, async () => {
        const sudah = new Map(lama.map((h) => [h.tanggal, h.ket]));
        const tugas = [...pilih].filter(([t, k]) => sudah.get(t) !== k).map(([tanggal, ket]) => ['liburSimpan', { tanggal, ket }])
          .concat(hapus.map((h) => ['liburHapus', { tanggal: h.tanggal }]));
        const status = el('strong', '', '');
        hasil.append(status);
        input.disabled = true;
        let selesai = 0;
        try {
          for (const [aksi, isi] of tugas) {
            status.textContent = `Menyimpan ${selesai + 1} dari ${tugas.length}... jangan tutup halaman`;
            await api(aksi, isi);
            selesai++;
          }
        } catch (err) {
          status.textContent = `Berhenti setelah ${selesai} dari ${tugas.length}. Unggah ulang file yang sama untuk melanjutkan.`;
          throw err;
        } finally {
          input.disabled = false;
        }
        if (halamanAktif !== 'rekap') return;
        await buka('rekap');
        pesan(`Kalender tersimpan: ${pilih.size} hari libur${hapus.length ? `, ${hapus.length} libur lama dihapus` : ''}.`);
      });
    };
    hasil.append(bersih.l, b);
  }

  input.onchange = async () => {
    const ini = ++giliran;
    pesan('');
    hasil.replaceChildren(el('div', '', 'Membaca file...'));
    try {
      const data = input.files[0] ? await bukaKaldik(input.files[0]) : null;
      const lama = data ? await api('liburDaftar') : [];
      if (ini !== giliran) return;
      if (data) pratinjau(data, lama);
      else hasil.replaceChildren(el('div', 'hasil gagal', 'Tabel agenda tidak ditemukan. File harus punya kolom TANGGAL dan URAIAN KEGIATAN.'));
    } catch (err) {
      if (ini !== giliran) return;
      hasil.replaceChildren(el('div', 'hasil gagal', 'File tidak bisa dibaca: ' + err.message));
    }
  };

  kartu.append(el('strong', '', '📅 Unggah kalender sekolah (Excel)'),
    el('small', '', 'Tabel Tanggal dan Uraian Kegiatan dibaca otomatis. Ada pratinjau sebelum disimpan.'), pf, hasil);
  return kartu;
}

const rekapSebelumKaldik = HALAMAN.rekap;
HALAMAN.rekap = async function () {
  await rekapSebelumKaldik();
  if (halamanAktif !== 'rekap' || user.role !== 'ADMIN' || $('isi').querySelector('.kaldik')) return;
  $('isi').append(kartuKaldik());
};

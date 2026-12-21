// Kenaikan.gs : kenaikan kelas & kelulusan, hapus catatan absen (Admin), arsip rekap tahun lalu

// Kenaikan hanya di awal tahun ajaran (Juli - September) agar siswa tidak masuk kelas tahun yang salah
function cekMasaKenaikan_() {
  var bulan = Number(Utilities.formatDate(new Date(), 'Asia/Makassar', 'M'));
  if (bulan < 7 || bulan > 9) {
    throw new Error('Kenaikan kelas hanya bisa dijalankan Juli - September (awal tahun ajaran ' + tahunAjaran_() +
      ' sudah lewat atau belum mulai). Untuk menambah atau mengubah siswa di tengah tahun, pakai "Unggah file data siswa".');
  }
}

// Baca tempelan NIS, NAMA, KELAS (sama seperti impor siswa)
function bacaDaftarBaru_(teks) {
  var baris = String(teks || '').split(/\r?\n/).filter(function (b) { return b.trim(); });
  if (!baris.length) throw new Error('Data kosong');
  if (baris.length > 1500) throw new Error('Maksimal 1500 siswa');
  var data = [], sudah = {};
  baris.forEach(function (b, i) {
    var p = b.split(b.indexOf('\t') > -1 ? '\t' : ';').map(function (x) { return x.trim(); });
    if (i === 0 && /^nis$/i.test(p[0])) return;
    if (p.length < 3 || !p[2]) throw new Error('Baris ' + (i + 1) + ' harus berisi NIS, NAMA, KELAS');
    periksaSiswa_(p[0], p[1]);
    if (sudah[p[0]]) throw new Error('NIS ganda: ' + p[0]);
    sudah[p[0]] = true;
    data.push({ nis: p[0], nama: p[1], kelas: p[2].toUpperCase() });
  });
  return data;
}

// Bandingkan daftar tahun ajaran baru dengan data sekarang. Tidak menulis apa pun.
function rencanaKenaikan_(data) {
  var tahun = tahunAjaran_();
  var kelas = baca_('KELAS'), namaKelas = {}, kelasIni = {};
  kelas.forEach(function (k) {
    namaKelas[k.ID_KELAS] = k.TAHUN_AJARAN === tahun ? k.NAMA : k.NAMA + ' (' + k.TAHUN_AJARAN + ')';
    if (k.TAHUN_AJARAN === tahun) kelasIni[k.NAMA] = k;
  });
  var wajah = {};
  bacaW_('WAJAH').forEach(function (w) { if (w.DATA_ANGKA) wajah[w.ID_SISWA] = true; });
  var semua = baca_('SISWA'), peta = {}, diFile = {};
  semua.forEach(function (s) { peta[s.NIS] = s; });

  var r = { tahun: tahun, naik: [], baru: [], tetap: 0, keluar: [], kelas: [], aktifSekarang: 0 };
  var kelasDipakai = {};
  data.forEach(function (x) {
    diFile[x.nis] = true;
    kelasDipakai[x.kelas] = true;
    var s = peta[x.nis], tujuan = kelasIni[x.kelas];
    if (!s) r.baru.push({ nis: x.nis, nama: x.nama, ke: x.kelas });
    else if (!tujuan || tujuan.ID_KELAS !== s.ID_KELAS || s.STATUS !== 'AKTIF') {
      r.naik.push({ nis: x.nis, nama: x.nama, dari: (namaKelas[s.ID_KELAS] || '-') + (s.STATUS === 'AKTIF' ? '' : ' · nonaktif'), ke: x.kelas });
    } else r.tetap++;
  });
  semua.forEach(function (s) {
    if (s.STATUS !== 'AKTIF') return;
    r.aktifSekarang++;
    if (!diFile[s.NIS]) r.keluar.push({ id: s.ID_SISWA, nis: s.NIS, nama: s.NAMA, dari: namaKelas[s.ID_KELAS] || '-', wajah: !!wajah[s.ID_SISWA] });
  });
  Object.keys(kelasDipakai).sort().forEach(function (n) {
    r.kelas.push({ nama: n, baru: !kelasIni[n], wali: kelasIni[n] ? kelasIni[n].EMAIL_WALI : '' });
  });
  return r;
}

function apiKenaikanCek_(d) {
  cekMasaKenaikan_();
  var r = rencanaKenaikan_(bacaDaftarBaru_(d.teks));
  r.keluar.forEach(function (k) { delete k.id; });
  return r;
}

// d = { teks, wali: { 'XI IPS': 'email' }, yakin: true }
function apiKenaikanSimpan_(d, user) {
  cekMasaKenaikan_();
  if (d.yakin !== true) throw new Error('Centang dulu pernyataan sudah memeriksa daftar');
  var data = bacaDaftarBaru_(d.teks);
  var pengguna = {};
  baca_('PENGGUNA').forEach(function (p) { if (p.STATUS === 'AKTIF') pengguna[p.EMAIL.toLowerCase()] = true; });
  var wali = {};
  Object.keys(d.wali || {}).forEach(function (n) {
    var e = String(d.wali[n] || '').trim().toLowerCase();
    if (e && !pengguna[e]) throw new Error('Email wali ' + e + ' belum terdaftar di menu Pengguna');
    wali[String(n).toUpperCase()] = e;
  });

  return denganKunci_(function () {
    var r = rencanaKenaikan_(data);
    var tahun = r.tahun;

    // 1. Kelas tahun ajaran baru (dibuat bila belum ada) dan wali kelasnya
    var kelas = baca_('KELAS'), idKelas = {}, kelasBaru = [];
    kelas.forEach(function (k) {
      if (k.TAHUN_AJARAN !== tahun) return;
      idKelas[k.NAMA] = k.ID_KELAS;
      if (wali[k.NAMA] !== undefined && wali[k.NAMA] !== k.EMAIL_WALI.toLowerCase()) {
        tulis_('KELAS', k._baris, [[k.ID_KELAS, aman_(k.NAMA), wali[k.NAMA], tahun]]);
      }
    });
    r.kelas.forEach(function (k) {
      if (idKelas[k.nama]) return;
      idKelas[k.nama] = idBaru_('K');
      kelasBaru.push([idKelas[k.nama], aman_(k.nama), wali[k.nama] || '', tahun]);
    });
    tulis_('KELAS', kelas.length + 2, kelasBaru);

    // 2. Siswa: pindah kelas, siswa baru, dan yang tidak ada di daftar dinonaktifkan
    var semua = baca_('SISWA'), peta = {}, diFile = {}, tambah = [];
    semua.forEach(function (s) { peta[s.NIS] = s; });
    var isi = semua.map(function (s) { return [s.ID_SISWA, s.NIS, aman_(s.NAMA), s.ID_KELAS, s.KODE_QR, s.STATUS]; });
    data.forEach(function (x) {
      diFile[x.nis] = true;
      var s = peta[x.nis];
      if (s) isi[s._baris - 2] = [s.ID_SISWA, x.nis, aman_(x.nama), idKelas[x.kelas], s.KODE_QR, 'AKTIF'];
      else tambah.push([idBaru_('S'), x.nis, aman_(x.nama), idKelas[x.kelas], idBaru_('QR'), 'AKTIF']);
    });
    var keluar = [];
    semua.forEach(function (s) {
      if (s.STATUS === 'AKTIF' && !diFile[s.NIS]) { isi[s._baris - 2][5] = 'NONAKTIF'; keluar.push(s.ID_SISWA); }
    });
    tulis_('SISWA', 2, isi.concat(tambah));

    // 3. Data wajah siswa yang lulus/keluar dihapus, izinnya dicatat dicabut
    var wajahDihapus = hapusWajahBanyak_(keluar);

    var ringkas = r.naik.length + ' naik/pindah, ' + tambah.length + ' baru, ' + keluar.length + ' lulus/keluar, ' +
      kelasBaru.length + ' kelas baru, ' + wajahDihapus + ' data wajah dihapus';
    log_(user.email, 'KENAIKAN_KELAS', tahun + ': ' + ringkas);
    return { tahun: tahun, naik: r.naik.length, baru: tambah.length, keluar: keluar.length, kelasBaru: kelasBaru.length, wajah: wajahDihapus };
  });
}

function hapusWajahBanyak_(ids) {
  if (!ids.length) return 0;
  var set = {};
  ids.forEach(function (id) { set[id] = true; });
  var sh = lembarW_('WAJAH');
  var baris = bacaW_('WAJAH').filter(function (x) { return set[x.ID_SISWA]; })
    .map(function (x) { return x._baris; }).sort(function (a, b) { return b - a; });
  baris.forEach(function (b) {
    if (sh.getMaxRows() < 3) sh.insertRowsAfter(sh.getMaxRows(), 1);
    sh.deleteRow(b);
  });
  var hariIni = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
  bacaW_('IZIN').forEach(function (z) {
    if (set[z.ID_SISWA] && z.STATUS_IZIN !== 'DICABUT') {
      tulisW_('IZIN', z._baris, [z.ID_SISWA, 'DICABUT', z.TANGGAL, aman_(z.NAMA_ORTU), z.FILE_SURAT_ID, hariIni]);
    }
  });
  return baris.length;
}

// Hapus satu catatan absen (salah pindai / uji coba). Tercatat di KOREKSI dan LOG.
// d = { idKelas, tanggal, idSiswa, alasan }
function apiAbsenHapus_(d, user) {
  var alasan = String(d.alasan || '').trim();
  if (alasan.length < 3) throw new Error('Isi alasan menghapus (misal: uji coba)');
  var tanggal = cekTanggal_(d.tanggal);
  denganKunci_(function () {
    cekKelas_(d.idKelas, user);
    var a = baca_('ABSENSI').filter(function (x) { return x.TANGGAL === tanggal && x.ID_SISWA === d.idSiswa; })[0];
    if (!a) throw new Error('Catatan absen tidak ditemukan (mungkin sudah dihapus)');
    var sh = sheet_('ABSENSI');
    if (sh.getMaxRows() < 3) sh.insertRowsAfter(sh.getMaxRows(), 1);
    sh.deleteRow(a._baris);
    var koreksi = baca_('KOREKSI');
    tulis_('KOREKSI', koreksi.length + 2, [[new Date().toISOString(), a.ID, a.STATUS + ' ' + a.METODE + ' ' + a.JAM_MASUK, 'DIHAPUS', aman_(alasan), user.email]]);
    log_(user.email, 'HAPUS_ABSEN', tanggal + ' ' + a.ID_SISWA + ' ' + a.STATUS);
  });
  return apiAbsenLihat_(d, user);
}

// Arsip: daftar tahun ajaran lalu dan kelasnya (rekap dibaca lewat aksi rekap)
function apiArsipKelas_(d) {
  var kini = tahunAjaran_(), tahun = {};
  var kelas = baca_('KELAS');
  kelas.forEach(function (k) { if (k.TAHUN_AJARAN && k.TAHUN_AJARAN !== kini) tahun[k.TAHUN_AJARAN] = true; });
  var daftar = Object.keys(tahun).sort().reverse();
  var pilih = d.tahun && tahun[d.tahun] ? d.tahun : daftar[0];
  return {
    tahun: daftar, dipilih: pilih || '',
    kelas: kelas.filter(function (k) { return k.TAHUN_AJARAN === pilih; })
      .map(function (k) { return { id: k.ID_KELAS, nama: k.NAMA }; })
      .sort(function (a, b) { return a.nama.localeCompare(b.nama); })
  };
}

// Admin boleh membuka rekap kelas tahun mana pun; guru tetap hanya kelasnya tahun ini
function kelasRekap_(idKelas, user) {
  if (user.role !== 'ADMIN') return cekKelas_(idKelas, user);
  var k = baca_('KELAS').filter(function (x) { return x.ID_KELAS === idKelas; })[0];
  if (!k) throw new Error('Kelas tidak ditemukan');
  return k;
}

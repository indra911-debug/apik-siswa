// Siswa.gs : data kelas dan siswa

// Tulis beberapa baris sebagai teks (tanggal, jam, NIS tidak diubah Sheets)
function tulis_(nama, baris, data) {
  if (!data.length) return;
  var sh = sheet_(nama);
  var akhir = baris + data.length - 1;
  if (akhir > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), akhir - sh.getMaxRows());
  sh.getRange(baris, 1, data.length, data[0].length).setNumberFormat('@').setValues(data);
}

function denganKunci_(fn) {
  var kunci = LockService.getScriptLock();
  kunci.waitLock(30000);
  try {
    var hasil = fn();
    SpreadsheetApp.flush();
    return hasil;
  } finally {
    kunci.releaseLock();
  }
}

function tahunAjaran_() {
  var t = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM').split('-');
  var y = Number(t[0]);
  return Number(t[1]) >= 7 ? y + '/' + (y + 1) : (y - 1) + '/' + y;
}

function idBaru_(awalan) {
  return awalan + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

// Admin melihat semua kelas, guru hanya kelas yang ia walikan
function kelasBoleh_(user) {
  var tahun = tahunAjaran_();
  return baca_('KELAS').filter(function (k) {
    return k.TAHUN_AJARAN === tahun && (user.role === 'ADMIN' || k.EMAIL_WALI.toLowerCase() === user.email);
  });
}

function apiKelasDaftar_(d, user) {
  return kelasBoleh_(user).map(function (k) {
    return { id: k.ID_KELAS, nama: k.NAMA, wali: k.EMAIL_WALI };
  }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
}

function apiKelasSimpan_(d, user) {
  var nama = String(d.nama || '').trim().toUpperCase();
  var wali = String(d.wali || '').trim().toLowerCase();
  if (!nama) throw new Error('Nama kelas wajib diisi');
  if (wali && !baca_('PENGGUNA').some(function (p) { return p.EMAIL.toLowerCase() === wali; })) {
    throw new Error('Email wali belum terdaftar di menu Pengguna');
  }
  denganKunci_(function () {
    var tahun = tahunAjaran_();
    var semua = baca_('KELAS');
    var lama = semua.filter(function (k) { return k.NAMA === nama && k.TAHUN_AJARAN === tahun; })[0];
    tulis_('KELAS', lama ? lama._baris : semua.length + 2,
      [[lama ? lama.ID_KELAS : idBaru_('K'), aman_(nama), wali, tahun]]);
    log_(user.email, 'SIMPAN_KELAS', nama + ' ' + wali);
  });
  return apiKelasDaftar_({}, user);
}

function apiSiswaDaftar_(d, user) {
  cekKelas_(d.idKelas, user);
  return baca_('SISWA').filter(function (s) { return s.ID_KELAS === d.idKelas; }).map(function (s) {
    return { id: s.ID_SISWA, nis: s.NIS, nama: s.NAMA, status: s.STATUS };
  }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
}

function cekKelas_(idKelas, user) {
  var k = kelasBoleh_(user).filter(function (x) { return x.ID_KELAS === idKelas; })[0];
  if (!k) throw new Error('Kelas tidak ditemukan atau bukan kelas Anda');
  return k;
}

function periksaSiswa_(nis, nama) {
  if (!/^\d{3,20}$/.test(nis)) throw new Error('NIS harus angka (3-20 digit): "' + nis + '"');
  if (!nama) throw new Error('Nama siswa kosong untuk NIS ' + nis);
}

// Tambah atau ubah satu siswa (NIS menjadi penanda)
function apiSiswaSimpan_(d, user) {
  var nis = String(d.nis || '').trim(), nama = String(d.nama || '').trim();
  periksaSiswa_(nis, nama);
  if (['AKTIF', 'NONAKTIF'].indexOf(d.status) === -1) throw new Error('Status tidak valid');
  cekKelas_(d.idKelas, user);
  denganKunci_(function () {
    var semua = baca_('SISWA');
    var lama = semua.filter(function (s) { return s.NIS === nis; })[0];
    tulis_('SISWA', lama ? lama._baris : semua.length + 2, [[
      lama ? lama.ID_SISWA : idBaru_('S'), nis, aman_(nama), d.idKelas,
      lama ? lama.KODE_QR : idBaru_('QR'), d.status]]);
    log_(user.email, 'SIMPAN_SISWA', nis);
  });
  return apiSiswaDaftar_(d, user);
}

// Impor tempelan dari spreadsheet: NIS, NAMA, KELAS. Semua baris diperiksa dulu.
function apiSiswaImpor_(d, user) {
  var baris = String(d.teks || '').split(/\r?\n/).filter(function (b) { return b.trim(); });
  if (!baris.length) throw new Error('Data kosong');
  if (baris.length > 1500) throw new Error('Maksimal 1500 baris sekali impor');
  var data = [], sudah = {};
  baris.forEach(function (b, i) {
    var p = b.split(b.indexOf('\t') > -1 ? '\t' : ';').map(function (x) { return x.trim(); });
    if (i === 0 && /^nis$/i.test(p[0])) return; // lewati judul kolom
    if (p.length < 3 || !p[2]) throw new Error('Baris ' + (i + 1) + ' harus berisi NIS, NAMA, KELAS');
    periksaSiswa_(p[0], p[1]);
    if (sudah[p[0]]) throw new Error('NIS ganda di tempelan: ' + p[0]);
    sudah[p[0]] = true;
    data.push({ nis: p[0], nama: p[1], kelas: p[2].toUpperCase() });
  });

  return denganKunci_(function () {
    var tahun = tahunAjaran_();
    var kelas = baca_('KELAS'), idKelas = {}, kelasBaru = [];
    kelas.forEach(function (k) { if (k.TAHUN_AJARAN === tahun) idKelas[k.NAMA] = k.ID_KELAS; });
    data.forEach(function (x) {
      if (!idKelas[x.kelas]) {
        idKelas[x.kelas] = idBaru_('K');
        kelasBaru.push([idKelas[x.kelas], aman_(x.kelas), '', tahun]);
      }
    });
    tulis_('KELAS', kelas.length + 2, kelasBaru);

    var semua = baca_('SISWA'), peta = {}, tambah = [], ubah = 0;
    semua.forEach(function (s) { peta[s.NIS] = s; });
    var isi = semua.map(function (s) { return [s.ID_SISWA, s.NIS, aman_(s.NAMA), s.ID_KELAS, s.KODE_QR, s.STATUS]; });
    data.forEach(function (x) {
      var lama = peta[x.nis];
      if (lama) {
        isi[lama._baris - 2] = [lama.ID_SISWA, x.nis, aman_(x.nama), idKelas[x.kelas], lama.KODE_QR, 'AKTIF'];
        ubah++;
      } else {
        tambah.push([idBaru_('S'), x.nis, aman_(x.nama), idKelas[x.kelas], idBaru_('QR'), 'AKTIF']);
      }
    });
    tulis_('SISWA', 2, isi.concat(tambah));
    log_(user.email, 'IMPOR_SISWA', tambah.length + ' baru, ' + ubah + ' diperbarui');
    return { baru: tambah.length, ubah: ubah, kelasBaru: kelasBaru.length };
  });
}

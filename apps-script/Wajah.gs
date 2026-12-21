// Wajah.gs : pindai wajah. Yang disimpan hanya ANGKA ciri wajah (tanpa foto) di spreadsheet DATA_WAJAH.
var AMBANG_WAJAH = 0.5;    // jarak maksimal agar dianggap cocok (makin kecil makin ketat)
var SELISIH_WAJAH = 0.05;  // jarak minimal ke siswa lain agar tidak tertukar

function lembarW_(nama) {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_WAJAH_ID');
  if (!id) throw new Error('Jalankan setupAwal dulu');
  return SpreadsheetApp.openById(id).getSheetByName(nama);
}

function bacaW_(nama) {
  var nilai = lembarW_(nama).getDataRange().getDisplayValues();
  var judul = nilai.shift();
  return nilai.map(function (baris, i) {
    var o = { _baris: i + 2 };
    judul.forEach(function (k, j) { o[k] = baris[j]; });
    return o;
  });
}

function tulisW_(nama, baris, isi) {
  var sh = lembarW_(nama);
  if (baris > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 1);
  sh.getRange(baris, 1, 1, isi.length).setNumberFormat('@').setValues([isi]);
}

function periksaAngka_(v) {
  if (!Array.isArray(v) || v.length !== 128) throw new Error('Data wajah tidak lengkap');
  return v.map(function (n) {
    n = Number(n);
    if (!isFinite(n) || Math.abs(n) > 2) throw new Error('Data wajah tidak valid');
    return Math.round(n * 100000) / 100000;
  });
}

function jarak_(a, b) {
  var t = 0;
  for (var i = 0; i < 128; i++) t += (a[i] - b[i]) * (a[i] - b[i]);
  return Math.sqrt(t);
}

// Semua wajah siswa AKTIF yang izinnya masih berlaku, urut dari yang paling mirip
function urutkanMirip_(angka) {
  var izin = {}, siswa = {};
  bacaW_('IZIN').forEach(function (x) { izin[x.ID_SISWA] = x.STATUS_IZIN; });
  baca_('SISWA').forEach(function (s) { if (s.STATUS === 'AKTIF') siswa[s.ID_SISWA] = s; });
  return bacaW_('WAJAH').filter(function (w) {
    return siswa[w.ID_SISWA] && izin[w.ID_SISWA] === 'DIBERIKAN' && w.DATA_ANGKA;
  }).map(function (w) {
    var jarak = Math.min.apply(null, JSON.parse(w.DATA_ANGKA).map(function (c) { return jarak_(angka, c); }));
    return { siswa: siswa[w.ID_SISWA], jarak: jarak };
  }).sort(function (a, b) { return a.jarak - b.jarak; });
}

function apiWajahDaftar_(d, user) {
  cekKelas_(d.idKelas, user);
  var izin = {}, ada = {};
  bacaW_('IZIN').forEach(function (x) { izin[x.ID_SISWA] = x; });
  bacaW_('WAJAH').forEach(function (x) { if (x.DATA_ANGKA) ada[x.ID_SISWA] = true; });
  return baca_('SISWA').filter(function (s) { return s.ID_KELAS === d.idKelas; }).map(function (s) {
    var z = izin[s.ID_SISWA] || {};
    return { id: s.ID_SISWA, nis: s.NIS, nama: s.NAMA, aktif: s.STATUS === 'AKTIF',
      terdaftar: !!ada[s.ID_SISWA], izin: z.STATUS_IZIN || '', namaOrtu: z.NAMA_ORTU || '' };
  }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
}

// d = { idSiswa, namaOrtu, setuju: true, data: [[128 angka] x 3] }
function apiWajahSimpan_(d, user) {
  if (d.setuju !== true) throw new Error('Surat izin orang tua harus sudah diterima');
  var ortu = String(d.namaOrtu || '').trim();
  if (!ortu) throw new Error('Isi nama orang tua/wali yang memberi izin');
  if (!Array.isArray(d.data) || d.data.length < 3 || d.data.length > 5) throw new Error('Perlu 3 sampai 5 rekaman wajah');
  var data = d.data.map(periksaAngka_);

  return denganKunci_(function () {
    var s = baca_('SISWA').filter(function (x) { return x.ID_SISWA === d.idSiswa; })[0];
    if (!s || s.STATUS !== 'AKTIF') throw new Error('Siswa tidak ditemukan atau nonaktif');
    if (user.role !== 'ADMIN') cekKelas_(s.ID_KELAS, user); // wali kelas hanya kelasnya sendiri

    // Cegah salah daftar: wajah ini tidak boleh mirip siswa lain
    data.forEach(function (c) {
      var lain = urutkanMirip_(c).filter(function (m) { return m.siswa.ID_SISWA !== s.ID_SISWA; })[0];
      if (lain && lain.jarak < 0.4) throw new Error('Wajah ini sangat mirip data ' + lain.siswa.NAMA + '. Periksa siswanya.');
    });

    var hariIni = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
    var izin = bacaW_('IZIN'), wajah = bacaW_('WAJAH');
    var z = izin.filter(function (x) { return x.ID_SISWA === s.ID_SISWA; })[0];
    var w = wajah.filter(function (x) { return x.ID_SISWA === s.ID_SISWA; })[0];
    tulisW_('IZIN', z ? z._baris : izin.length + 2, [s.ID_SISWA, 'DIBERIKAN', hariIni, aman_(ortu), z ? z.FILE_SURAT_ID : '', '']);
    tulisW_('WAJAH', w ? w._baris : wajah.length + 2, [s.ID_SISWA, JSON.stringify(data), hariIni]);
    log_(user.email, 'DAFTAR_WAJAH', s.NIS);
    return { nama: s.NAMA };
  });
}

// Hapus angka wajah (siswa lulus, pindah, atau izin dicabut)
function apiWajahHapus_(d, user) {
  return denganKunci_(function () {
    if (user.role !== 'ADMIN') { // wali kelas hanya kelasnya sendiri
      var s = baca_('SISWA').filter(function (x) { return x.ID_SISWA === d.idSiswa; })[0];
      if (!s) throw new Error('Siswa tidak ditemukan');
      cekKelas_(s.ID_KELAS, user);
    }
    var sh = lembarW_('WAJAH');
    bacaW_('WAJAH').filter(function (x) { return x.ID_SISWA === d.idSiswa; }).reverse()
      .forEach(function (x) {
        if (sh.getMaxRows() < 3) sh.insertRowsAfter(sh.getMaxRows(), 1);
        sh.deleteRow(x._baris);
      });
    var z = bacaW_('IZIN').filter(function (x) { return x.ID_SISWA === d.idSiswa; })[0];
    if (z) {
      var hariIni = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
      tulisW_('IZIN', z._baris, [z.ID_SISWA, 'DICABUT', z.TANGGAL, aman_(z.NAMA_ORTU), z.FILE_SURAT_ID, hariIni]);
    }
    log_(user.email, 'HAPUS_WAJAH', d.idSiswa);
    return { ok: true };
  });
}

// Pencocokan dilakukan di server: data wajah tidak pernah dikirim ke perangkat
function apiWajahCocok_(d, user) {
  var angka = periksaAngka_(d.data);
  var mirip = urutkanMirip_(angka);
  var a = mirip[0], b = mirip[1];
  var cocok = !!a && a.jarak <= AMBANG_WAJAH && (!b || b.jarak - a.jarak >= SELISIH_WAJAH);

  if (d.uji === true) { // uji akurasi: tidak dicatat
    if (user.role !== 'ADMIN') throw new Error('Mode uji hanya untuk Admin');
    return { uji: true, cocok: cocok, nama: a ? a.siswa.NAMA : '', jarak: a ? Math.round(a.jarak * 100) / 100 : null };
  }
  if (!cocok) throw new Error('Wajah tidak dikenali. Coba lagi atau pakai kartu QR.');
  return apiPindai_({ kode: a.siswa.KODE_QR, mode: d.mode }, user, 'WAJAH');
}

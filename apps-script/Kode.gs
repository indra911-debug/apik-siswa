// Kode.gs : pintu masuk semua permintaan dari GitHub Pages
var ROLE = ['ADMIN','GURU','PETUGAS'];

// Daftar aksi beserta role yang boleh memakainya (diperiksa di server)
var AKSI = {
  saya:           { role: ROLE,      fn: function (d, u) { return u; } },
  dashboard:      { role: ['ADMIN','GURU'], fn: apiDashboard_ },
  penggunaDaftar: { role: ['ADMIN'], fn: apiPenggunaDaftar_ },
  penggunaSimpan: { role: ['ADMIN'], fn: apiPenggunaSimpan_ },
  // Tahap 3 (dibungkus function agar urutan file tidak berpengaruh)
  kelasDaftar:    { role: ['ADMIN','GURU'], fn: function (d, u) { return apiKelasDaftar_(d, u); } },
  kelasSimpan:    { role: ['ADMIN'], fn: function (d, u) { return apiKelasSimpan_(d, u); } },
  siswaDaftar:    { role: ['ADMIN'], fn: function (d, u) { return apiSiswaDaftar_(d, u); } },
  siswaSimpan:    { role: ['ADMIN'], fn: function (d, u) { return apiSiswaSimpan_(d, u); } },
  siswaImpor:     { role: ['ADMIN'], fn: function (d, u) { return apiSiswaImpor_(d, u); } },
  absenLihat:     { role: ['ADMIN','GURU'], fn: function (d, u) { return apiAbsenLihat_(d, u); } },
  absenSimpan:    { role: ['ADMIN','GURU'], fn: function (d, u) { return apiAbsenSimpan_(d, u); } },
  // Tahap 4
  pindai:         { role: ROLE,      fn: function (d, u) { return apiPindai_(d, u); } },
  jamBaca:        { role: ['ADMIN'], fn: function () { return apiJamBaca_(); } },
  jamSimpan:      { role: ['ADMIN'], fn: function (d, u) { return apiJamSimpan_(d, u); } },
  kartu:          { role: ['ADMIN'], fn: function (d, u) { return apiKartu_(d, u); } },
  // Tahap 5 (wajah)
  wajahDaftar:    { role: ['ADMIN','GURU'], fn: function (d, u) { return apiWajahDaftar_(d, u); } },
  wajahSimpan:    { role: ['ADMIN','GURU'], fn: function (d, u) { return apiWajahSimpan_(d, u); } },
  wajahHapus:     { role: ['ADMIN','GURU'], fn: function (d, u) { return apiWajahHapus_(d, u); } },
  wajahCocok:     { role: ROLE,      fn: function (d, u) { return apiWajahCocok_(d, u); } },
  // Tahap 6
  rekap:          { role: ['ADMIN','GURU'], fn: function (d, u) { return apiRekap_(d, u); } },
  liburDaftar:    { role: ['ADMIN'], fn: function () { return apiLiburDaftar_(); } },
  liburSimpan:    { role: ['ADMIN'], fn: function (d, u) { return apiLiburSimpan_(d, u); } },
  liburHapus:     { role: ['ADMIN'], fn: function (d, u) { return apiLiburHapus_(d, u); } },
  // Kenaikan kelas, hapus absen, arsip rekap (Kenaikan.gs)
  kenaikanCek:    { role: ['ADMIN'], fn: function (d, u) { return apiKenaikanCek_(d, u); } },
  kenaikanSimpan: { role: ['ADMIN'], fn: function (d, u) { return apiKenaikanSimpan_(d, u); } },
  absenHapus:     { role: ['ADMIN'], fn: function (d, u) { return apiAbsenHapus_(d, u); } },
  arsipKelas:     { role: ['ADMIN'], fn: function (d, u) { return apiArsipKelas_(d, u); } },
  keluar:         { role: ROLE,      fn: function (d, u, s) { return apiKeluar_(d, u, s); } }
};

function doGet() {
  return json_({ ok: true, data: 'API Apik Siswa aktif' });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    if (req.aksi === 'login') return json_({ ok: true, data: login_(req.data) });
    var aturan = Object.prototype.hasOwnProperty.call(AKSI, req.aksi) ? AKSI[req.aksi] : null;
    if (!aturan) throw new Error('Aksi tidak dikenal');
    var user = cekSesi_(req.sesi);
    if (aturan.role.indexOf(user.role) === -1) throw new Error('Anda tidak berhak melakukan ini');
    return json_({ ok: true, data: aturan.fn(req.data || {}, user, req.sesi) });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, pesan: err.message });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(nama) {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Jalankan setupAwal dulu');
  return SpreadsheetApp.openById(id).getSheetByName(nama);
}

// Baca sheet menjadi daftar objek berdasarkan nama kolom
function baca_(nama) {
  var nilai = sheet_(nama).getDataRange().getDisplayValues();
  var judul = nilai.shift();
  return nilai.map(function (baris, i) {
    var o = { _baris: i + 2 };
    judul.forEach(function (k, j) { o[k] = baris[j]; });
    return o;
  });
}

// Cegah teks dibaca sebagai rumus oleh Sheets
function aman_(v) {
  v = String(v == null ? '' : v).trim();
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function log_(email, aksi, detail) {
  sheet_('LOG').appendRow([new Date().toISOString(), aman_(email), aksi, aman_(detail)]);
}

function apiDashboard_() {
  var hariIni = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
  var hasil = { tanggal: hariIni, hadir: 0, terlambat: 0, izin: 0, alpa: 0 };
  baca_('ABSENSI').forEach(function (a) {
    if (a.TANGGAL !== hariIni) return;
    if (a.STATUS === 'HADIR') hasil.hadir++;
    else if (a.STATUS === 'TERLAMBAT') hasil.terlambat++;
    else if (a.STATUS === 'IZIN' || a.STATUS === 'SAKIT') hasil.izin++;
    else if (a.STATUS === 'ALPA') hasil.alpa++;
  });
  return hasil;
}

function apiPenggunaDaftar_() {
  return baca_('PENGGUNA').map(function (p) {
    return { email: p.EMAIL, nama: p.NAMA, role: p.ROLE, status: p.STATUS };
  });
}

function apiPenggunaSimpan_(d, user) {
  var email = String(d.email || '').trim().toLowerCase();
  var nama = String(d.nama || '').trim();
  if (!/^[a-z0-9][^@\s]*@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Email tidak valid');
  if (!nama) throw new Error('Nama wajib diisi');
  if (ROLE.indexOf(d.role) === -1) throw new Error('Role tidak valid');
  if (['AKTIF','NONAKTIF'].indexOf(d.status) === -1) throw new Error('Status tidak valid');
  // Admin tidak boleh mengunci dirinya sendiri
  if (email === user.email && (d.role !== 'ADMIN' || d.status !== 'AKTIF')) {
    throw new Error('Akun Anda sendiri tidak bisa diturunkan atau dinonaktifkan');
  }
  var kunci = LockService.getScriptLock();
  kunci.waitLock(20000);
  try {
    var lama = baca_('PENGGUNA').filter(function (p) { return p.EMAIL.toLowerCase() === email; })[0];
    var baris = [email, aman_(nama), d.role, d.status];
    var sh = sheet_('PENGGUNA');
    if (lama) sh.getRange(lama._baris, 1, 1, 4).setValues([baris]);
    else sh.appendRow(baris);
    log_(user.email, 'SIMPAN_PENGGUNA', email + ' ' + d.role + ' ' + d.status);
  } finally {
    kunci.releaseLock();
  }
  return apiPenggunaDaftar_();
}

// Rekap.gs : rekap bulanan/semester dan hari libur

var KODE_REKAP = { HADIR: 'H', TERLAMBAT: 'T', IZIN: 'I', SAKIT: 'S', ALPA: 'A' };

function cekFormatTanggal_(t) {
  t = String(t || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(t)) throw new Error('Tanggal tidak valid');
  return t;
}

// d = {idKelas, dari, sampai}. Guru hanya bisa melihat kelasnya sendiri.
function apiRekap_(d, user) {
  var kelas = kelasRekap_(d.idKelas, user); // Admin juga bisa membuka kelas tahun lalu (arsip)
  var dari = cekFormatTanggal_(d.dari), sampai = cekFormatTanggal_(d.sampai);
  if (dari > sampai) throw new Error('Rentang tanggal terbalik');

  var libur = {};
  baca_('HARI_LIBUR').forEach(function (h) { libur[h.TANGGAL] = true; });

  // Hari efektif = tanggal (bukan libur) yang ada catatan absensi di kelas ini
  var hari = {}, hitung = {};
  baca_('ABSENSI').forEach(function (a) {
    if (a.ID_KELAS !== d.idKelas || a.TANGGAL < dari || a.TANGGAL > sampai || libur[a.TANGGAL]) return;
    var k = KODE_REKAP[a.STATUS];
    if (!k) return;
    hari[a.TANGGAL] = true;
    var h = hitung[a.ID_SISWA] || (hitung[a.ID_SISWA] = { H: 0, T: 0, I: 0, S: 0, A: 0 });
    h[k]++;
  });
  var efektif = Object.keys(hari).length;

  var siswa = baca_('SISWA').filter(function (s) {
    // siswa nonaktif tetap muncul bila punya catatan di periode ini
    return (s.ID_KELAS === d.idKelas && s.STATUS === 'AKTIF') || hitung[s.ID_SISWA];
  }).map(function (s) {
    var h = hitung[s.ID_SISWA] || { H: 0, T: 0, I: 0, S: 0, A: 0 };
    var kosong = Math.max(0, efektif - h.H - h.T - h.I - h.S - h.A);
    return { nis: s.NIS, nama: s.NAMA, H: h.H, T: h.T, I: h.I, S: h.S, A: h.A, kosong: kosong,
      persen: efektif ? Math.round((h.H + h.T) * 1000 / efektif) / 10 : null };
  }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });

  return { kelas: kelas.NAMA, dari: dari, sampai: sampai, hari: efektif, siswa: siswa };
}

function apiLiburDaftar_() {
  return baca_('HARI_LIBUR').filter(function (h) { return h.TANGGAL; })
    .map(function (h) { return { tanggal: h.TANGGAL, ket: h.KETERANGAN }; })
    .sort(function (a, b) { return b.tanggal.localeCompare(a.tanggal); });
}

function apiLiburSimpan_(d, user) {
  var tanggal = cekFormatTanggal_(d.tanggal);
  var ket = String(d.ket || '').trim() || 'Libur';
  denganKunci_(function () {
    var semua = baca_('HARI_LIBUR');
    var lama = semua.filter(function (h) { return h.TANGGAL === tanggal; })[0];
    tulis_('HARI_LIBUR', lama ? lama._baris : semua.length + 2, [[tanggal, aman_(ket)]]);
    log_(user.email, 'SIMPAN_LIBUR', tanggal + ' ' + ket);
  });
  return apiLiburDaftar_();
}

function apiLiburHapus_(d, user) {
  var tanggal = cekFormatTanggal_(d.tanggal);
  denganKunci_(function () {
    var lama = baca_('HARI_LIBUR').filter(function (h) { return h.TANGGAL === tanggal; })[0];
    if (!lama) return;
    sheet_('HARI_LIBUR').deleteRow(lama._baris);
    log_(user.email, 'HAPUS_LIBUR', tanggal);
  });
  return apiLiburDaftar_();
}

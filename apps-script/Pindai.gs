// Pindai.gs : absen lewat kartu QR atau ketik NIS, jam terlambat, dan kartu siswa

function jamTerlambat_() {
  var b = baca_('PENGATURAN').filter(function (x) { return x.KUNCI === 'JAM_TERLAMBAT'; })[0];
  return b ? b.NILAI : '07:30';
}

function apiJamBaca_() {
  return { jamTerlambat: jamTerlambat_() };
}

function apiJamSimpan_(d, user) {
  var jam = String(d.jamTerlambat || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) throw new Error('Format jam harus HH:mm');
  denganKunci_(function () {
    var semua = baca_('PENGATURAN');
    var lama = semua.filter(function (x) { return x.KUNCI === 'JAM_TERLAMBAT'; })[0];
    tulis_('PENGATURAN', lama ? lama._baris : semua.length + 2, [['JAM_TERLAMBAT', jam]]);
    log_(user.email, 'UBAH_JAM', jam);
  });
  return { jamTerlambat: jam };
}

// d.kode = isi QR atau NIS, d.mode = MASUK / PULANG
function apiPindai_(d, user, metode) { // metode hanya diisi server (Wajah.gs)
  var kode = String(d.kode || '').trim();
  if (!kode) throw new Error('Kode kosong');
  if (['MASUK', 'PULANG'].indexOf(d.mode) === -1) throw new Error('Mode tidak valid');

  return denganKunci_(function () {
    var siswa = baca_('SISWA').filter(function (s) { return s.KODE_QR === kode || s.NIS === kode; })[0];
    if (!siswa) throw new Error('Kartu atau NIS tidak dikenal');
    if (siswa.STATUS !== 'AKTIF') throw new Error('Siswa ini nonaktif');
    // Semua peran boleh memindai semua kelas (piket harian). Absen manual dan rekap tetap dibatasi wali kelas.

    var sekarang = new Date();
    var tanggal = Utilities.formatDate(sekarang, 'Asia/Makassar', 'yyyy-MM-dd');
    var jam = Utilities.formatDate(sekarang, 'Asia/Makassar', 'HH:mm');
    if (baca_('HARI_LIBUR').some(function (h) { return h.TANGGAL === tanggal; })) throw new Error('Hari ini libur');

    var kelas = baca_('KELAS').filter(function (k) { return k.ID_KELAS === siswa.ID_KELAS; })[0];
    var semua = baca_('ABSENSI');
    var a = semua.filter(function (x) { return x.TANGGAL === tanggal && x.ID_SISWA === siswa.ID_SISWA; })[0];
    function hasil(ok, ket) {
      return { ok: ok, ket: ket, nama: siswa.NAMA, kelas: kelas ? kelas.NAMA : '', jam: jam };
    }

    if (d.mode === 'MASUK') {
      if (a) return hasil(false, 'Sudah tercatat: ' + a.STATUS + (a.JAM_MASUK ? ' ' + a.JAM_MASUK : ''));
      var status = jam > jamTerlambat_() ? 'TERLAMBAT' : 'HADIR';
      tulis_('ABSENSI', semua.length + 2, [[idBaru_('A'), tanggal, siswa.ID_SISWA, siswa.ID_KELAS, jam, '',
        status, metode || 'QR', user.email, tahunAjaran_()]]);
      return hasil(true, status);
    }

    if (!a || (a.STATUS !== 'HADIR' && a.STATUS !== 'TERLAMBAT')) return hasil(false, 'Belum tercatat masuk hari ini');
    if (a.JAM_PULANG) return hasil(false, 'Sudah pulang pukul ' + a.JAM_PULANG);
    tulis_('ABSENSI', a._baris, [[a.ID, a.TANGGAL, a.ID_SISWA, a.ID_KELAS, a.JAM_MASUK, jam,
      a.STATUS, a.METODE, a.PETUGAS, a.TAHUN_AJARAN]]);
    return hasil(true, 'PULANG');
  });
}

function apiKartu_(d, user) {
  cekKelas_(d.idKelas, user);
  return baca_('SISWA').filter(function (s) { return s.ID_KELAS === d.idKelas && s.STATUS === 'AKTIF'; })
    .map(function (s) { return { nama: s.NAMA, nis: s.NIS, kode: s.KODE_QR }; })
    .sort(function (a, b) { return a.nama.localeCompare(b.nama); });
}

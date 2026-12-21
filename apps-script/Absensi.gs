// Absensi.gs : absensi manual dan koreksi
var STATUS_ABSEN = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'];

function cekTanggal_(tanggal) {
  var hariIni = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
  var t = String(tanggal || hariIni);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new Error('Tanggal tidak valid');
  if (t > hariIni) throw new Error('Tanggal belum tiba');
  return t;
}

function apiAbsenLihat_(d, user) {
  var tanggal = cekTanggal_(d.tanggal);
  cekKelas_(d.idKelas, user);
  var absen = {};
  baca_('ABSENSI').forEach(function (a) { if (a.TANGGAL === tanggal) absen[a.ID_SISWA] = a; });
  var libur = baca_('HARI_LIBUR').filter(function (h) { return h.TANGGAL === tanggal; })[0];
  return {
    tanggal: tanggal,
    libur: libur ? libur.KETERANGAN || 'Libur' : '',
    siswa: apiSiswaDaftar_(d, user).filter(function (s) { return s.status === 'AKTIF'; }).map(function (s) {
      return { id: s.id, nama: s.nama, nis: s.nis, status: absen[s.id] ? absen[s.id].STATUS : '' };
    })
  };
}

// d.isian = [{id, status}]. Mengubah catatan lama wajib menyertakan alasan.
function apiAbsenSimpan_(d, user) {
  var tanggal = cekTanggal_(d.tanggal);
  var alasan = String(d.alasan || '').trim();
  if (!Array.isArray(d.isian)) throw new Error('Data absensi kosong');

  denganKunci_(function () {
    cekKelas_(d.idKelas, user);
    if (baca_('HARI_LIBUR').some(function (h) { return h.TANGGAL === tanggal; })) {
      throw new Error('Tanggal ini hari libur');
    }
    var anggota = {};
    apiSiswaDaftar_(d, user).forEach(function (s) { if (s.status === 'AKTIF') anggota[s.id] = true; });

    var semua = baca_('ABSENSI'), peta = {};
    semua.forEach(function (a) { if (a.TANGGAL === tanggal) peta[a.ID_SISWA] = a; });

    var sekarang = new Date();
    var hariIni = Utilities.formatDate(sekarang, 'Asia/Makassar', 'yyyy-MM-dd');
    var jam = Utilities.formatDate(sekarang, 'Asia/Makassar', 'HH:mm');
    var tambah = [], ubah = [];
    d.isian.forEach(function (x) {
      if (!anggota[x.id]) throw new Error('Ada siswa yang bukan anggota kelas ini');
      if (STATUS_ABSEN.indexOf(x.status) === -1) throw new Error('Status tidak valid');
      var lama = peta[x.id];
      if (lama) {
        if (lama.STATUS !== x.status) ubah.push({ lama: lama, status: x.status });
        return; // sudah ada: tidak dibuat ganda
      }
      var masuk = tanggal === hariIni && (x.status === 'HADIR' || x.status === 'TERLAMBAT') ? jam : '';
      var baru = [idBaru_('A'), tanggal, x.id, d.idKelas, masuk, '', x.status, 'MANUAL', user.email, tahunAjaran_()];
      peta[x.id] = { STATUS: x.status };
      tambah.push(baru);
    });
    if (ubah.length && !alasan) throw new Error('Isi alasan koreksi karena ada status yang diubah');

    tulis_('ABSENSI', semua.length + 2, tambah);
    var koreksi = [], awalKoreksi = baca_('KOREKSI').length + 2;
    ubah.forEach(function (u) {
      var a = u.lama;
      tulis_('ABSENSI', a._baris, [[a.ID, a.TANGGAL, a.ID_SISWA, a.ID_KELAS, a.JAM_MASUK, a.JAM_PULANG,
        u.status, a.METODE, user.email, a.TAHUN_AJARAN]]);
      koreksi.push([sekarang.toISOString(), a.ID, a.STATUS, u.status, aman_(alasan), user.email]);
    });
    tulis_('KOREKSI', awalKoreksi, koreksi);
    log_(user.email, 'ABSEN_MANUAL', tanggal + ' baru ' + tambah.length + ', ubah ' + ubah.length);
  });
  return apiAbsenLihat_(d, user);
}

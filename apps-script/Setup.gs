// Setup.gs : membuat folder, spreadsheet, dan sheet. Aman dijalankan berulang (tidak menghapus apa pun).
var SKEMA_UTAMA = {
  PENGATURAN: ['KUNCI','NILAI'],
  PENGGUNA: ['EMAIL','NAMA','ROLE','STATUS'],
  KELAS: ['ID_KELAS','NAMA','EMAIL_WALI','TAHUN_AJARAN'],
  SISWA: ['ID_SISWA','NIS','NAMA','ID_KELAS','KODE_QR','STATUS'],
  ABSENSI: ['ID','TANGGAL','ID_SISWA','ID_KELAS','JAM_MASUK','JAM_PULANG','STATUS','METODE','PETUGAS','TAHUN_AJARAN'],
  KOREKSI: ['WAKTU','ID_ABSENSI','DARI','KE','ALASAN','EMAIL'],
  HARI_LIBUR: ['TANGGAL','KETERANGAN'],
  KALDIK: ['TAHUN_AJARAN','FILE_ID','AKTIF'],
  LOG: ['WAKTU','EMAIL','AKSI','DETAIL']
};
var SKEMA_WAJAH = {
  IZIN: ['ID_SISWA','STATUS_IZIN','TANGGAL','NAMA_ORTU','FILE_SURAT_ID','TANGGAL_CABUT'],
  WAJAH: ['ID_SISWA','DATA_ANGKA','TANGGAL_DAFTAR']
};

function setupAwal() {
  var props = PropertiesService.getScriptProperties();
  var utama = ambilFolder_(props, 'FOLDER_UTAMA_ID', 'APIK_SISWA', DriveApp.getRootFolder());
  var folderDb = ambilFolder_(props, 'FOLDER_DATABASE_ID', 'DATABASE', utama);
  ['KALDIK','SURAT_IZIN','ASET','BACKUP','FOTO'].forEach(function (nama) {
    ambilFolder_(props, 'FOLDER_' + nama + '_ID', nama, utama);
  });
  var db = ambilSpreadsheet_(props, 'SPREADSHEET_ID', 'DATABASE_APIK', folderDb);
  var wajah = ambilSpreadsheet_(props, 'SPREADSHEET_WAJAH_ID', 'DATA_WAJAH', folderDb);
  buatSheet_(db, SKEMA_UTAMA);
  buatSheet_(wajah, SKEMA_WAJAH);

  // Admin pertama = akun yang menjalankan fungsi ini
  var sh = db.getSheetByName('PENGGUNA');
  if (sh.getLastRow() < 2) {
    sh.appendRow([Session.getEffectiveUser().getEmail().toLowerCase(), 'Administrator', 'ADMIN', 'AKTIF']);
  }
  Logger.log('Setup selesai. Folder: ' + utama.getUrl());
}

function ambilFolder_(props, kunci, nama, induk) {
  var id = props.getProperty(kunci);
  if (id) return DriveApp.getFolderById(id);
  var f = induk.createFolder(nama);
  props.setProperty(kunci, f.getId());
  return f;
}

function ambilSpreadsheet_(props, kunci, nama, folder) {
  var id = props.getProperty(kunci);
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.create(nama);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  props.setProperty(kunci, ss.getId());
  return ss;
}

function buatSheet_(ss, skema) {
  Object.keys(skema).forEach(function (nama) {
    var sh = ss.getSheetByName(nama) || ss.insertSheet(nama);
    if (sh.getLastRow() === 0) {
      // Format teks agar tanggal, jam, dan NIS tidak diubah otomatis
      sh.getRange(1, 1, sh.getMaxRows(), skema[nama].length).setNumberFormat('@');
      sh.appendRow(skema[nama]);
      sh.setFrozenRows(1);
    }
  });
  var kosong = ss.getSheetByName('Sheet1');
  if (kosong && kosong.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(kosong);
}

// Jalankan sekali dari editor jika ada pesan "tidak memiliki izin"
function beriIzin() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', { muteHttpExceptions: true });
  console.log('Semua izin sudah lengkap');
}

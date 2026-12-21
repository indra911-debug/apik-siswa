// Auth.gs : verifikasi login Google dan sesi
var LAMA_SESI = 21600; // 6 jam (batas maksimum CacheService)

function login_(d) {
  var clientId = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID');
  if (!clientId) throw new Error('GOOGLE_CLIENT_ID belum diisi di Script Properties');
  var token = d && d.idToken;
  if (!token) throw new Error('Token login kosong');

  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token),
    { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Token login tidak valid');
  var info = JSON.parse(res.getContentText());

  if (info.aud !== clientId) throw new Error('Token bukan untuk aplikasi ini');
  if (['accounts.google.com','https://accounts.google.com'].indexOf(info.iss) === -1) throw new Error('Penerbit token salah');
  if (Number(info.exp) * 1000 < Date.now()) throw new Error('Token sudah kedaluwarsa');
  if (String(info.email_verified) !== 'true') throw new Error('Email belum terverifikasi');

  var user = cariPengguna_(info.email);
  var sesi = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('sesi_' + sesi, user.email, LAMA_SESI);
  log_(user.email, 'LOGIN', user.role);
  return { sesi: sesi, user: user };
}

// Role dan status dibaca ulang tiap permintaan, jadi penonaktifan langsung berlaku
function cariPengguna_(email) {
  email = String(email).toLowerCase();
  var p = baca_('PENGGUNA').filter(function (x) { return x.EMAIL.toLowerCase() === email; })[0];
  if (!p || p.STATUS !== 'AKTIF') throw new Error('Email ' + email + ' belum terdaftar atau nonaktif');
  return { email: email, nama: p.NAMA, role: p.ROLE };
}

function cekSesi_(sesi) {
  var email = sesi && CacheService.getScriptCache().get('sesi_' + sesi);
  if (!email) throw new Error('SESI_HABIS');
  return cariPengguna_(email);
}

function apiKeluar_(d, user, sesi) {
  CacheService.getScriptCache().remove('sesi_' + sesi);
  return true;
}

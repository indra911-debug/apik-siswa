// Tampilan: login, menu per role, dashboard, pengguna, profil
const $ = (id) => document.getElementById(id);
const MENU = {
  ADMIN:   [['beranda','Beranda'], ['pengguna','Pengguna'], ['pindai','Pindai'], ['rekap','Rekap'], ['profil','Profil']],
  GURU:    [['beranda','Beranda'], ['pindai','Pindai'], ['rekap','Rekap'], ['profil','Profil']],
  PETUGAS: [['pindai','Pindai'], ['profil','Profil']]
};
let user = null;
let halamanAktif = '';

// Buat elemen; teks selalu lewat textContent agar aman dari XSS
function el(tag, kelas, teks) {
  const e = document.createElement(tag);
  if (kelas) e.className = kelas;
  if (teks !== undefined) e.textContent = teks;
  return e;
}

function pesan(teks) { $('pesan').textContent = teks; $('pesan').hidden = !teks; }
function memuat(ya) { $('memuat').hidden = !ya; }

function tanganiGalat(err) {
  if (err.message === 'SESI_HABIS') { keLogin(); pesan('Sesi habis, silakan masuk lagi.'); return; }
  pesan(err.message === 'Failed to fetch' ? 'Tidak bisa terhubung ke server. Periksa API_URL dan deploy.' : err.message);
}

function keLogin() {
  Sesi.hapus();
  user = null;
  $('aplikasi').hidden = true;
  $('layarLogin').hidden = false;
}

async function setelahGoogle(res) {
  pesan(''); memuat(true);
  try {
    const hasil = await api('login', { idToken: res.credential });
    Sesi.simpan(hasil.sesi);
    masuk(hasil.user);
  } catch (err) { tanganiGalat(err); }
  memuat(false);
}

function masuk(u) {
  user = u;
  $('layarLogin').hidden = true;
  $('aplikasi').hidden = false;
  $('menu').replaceChildren(...MENU[u.role].map(([id, label]) => {
    const b = el('button', 'menu-btn', label);
    b.type = 'button';
    b.dataset.id = id;
    b.onclick = () => buka(id);
    return b;
  }));
  buka(MENU[u.role][0][0]);
}

async function buka(id) {
  halamanAktif = id;
  pesan('');
  document.querySelectorAll('.menu-btn').forEach((b) => {
    b.classList.toggle('aktif', b.dataset.id === id);
  });
  $('isi').replaceChildren();
  memuat(true);
  try { await HALAMAN[id](); } catch (err) { tanganiGalat(err); }
  memuat(false);
}

function judul(teks, sub) {
  const d = el('header', 'kepala');
  d.append(el('h1', '', teks), el('div', '', sub || ''));
  return d;
}

const HALAMAN = {
  async beranda() {
    const d = await api('dashboard');
    if (halamanAktif !== 'beranda') return; // sudah pindah menu
    const grid = el('div', 'kartu-grid');
    [['Hadir', d.hadir, 'hijau'], ['Terlambat', d.terlambat, 'kuning'], ['Izin / sakit', d.izin, 'biru'], ['Alpa', d.alpa, 'merah']]
      .forEach(([label, n, warna]) => {
        const k = el('div', 'kartu');
        k.append(el('div', 'angka ' + warna, n), el('div', '', label));
        grid.append(k);
      });
    $('isi').replaceChildren(judul('Apik Siswa', 'SMAN 2 Karang Intan · ' + d.tanggal), grid);
  },

  async pengguna() {
    const daftar = await api('penggunaDaftar');
    if (halamanAktif === 'pengguna') gambarPengguna(daftar);
  },

  pindai() { $('isi').replaceChildren(judul('Pindai', 'Dibuat pada Tahap 4 (QR) dan Tahap 5 (wajah).')); },
  rekap() { $('isi').replaceChildren(judul('Rekap', 'Dibuat pada Tahap 6.')); },

  profil() {
    const k = el('div', 'kartu');
    k.append(el('strong', '', user.nama), el('div', '', user.email), el('div', '', 'Peran: ' + user.role));
    const b = el('button', 'btn btn-utama', 'Keluar');
    b.onclick = async () => {
      try { await api('keluar'); } catch (e) {}
      google.accounts.id.disableAutoSelect();
      keLogin();
    };
    $('isi').replaceChildren(judul('Profil'), k, b);
  }
};

function gambarPengguna(daftar) {
  const form = el('form', 'kartu');
  form.innerHTML = `
    <strong>Tambah atau ubah pengguna</strong>
    <label>Email <input class="form-control" name="email" type="email" required></label>
    <label>Nama <input class="form-control" name="nama" required></label>
    <label>Peran <select class="form-select" name="role"><option>GURU</option><option>PETUGAS</option><option>ADMIN</option></select></label>
    <label>Status <select class="form-select" name="status"><option>AKTIF</option><option>NONAKTIF</option></select></label>
    <button class="btn btn-utama" type="submit">Simpan</button>`;
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const tombol = form.querySelector('button');
    tombol.disabled = true; pesan('');
    try {
      const baru = await api('penggunaSimpan', Object.fromEntries(new FormData(form)));
      if (halamanAktif === 'pengguna') gambarPengguna(baru);
    } catch (err) { tanganiGalat(err); tombol.disabled = false; }
  };

  const list = el('div', 'daftar');
  daftar.forEach((p) => {
    const b = el('button', 'kartu baris');
    b.type = 'button';
    const kiri = el('span');
    kiri.append(el('strong', '', p.nama), el('small', '', p.email));
    b.append(kiri, el('span', 'label-role', p.role + (p.status === 'AKTIF' ? '' : ' · nonaktif')));
    b.onclick = () => {
      ['email', 'nama', 'role', 'status'].forEach((k) => { form.elements[k].value = p[k]; });
      form.scrollIntoView({ behavior: 'smooth' });
    };
    list.append(b);
  });
  $('isi').replaceChildren(judul('Pengguna', 'Ketuk nama untuk mengubah'), form, list);
}

window.addEventListener('load', async () => {
  if (!window.google) { pesan('Tombol Google gagal dimuat. Periksa internet lalu muat ulang.'); return; }
  google.accounts.id.initialize({ client_id: CONFIG.CLIENT_ID, callback: setelahGoogle });
  google.accounts.id.renderButton($('tombolGoogle'), { theme: 'outline', size: 'large', text: 'signin_with' });
  if (!Sesi.ambil()) return;
  memuat(true);
  try { masuk(await api('saya')); } catch (err) { tanganiGalat(err); }
  memuat(false);
});

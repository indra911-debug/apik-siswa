// Tahap 5: pindai wajah. Foto tidak pernah dikirim atau disimpan, hanya 128 angka ciri wajah.
const URL_WAJAH = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15';
IKON.wajah = 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 10h.01M15 10h.01M9 15c2 1.5 4 1.5 6 0';
Object.values(MENU).forEach((m) => m.splice(m.findIndex((x) => x[0] === 'pindai') + 1, 0, ['wajah', 'Wajah']));
UTAMA.PETUGAS.push('wajah');

let kameraWajah = null;   // { stream, video, aktif }
let arahKamera = 'user';
let modelSiap = null;

function matikanWajah() {
  const k = kameraWajah;
  kameraWajah = null;
  if (!k) return;
  k.aktif = false;
  k.stream.getTracks().forEach((t) => t.stop());
  k.video.remove();
}
const bukaSebelumWajah = buka;
buka = function (id) { matikanWajah(); return bukaSebelumWajah(id); };
const keLoginSebelumWajah = keLogin;
keLogin = function () { matikanWajah(); keLoginSebelumWajah(); };

// Pustaka dan model diunduh hanya saat dibutuhkan
function siapkanModel() {
  if (!modelSiap) {
    modelSiap = new Promise((ok, gagal) => {
      if (window.faceapi) return ok();
      const s = document.createElement('script');
      s.src = URL_WAJAH + '/dist/face-api.js';
      s.onload = ok;
      s.onerror = () => { s.remove(); gagal(new Error('Pustaka wajah gagal dimuat. Periksa internet.')); };
      document.head.append(s);
    }).then(() => Promise.all(['tinyFaceDetector', 'faceLandmark68Net', 'faceRecognitionNet']
      .map((n) => faceapi.nets[n].loadFromUri(URL_WAJAH + '/model'))))
      .catch((e) => { modelSiap = null; throw e; });
  }
  return modelSiap;
}

async function nyalakanWajah(wadah) {
  matikanWajah();
  await hentikanKamera(); // matikan kamera QR bila masih menyala
  await siapkanModel();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: arahKamera, width: { ideal: 640 } }, audio: false });
  } catch (e) {
    throw new Error('Kamera tidak bisa dibuka. Beri izin kamera di browser.');
  }
  const video = el('video', arahKamera === 'user' ? 'cermin' : '');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  wadah.replaceChildren(video);
  await video.play();
  if (!wadah.isConnected) { stream.getTracks().forEach((t) => t.stop()); return null; }
  kameraWajah = { stream, video, aktif: true };
  return kameraWajah;
}

const jeda = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Cari tepat satu wajah. toleh: 1 = lurus, >1 = menoleh ke kiri siswa, <1 = ke kanan
async function lihat(k) {
  const opsi = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
  const semua = await faceapi.detectAllFaces(k.video, opsi).withFaceLandmarks();
  if (!k.aktif) return { galat: '' };
  if (!semua.length) return { galat: 'Arahkan wajah ke kamera' };
  if (semua.length > 1) return { galat: 'Hanya satu orang di depan kamera' };
  const w = semua[0];
  if (w.detection.box.width < k.video.videoWidth * 0.22) return { galat: 'Dekatkan wajah ke kamera' };
  const p = w.landmarks.positions;
  return { toleh: (p[30].x - p[0].x) / Math.max(1, p[16].x - p[30].x) };
}
const lurus = (t) => t > 0.75 && t < 1.33;

async function angkaWajah(k) {
  const opsi = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
  const w = await faceapi.detectSingleFace(k.video, opsi).withFaceLandmarks().withFaceDescriptor();
  return w ? Array.from(w.descriptor) : null;
}

// Tunggu sampai posisi sesuai, lalu ambil angkanya. batas 0 = tanpa batas waktu
async function tunggu(k, petunjuk, teks, syarat, batas) {
  const mulai = Date.now();
  while (k.aktif) {
    const h = await lihat(k);
    if (!k.aktif) break;
    petunjuk.textContent = h.galat || teks;
    if (!h.galat && syarat(h.toleh)) return true;
    if (batas && Date.now() - mulai > batas) return false;
    await jeda(120);
  }
  return false;
}

// Uji gerak (anti foto): lihat lurus, menoleh ke arah acak, lurus lagi
async function periksaOrang(k, petunjuk) {
  if (!await tunggu(k, petunjuk, 'Lihat lurus ke kamera', lurus, 0)) return null;
  const awal = await angkaWajah(k);
  if (!awal) return null;
  const kiri = Math.random() < 0.5;
  const ok = await tunggu(k, petunjuk, kiri ? 'Toleh ke KIRI Anda' : 'Toleh ke KANAN Anda',
    (t) => (kiri ? t > 1.8 : t < 0.55), 7000);
  if (!ok) return null;
  if (!await tunggu(k, petunjuk, 'Kembali lihat lurus', lurus, 7000)) return null;
  const akhir = await angkaWajah(k);
  if (!akhir || faceapi.euclideanDistance(awal, akhir) > 0.5) return null;
  return akhir;
}

async function pindaiTerus(k, petunjuk, hasil, mode) {
  while (k.aktif) {
    const angka = await periksaOrang(k, petunjuk);
    if (!k.aktif) return;
    if (!angka) {
      petunjuk.textContent = 'Belum berhasil, ulangi';
      await jeda(1500);
      continue;
    }
    petunjuk.textContent = 'Mencocokkan...';
    try {
      const uji = mode.value === 'UJI';
      const h = await api('wajahCocok', { data: angka, mode: uji ? '' : mode.value, uji });
      const kotak = el('div', 'hasil ' + ((uji ? h.cocok : h.ok) ? 'berhasil' : 'gagal'));
      if (uji) {
        kotak.append(el('div', '', h.cocok ? 'UJI: dikenali (tidak dicatat)' : 'UJI: tidak dikenali'),
          el('strong', '', h.nama || 'Belum ada data wajah'),
          el('div', '', h.jarak === null ? '' : 'Jarak ' + h.jarak + ' (cocok bila 0.5 atau kurang)'));
      } else {
        kotak.append(el('div', '', h.ket + ' · ' + h.jam), el('strong', '', h.nama), el('div', '', 'Kelas ' + h.kelas));
      }
      hasil.replaceChildren(kotak);
      bunyi(uji ? h.cocok : h.ok);
    } catch (err) {
      if (err.message === 'SESI_HABIS') return tanganiGalat(err);
      hasil.replaceChildren(el('div', 'hasil gagal', err.message === 'Failed to fetch' ? 'Tidak ada koneksi, BELUM tercatat' : err.message));
      bunyi(false);
    }
    // tunggu siswa berikutnya
    petunjuk.textContent = 'Siswa berikutnya...';
    await jeda(3500);
  }
}

// Rekam 3 posisi wajah untuk pendaftaran
async function rekamWajah(k, petunjuk) {
  const posisi = [
    ['Lihat lurus ke kamera', lurus],
    ['Toleh SEDIKIT ke kiri Anda', (t) => t > 1.25 && t < 2],
    ['Toleh SEDIKIT ke kanan Anda', (t) => t > 0.5 && t < 0.8]
  ];
  const data = [];
  for (const [teks, syarat] of posisi) {
    if (!await tunggu(k, petunjuk, teks, syarat, 20000)) throw new Error('Perekaman dibatalkan atau terlalu lama. Ulangi.');
    const a = await angkaWajah(k);
    if (!a) throw new Error('Wajah kurang jelas. Cari tempat lebih terang lalu ulangi.');
    if (data.length && faceapi.euclideanDistance(data[0], a) > 0.6) throw new Error('Wajah berubah saat direkam. Ulangi.');
    data.push(a);
    bunyi(true);
    await jeda(700);
  }
  return data;
}

HALAMAN.wajah = async function () {
  const admin = user.role === 'ADMIN';
  const daftarPilihan = [['MASUK', 'Masuk']]; // hanya absen masuk
  if (admin) daftarPilihan.push(['UJI', 'Uji akurasi (tidak dicatat)']);
  const pm = pilihan('Jenis', 'mode', daftarPilihan);
  pm.className = admin ? 'kartu' : 'kartu d-none'; // guru tidak perlu memilih
  const mode = pm.querySelector('select');
  const petunjuk = el('div', 'petunjuk');
  petunjuk.setAttribute('aria-live', 'polite');
  const kamera = el('div', 'kamera-wajah');
  const hasil = el('div');
  hasil.setAttribute('aria-live', 'assertive');

  const siapkanBunyi = () => { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); };
  const mulai = tombol('Mulai pindai wajah');
  mulai.onclick = () => jalankan(mulai, async () => {
    siapkanBunyi();
    petunjuk.textContent = 'Menyiapkan (pertama kali agak lama)...';
    const k = await nyalakanWajah(kamera);
    if (k) pindaiTerus(k, petunjuk, hasil, mode).catch(tanganiGalat);
  });
  const stop = tombol('Matikan kamera');
  stop.onclick = () => { matikanWajah(); petunjuk.textContent = ''; };
  const ganti = tombol('Ganti kamera depan/belakang');
  ganti.onclick = () => {
    arahKamera = arahKamera === 'user' ? 'environment' : 'user';
    matikanWajah();
    petunjuk.textContent = 'Kamera diganti. Tekan Mulai lagi.';
  };

  $('isi').replaceChildren(judul('Wajah', 'Absen dengan wajah'), pm, mulai, petunjuk, kamera, hasil, stop, ganti);
  if (!admin && user.role !== 'GURU') return; // wali kelas: server hanya memberi kelasnya sendiri

  // ---- Pendaftaran wajah (Admin dan wali kelas) ----
  const kelas = await api('kelasDaftar');
  if (halamanAktif !== 'wajah' || !kelas.length) return;
  const pk = pilihan('Kelas', 'kelas', kelas.map((x) => [x.id, x.nama]));
  const sk = pk.querySelector('select');
  const form = el('div', 'kartu');
  const ps = pilihan('Siswa', 'siswa', []);
  const ss = ps.querySelector('select');
  const ortu = isian('Nama orang tua/wali yang memberi izin', 'ortu');
  const inOrtu = ortu.querySelector('input');
  const cek = el('label', 'centang');
  const kotakCek = el('input');
  kotakCek.type = 'checkbox';
  cek.append(kotakCek, ' Surat izin bertanda tangan sudah diterima sekolah');
  const rekam = tombol('Rekam wajah');
  const hapus = tombol('Hapus data wajah siswa ini');
  hapus.classList.add('bahaya');
  const ringkas = el('small');
  form.append(el('strong', '', 'Daftarkan wajah siswa'), pk, ps, ringkas, ortu, cek, rekam, hapus);
  let daftar = [];

  function tandai() {
    const s = daftar.find((x) => x.id === ss.value);
    inOrtu.value = s ? s.namaOrtu : '';
    kotakCek.checked = false;
    rekam.disabled = !s || !s.aktif;
    hapus.hidden = !s || !s.terdaftar;
  }
  async function muat(pilihId) {
    const id = sk.value;
    const d = await api('wajahDaftar', { idKelas: id });
    if (sk.value !== id) return;
    daftar = d;
    ss.replaceChildren(...d.map((s) => new Option((s.terdaftar ? '✓ ' : '') + s.nama +
      (s.izin === 'DICABUT' ? ' (izin dicabut)' : '') + (s.aktif ? '' : ' (nonaktif)'), s.id)));
    if (pilihId) ss.value = pilihId;
    ringkas.textContent = d.filter((s) => s.terdaftar).length + ' dari ' + d.length + ' siswa sudah terdaftar';
    tandai();
  }
  sk.onchange = () => muat().catch(tanganiGalat);
  ss.onchange = () => { matikanWajah(); tandai(); };

  rekam.onclick = () => jalankan(rekam, async () => {
    const idSiswa = ss.value, namaOrtu = inOrtu.value.trim();
    if (!namaOrtu || !kotakCek.checked) throw new Error('Isi nama orang tua dan centang surat izin dulu');
    siapkanBunyi();
    memuat(false);
    petunjuk.textContent = 'Menyiapkan kamera...';
    kamera.scrollIntoView({ behavior: 'smooth' });
    const k = await nyalakanWajah(kamera);
    if (!k) return;
    let data;
    try { data = await rekamWajah(k, petunjuk); } finally { if (kameraWajah === k) matikanWajah(); }
    memuat(true);
    const h = await api('wajahSimpan', { idSiswa, namaOrtu, setuju: true, data });
    petunjuk.textContent = 'Tersimpan: ' + h.nama;
    await muat(idSiswa);
  });
  hapus.onclick = () => {
    const s = daftar.find((x) => x.id === ss.value);
    if (!s || !confirm('Hapus data wajah ' + s.nama + '?')) return;
    jalankan(hapus, async () => {
      await api('wajahHapus', { idSiswa: s.id });
      await muat(s.id);
      pesan('Data wajah ' + s.nama + ' sudah dihapus.');
    });
  };

  $('isi').append(form);
  await muat();
};


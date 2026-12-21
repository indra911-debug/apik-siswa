// Tahap 4: pindai QR dan cetak kartu (admin.js dan data.js tidak diubah)
MENU.ADMIN.splice(MENU.ADMIN.findIndex((m) => m[0] === 'pindai') + 1, 0, ['kartu', 'Kartu']);

let pemindai = null;   // kamera yang sedang aktif
let sibuk = false;     // sedang mengirim satu pindaian
let terakhir = { kode: '', waktu: 0 };
let audio = null;

async function hentikanKamera() {
  const p = pemindai;
  pemindai = null;
  if (!p) return;
  try { await p.stop(); p.clear(); } catch (e) {}
}

// Kamera dimatikan saat pindah menu atau keluar
const bukaAsli = buka;
buka = async function (id) { await hentikanKamera(); return bukaAsli(id); };
const keLoginAsli = keLogin;
keLogin = function () { hentikanKamera(); keLoginAsli(); };

function bunyi(berhasil) {
  if (!audio) return;
  const o = audio.createOscillator();
  o.frequency.value = berhasil ? 880 : 220;
  o.connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + (berhasil ? 0.15 : 0.5));
}

HALAMAN.pindai = async function () {
  const mode = pilihan('Jenis absen', 'mode', [['MASUK', 'Masuk']]); // hanya absen masuk
  mode.className = 'kartu d-none';
  const sMode = mode.querySelector('select');
  const kamera = el('div');
  kamera.id = 'kamera';
  const hasil = el('div');
  hasil.setAttribute('aria-live', 'assertive');

  async function kirim(kode) {
    if (sibuk) return;
    sibuk = true;
    hasil.replaceChildren(el('div', 'kartu', 'Memproses...'));
    try {
      const h = await api('pindai', { kode, mode: sMode.value });
      const kotak = el('div', 'hasil ' + (h.ok ? 'berhasil' : 'gagal'));
      kotak.append(el('div', '', h.ket + ' · ' + h.jam), el('strong', '', h.nama), el('div', '', 'Kelas ' + h.kelas));
      hasil.replaceChildren(kotak);
      bunyi(h.ok);
    } catch (err) {
      terakhir.kode = ''; // boleh dicoba lagi
      hasil.replaceChildren(el('div', 'hasil gagal', err.message === 'Failed to fetch' ? 'Tidak ada koneksi, BELUM tercatat' : err.message));
      bunyi(false);
      if (err.message === 'SESI_HABIS') tanganiGalat(err);
    }
    sibuk = false;
  }

  const nyalakan = tombol('Nyalakan kamera');
  nyalakan.onclick = () => jalankan(nyalakan, async () => {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    await hentikanKamera();
    if (!window.Html5Qrcode) throw new Error('Pustaka pemindai gagal dimuat, muat ulang halaman');
    const p = new Html5Qrcode('kamera');
    try {
      await p.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (kode) => {
        const kini = Date.now();
        // kartu yang sama diabaikan selama 5 detik
        if (sibuk || (kode === terakhir.kode && kini - terakhir.waktu < 5000)) return;
        terakhir = { kode, waktu: kini };
        kirim(kode);
      });
    } catch (e) {
      throw new Error('Kamera tidak bisa dibuka. Beri izin kamera di browser.');
    }
    if (halamanAktif !== 'pindai') { await p.stop(); return; }
    pemindai = p;
  });

  const manual = formulir('Kartu tertinggal? Ketik NIS', [isian('NIS', 'kode')], 'Catat', async (d, f) => {
    await kirim(d.kode);
    f.reset();
  });

  const bagian = [judul('Pindai', 'Tunjukkan kartu QR ke kamera'), mode, nyalakan, kamera, hasil, manual];
  if (user.role === 'ADMIN') {
    const d = await api('jamBaca');
    if (halamanAktif !== 'pindai') return;
    const atur = formulir('Batas terlambat', [isian('Lewat dari jam', 'jamTerlambat', 'time')], 'Simpan jam', async (x) => {
      await api('jamSimpan', x);
      pesan('Jam tersimpan.');
    });
    atur.elements.jamTerlambat.value = d.jamTerlambat;
    bagian.push(atur);
  }
  $('isi').replaceChildren(...bagian);
};

HALAMAN.kartu = async function () {
  const kelas = await api('kelasDaftar');
  if (halamanAktif !== 'kartu') return;
  if (!kelas.length) { $('isi').replaceChildren(judul('Kartu QR', 'Belum ada kelas.')); return; }
  const pk = pilihan('Kelas', 'kelas', kelas.map((k) => [k.id, k.nama]));
  pk.className = 'kartu tanpa-cetak';
  const sk = pk.querySelector('select');
  const cetak = tombol('Cetak kartu');
  cetak.classList.add('tanpa-cetak');
  cetak.onclick = () => window.print();
  const lembar = el('div', 'lembar');

  async function muat() {
    const id = sk.value;
    lembar.replaceChildren(el('div', '', 'Memuat...'));
    const daftar = await api('kartu', { idKelas: id });
    if (sk.value !== id) return;
    const namaKelas = sk.options[sk.selectedIndex].text;
    lembar.replaceChildren(...daftar.map((s) => {
      const qr = qrcode(0, 'M');
      qr.addData(s.kode);
      qr.make();
      const img = el('img');
      img.src = qr.createDataURL(6, 12);
      img.alt = 'QR ' + s.nama;
      const k = el('div', 'kartu-qr');
      k.append(el('div', '', 'SMAN 2 Karang Intan'), img, el('strong', '', s.nama), el('div', '', namaKelas + ' · ' + s.nis));
      return k;
    }));
  }
  sk.onchange = () => muat().catch(tanganiGalat);
  $('isi').replaceChildren(judul('Kartu QR', 'Cetak per kelas'), pk, cetak, lembar);
  await muat();
};

// Coba wajah sendiri: rekaman hanya ada di memori halaman ini.
// Tidak dikirim ke server, tidak disimpan, tidak mencatat absen. Hilang saat pindah menu atau muat ulang.
function kartuCobaWajah() {
  let contoh = null;
  const petunjuk = el('div', 'petunjuk');
  petunjuk.setAttribute('aria-live', 'polite');
  const kamera = el('div', 'kamera-wajah');
  const hasil = el('div');
  hasil.setAttribute('aria-live', 'assertive');
  const rekam = tombol('1. Rekam wajah saya');
  const kenali = tombol('2. Coba kenali');
  const hapus = tombol('Hapus rekaman percobaan');
  hapus.classList.add('bahaya');
  const segarkan = () => { kenali.disabled = !contoh; hapus.hidden = !contoh; };

  async function denganKamera(fn) {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    hasil.replaceChildren();
    memuat(false);
    petunjuk.textContent = 'Menyiapkan (pertama kali agak lama)...';
    const k = await nyalakanWajah(kamera);
    if (!k) return;
    kamera.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { await fn(k); } finally { if (kameraWajah === k) matikanWajah(); }
  }

  rekam.onclick = async () => {
    await jalankan(rekam, () => denganKamera(async (k) => {
      contoh = await rekamWajah(k, petunjuk);
      petunjuk.textContent = 'Terekam. Sekarang tekan "Coba kenali".';
    }));
    segarkan();
  };
  kenali.onclick = async () => {
    await jalankan(kenali, () => denganKamera(async (k) => {
      const angka = await periksaOrang(k, petunjuk);
      if (!angka) { if (k.aktif) petunjuk.textContent = 'Belum berhasil, ulangi'; return; }
      const jarak = Math.min(...contoh.map((c) => faceapi.euclideanDistance(c, angka)));
      const cocok = jarak <= 0.5;
      const kotak = el('div', 'hasil ' + (cocok ? 'berhasil' : 'gagal'));
      kotak.append(el('strong', '', cocok ? 'Wajah dikenali' : 'Wajah tidak dikenali'),
        el('div', '', 'Jarak ' + jarak.toFixed(2) + ' (cocok bila 0.50 atau kurang)'));
      hasil.replaceChildren(kotak);
      petunjuk.textContent = '';
      bunyi(cocok);
    }));
    segarkan();
  };
  hapus.onclick = () => {
    contoh = null;
    matikanWajah();
    hasil.replaceChildren();
    petunjuk.textContent = 'Rekaman percobaan dihapus.';
    segarkan();
  };

  const kartu = el('div', 'kartu kartu-latihan');
  kartu.append(el('strong', '', '💡 LATIHAN: Coba Wajah Saya Sendiri'),
    el('small', '', 'Hanya percobaan: tidak disimpan, tidak dikirim, tidak mencatat absen.'),
    rekam, kenali, petunjuk, kamera, hasil, hapus);
  segarkan();
  return kartu;
}

const wajahAsli = HALAMAN.wajah;
HALAMAN.wajah = async function () {
  const selesai = wajahAsli(); // tampilan asli langsung tergambar sebelum menunggu server
  const kepala = $('isi').querySelector('.kepala');
  if (kepala) kepala.after(kartuCobaWajah());
  // Tandai pindai sungguhan dengan warna hijau agar tidak tertukar dengan latihan
  const mulai = [...$('isi').querySelectorAll('button')].find((b) => b.textContent === 'Mulai pindai wajah');
  if (mulai) {
    mulai.classList.add('pindai-asli');
    mulai.textContent = '✅ Mulai pindai wajah (ABSEN SISWA)';
    const tanda = el('div', 'tanda-asli', 'ABSEN SISWA SUNGGUHAN: tercatat di rekap');
    (mulai.previousElementSibling || mulai).before(tanda);
    // Mode "Uji akurasi" tidak mencatat, jadi tulisannya ikut berubah
    const mode = $('isi').querySelector('select[name="mode"]');
    if (mode) mode.addEventListener('change', () => {
      const uji = mode.value === 'UJI';
      tanda.textContent = uji ? 'UJI DATA SISWA: tidak dicatat' : 'ABSEN SISWA SUNGGUHAN: tercatat di rekap';
      mulai.textContent = uji ? '🔎 Mulai pindai wajah (UJI)' : '✅ Mulai pindai wajah (ABSEN SISWA)';
      tanda.classList.toggle('uji', uji);
      mulai.classList.toggle('uji', uji);
    });
  }
  await selesai;
};

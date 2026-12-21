// Hanya tampilan halaman Wajah: tombol kamera dikumpulkan dalam satu kotak "Kamera".
// Tombol yang sama dipindahkan tempatnya saja, fungsinya tidak berubah.
const wajahSebelumTata = HALAMAN.wajah;
HALAMAN.wajah = async function () {
  const selesai = wajahSebelumTata();
  const isi = $('isi');
  const cari = (awal) => [...isi.children].find((e) => e.tagName === 'BUTTON' && e.textContent.includes(awal));
  const mulai = cari('Mulai pindai wajah'), stop = cari('Matikan kamera'), ganti = cari('Ganti kamera');
  if (mulai && stop && ganti) {
    const kotak = el('div', 'kartu kotak-kamera');
    mulai.before(kotak);
    kotak.append(el('strong', '', '📷 Kamera'), mulai, stop, ganti);
  }
  await selesai;
};

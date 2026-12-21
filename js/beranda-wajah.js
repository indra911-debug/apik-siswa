// Pintasan "Pindai Wajah" di Beranda untuk guru pengawas/piket.
// Hanya menambah kartu menu; membuka halaman Wajah yang sudah ada (tidak mengubah fiturnya).
IKON.wajah = 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 10h.01M15 10h.01M9 15c1 1 5 1 6 0';
const berandaSebelumWajah = HALAMAN.beranda;
HALAMAN.beranda = async function () {
  await berandaSebelumWajah();
  if (halamanAktif !== 'beranda') return;
  const grid = [...$('isi').querySelectorAll('.kartu-grid')].pop(); // grid Menu cepat
  if (!grid || grid.querySelector('.ubin-wajah')) return;
  const w = ubin('wajah', 'Pindai Wajah', 'Absen dengan wajah');
  w.classList.add('ubin-wajah');
  const pertama = grid.querySelector('.ubin');
  if (pertama) pertama.after(w); else grid.prepend(w);
  // Admin: tambahkan juga Profil agar kartunya genap
  if (user.role === 'ADMIN') grid.append(ubin('profil', 'Profil', 'Akun Anda'));
};

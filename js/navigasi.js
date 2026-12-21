// navigasi.js : tombol Kembali pindah ke menu sebelumnya (tidak keluar aplikasi),
// dan refresh tetap di halaman yang sama
(function () {
  const bukaSebelumnya = buka;
  let dariKembali = false;
  let pertama = true;

  buka = function (id) {
    if (pertama) { // setelah refresh: kembali ke halaman terakhir
      pertama = false;
      const lama = history.state && history.state.apik;
      if (lama && document.querySelector('.menu-btn[data-id="' + lama + '"]')) id = lama;
    }
    if (!dariKembali) {
      const s = history.state && history.state.apik;
      if (!s) { history.replaceState({ apik: 'dasar' }, ''); history.pushState({ apik: id }, ''); }
      else if (s !== id) history.pushState({ apik: id }, '');
    }
    return bukaSebelumnya(id);
  };

  window.addEventListener('popstate', (e) => {
    if (!user) return; // di layar login biarkan seperti biasa
    const id = e.state && e.state.apik;
    if (!id || id === 'dasar') { history.pushState({ apik: halamanAktif }, ''); return; } // tetap di aplikasi
    dariKembali = true;
    buka(id);
    dariKembali = false;
  });
})();

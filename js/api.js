// Pemanggil API Apps Script
const Sesi = {
  ambil() { try { return sessionStorage.getItem('apik_sesi') || ''; } catch (e) { return this.cadangan || ''; } },
  simpan(v) { this.cadangan = v; try { sessionStorage.setItem('apik_sesi', v); } catch (e) {} },
  hapus() { this.cadangan = ''; try { sessionStorage.removeItem('apik_sesi'); } catch (e) {} }
};

async function api(aksi, data) {
  // text/plain agar browser tidak mengirim preflight yang ditolak Apps Script
  const res = await fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ aksi, data, sesi: Sesi.ambil() })
  });
  const hasil = await res.json();
  if (!hasil.ok) throw new Error(hasil.pesan);
  return hasil.data;
}

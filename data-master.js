function handleTambahGuru(e) {
  e.preventDefault();
  if (!isCurrentUserAdmin()) return;
  const id = document.getElementById('input-id-guru').value.trim();
  const nama = document.getElementById('input-nama-guru').value.trim();
  const jabatan = document.getElementById('input-jabatan-guru').value.trim();
  dataGuru.push({ id, nama, jabatan });
  localStorage.setItem(STORAGE_KEY_GURU, JSON.stringify(dataGuru));
  document.getElementById('form-tambah-guru').reset();
  refreshAllUI();
  postToGoogleSheets({ action: 'add_guru', kategori: 'GURU', id, nama, jabatan });
}

function hapusGuru(id) {
  if (!isCurrentUserAdmin()) return;
  showConfirmModal('Hapus Guru?', 'Hapus data guru ini?', () => {
    dataGuru = dataGuru.filter(g => g.id !== id);
    localStorage.setItem(STORAGE_KEY_GURU, JSON.stringify(dataGuru));
    refreshAllUI();
  });
}

function handleTambahMurid(e) {
  e.preventDefault();
  if (!isCurrentUserAdmin()) return;
  const nis = document.getElementById('input-nis-murid').value.trim();
  const nama = document.getElementById('input-nama-murid').value.trim();
  const kelas = document.getElementById('input-kelas-murid').value;
  const jk = document.getElementById('input-jk-murid').value;
  dataMurid.push({ nis, nama, kelas, jk });
  localStorage.setItem(STORAGE_KEY_MURID, JSON.stringify(dataMurid));
  document.getElementById('form-tambah-murid').reset();
  refreshAllUI();
  postToGoogleSheets({ action: 'add_murid', kategori: 'MURID', nis, id: nis, nama, kelas, jk });
}

function hapusMurid(nis) {
  if (!isCurrentUserAdmin()) return;
  showConfirmModal('Hapus Murid?', 'Hapus data murid ini?', () => {
    dataMurid = dataMurid.filter(m => m.nis !== nis);
    localStorage.setItem(STORAGE_KEY_MURID, JSON.stringify(dataMurid));
    refreshAllUI();
  });
}

function renderTabelGuru() {
  const q = (document.getElementById('search-guru').value || '').toLowerCase();
  const isAdmin = isCurrentUserAdmin();
  const rows = dataGuru.filter(g => g.nama.toLowerCase().includes(q) || g.id.toLowerCase().includes(q));
  const tb = document.getElementById('tbody-guru');
  tb.innerHTML = rows.map((g, i) => `
    <tr class="hover:bg-slate-50/70 transition">
      <td class="py-3 px-3.5"><div id="qr-g-${i}" class="w-11 h-11 p-1 bg-white border border-slate-200 rounded-xl"></div></td>
      <td class="py-3 px-3.5"><div class="font-bold text-slate-900">${escapeHTML(g.nama)}</div><div class="text-xs font-mono text-slate-500">${escapeHTML(g.id)}</div></td>
      <td class="py-3 px-3.5 text-xs font-medium text-slate-700">${escapeHTML(g.jabatan)}</td>
      <td class="py-3 px-3.5 text-right space-x-1.5">
        <button type="button" onclick="openModalKartu('GURU','${escapeAttr(g.id)}')" class="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition">Kartu QR</button>
        ${isAdmin ? `<button type="button" onclick="hapusGuru('${escapeAttr(g.id)}')" class="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold rounded-xl transition">Hapus</button>` : ''}
      </td>
    </tr>`).join('');
  rows.forEach((g, i) => new QRCode(document.getElementById(`qr-g-${i}`), { text: g.id, width: 36, height: 36 }));
}

function renderTabelMurid() {
  const kls = document.getElementById('filter-kelas-data-murid').value;
  const q = (document.getElementById('search-murid').value || '').toLowerCase();
  const isAdmin = isCurrentUserAdmin();
  const rows = dataMurid.filter(m => (kls === 'SEMUA' || m.kelas === kls) && (m.nama.toLowerCase().includes(q) || m.nis.toLowerCase().includes(q)));
  const tb = document.getElementById('tbody-murid');
  tb.innerHTML = rows.map((m, i) => `
    <tr class="hover:bg-slate-50/70 transition">
      <td class="py-3 px-3.5"><div id="qr-m-${i}" class="w-11 h-11 p-1 bg-white border border-slate-200 rounded-xl"></div></td>
      <td class="py-3 px-3.5"><div class="font-bold text-slate-900">${escapeHTML(m.nama)}</div><div class="text-xs font-mono text-slate-500">${escapeHTML(m.nis)}</div></td>
      <td class="py-3 px-3.5 text-xs font-bold text-emerald-800">${escapeHTML(m.kelas)}</td>
      <td class="py-3 px-3.5 text-xs font-semibold text-slate-600">${m.jk === 'Perempuan' ? 'P' : 'L'}</td>
      <td class="py-3 px-3.5 text-right space-x-1.5">
        <button type="button" onclick="openModalKartu('MURID','${escapeAttr(m.nis)}')" class="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition">Kartu QR</button>
        ${isAdmin ? `<button type="button" onclick="hapusMurid('${escapeAttr(m.nis)}')" class="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold rounded-xl transition">Hapus</button>` : ''}
      </td>
    </tr>`).join('');
  rows.forEach((m, i) => new QRCode(document.getElementById(`qr-m-${i}`), { text: m.nis, width: 36, height: 36 }));
}

function openModalKartu(kat, kode) {
  const item = kat === 'GURU' ? dataGuru.find(g => g.id === kode) : dataMurid.find(m => m.nis === kode);
  if (!item) return;
  currentModalCard = { kat, kode, nama: item.nama };
  document.getElementById('card-badge-kategori').textContent = kat === 'GURU' ? 'Kartu Presensi Guru' : 'Kartu Presensi Murid';
  document.getElementById('card-nama').textContent = item.nama;
  document.getElementById('card-subinfo').textContent = kat === 'GURU' ? item.jabatan : `${item.kelas} • ${item.jk}`;
  document.getElementById('card-id-value').textContent = kode;
  const box = document.getElementById('modal-qr-container');
  box.innerHTML = '';
  new QRCode(box, { text: kode, width: 150, height: 150 });
  document.getElementById('modal-kartu-id').classList.remove('hidden');
}

function closeModalKartu() {
  document.getElementById('modal-kartu-id').classList.add('hidden');
}

function downloadQRPng() {
  const c = document.querySelector('#modal-qr-container canvas');
  const img = document.querySelector('#modal-qr-container img');
  const url = c ? c.toDataURL('image/png') : (img ? img.src : '');
  if (!url || !currentModalCard) return;
  const a = document.createElement('a');
  a.download = `QR_${currentModalCard.kode}.png`;
  a.href = url;
  a.click();
}

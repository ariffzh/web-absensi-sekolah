function getFilteredRekap() {
  const tgl = document.getElementById('filter-tanggal').value;
  const kat = document.getElementById('filter-kategori').value;
  const kls = document.getElementById('filter-kelas-rekap').value;
  const st = document.getElementById('filter-status').value;
  return dataAbsensi.filter(r => {
    if (tgl && r.tanggal !== tgl) return false;
    if (kat !== 'SEMUA' && r.kategori !== kat) return false;
    if (kls !== 'SEMUA' && (r.kategori !== 'MURID' || r.infoTambahan !== kls)) return false;
    if (st === 'Tepat Waktu' && r.statusMasuk !== 'Tepat Waktu') return false;
    if (st === 'Terlambat' && r.statusMasuk !== 'Terlambat') return false;
    if (st === 'Sudah Pulang' && (!r.jamPulang || r.jamPulang === '-')) return false;
    return true;
  });
}

function renderTabelRekap() {
  const rows = getFilteredRekap();
  const isAdmin = isCurrentUserAdmin();
  const tgl = document.getElementById('filter-tanggal').value || getTodayDateString();
  const todayRows = dataAbsensi.filter(r => r.tanggal === tgl);
  const totalTarget = dataGuru.length + dataMurid.length;
  const tw = todayRows.filter(r => r.statusMasuk === 'Tepat Waktu').length;
  const tl = todayRows.filter(r => r.statusMasuk === 'Terlambat').length;
  const pl = todayRows.filter(r => r.jamPulang && r.jamPulang !== '-').length;
  document.getElementById('stat-total-target').textContent = totalTarget;
  document.getElementById('stat-tepat-waktu').textContent = tw;
  document.getElementById('stat-terlambat').textContent = tl;
  document.getElementById('stat-pulang').textContent = pl;
  document.getElementById('stat-belum-hadir').textContent = Math.max(0, totalTarget - todayRows.length);

  const tb = document.getElementById('tbody-rekap');
  if (!rows.length) {
    tb.innerHTML = '<tr><td colspan="11" class="py-10 text-center text-slate-400 text-xs font-medium">Belum ada data rekap untuk filter yang dipilih.</td></tr>';
    return;
  }
  tb.innerHTML = rows.map((r, i) => `
    <tr class="hover:bg-slate-50/70 transition">
      <td class="py-2.5 px-3 text-xs font-mono text-slate-500">${i + 1}</td>
      <td class="py-2.5 px-3 text-xs font-mono">${r.tanggal}</td>
      <td class="py-2.5 px-3 text-xs font-bold">${r.kategori}</td>
      <td class="py-2.5 px-3 text-xs font-mono">${escapeHTML(r.kodeId)}</td>
      <td class="py-2.5 px-3 text-xs font-bold text-slate-900">${escapeHTML(r.nama)}</td>
      <td class="py-2.5 px-3 text-xs">${escapeHTML(r.infoTambahan)}</td>
      <td class="py-2.5 px-3 text-xs font-mono font-bold">${r.jamMasuk}</td>
      <td class="py-2.5 px-3 text-xs">${escapeHTML(r.statusMasuk)}</td>
      <td class="py-2.5 px-3 text-xs font-mono">${escapeHTML(r.jamPulang)}</td>
      <td class="py-2.5 px-3 text-xs font-mono">${escapeHTML(r.lokasiInfo || '-')}</td>
      ${isAdmin ? `<td class="py-2.5 px-3 text-right"><button type="button" onclick="hapusCatatanAbsen('${escapeAttr(r.id)}')" class="text-rose-600 hover:text-rose-800 text-xs font-bold">Hapus</button></td>` : ''}
    </tr>`).join('');
}

function hapusCatatanAbsen(id) {
  if (!isCurrentUserAdmin()) return;
  showConfirmModal('Hapus Catatan?', 'Hapus catatan presensi ini?', () => {
    dataAbsensi = dataAbsensi.filter(r => r.id !== id);
    localStorage.setItem(STORAGE_KEY_ABSEN, JSON.stringify(dataAbsensi));
    renderRecentScans();
    renderTabelRekap();
    renderDashboardStats();
  });
}

function exportToCSV() {
  const rows = getFilteredRekap();
  if (!rows.length) return showAlertModal('Kosong', 'Tidak ada data untuk diekspor.');
  const csv = '\uFEFF' + ['No;Tanggal;Kategori;ID;Nama;Kelas/Jabatan;Jam Masuk;Status;Jam Pulang;Lokasi',
    ...rows.map((r, i) => `${i + 1};${r.tanggal};${r.kategori};${r.kodeId};"${r.nama}";"${r.infoTambahan}";${r.jamMasuk};${r.statusMasuk};${r.jamPulang};"${r.lokasiInfo || '-'}"`)
  ].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Rekap_Presensi_${getTodayDateString()}.csv`;
  a.click();
}

function exportBackupJSON() {
  if (!isCurrentUserAdmin()) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ dataGuru, dataMurid, dataAbsensi, locationCfg }, null, 2)], { type: 'application/json' }));
  a.download = `Backup_Presensi_${getTodayDateString()}.json`;
  a.click();
}

function importBackupJSON(e) {
  if (!isCurrentUserAdmin()) return;
  const f = e.target.files[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = (ev) => {
    try {
      const p = JSON.parse(ev.target.result);
      if (Array.isArray(p.dataGuru)) { dataGuru = p.dataGuru; localStorage.setItem(STORAGE_KEY_GURU, JSON.stringify(dataGuru)); }
      if (Array.isArray(p.dataMurid)) { dataMurid = p.dataMurid; localStorage.setItem(STORAGE_KEY_MURID, JSON.stringify(dataMurid)); }
      if (Array.isArray(p.dataAbsensi)) { dataAbsensi = p.dataAbsensi; localStorage.setItem(STORAGE_KEY_ABSEN, JSON.stringify(dataAbsensi)); }
      refreshAllUI();
      showAlertModal('Berhasil', 'Cadangan JSON dipulihkan.');
    } catch { showAlertModal('Gagal', 'File JSON tidak valid.'); }
    e.target.value = '';
  };
  rd.readAsText(f);
}

function confirmResetDemo() {
  if (!isCurrentUserAdmin()) return;
  showConfirmModal('Reset Data Demo?', 'Kembalikan data awal dan kosongkan log lokal?', () => {
    dataGuru = [...DEFAULT_GURU]; dataMurid = [...DEFAULT_MURID]; dataAbsensi = [];
    localStorage.setItem(STORAGE_KEY_GURU, JSON.stringify(dataGuru));
    localStorage.setItem(STORAGE_KEY_MURID, JSON.stringify(dataMurid));
    localStorage.setItem(STORAGE_KEY_ABSEN, JSON.stringify(dataAbsensi));
    refreshAllUI();
  });
}

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('footer-year').textContent = new Date().getFullYear();
  loadFromStorage();
  restoreUserSession();
  document.getElementById('filter-tanggal').value = getTodayDateString();
  updateBatasInfoBadges();
  renderLocationInputsFromState();
  updateLiveClock();
  setInterval(updateLiveClock, 1000);
  refreshAllUI();
  startLocationTracking();
  if (webAppUrl) syncFromGoogleSheets(false);
  else setSheetsStatus('offline', 'Mode Lokal');

  window.addEventListener('online', () => { if (webAppUrl) flushPendingQueue().then(() => syncFromGoogleSheets(false)); });
  window.addEventListener('offline', () => setSheetsStatus('offline', 'Mode Lokal'));
  document.getElementById('batas-jam-guru').addEventListener('change', (e) => {
    localStorage.setItem(STORAGE_KEY_BATAS_GURU, e.target.value || '07:00');
    updateBatasInfoBadges();
    renderDashboardStats();
  });
  document.getElementById('batas-jam-murid').addEventListener('change', (e) => {
    localStorage.setItem(STORAGE_KEY_BATAS_MURID, e.target.value || '07:15');
    updateBatasInfoBadges();
    renderDashboardStats();
  });
});

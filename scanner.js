function setModePresensi(mode) {
  modePresensi = mode;
  const mBtn = document.getElementById('header-btn-masuk');
  const pBtn = document.getElementById('header-btn-pulang');
  const pill = document.getElementById('scanner-mode-pill');
  const badge = document.getElementById('feedback-mode-badge');
  if (mode === 'MASUK') {
    mBtn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all bg-amber-400 text-emerald-950 shadow-xs';
    pBtn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all text-emerald-100 hover:text-white hover:bg-white/10';
    pill.className = 'px-3 py-1.5 rounded-xl bg-emerald-700 text-white shadow-2xs';
    pill.textContent = 'Mode: Absen Masuk';
    badge.className = 'px-3 py-1 text-xs font-bold rounded-full bg-emerald-100 text-emerald-900';
    badge.textContent = 'Mode: Absen Masuk';
  } else {
    pBtn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all bg-sky-400 text-slate-950 shadow-xs';
    mBtn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all text-emerald-100 hover:text-white hover:bg-white/10';
    pill.className = 'px-3 py-1.5 rounded-xl bg-sky-700 text-white shadow-2xs';
    pill.textContent = 'Mode: Absen Pulang';
    badge.className = 'px-3 py-1 text-xs font-bold rounded-full bg-sky-100 text-sky-900';
    badge.textContent = 'Mode: Absen Pulang';
  }
}

async function startScanner() {
  if (isScanning) return;
  try {
    const cams = await Html5Qrcode.getCameras();
    if (!cams || !cams.length) return showAlertModal('Kamera Tidak Ditemukan', 'Gunakan simulasi atau input manual ID/NISN.');
    const sel = document.getElementById('camera-select');
    sel.innerHTML = cams.map((c, i) => `<option value="${c.id}">${escapeHTML(c.label || 'Kamera ' + (i + 1))}</option>`).join('');
    const back = cams.find(c => /back|belakang|rear|environment/i.test(c.label)) || cams[0];
    sel.value = back.id;
    if (cams.length > 1) sel.classList.remove('hidden');
    document.getElementById('camera-placeholder').classList.add('hidden');
    html5QrCode = new Html5Qrcode('reader');
    await html5QrCode.start(back.id, { fps: 10, qrbox: { width: 220, height: 220 } }, (txt) => {
      const now = Date.now();
      if (txt === lastScannedCode && now - lastScannedTime < 2500) return;
      lastScannedCode = txt; lastScannedTime = now;
      prosesPresensiTerpadu(txt.trim());
    }, () => {});
    isScanning = true;
    document.getElementById('btn-start-cam').classList.add('hidden');
    document.getElementById('btn-stop-cam').classList.remove('hidden');
    document.getElementById('camera-status-text').textContent = 'Kamera aktif';
  } catch {
    showAlertModal('Akses Kamera Gagal', 'Izinkan akses kamera pada browser atau gunakan input manual.');
  }
}

async function stopScanner() {
  if (html5QrCode && isScanning) {
    try { await html5QrCode.stop(); html5QrCode.clear(); } catch {}
  }
  isScanning = false;
  document.getElementById('btn-start-cam').classList.remove('hidden');
  document.getElementById('btn-stop-cam').classList.add('hidden');
  document.getElementById('camera-select').classList.add('hidden');
  document.getElementById('camera-placeholder').classList.remove('hidden');
  document.getElementById('camera-status-text').textContent = 'Kamera dihentikan';
}

function updateSimulasiDropdown() {
  const kat = document.getElementById('simulasi-filter-kategori').value;
  const sel = document.getElementById('simulasi-select-person');
  sel.innerHTML = '<option value="">-- Pilih Nama --</option>';
  if (kat === 'SEMUA' || kat === 'GURU') {
    dataGuru.forEach(g => sel.innerHTML += `<option value="${escapeAttr(g.id)}">[Guru] ${escapeHTML(g.nama)} (${escapeHTML(g.id)})</option>`);
  }
  if (kat === 'SEMUA' || kat === 'MURID') {
    dataMurid.forEach(m => sel.innerHTML += `<option value="${escapeAttr(m.nis)}">[Murid] ${escapeHTML(m.nama)} - ${escapeHTML(m.kelas)}</option>`);
  }
}

function handleManualScan() {
  const inp = document.getElementById('manual-id-input');
  const kode = inp.value.trim();
  if (!kode) return showAlertModal('Kosong', 'Masukkan ID Guru atau NIS Murid terlebih dahulu.');
  prosesPresensiTerpadu(kode);
  inp.value = '';
  document.getElementById('simulasi-select-person').value = '';
}

function prosesPresensiTerpadu(kode) {
  const resBox = document.getElementById('scan-result-box');
  if (locationCfg.wajibLokasi && gpsState.status !== 'inside') {
    resBox.className = 'rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-left animate-scan-result';
    resBox.innerHTML = `<div class="text-rose-800 font-bold text-xs">Presensi ditolak: posisi belum berada dalam radius ${locationCfg.radiusMeters} m sekolah.</div>`;
    playBeepFeedback('error');
    showAbsenToast('Presensi Ditolak', `Posisi belum berada dalam radius ${locationCfg.radiusMeters} m sekolah.`, 'error');
    return;
  }
  const lower = kode.toLowerCase();
  const g = dataGuru.find(x => x.id.toLowerCase() === lower);
  const m = !g ? dataMurid.find(x => x.nis.toLowerCase() === lower) : null;
  if (!g && !m) {
    resBox.className = 'rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-left animate-scan-result';
    resBox.innerHTML = `<div class="text-rose-800 font-bold text-xs">Kode "${escapeHTML(kode)}" tidak terdaftar.</div>`;
    playBeepFeedback('error');
    showAbsenToast('Kode Tidak Terdaftar', `ID / NIS "${kode}" tidak ditemukan di data guru maupun murid.`, 'error');
    return;
  }
  const kategori = g ? 'GURU' : 'MURID';
  const kodeId = g ? g.id : m.nis;
  const nama = g ? g.nama : m.nama;
  const infoTambahan = g ? g.jabatan : m.kelas;
  const batas = g ? (document.getElementById('batas-jam-guru').value || '07:00') : (document.getElementById('batas-jam-murid').value || '07:15');
  const today = getTodayDateString();
  const jam = getCurrentTimeHHMM();
  const lokasi = typeof gpsState.distanceMeters === 'number' ? `${gpsState.distanceMeters} m` : 'Non-GPS';

  let rec = dataAbsensi.find(r => r.kategori === kategori && r.kodeId.toLowerCase() === kodeId.toLowerCase() && r.tanggal === today);
  let statusLabel = '';

  if (modePresensi === 'MASUK') {
    if (rec && rec.jamMasuk && rec.jamMasuk !== '-') {
      resBox.className = 'rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-left animate-scan-result';
      resBox.innerHTML = `<div class="text-amber-900 font-bold text-xs">${escapeHTML(nama)} sudah absen masuk (${rec.jamMasuk} WIB).</div>`;
      playBeepFeedback('error');
      showAbsenToast('Sudah Absen Masuk', `${nama} sudah tercatat masuk pukul ${rec.jamMasuk} WIB.`, 'warn');
      return;
    }
    const statusMasuk = jam > batas ? 'Terlambat' : 'Tepat Waktu';
    statusLabel = statusMasuk;
    if (!rec) {
      rec = { id: `ABS-${kategori}-${today}-${kodeId}`, tanggal: today, kategori, kodeId, nama, infoTambahan, jamMasuk: jam, statusMasuk, jamPulang: '-', lokasiInfo: lokasi, updatedAt: Date.now() };
      dataAbsensi.unshift(rec);
    } else {
      rec.jamMasuk = jam; rec.statusMasuk = statusMasuk; rec.lokasiInfo = lokasi; rec.updatedAt = Date.now();
    }
    const payloadMasuk = { action: 'scan', kategori, id: kodeId, nama, jenis: 'MASUK', tanggal: today, jam, status: statusMasuk, lokasi };
    if (kategori === 'MURID') payloadMasuk.kelas = infoTambahan;
    else payloadMasuk.jabatan = infoTambahan;
    postToGoogleSheets(payloadMasuk);

    playBeepFeedback('success');
    showAbsenToast(
      `Berhasil Absen Masuk (${statusMasuk})`,
      `${nama} (${infoTambahan}) tercatat pukul ${jam} WIB.`,
      statusMasuk === 'Terlambat' ? 'warn' : 'success'
    );
  } else {
    if (rec && rec.jamPulang && rec.jamPulang !== '-') {
      resBox.className = 'rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-left animate-scan-result';
      resBox.innerHTML = `<div class="text-amber-900 font-bold text-xs">${escapeHTML(nama)} sudah absen pulang (${rec.jamPulang} WIB).</div>`;
      playBeepFeedback('error');
      showAbsenToast('Sudah Absen Pulang', `${nama} sudah tercatat pulang pukul ${rec.jamPulang} WIB.`, 'warn');
      return;
    }
    statusLabel = 'Sudah Pulang';
    if (!rec) {
      rec = { id: `ABS-${kategori}-${today}-${kodeId}`, tanggal: today, kategori, kodeId, nama, infoTambahan, jamMasuk: '-', statusMasuk: '-', jamPulang: jam, lokasiInfo: lokasi, updatedAt: Date.now() };
      dataAbsensi.unshift(rec);
    } else {
      rec.jamPulang = jam; rec.lokasiInfo = lokasi; rec.updatedAt = Date.now();
    }
    const payloadPulang = { action: 'scan', kategori, id: kodeId, nama, jenis: 'PULANG', tanggal: today, jam, status: 'Sudah Pulang', lokasi };
    if (kategori === 'MURID') payloadPulang.kelas = infoTambahan;
    else payloadPulang.jabatan = infoTambahan;
    postToGoogleSheets(payloadPulang);

    playBeepFeedback('success');
    showAbsenToast(
      'Berhasil Absen Pulang',
      `${nama} (${infoTambahan}) tercatat pulang pukul ${jam} WIB.`,
      'pulang'
    );
  }

  localStorage.setItem(STORAGE_KEY_ABSEN, JSON.stringify(dataAbsensi));
  resBox.className = 'rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-left animate-scan-result shadow-sm';
  resBox.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center flex-shrink-0 mt-0.5 shadow-2xs">
        <i class="fa-solid fa-circle-check text-base"></i>
      </div>
      <div class="space-y-1 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="inline-block px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-extrabold uppercase tracking-wider">Berhasil Absen ${modePresensi}</span>
          <span class="inline-block px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-900 text-[10px] font-bold">${escapeHTML(statusLabel)}</span>
        </div>
        <div class="font-extrabold text-slate-900 text-base pt-0.5">${escapeHTML(nama)}</div>
        <div class="text-xs text-slate-600 font-medium">${escapeHTML(infoTambahan)} • <span class="font-mono font-bold text-slate-800">${jam} WIB</span> • ${escapeHTML(lokasi)}</div>
      </div>
    </div>`;
  renderRecentScans();
  renderTabelRekap();
  renderDashboardStats();
}

function renderRecentScans() {
  const today = getTodayDateString();
  const list = dataAbsensi.filter(r => r.tanggal === today).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  document.getElementById('badge-recent-count').textContent = `${list.length} Tercatat`;
  const el = document.getElementById('recent-scans-list');
  if (!list.length) {
    el.innerHTML = '<div class="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-400 text-center py-6">Belum ada aktivitas hari ini.</div>';
    return;
  }
  el.innerHTML = list.slice(0, 5).map(r => `
    <div class="flex items-center justify-between p-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 text-xs">
      <div><span class="font-bold text-slate-800">${escapeHTML(r.nama)}</span> <span class="text-slate-400 font-semibold">(${r.kategori})</span></div>
      <div class="font-mono font-bold text-emerald-800">${r.jamPulang !== '-' ? r.jamPulang + ' Pulang' : r.jamMasuk + ' Masuk'}</div>
    </div>`).join('');
}

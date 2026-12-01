function calculateHaversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function renderLocationInputsFromState() {
  document.getElementById('input-school-lat').value = locationCfg.lat;
  document.getElementById('input-school-lng').value = locationCfg.lng;
  document.getElementById('input-school-radius').value = locationCfg.radiusMeters;
  document.getElementById('toggle-wajib-lokasi').checked = Boolean(locationCfg.wajibLokasi);
  document.getElementById('location-settings-info').textContent =
    `Titik Sekolah: (${locationCfg.lat}, ${locationCfg.lng}) • Radius: ${locationCfg.radiusMeters} m • Wajib Lokasi: ${locationCfg.wajibLokasi ? 'AKTIF' : 'NONAKTIF'}`;
}

function saveLocationSettings() {
  if (!isCurrentUserAdmin()) return showAlertModal('Akses Dibatasi', 'Hanya Admin yang dapat mengubah lokasi sekolah.');
  const lat = parseFloat(document.getElementById('input-school-lat').value);
  const lng = parseFloat(document.getElementById('input-school-lng').value);
  const rad = parseFloat(document.getElementById('input-school-radius').value);
  const wajib = Boolean(document.getElementById('toggle-wajib-lokasi').checked);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(rad) || rad < 10) {
    return showAlertModal('Input Tidak Valid', 'Periksa koordinat dan radius minimal 10 meter.');
  }
  locationCfg = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), radiusMeters: Math.round(rad), wajibLokasi: wajib };
  localStorage.setItem(STORAGE_KEY_LOCATION_CFG, JSON.stringify(locationCfg));
  renderLocationInputsFromState();
  evaluateCurrentGpsPosition();
  updateGpsUI();
  showAlertModal('Tersimpan', 'Pengaturan lokasi sekolah berhasil disimpan.');
}

function handleToggleWajibLokasi() {
  if (!isCurrentUserAdmin()) {
    document.getElementById('toggle-wajib-lokasi').checked = Boolean(locationCfg.wajibLokasi);
    return showAlertModal('Akses Dibatasi', 'Hanya Admin yang dapat mengubah pengaturan ini.');
  }
  locationCfg.wajibLokasi = Boolean(document.getElementById('toggle-wajib-lokasi').checked);
  localStorage.setItem(STORAGE_KEY_LOCATION_CFG, JSON.stringify(locationCfg));
  renderLocationInputsFromState();
  evaluateCurrentGpsPosition();
  updateGpsUI();
}

function useCurrentLocationForSchool() {
  if (!isCurrentUserAdmin()) return showAlertModal('Akses Dibatasi', 'Hanya Admin yang dapat mengambil lokasi sekolah.');
  if (!navigator.geolocation) return showAlertModal('GPS Tidak Didukung', 'Browser tidak mendukung Geolocation.');
  navigator.geolocation.getCurrentPosition((pos) => {
    locationCfg.lat = Number(pos.coords.latitude.toFixed(6));
    locationCfg.lng = Number(pos.coords.longitude.toFixed(6));
    localStorage.setItem(STORAGE_KEY_LOCATION_CFG, JSON.stringify(locationCfg));
    renderLocationInputsFromState();
    applyPositionReading(pos);
    showAlertModal('Lokasi Diperbarui', `Koordinat sekolah: (${locationCfg.lat}, ${locationCfg.lng})`);
  }, (err) => handleGeolocationError(err, true), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
}

function applyPositionReading(pos) {
  gpsState.lat = Number(pos.coords.latitude.toFixed(6));
  gpsState.lng = Number(pos.coords.longitude.toFixed(6));
  gpsState.accuracy = Math.round(pos.coords.accuracy || 0);
  gpsState.distanceMeters = calculateHaversineMeters(pos.coords.latitude, pos.coords.longitude, locationCfg.lat, locationCfg.lng);
  evaluateCurrentGpsPosition();
  updateGpsUI();
}

function evaluateCurrentGpsPosition() {
  if (!locationCfg.wajibLokasi) { gpsState.status = 'disabled'; return; }
  if (gpsState.status === 'denied') return;
  if (typeof gpsState.distanceMeters !== 'number') { gpsState.status = 'searching'; return; }
  gpsState.status = gpsState.distanceMeters <= locationCfg.radiusMeters ? 'inside' : 'outside';
}

function handleGeolocationError(err, showModal = false) {
  gpsState.status = err && err.code === 1 ? 'denied' : 'error';
  updateGpsUI();
  if (showModal) {
    showAlertModal(gpsState.status === 'denied' ? 'Izin Lokasi Ditolak' : 'Gagal Memuat GPS',
      'Pastikan izin lokasi browser aktif dan GPS perangkat menyala.');
  }
}

function startLocationTracking() {
  if (!navigator.geolocation) { gpsState.status = 'error'; updateGpsUI(); return; }
  refreshLocationNow(false);
  if (gpsWatchId !== null) navigator.geolocation.clearWatch(gpsWatchId);
  gpsWatchId = navigator.geolocation.watchPosition(applyPositionReading, (err) => handleGeolocationError(err, false), {
    enableHighAccuracy: true, timeout: 15000, maximumAge: 5000
  });
}

function refreshLocationNow(showModalOnError = false) {
  if (!navigator.geolocation) { gpsState.status = 'error'; updateGpsUI(); return; }
  const icon = document.getElementById('icon-refresh-gps');
  if (icon) icon.classList.add('fa-spin');
  navigator.geolocation.getCurrentPosition((pos) => {
    if (icon) icon.classList.remove('fa-spin');
    applyPositionReading(pos);
  }, (err) => {
    if (icon) icon.classList.remove('fa-spin');
    handleGeolocationError(err, showModalOnError);
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
}

function updateGpsUI() {
  const dot = document.getElementById('gps-status-dot');
  const textEl = document.getElementById('gps-status-text');
  const distEl = document.getElementById('gps-distance-text');
  const pillLabel = document.getElementById('info-lokasi-label');
  const banner = document.getElementById('geofence-warning-banner');
  let label = 'Mencari GPS', dist = `Radius: ${locationCfg.radiusMeters} m`, showWarn = false;

  if (!locationCfg.wajibLokasi) {
    label = 'Nonaktif';
    dist = typeof gpsState.distanceMeters === 'number' ? `Jarak: ${gpsState.distanceMeters} m` : `Radius: ${locationCfg.radiusMeters} m`;
  } else if (gpsState.status === 'inside') {
    label = 'Dalam Radius';
    dist = `Jarak: ${gpsState.distanceMeters} m / ${locationCfg.radiusMeters} m`;
  } else if (gpsState.status === 'outside') {
    label = 'Di Luar Radius';
    dist = `Jarak: ${gpsState.distanceMeters} m / ${locationCfg.radiusMeters} m`;
    showWarn = true;
  } else if (gpsState.status === 'denied') {
    label = 'Izin Ditolak';
    showWarn = true;
  } else if (gpsState.status === 'error') {
    label = 'GPS Gagal';
    showWarn = true;
  }

  if (dot) dot.className = `w-2.5 h-2.5 rounded-full flex-shrink-0 ${gpsState.status === 'inside' ? 'bg-emerald-400' : (showWarn ? 'bg-rose-400' : 'bg-amber-300')}`;
  if (textEl) textEl.textContent = label;
  if (distEl) distEl.textContent = dist;
  if (pillLabel) pillLabel.textContent = `GPS: ${label}`;
  if (banner) banner.classList.toggle('hidden', !showWarn);
}

function setSheetsStatus(state, label) {
  const dot = document.getElementById('sheets-status-dot');
  const text = document.getElementById('sheets-status-text');
  if (text) text.textContent = label;
  if (dot) dot.className = `w-2.5 h-2.5 rounded-full ${state === 'connected' ? 'bg-emerald-500' : (state === 'syncing' ? 'bg-amber-400 animate-ping' : 'bg-amber-500')}`;
}

function saveWebAppUrl() {
  if (!isCurrentUserAdmin()) return showAlertModal('Akses Dibatasi', 'Hanya Admin yang dapat mengubah URL Web App.');
  webAppUrl = (document.getElementById('input-webapp-url').value || '').trim();
  localStorage.setItem(STORAGE_KEY_WEBAPP_URL, webAppUrl);
  if (webAppUrl) syncFromGoogleSheets(true);
  else setSheetsStatus('offline', 'Mode Lokal');
}

function enqueueSheetPayload(payload) {
  pendingQueue.push({ id: 'TQ-' + Date.now(), payload });
  localStorage.setItem(STORAGE_KEY_PENDING_QUEUE, JSON.stringify(pendingQueue));
  updatePendingQueueBadge();
}

function updatePendingQueueBadge() {
  const b = document.getElementById('pending-queue-badge');
  if (!b) return;
  b.textContent = `${pendingQueue.length} antrean`;
  b.classList.toggle('hidden', pendingQueue.length === 0);
}

async function postToGoogleSheets(payload) {
  if (!webAppUrl || !navigator.onLine) { enqueueSheetPayload(payload); setSheetsStatus('offline', 'Mode Lokal'); return; }
  setSheetsStatus('syncing', 'Menyinkronkan...');
  try {
    await fetch(webAppUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    setSheetsStatus('connected', 'Terhubung');
  } catch { enqueueSheetPayload(payload); setSheetsStatus('offline', 'Mode Lokal'); }
}

async function flushPendingQueue() {
  if (!webAppUrl || !navigator.onLine || pendingQueue.length === 0) return;
  const keep = [];
  for (const item of pendingQueue) {
    try { await fetch(webAppUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(item.payload) }); }
    catch { keep.push(item); }
  }
  pendingQueue = keep;
  localStorage.setItem(STORAGE_KEY_PENDING_QUEUE, JSON.stringify(pendingQueue));
  updatePendingQueueBadge();
}

function normalizeSheetTime(val) {
  if (!val) return '-';
  const s = String(val).trim();
  const matchHHMM = s.match(/(\d{1,2}:\d{2})/);
  if (matchHHMM) {
    const parts = matchHHMM[1].split(':');
    return `${parts[0].padStart(2, '0')}:${parts[1]}`;
  }
  return s;
}

async function syncFromGoogleSheets(showNotif = false) {
  if (isSyncing || !webAppUrl) return;
  isSyncing = true;
  const icon = document.getElementById('icon-sync-sheets');
  if (icon) icon.classList.add('fa-spin');
  setSheetsStatus('syncing', 'Menyinkronkan...');
  try {
    await flushPendingQueue();
    const url = new URL(webAppUrl);
    url.searchParams.set('api', '1');
    url.searchParams.set('_t', String(Date.now()));
    const res = await fetch(url.toString(), { cache: 'no-store' });
    const data = await res.json();
    if (data && data.status === 'success') {
      if (Array.isArray(data.guru) && data.guru.length) {
        dataGuru = data.guru.map(g => ({ id: String(g.id || g.nip).trim(), nama: String(g.nama).trim(), jabatan: String(g.jabatan || 'Guru').trim() }));
        localStorage.setItem(STORAGE_KEY_GURU, JSON.stringify(dataGuru));
      }
      const mArr = Array.isArray(data.murid) ? data.murid : data.siswa;
      if (Array.isArray(mArr) && mArr.length) {
        dataMurid = mArr.map(m => ({ nis: String(m.nis || m.id).trim(), nama: String(m.nama).trim(), kelas: String(m.kelas || 'Kelas 1').trim(), jk: String(m.jk || 'Laki-laki').trim() }));
        localStorage.setItem(STORAGE_KEY_MURID, JSON.stringify(dataMurid));
      }

      if (Array.isArray(data.logs)) {
        const byKey = new Map();

        dataAbsensi.forEach(item => {
          const k = `${item.tanggal}|${item.kategori}|${String(item.kodeId).toLowerCase()}`;
          byKey.set(k, { ...item });
        });

        data.logs.forEach((log, idx) => {
          const tanggal = String(log.tanggal || getTodayDateString()).slice(0, 10);
          const kategori = String(log.kategori || '').toUpperCase() === 'GURU' ? 'GURU' : 'MURID';
          const kodeId = String(log.id || '').trim();
          if (!kodeId) return;

          const k = `${tanggal}|${kategori}|${kodeId.toLowerCase()}`;
          const jam = normalizeSheetTime(log.jam);
          const existing = byKey.get(k) || {
            id: `ABS-${kategori}-${tanggal}-${kodeId}`,
            tanggal,
            kategori,
            kodeId,
            nama: String(log.nama || kodeId).trim(),
            infoTambahan: String(log.jabatan || log.kelas || '-').trim(),
            jamMasuk: '-',
            statusMasuk: '-',
            jamPulang: '-',
            lokasiInfo: String(log.lokasi || '-').trim(),
            updatedAt: Date.now() + idx
          };

          if (log.nama) existing.nama = String(log.nama).trim();
          if (log.jabatan || log.kelas) existing.infoTambahan = String(log.jabatan || log.kelas).trim();
          if (log.lokasi) existing.lokasiInfo = String(log.lokasi).trim();

          const jenis = String(log.jenis || '').toUpperCase();
          if (jenis === 'PULANG') {
            if (jam !== '-') existing.jamPulang = jam;
          } else {
            if (jam !== '-') existing.jamMasuk = jam;
            if (log.status) existing.statusMasuk = String(log.status).trim();
          }

          existing.updatedAt = Date.now() + idx;
          byKey.set(k, existing);
        });

        dataAbsensi = Array.from(byKey.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        localStorage.setItem(STORAGE_KEY_ABSEN, JSON.stringify(dataAbsensi));
      }

      setSheetsStatus('connected', 'Terhubung');
      document.getElementById('last-sync-info').textContent = `Tersinkronisasi pukul ${new Date().toLocaleTimeString('id-ID')} WIB.`;
      refreshAllUI();
      if (showNotif) showAlertModal('Sinkronisasi Berhasil', 'Data guru, murid, dan log presensi berhasil diperbarui dari Google Sheets.');
    }
  } catch {
    setSheetsStatus('offline', 'Mode Lokal');
    if (showNotif) showAlertModal('Mode Lokal', 'Belum dapat terhubung ke Google Sheets; menggunakan data lokal.');
  } finally {
    isSyncing = false;
    if (icon) icon.classList.remove('fa-spin');
  }
}

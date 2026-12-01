function playBeepFeedback(type = 'success') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    if (type === 'error') {
      osc.frequency.setValueAtTime(260, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.frequency.setValueAtTime(784, ctx.currentTime);
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.24);
    }
  } catch (e) {}
}

function showAbsenToast(title, message, variant = 'success') {
  const toast = document.getElementById('absen-toast');
  const iconBox = document.getElementById('absen-toast-icon');
  const titleEl = document.getElementById('absen-toast-title');
  const bodyEl = document.getElementById('absen-toast-body');
  if (!toast || !titleEl || !bodyEl) return;

  titleEl.textContent = title;
  bodyEl.textContent = message;

  if (variant === 'pulang') {
    toast.className = 'fixed top-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm w-auto rounded-2xl bg-sky-900 text-white border-2 border-sky-300 shadow-2xl px-4 py-3.5 flex items-start gap-3 animate-scan-result no-print';
    iconBox.className = 'w-10 h-10 rounded-xl bg-sky-300 text-slate-950 flex items-center justify-center flex-shrink-0 mt-0.5 font-extrabold text-base shadow-sm';
    iconBox.innerHTML = '<i class="fa-solid fa-right-from-bracket"></i>';
    titleEl.className = 'text-xs font-extrabold uppercase tracking-wider text-sky-200';
  } else if (variant === 'warn') {
    toast.className = 'fixed top-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm w-auto rounded-2xl bg-amber-950 text-white border-2 border-amber-400 shadow-2xl px-4 py-3.5 flex items-start gap-3 animate-scan-result no-print';
    iconBox.className = 'w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center flex-shrink-0 mt-0.5 font-extrabold text-base shadow-sm';
    iconBox.innerHTML = '<i class="fa-solid fa-clock"></i>';
    titleEl.className = 'text-xs font-extrabold uppercase tracking-wider text-amber-300';
  } else if (variant === 'error') {
    toast.className = 'fixed top-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm w-auto rounded-2xl bg-rose-900 text-white border-2 border-rose-300 shadow-2xl px-4 py-3.5 flex items-start gap-3 animate-scan-result no-print';
    iconBox.className = 'w-10 h-10 rounded-xl bg-rose-300 text-rose-950 flex items-center justify-center flex-shrink-0 mt-0.5 font-extrabold text-base shadow-sm';
    iconBox.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
    titleEl.className = 'text-xs font-extrabold uppercase tracking-wider text-rose-200';
  } else {
    toast.className = 'fixed top-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm w-auto rounded-2xl bg-emerald-900 text-white border-2 border-amber-400 shadow-2xl px-4 py-3.5 flex items-start gap-3 animate-scan-result no-print';
    iconBox.className = 'w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center flex-shrink-0 mt-0.5 font-extrabold text-base shadow-sm';
    iconBox.innerHTML = '<i class="fa-solid fa-circle-check"></i>';
    titleEl.className = 'text-xs font-extrabold uppercase tracking-wider text-amber-300';
  }

  toast.classList.remove('hidden');
  if (absenToastTimer) clearTimeout(absenToastTimer);
  absenToastTimer = setTimeout(hideAbsenToast, 3800);
}

function hideAbsenToast() {
  const toast = document.getElementById('absen-toast');
  if (toast) toast.classList.add('hidden');
}

function showAlertModal(title, msg) {
  document.getElementById('custom-modal-title').textContent = title;
  document.getElementById('custom-modal-message').textContent = msg;
  document.getElementById('custom-modal-actions').innerHTML = '<button type="button" onclick="closeCustomModal()" class="px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-xl">Mengerti</button>';
  document.getElementById('custom-modal').classList.remove('hidden');
}

function showConfirmModal(title, msg, onOk) {
  document.getElementById('custom-modal-title').textContent = title;
  document.getElementById('custom-modal-message').textContent = msg;
  const act = document.getElementById('custom-modal-actions');
  act.innerHTML = '';
  const bCancel = document.createElement('button');
  bCancel.type = 'button';
  bCancel.className = 'px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl';
  bCancel.textContent = 'Batal';
  bCancel.onclick = closeCustomModal;
  const bOk = document.createElement('button');
  bOk.type = 'button';
  bOk.className = 'px-4 py-2 bg-rose-600 text-white text-xs font-bold rounded-xl';
  bOk.textContent = 'Lanjutkan';
  bOk.onclick = () => { closeCustomModal(); onOk(); };
  act.append(bCancel, bOk);
  document.getElementById('custom-modal').classList.remove('hidden');
}

function closeCustomModal() {
  document.getElementById('custom-modal').classList.add('hidden');
}

function isCurrentUserAdmin() {
  return Boolean(currentUser && String(currentUser.role || '').trim().toLowerCase() === 'admin');
}

function restoreUserSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_SESSION);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.username && parsed.role) currentUser = parsed;
    }
  } catch (e) { currentUser = null; }
  applyRolePermissions();
}

function applyRolePermissions() {
  const overlay = document.getElementById('login-overlay');
  const userLabel = document.getElementById('header-user-label');
  const welcomeTitle = document.getElementById('dash-welcome-title');
  const isAdmin = isCurrentUserAdmin();

  if (!currentUser) {
    overlay.classList.remove('hidden');
    if (userLabel) userLabel.textContent = 'Belum Masuk';
    return;
  }

  overlay.classList.add('hidden');
  const displayName = currentUser.nama || currentUser.username;
  if (userLabel) userLabel.textContent = `${displayName} (${currentUser.role})`;
  if (welcomeTitle) welcomeTitle.textContent = `Assalamu'alaikum, ${displayName}`;

  document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin));
  const guruCard = document.getElementById('guru-table-card');
  const muridCard = document.getElementById('murid-table-card');
  if (guruCard) { guruCard.classList.toggle('lg:col-span-8', isAdmin); guruCard.classList.toggle('lg:col-span-12', !isAdmin); }
  if (muridCard) { muridCard.classList.toggle('lg:col-span-8', isAdmin); muridCard.classList.toggle('lg:col-span-12', !isAdmin); }

  renderTabelGuru();
  renderTabelMurid();
  renderTabelRekap();
  renderDashboardStats();
}

function toggleLoginPasswordVisibility() {
  const input = document.getElementById('login-password');
  const icon = document.getElementById('login-eye-icon');
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  icon.classList.toggle('fa-eye', !isPass);
  icon.classList.toggle('fa-eye-slash', isPass);
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value.trim();
  const errBox = document.getElementById('login-error-box');
  const errText = document.getElementById('login-error-text');
  const btn = document.getElementById('btn-login-submit');

  errBox.classList.add('hidden');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Memeriksa akun...</span>';

  try {
    let user = null;
    if (webAppUrl && navigator.onLine) {
      const res = await fetch(webAppUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'login', username, password })
      });
      const data = await res.json();
      if (data && data.status === 'success' && data.user) user = data.user;
      else throw new Error((data && data.message) || 'Username atau password salah.');
    } else {
      const u = username.toLowerCase();
      if (u === 'admin_mi' && password === 'AdminMI2026') user = { username: 'admin_mi', nama: 'Admin / Operator MI', role: 'Admin' };
      else if (u === 'kelas_mi' && password === 'KelasMI2026') user = { username: 'kelas_mi', nama: 'Guru Jam Pertama / Piket', role: 'Petugas Kelas' };
      else throw new Error('Username atau password tidak cocok.');
    }
    currentUser = user;
    sessionStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(user));
    switchTab('dashboard');
    applyRolePermissions();
    if (webAppUrl && navigator.onLine) syncFromGoogleSheets(false);
  } catch (err) {
    errText.textContent = err.message || 'Gagal masuk ke sistem.';
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i><span>Masuk ke Dashboard</span>';
  }
}

function handleLogout() {
  showConfirmModal('Keluar dari Sistem?', 'Sesi akun akan diakhiri dan layar login akan ditampilkan kembali.', () => {
    stopScanner();
    currentUser = null;
    sessionStorage.removeItem(STORAGE_KEY_SESSION);
    document.getElementById('login-password').value = '';
    document.getElementById('login-error-box').classList.add('hidden');
    switchTab('dashboard');
    applyRolePermissions();
  });
}

function updateLiveClock() {
  const n = new Date();
  document.getElementById('live-clock').textContent = `${n.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/\./g, ':')} WIB`;
  document.getElementById('live-date').textContent = n.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function updateBatasInfoBadges() {
  const bg = document.getElementById('batas-jam-guru').value || '07:00';
  const bm = document.getElementById('batas-jam-murid').value || '07:15';
  document.getElementById('info-batas-guru').textContent = bg;
  document.getElementById('info-batas-murid').textContent = bm;
  const dashBadge = document.getElementById('dash-jam-aktif-badge');
  if (dashBadge) dashBadge.textContent = `${bg} / ${bm} WIB`;
}

function renderDashboardStats() {
  const today = getTodayDateString();
  const todayRows = dataAbsensi.filter(r => r.tanggal === today);
  const totalGuru = dataGuru.length;
  const totalMurid = dataMurid.length;
  const totalSemua = totalGuru + totalMurid;

  const hadirCount = todayRows.filter(r => r.jamMasuk && r.jamMasuk !== '-').length;
  const tepatCount = todayRows.filter(r => r.statusMasuk === 'Tepat Waktu').length;
  const terlambatCount = todayRows.filter(r => r.statusMasuk === 'Terlambat').length;
  const belumCount = Math.max(0, totalSemua - hadirCount);
  const persen = totalSemua > 0 ? Math.round((hadirCount / totalSemua) * 100) : 0;

  const guruHadir = todayRows.filter(r => r.kategori === 'GURU' && r.jamMasuk && r.jamMasuk !== '-').length;
  const muridHadir = todayRows.filter(r => r.kategori === 'MURID' && r.jamMasuk && r.jamMasuk !== '-').length;
  const guruPct = totalGuru > 0 ? Math.min(100, Math.round((guruHadir / totalGuru) * 100)) : 0;
  const muridPct = totalMurid > 0 ? Math.min(100, Math.round((muridHadir / totalMurid) * 100)) : 0;

  document.getElementById('dash-stat-total').textContent = totalSemua;
  document.getElementById('dash-stat-breakdown').textContent = `${totalGuru} Guru • ${totalMurid} Murid`;
  document.getElementById('dash-stat-hadir').textContent = hadirCount;
  document.getElementById('dash-stat-persen').textContent = `${persen}% kehadiran hari ini`;
  document.getElementById('dash-stat-tepat').textContent = tepatCount;
  document.getElementById('dash-stat-terlambat').textContent = terlambatCount;
  document.getElementById('dash-stat-belum').textContent = belumCount;
  document.getElementById('dash-card-count-badge').textContent = `${totalSemua} Data`;

  document.getElementById('dash-guru-ratio').textContent = `${guruHadir} / ${totalGuru} Hadir`;
  document.getElementById('dash-guru-bar').style.width = `${guruPct}%`;
  document.getElementById('dash-murid-ratio').textContent = `${muridHadir} / ${totalMurid} Hadir`;
  document.getElementById('dash-murid-bar').style.width = `${muridPct}%`;

  const dashRecentEl = document.getElementById('dash-recent-list');
  const sorted = [...todayRows].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (!sorted.length) {
    dashRecentEl.innerHTML = '<div class="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-400 text-center py-6">Belum ada presensi tercatat hari ini.</div>';
  } else {
    dashRecentEl.innerHTML = sorted.slice(0, 4).map(r => `
      <div class="flex items-center justify-between p-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 text-xs">
        <div class="min-w-0 pr-2">
          <div class="font-bold text-slate-800 truncate">${escapeHTML(r.nama)}</div>
          <div class="text-[11px] text-slate-500">${escapeHTML(r.infoTambahan)} • ${r.statusMasuk}</div>
        </div>
        <div class="font-mono font-bold text-emerald-800 flex-shrink-0">
          ${r.jamPulang !== '-' ? r.jamPulang + ' Pulang' : r.jamMasuk + ' Masuk'}
        </div>
      </div>`).join('');
  }
}

function switchTab(tab) {
  if (tab !== 'scanner' && isScanning) stopScanner();
  ['dashboard', 'scanner', 'data', 'rekap'].forEach(t => {
    document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab);
    const btn = document.getElementById(`tab-btn-${t}`);
    btn.className = t === tab
      ? 'tab-btn flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap bg-emerald-700 text-white shadow-sm'
      : 'tab-btn flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all whitespace-nowrap text-slate-600 hover:bg-emerald-50 hover:text-emerald-800';
  });
  if (tab === 'dashboard') renderDashboardStats();
  if ((tab === 'rekap' || tab === 'scanner') && webAppUrl && navigator.onLine && !isSyncing) {
    syncFromGoogleSheets(false);
  }
}

function switchDataSubTab(sub) {
  activeDataSubTab = sub;
  document.getElementById('panel-data-guru').classList.toggle('hidden', sub !== 'GURU');
  document.getElementById('panel-data-murid').classList.toggle('hidden', sub !== 'MURID');
  document.getElementById('subtab-btn-guru').className = sub === 'GURU'
    ? 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all bg-emerald-700 text-white shadow-xs'
    : 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all text-slate-600 hover:text-slate-900';
  document.getElementById('subtab-btn-murid').className = sub === 'MURID'
    ? 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all bg-emerald-700 text-white shadow-xs'
    : 'px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all text-slate-600 hover:text-slate-900';
}

function refreshAllUI() {
  const totalSemua = dataGuru.length + dataMurid.length;
  document.getElementById('badge-total-semua').textContent = totalSemua;
  document.getElementById('badge-subtab-guru').textContent = dataGuru.length;
  document.getElementById('badge-subtab-murid').textContent = dataMurid.length;
  updatePendingQueueBadge();
  updateSimulasiDropdown();
  renderTabelGuru();
  renderTabelMurid();
  renderRecentScans();
  renderTabelRekap();
  renderDashboardStats();
}

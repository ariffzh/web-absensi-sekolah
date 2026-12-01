const DEFAULT_WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbzj--yAee1iU-qqsmpdpe0UMVhYL8n10cvGkQzxBhB2GyIDz8L7ISKkCkDKYXhGXc7x/exec';
const STORAGE_KEY_SESSION = 'mi_abas_terpadu_session_v1';
const STORAGE_KEY_MURID = 'mi_abas_terpadu_murid_v1';
const STORAGE_KEY_WEBAPP_URL = 'mi_abas_terpadu_webapp_url_v1';
const STORAGE_KEY_NILAI_DATA = 'mi_abas_rekap_nilai_v1';
const STORAGE_KEY_NILAI_QUEUE = 'mi_abas_nilai_queue_v1';

const DEFAULT_MURID = [
  { nis: 'M-2026101', nama: 'Ahmad Zaki Ramadhan', kelas: 'Kelas 1', jk: 'Laki-laki' },
  { nis: 'M-2026201', nama: 'Aisyah Humaira Azzahra', kelas: 'Kelas 2', jk: 'Perempuan' }
];

let currentUser = null;
let webAppUrl = DEFAULT_WEBAPP_URL;
let dataMurid = [];
let storeNilai = {};
let pendingNilaiQueue = [];

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('footer-year').textContent = new Date().getFullYear();
  loadStorage();
  restoreSession();
  onFilterChanged();
  updateQueueBadge();
  if (webAppUrl && navigator.onLine) {
    sinkronDaftarMuridDariServer();
  }
  window.addEventListener('online', flushNilaiQueue);
});

function loadStorage() {
  webAppUrl = (localStorage.getItem(STORAGE_KEY_WEBAPP_URL) || DEFAULT_WEBAPP_URL).trim();
  try { dataMurid = JSON.parse(localStorage.getItem(STORAGE_KEY_MURID)) || [...DEFAULT_MURID]; } catch { dataMurid = [...DEFAULT_MURID]; }
  try { storeNilai = JSON.parse(localStorage.getItem(STORAGE_KEY_NILAI_DATA)) || {}; } catch { storeNilai = {}; }
  try { pendingNilaiQueue = JSON.parse(localStorage.getItem(STORAGE_KEY_NILAI_QUEUE)) || []; } catch { pendingNilaiQueue = []; }
}

function restoreSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_SESSION);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.username) currentUser = parsed;
    }
  } catch { currentUser = null; }

  const overlay = document.getElementById('login-overlay');
  const label = document.getElementById('header-user-label');
  if (!currentUser) {
    overlay.classList.remove('hidden');
    label.textContent = 'Belum Masuk';
  } else {
    overlay.classList.add('hidden');
    label.textContent = `${currentUser.nama || currentUser.username} (${currentUser.role || 'Guru'})`;
  }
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
    restoreSession();
  } catch (err) {
    errText.textContent = err.message || 'Gagal login.';
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
  }
}

function handleLogout() {
  showConfirmModal('Keluar dari Sistem?', 'Sesi akun akan diakhiri.', () => {
    currentUser = null;
    sessionStorage.removeItem(STORAGE_KEY_SESSION);
    restoreSession();
  });
}

/* ==========================================================================
   FITUR IMPOR DATA MURID OTOMATIS (EXCEL / CSV / JSON) + UPLOAD GOOGLE DRIVE
   ========================================================================== */

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

function normalizeKelasValue(rawKelas, fallbackKelas) {
  const val = String(rawKelas || '').trim();
  if (!val) return fallbackKelas;
  if (/^kelas\s*[1-6]$/i.test(val)) return val.replace(/^kelas\s*/i, 'Kelas ');
  if (/^[1-6]$/.test(val)) return `Kelas ${val}`;
  return val;
}

function normalizeMuridRecords(rawRows, fallbackKelas) {
  return rawRows
    .map(row => {
      const map = {};
      Object.keys(row || {}).forEach(k => {
        map[k.trim().toLowerCase()] = row[k];
      });

      const nis = String(map.nis || map.nisn || map.id || map['no induk'] || '').trim();
      const nama = String(map.nama || map['nama lengkap'] || map['nama murid'] || map['nama siswa'] || '').trim();
      const kelas = normalizeKelasValue(map.kelas, fallbackKelas);
      const rawJk = String(map.jk || map['l/p'] || map['jenis kelamin'] || 'Laki-laki').trim();
      const jk = /^(p|perempuan|w|wanita)$/i.test(rawJk) ? 'Perempuan' : 'Laki-laki';

      return { nis, nama, kelas, jk };
    })
    .filter(m => m.nis && m.nama);
}

async function parseUploadedMuridFile(file, fallbackKelas) {
  const nameLower = file.name.toLowerCase();

  if (nameLower.endsWith('.json')) {
    const txt = await file.text();
    const parsed = JSON.parse(txt);
    const arr = Array.isArray(parsed)
      ? parsed
      : (Array.isArray(parsed.murid) ? parsed.murid : (Array.isArray(parsed.dataMurid) ? parsed.dataMurid : []));
    return normalizeMuridRecords(arr, fallbackKelas);
  }

  if (typeof XLSX !== 'undefined') {
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const jsonRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
    return normalizeMuridRecords(jsonRows, fallbackKelas);
  }

  throw new Error('Library pembaca Excel/CSV belum termuat. Periksa koneksi internet.');
}

async function handleUploadFileMurid(event) {
  const input = event.target;
  const file = input.files && input.files[0];
  if (!file) return;

  const selectedKelas = document.getElementById('select-kelas').value;
  setSheetsStatus('syncing', 'Memproses File...');

  try {
    const [importedList, dataUrl] = await Promise.all([
      parseUploadedMuridFile(file, selectedKelas),
      readFileAsDataURL(file)
    ]);

    if (!importedList.length) {
      setSheetsStatus('connected', 'Siap');
      showAlertModal('Format Tidak Sesuai', 'Pastikan file memiliki kolom NIS/NISN dan Nama Murid.');
      input.value = '';
      return;
    }

    const existingMap = new Map(dataMurid.map(m => [String(m.nis).trim().toLowerCase(), m]));
    let addedCount = 0;
    let updatedCount = 0;

    for (const item of importedList) {
      const key = item.nis.toLowerCase();
      if (!existingMap.has(key)) {
        dataMurid.push(item);
        existingMap.set(key, item);
        addedCount++;
      } else {
        const existing = existingMap.get(key);
        existing.nama = item.nama;
        existing.kelas = item.kelas;
        existing.jk = item.jk;
        updatedCount++;
      }
    }

    localStorage.setItem(STORAGE_KEY_MURID, JSON.stringify(dataMurid));

    if (importedList[0] && importedList[0].kelas) {
      const selKelasEl = document.getElementById('select-kelas');
      if ([...selKelasEl.options].some(o => o.value === importedList[0].kelas)) {
        selKelasEl.value = importedList[0].kelas;
      }
    }
    onFilterChanged();

    let driveStatusMsg = 'Data murid tersimpan di browser.';
    if (webAppUrl && navigator.onLine) {
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      await fetch(webAppUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upload_murid_drive',
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
          kelasDefault: selectedKelas,
          uploadedBy: currentUser ? (currentUser.nama || currentUser.username) : 'Guru',
          muridList: importedList
        })
      });
      setSheetsStatus('connected', 'Tersimpan ke Drive');
      driveStatusMsg = `File "${file.name}" otomatis diunggah ke Google Drive & disinkronkan ke Sheets.`;
    } else {
      setSheetsStatus('offline', 'Mode Lokal');
      driveStatusMsg = 'Mode offline: file akan diunggah ke Drive saat internet tersambung.';
    }

    showAlertModal(
      'Impor Data Murid Berhasil',
      `${addedCount} murid baru ditambahkan, ${updatedCount} data diperbarui. ${driveStatusMsg}`
    );
  } catch (err) {
    setSheetsStatus('offline', 'Gagal Impor');
    showAlertModal('Gagal Membaca File', err.message || 'Pastikan file berformat .xlsx, .csv, atau .json.');
  } finally {
    input.value = '';
  }
}

function downloadTemplateMuridCSV() {
  const kelasAktif = document.getElementById('select-kelas').value || 'Kelas 1';
  const rows = [
    'NIS;Nama Lengkap;Kelas;JK',
    `M-2026101;Ahmad Zaki Ramadhan;${kelasAktif};Laki-laki`,
    `M-2026102;Aisyah Humaira Azzahra;${kelasAktif};Perempuan`
  ];
  const csv = '\uFEFF' + rows.join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Template_Data_Murid_${kelasAktif.replace(/\s+/g, '_')}.csv`;
  a.click();
}

async function sinkronDaftarMuridDariServer() {
  try {
    const url = new URL(webAppUrl);
    url.searchParams.set('api', '1');
    url.searchParams.set('_t', String(Date.now()));
    const res = await fetch(url.toString(), { cache: 'no-store' });
    const data = await res.json();
    const mArr = data && (Array.isArray(data.murid) ? data.murid : data.siswa);
    if (Array.isArray(mArr) && mArr.length) {
      dataMurid = mArr.map(m => ({
        nis: String(m.nis || m.id).trim(),
        nama: String(m.nama).trim(),
        kelas: String(m.kelas || 'Kelas 1').trim(),
        jk: String(m.jk || 'Laki-laki').trim()
      }));
      localStorage.setItem(STORAGE_KEY_MURID, JSON.stringify(dataMurid));
      renderTabelNilai();
    }
  } catch {}
}

/* ==========================================================================
   LOGIKA PERHITUNGAN & TABEL REKAP NILAI
   ========================================================================== */

function getCurrentContextKey() {
  const kelas = document.getElementById('select-kelas').value;
  const mapel = document.getElementById('select-mapel').value;
  const semester = document.getElementById('select-semester').value;
  return `${kelas}__${mapel}__${semester}`;
}

function ensureContextData() {
  const key = getCurrentContextKey();
  if (!storeNilai[key]) {
    storeNilai[key] = {
      jumlahNH: 3,
      bobot: { harian: 40, sts: 30, sas: 30 },
      kktp: 75,
      rows: {}
    };
  }
  return storeNilai[key];
}

function onFilterChanged() {
  const kelas = document.getElementById('select-kelas').value;
  const mapel = document.getElementById('select-mapel').value;
  const semester = document.getElementById('select-semester').value;
  document.getElementById('active-context-badge').textContent = `${kelas} • ${mapel} • ${semester}`;

  const ctx = ensureContextData();
  document.getElementById('bobot-harian').value = ctx.bobot.harian;
  document.getElementById('bobot-sts').value = ctx.bobot.sts;
  document.getElementById('bobot-sas').value = ctx.bobot.sas;
  document.getElementById('nilai-kktp').value = ctx.kktp;
  renderTabelNilai();
}

function togglePengaturanBobot() {
  document.getElementById('panel-bobot').classList.toggle('hidden');
}

function tambahKolomHarian() {
  const ctx = ensureContextData();
  if (ctx.jumlahNH >= 12) return showAlertModal('Batas Kolom', 'Maksimal 12 kolom nilai harian per mata pelajaran.');
  ctx.jumlahNH += 1;
  Object.values(ctx.rows).forEach(r => {
    if (!Array.isArray(r.harian)) r.harian = [];
    while (r.harian.length < ctx.jumlahNH) r.harian.push('');
  });
  saveLocalNilai();
  renderTabelNilai();
}

function hapusKolomHarianTerakhir() {
  const ctx = ensureContextData();
  if (ctx.jumlahNH <= 1) return showAlertModal('Minimal 1 Kolom', 'Minimal harus ada 1 kolom Nilai Harian (NH 1).');
  showConfirmModal(`Hapus Kolom NH ${ctx.jumlahNH}?`, `Data pada kolom terakhir (NH ${ctx.jumlahNH}) untuk mapel ini akan dihapus.`, () => {
    ctx.jumlahNH -= 1;
    Object.values(ctx.rows).forEach(r => {
      if (Array.isArray(r.harian) && r.harian.length > ctx.jumlahNH) {
        r.harian = r.harian.slice(0, ctx.jumlahNH);
      }
    });
    saveLocalNilai();
    renderTabelNilai();
  });
}

function getStudentRow(ctx, nis) {
  if (!ctx.rows[nis]) {
    ctx.rows[nis] = { harian: Array(ctx.jumlahNH).fill(''), sts: '', sas: '' };
  }
  while (ctx.rows[nis].harian.length < ctx.jumlahNH) {
    ctx.rows[nis].harian.push('');
  }
  return ctx.rows[nis];
}

function computeRowMetrics(row, ctx) {
  const validNH = (row.harian || [])
    .slice(0, ctx.jumlahNH)
    .map(v => (v === '' || v === null || v === undefined) ? NaN : Number(v))
    .filter(n => Number.isFinite(n));

  const rataNH = validNH.length > 0
    ? validNH.reduce((a, b) => a + b, 0) / validNH.length
    : null;

  const sts = (row.sts === '' || row.sts === null || row.sts === undefined) ? null : Number(row.sts);
  const sas = (row.sas === '' || row.sas === null || row.sas === undefined) ? null : Number(row.sas);

  const bH = Number(ctx.bobot.harian) || 0;
  const bSts = Number(ctx.bobot.sts) || 0;
  const bSas = Number(ctx.bobot.sas) || 0;
  const totalBobot = (bH + bSts + bSas) || 100;

  const hasAny = rataNH !== null || Number.isFinite(sts) || Number.isFinite(sas);
  if (!hasAny) {
    return { rataNH: null, nilaiAkhir: null, predikat: '-', tuntas: null };
  }

  const nH = rataNH !== null ? rataNH : 0;
  const nSts = Number.isFinite(sts) ? sts : 0;
  const nSas = Number.isFinite(sas) ? sas : 0;
  const na = Number((((nH * bH) + (nSts * bSts) + (nSas * bSas)) / totalBobot).toFixed(1));

  let predikat = 'D';
  if (na >= 90) predikat = 'A';
  else if (na >= 80) predikat = 'B';
  else if (na >= ctx.kktp) predikat = 'C';

  return {
    rataNH: rataNH !== null ? Number(rataNH.toFixed(1)) : null,
    nilaiAkhir: na,
    predikat,
    tuntas: na >= ctx.kktp
  };
}

function recalculateAllRows() {
  const ctx = ensureContextData();
  const bH = Math.max(0, Math.min(100, Number(document.getElementById('bobot-harian').value) || 0));
  const bSts = Math.max(0, Math.min(100, Number(document.getElementById('bobot-sts').value) || 0));
  const bSas = Math.max(0, Math.min(100, Number(document.getElementById('bobot-sas').value) || 0));
  const kktp = Math.max(0, Math.min(100, Number(document.getElementById('nilai-kktp').value) || 75));

  ctx.bobot = { harian: bH, sts: bSts, sas: bSas };
  ctx.kktp = kktp;

  const sumBobot = bH + bSts + bSas;
  const lbl = document.getElementById('bobot-total-label');
  lbl.textContent = `${sumBobot}%`;
  lbl.className = sumBobot === 100 ? 'font-mono text-emerald-800' : 'font-mono text-rose-600';

  saveLocalNilai();
  renderTabelNilai();
}

function handleCellChange(nis, field, idx, rawVal) {
  const ctx = ensureContextData();
  const row = getStudentRow(ctx, nis);

  let cleaned = rawVal.trim();
  if (cleaned !== '') {
    let num = Number(cleaned);
    if (!Number.isFinite(num)) num = 0;
    if (num < 0) num = 0;
    if (num > 100) num = 100;
    cleaned = num;
  }

  if (field === 'harian') row.harian[idx] = cleaned;
  else if (field === 'sts') row.sts = cleaned;
  else if (field === 'sas') row.sas = cleaned;

  saveLocalNilai();
  renderTabelNilai();
}

function renderTabelNilai() {
  const ctx = ensureContextData();
  const kelas = document.getElementById('select-kelas').value;
  const query = (document.getElementById('search-murid-nilai').value || '').toLowerCase();

  const muridKelas = dataMurid.filter(m => m.kelas === kelas);
  const filtered = muridKelas.filter(m =>
    m.nama.toLowerCase().includes(query) || m.nis.toLowerCase().includes(query)
  );

  let nhHeaders = '';
  for (let i = 1; i <= ctx.jumlahNH; i++) {
    nhHeaders += `<th class="py-3 px-2 text-center min-w-[68px] bg-amber-50/70 text-amber-950">NH ${i}</th>`;
  }

  document.getElementById('thead-nilai').innerHTML = `
    <tr class="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-600 bg-slate-50">
      <th class="py-3 px-3 w-10">No</th>
      <th class="py-3 px-3 min-w-[200px]">Nama Murid &amp; NISN</th>
      ${nhHeaders}
      <th class="py-3 px-2.5 text-center bg-slate-100/80">Rata NH</th>
      <th class="py-3 px-2 text-center min-w-[72px]">STS</th>
      <th class="py-3 px-2 text-center min-w-[72px]">SAS</th>
      <th class="py-3 px-3 text-center bg-emerald-50 text-emerald-950">Nilai Akhir</th>
      <th class="py-3 px-3 text-center">Predikat</th>
    </tr>`;

  const tbody = document.getElementById('tbody-nilai');
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="${7 + ctx.jumlahNH}" class="py-10 text-center text-xs text-slate-400">Belum ada data murid pada ${escapeHTML(kelas)}. Klik <strong>Impor Murid &amp; Simpan ke Drive</strong> di atas untuk mengunggah daftar murid.</td></tr>`;
  } else {
    tbody.innerHTML = filtered.map((m, idx) => {
      const row = getStudentRow(ctx, m.nis);
      const met = computeRowMetrics(row, ctx);

      let nhInputs = '';
      for (let c = 0; c < ctx.jumlahNH; c++) {
        const val = row.harian[c] !== undefined ? row.harian[c] : '';
        nhInputs += `
          <td class="py-2 px-1.5 text-center bg-amber-50/20">
            <input type="number" min="0" max="100" step="0.1" value="${val}" placeholder="-"
              onchange="handleCellChange('${escapeAttr(m.nis)}', 'harian', ${c}, this.value)"
              class="w-14 px-1.5 py-1.5 text-center text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600" />
          </td>`;
      }

      const badgePredikat = met.nilaiAkhir === null
        ? '<span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-400 text-[11px] font-bold">-</span>'
        : (met.tuntas
          ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-extrabold">${met.predikat} • Tuntas</span>`
          : `<span class="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px] font-extrabold">${met.predikat} • Bimbingan</span>`);

      return `
        <tr class="hover:bg-slate-50/80 transition">
          <td class="py-2.5 px-3 text-xs font-mono text-slate-500">${idx + 1}</td>
          <td class="py-2.5 px-3">
            <div class="font-bold text-slate-900 text-xs sm:text-sm">${escapeHTML(m.nama)}</div>
            <div class="text-[11px] font-mono text-slate-500">${escapeHTML(m.nis)}</div>
          </td>
          ${nhInputs}
          <td class="py-2.5 px-2.5 text-center font-mono text-xs font-bold text-slate-700 bg-slate-50/80">
            ${met.rataNH !== null ? met.rataNH : '-'}
          </td>
          <td class="py-2 px-1.5 text-center">
            <input type="number" min="0" max="100" step="0.1" value="${row.sts}" placeholder="-"
              onchange="handleCellChange('${escapeAttr(m.nis)}', 'sts', 0, this.value)"
              class="w-16 px-1.5 py-1.5 text-center text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600" />
          </td>
          <td class="py-2 px-1.5 text-center">
            <input type="number" min="0" max="100" step="0.1" value="${row.sas}" placeholder="-"
              onchange="handleCellChange('${escapeAttr(m.nis)}', 'sas', 0, this.value)"
              class="w-16 px-1.5 py-1.5 text-center text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600" />
          </td>
          <td class="py-2.5 px-3 text-center font-mono text-sm font-extrabold text-emerald-900 bg-emerald-50/50">
            ${met.nilaiAkhir !== null ? met.nilaiAkhir : '-'}
          </td>
          <td class="py-2.5 px-3 text-center whitespace-nowrap">${badgePredikat}</td>
        </tr>`;
    }).join('');
  }

  const metricsAll = muridKelas.map(m => computeRowMetrics(getStudentRow(ctx, m.nis), ctx));
  const validScores = metricsAll.map(x => x.nilaiAkhir).filter(v => v !== null);
  const avg = validScores.length ? (validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1) : '0.0';
  const maxVal = validScores.length ? Math.max(...validScores).toFixed(1) : '0.0';
  const minVal = validScores.length ? Math.min(...validScores).toFixed(1) : '0.0';
  const tuntasCount = metricsAll.filter(x => x.tuntas === true).length;

  document.getElementById('stat-nilai-murid').textContent = muridKelas.length;
  document.getElementById('stat-nilai-rata').textContent = avg;
  document.getElementById('stat-nilai-max').textContent = maxVal;
  document.getElementById('stat-nilai-min').textContent = minVal;
  document.getElementById('stat-nilai-tuntas').textContent = `${tuntasCount} / ${muridKelas.length}`;
}

function saveLocalNilai() {
  localStorage.setItem(STORAGE_KEY_NILAI_DATA, JSON.stringify(storeNilai));
  document.getElementById('last-saved-nilai-info').textContent =
    `Tersimpan lokal pukul ${new Date().toLocaleTimeString('id-ID')} WIB.`;
}

function buildNilaiPayload() {
  const ctx = ensureContextData();
  const kelas = document.getElementById('select-kelas').value;
  const mapel = document.getElementById('select-mapel').value;
  const semester = document.getElementById('select-semester').value;
  const muridKelas = dataMurid.filter(m => m.kelas === kelas);

  const kolomHarian = [];
  for (let i = 1; i <= ctx.jumlahNH; i++) kolomHarian.push(`NH ${i}`);

  const records = muridKelas.map(m => {
    const row = getStudentRow(ctx, m.nis);
    const met = computeRowMetrics(row, ctx);
    return {
      nis: m.nis,
      nama: m.nama,
      kelas,
      harian: row.harian.slice(0, ctx.jumlahNH),
      rataHarian: met.rataNH ?? '',
      sts: row.sts ?? '',
      sas: row.sas ?? '',
      nilaiAkhir: met.nilaiAkhir ?? '',
      predikat: met.predikat
    };
  });

  return {
    action: 'save_nilai',
    kelas,
    mapel,
    semester,
    bobot: ctx.bobot,
    kktp: ctx.kktp,
    kolomHarian,
    updatedBy: currentUser ? (currentUser.nama || currentUser.username) : 'Guru',
    records
  };
}

async function simpanRekapNilai() {
  const payload = buildNilaiPayload();
  if (!payload.records.length) {
    return showAlertModal('Data Murid Kosong', 'Belum ada data murid pada kelas yang dipilih.');
  }

  const btn = document.getElementById('btn-simpan-nilai');
  btn.disabled = true;
  setSheetsStatus('syncing', 'Menyimpan...');

  if (!webAppUrl || !navigator.onLine) {
    pendingNilaiQueue.push(payload);
    localStorage.setItem(STORAGE_KEY_NILAI_QUEUE, JSON.stringify(pendingNilaiQueue));
    updateQueueBadge();
    setSheetsStatus('offline', 'Antrean Lokal');
    btn.disabled = false;
    return showAlertModal('Tersimpan di Antrean Lokal', 'Koneksi offline. Nilai akan otomatis dikirim ke Spreadsheet kelas saat internet terhubung.');
  }

  try {
    await fetch(webAppUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    setSheetsStatus('connected', 'Terkirim');
    showAlertModal('Berhasil Disimpan', `Rekap nilai ${payload.mapel} (${payload.kelas}) berhasil dikirim ke Google Sheets kelas.`);
  } catch {
    pendingNilaiQueue.push(payload);
    localStorage.setItem(STORAGE_KEY_NILAI_QUEUE, JSON.stringify(pendingNilaiQueue));
    updateQueueBadge();
    setSheetsStatus('offline', 'Antrean Lokal');
    showAlertModal('Masuk Antrean', 'Gagal mengirim langsung. Data disimpan di antrean lokal.');
  } finally {
    btn.disabled = false;
  }
}

async function flushNilaiQueue() {
  if (!webAppUrl || !navigator.onLine || !pendingNilaiQueue.length) return;
  const remaining = [];
  for (const item of pendingNilaiQueue) {
    try {
      await fetch(webAppUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(item)
      });
    } catch { remaining.push(item); }
  }
  pendingNilaiQueue = remaining;
  localStorage.setItem(STORAGE_KEY_NILAI_QUEUE, JSON.stringify(pendingNilaiQueue));
  updateQueueBadge();
}

function updateQueueBadge() {
  const b = document.getElementById('pending-nilai-badge');
  b.textContent = `${pendingNilaiQueue.length} antrean`;
  b.classList.toggle('hidden', pendingNilaiQueue.length === 0);
}

async function muatNilaiDariServer(showNotif = false) {
  if (!webAppUrl) return;
  const icon = document.getElementById('icon-sync-nilai');
  icon.classList.add('fa-spin');
  setSheetsStatus('syncing', 'Memuat...');
  try {
    const kelas = document.getElementById('select-kelas').value;
    const mapel = document.getElementById('select-mapel').value;
    const semester = document.getElementById('select-semester').value;
    const url = new URL(webAppUrl);
    url.searchParams.set('action', 'get_nilai');
    url.searchParams.set('kelas', kelas);
    url.searchParams.set('mapel', mapel);
    url.searchParams.set('semester', semester);
    url.searchParams.set('_t', String(Date.now()));

    const res = await fetch(url.toString(), { cache: 'no-store' });
    const data = await res.json();
    if (data && data.status === 'success' && Array.isArray(data.records)) {
      const ctx = ensureContextData();
      if (data.jumlahNH && data.jumlahNH > ctx.jumlahNH) ctx.jumlahNH = data.jumlahNH;
      data.records.forEach(r => {
        ctx.rows[r.nis] = {
          harian: Array.isArray(r.harian) ? r.harian : [],
          sts: r.sts ?? '',
          sas: r.sas ?? ''
        };
      });
      saveLocalNilai();
      renderTabelNilai();
      setSheetsStatus('connected', 'Terhubung');
      if (showNotif) showAlertModal('Berhasil Dimuat', 'Data nilai berhasil disinkronkan dari Spreadsheet kelas.');
    } else {
      setSheetsStatus('connected', 'Terhubung');
      if (showNotif) showAlertModal('Info', 'Belum ada data nilai tersimpan di server untuk filter ini.');
    }
  } catch {
    setSheetsStatus('offline', 'Mode Lokal');
    if (showNotif) showAlertModal('Mode Lokal', 'Belum dapat mengambil data dari server; menggunakan data lokal.');
  } finally {
    icon.classList.remove('fa-spin');
  }
}

function exportNilaiCSV() {
  const payload = buildNilaiPayload();
  if (!payload.records.length) return showAlertModal('Kosong', 'Tidak ada data untuk diekspor.');
  const headers = ['No', 'NISN', 'Nama Murid', 'Kelas', ...payload.kolomHarian, 'Rata NH', 'STS', 'SAS', 'Nilai Akhir', 'Predikat'];
  const lines = [
    headers.join(';'),
    ...payload.records.map((r, i) => [
      i + 1,
      r.nis,
      `"${r.nama}"`,
      r.kelas,
      ...r.harian,
      r.rataHarian,
      r.sts,
      r.sas,
      r.nilaiAkhir,
      r.predikat
    ].join(';'))
  ];
  const csv = '\uFEFF' + lines.join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Rekap_Nilai_${payload.kelas.replace(/\s+/g, '_')}_${payload.mapel.replace(/\s+/g, '_')}.csv`;
  a.click();
}

function setSheetsStatus(state, label) {
  document.getElementById('sheets-status-text').textContent = label;
  document.getElementById('sheets-status-dot').className =
    `w-2.5 h-2.5 rounded-full ${state === 'connected' ? 'bg-emerald-500' : (state === 'syncing' ? 'bg-amber-400 animate-ping' : 'bg-amber-500')}`;
}

function showAlertModal(title, msg) {
  document.getElementById('custom-modal-title').textContent = title;
  document.getElementById('custom-modal-message').textContent = msg;
  document.getElementById('custom-modal-actions').innerHTML =
    '<button type="button" onclick="closeCustomModal()" class="px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-xl">Mengerti</button>';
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

function closeCustomModal() { document.getElementById('custom-modal').classList.add('hidden'); }
function escapeHTML(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function escapeAttr(s) { return String(s).replace(/'/g, "\\'").replace(/"/g, '&quot;'); }

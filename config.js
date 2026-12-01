const DEFAULT_WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbzj--yAee1iU-qqsmpdpe0UMVhYL8n10cvGkQzxBhB2GyIDz8L7ISKkCkDKYXhGXc7x/exec';
const STORAGE_KEY_SESSION = 'mi_abas_terpadu_session_v1';
const STORAGE_KEY_GURU = 'mi_abas_terpadu_guru_v1';
const STORAGE_KEY_MURID = 'mi_abas_terpadu_murid_v1';
const STORAGE_KEY_ABSEN = 'mi_abas_terpadu_absen_v1';
const STORAGE_KEY_BATAS_GURU = 'mi_abas_terpadu_batas_guru_v1';
const STORAGE_KEY_BATAS_MURID = 'mi_abas_terpadu_batas_murid_v1';
const STORAGE_KEY_WEBAPP_URL = 'mi_abas_terpadu_webapp_url_v1';
const STORAGE_KEY_PENDING_QUEUE = 'mi_abas_terpadu_pending_queue_v1';
const STORAGE_KEY_LOCATION_CFG = 'mi_abas_terpadu_location_cfg_v1';

const DEFAULT_LOCATION_CFG = { lat: -4.7090323, lng: 104.9341425, radiusMeters: 100, wajibLokasi: true };
const DEFAULT_GURU = [
  { id: 'G-202601', nama: 'Ust. H. Muhammad Ridwan, M.Pd.I', jabatan: 'Kepala Madrasah' },
  { id: 'G-202602', nama: 'Ustdz. Siti Aminah, S.Pd.I', jabatan: 'Wali Kelas 1A' }
];
const DEFAULT_MURID = [
  { nis: 'M-2026101', nama: 'Ahmad Zaki Ramadhan', kelas: 'Kelas 1', jk: 'Laki-laki' },
  { nis: 'M-2026201', nama: 'Aisyah Humaira Azzahra', kelas: 'Kelas 2', jk: 'Perempuan' }
];

let currentUser = null;
let dataGuru = [];
let dataMurid = [];
let dataAbsensi = [];
let pendingQueue = [];
let webAppUrl = DEFAULT_WEBAPP_URL;
let isSyncing = false;
let modePresensi = 'MASUK';
let activeDataSubTab = 'GURU';
let html5QrCode = null;
let isScanning = false;
let lastScannedCode = '';
let lastScannedTime = 0;
let currentModalCard = null;
let locationCfg = { ...DEFAULT_LOCATION_CFG };
let gpsWatchId = null;
let gpsState = { status: 'searching', lat: null, lng: null, accuracy: null, distanceMeters: null, message: 'Mencari GPS...' };
let absenToastTimer = null;

function getTodayDateString() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

function getCurrentTimeHHMM() {
  const n = new Date();
  return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
}

function escapeHTML(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeAttr(s) {
  return String(s).replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

function loadFromStorage() {
  try { dataGuru = JSON.parse(localStorage.getItem(STORAGE_KEY_GURU)) || [...DEFAULT_GURU]; } catch { dataGuru = [...DEFAULT_GURU]; }
  try { dataMurid = JSON.parse(localStorage.getItem(STORAGE_KEY_MURID)) || [...DEFAULT_MURID]; } catch { dataMurid = [...DEFAULT_MURID]; }
  try { dataAbsensi = JSON.parse(localStorage.getItem(STORAGE_KEY_ABSEN)) || []; } catch { dataAbsensi = []; }
  try { pendingQueue = JSON.parse(localStorage.getItem(STORAGE_KEY_PENDING_QUEUE)) || []; } catch { pendingQueue = []; }
  document.getElementById('batas-jam-guru').value = localStorage.getItem(STORAGE_KEY_BATAS_GURU) || '07:00';
  document.getElementById('batas-jam-murid').value = localStorage.getItem(STORAGE_KEY_BATAS_MURID) || '07:15';
  webAppUrl = (localStorage.getItem(STORAGE_KEY_WEBAPP_URL) || DEFAULT_WEBAPP_URL).trim();
  document.getElementById('input-webapp-url').value = webAppUrl;
  try {
    const loc = JSON.parse(localStorage.getItem(STORAGE_KEY_LOCATION_CFG));
    if (loc && typeof loc === 'object') locationCfg = { ...DEFAULT_LOCATION_CFG, ...loc };
  } catch { locationCfg = { ...DEFAULT_LOCATION_CFG }; }
}

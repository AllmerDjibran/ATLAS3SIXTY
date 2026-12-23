// ==========================================
// UTILITAS LAYAR
// Nama dan bentuk fungsi sama dengan js/frontend/utils.js aplikasi (escapeHtml, atlasToast, atlasConfirm,
// atlasPrompt, atlasSnapshot, atlasIsDirty) supaya porting tidak mengubah pemanggil.
// Tidak ada akses DOM saat file dimuat, sehingga fungsi murni bisa diuji di Node.
// ==========================================

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function atlasRequire(response) {
  if (response?.status !== 'success') {
    const error = new Error(atlasErrText(response, 'Data could not be loaded. Try again.'));
    error.atlasCode = response?.code || '';
    throw error;
  }
  return response.data;
}

// Kode galat dari server (field "code", mis. "E-304") atau kode klien bawaan.
function atlasErrCode(result, fallback = '') {
  return (result && (result.code || result.error_code)) || result?.atlasCode || fallback;
}

// Pesan galat siap tampil: "<pesan> (Code E-###)". Pesan tanpa kode dibiarkan.
function atlasErrText(result, fallback = 'Something went wrong.') {
  if (result && typeof result === 'object') {
    const message = result.message || fallback;
    const code = atlasErrCode(result);
    return code ? `${message} (Code ${code})` : message;
  }
  const message = String(result || fallback);
  return message;
}

// Galat per item (mis. nilai PI) yang membawa field error + code sendiri.
function atlasItemErr(item, fallback = 'Error') {
  const message = (item && item.error) || fallback;
  const code = item && item.code;
  return code ? `${message} (Code ${code})` : message;
}

// Arah kompas sebuah yaw Pannellum. northOffset bermakna sama dengan opsi northOffset Pannellum.
function atlasHeading(yaw, northOffset) {
  if (northOffset === null || northOffset === undefined || northOffset === '') return null;
  return (((Number(northOffset) + Number(yaw)) % 360) + 360) % 360;
}

// Bentuk tunggal/jamak bahasa Inggris beserta angkanya: atlasPlural(1, 'day', 'days') -> "1 day".
function atlasPlural(n, one, many) {
  return `${n} ${Number(n) === 1 ? one : many}`;
}

const atlasFmt = (() => {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parts = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(s || '')); return m ? { y: +m[1], mo: +m[2], d: +m[3], h: m[4], mi: m[5] } : null; };
  const dayNum = (y, mo, d) => Date.UTC(y, mo - 1, d) / 86400000;
  const today = () => { const n = AtlasClock.now(); return dayNum(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
  const api = {
    date(s) { const p = parts(s); return p ? `${p.d} ${MONTHS[p.mo - 1]} ${p.y}` : ''; },
    dateShort(s) { const p = parts(s); return p ? `${p.d} ${MONTHS[p.mo - 1]}` : ''; },
    dateTime(s) { const p = parts(s); return p ? `${p.d} ${MONTHS[p.mo - 1]} ${p.y}${p.h ? ` ${p.h}:${p.mi}` : ''}` : ''; },
    time(s) { const p = parts(s); return p && p.h ? `${p.h}:${p.mi}` : ''; },
    number(v, decimals = 0) {
      if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '';
      return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Number(v));
    },
    // Tenggat relatif terhadap hari ini (AtlasClock): {text, overdue, days} atau null.
    relativeDue(due) {
      const p = parts(due); if (!p) return null;
      const days = dayNum(p.y, p.mo, p.d) - today();
      if (days < 0) return { text: `${atlasPlural(-days, 'day', 'days')} overdue`, overdue: true, days };
      if (days === 0) return { text: 'Today', overdue: false, days };
      if (days === 1) return { text: 'Tomorrow', overdue: false, days };
      return { text: `In ${atlasPlural(days, 'day', 'days')}`, overdue: false, days };
    },
    // Waktu kejadian untuk kolom "terakhir aktif": Today 13:58 / Yesterday 16:05 / 27 Oct 09:12.
    recent(s) {
      const p = parts(s); if (!p) return '';
      const diff = today() - dayNum(p.y, p.mo, p.d);
      const hm = p.h ? ` ${p.h}:${p.mi}` : '';
      if (diff === 0) return `Today${hm}`;
      if (diff === 1) return `Yesterday${hm}`;
      return `${p.d} ${MONTHS[p.mo - 1]}${hm}`;
    },
  };
  return api;
})();

// CSV dengan BOM (Excel), CRLF, semua sel dikutip, sel yang diawali = + - @ diberi awalan ' (injeksi formula).
function atlasCsv(rows, columns) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    // Angka murni tetap numerik; awalan rumus (termasuk TAB/CR) diberi apostrof.
    if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s) && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const head = columns.map((c) => c.label).join(',');
  const body = rows.map((r) => columns.map((c) => cell(typeof c.value === 'function' ? c.value(r) : r[c.key])).join(','));
  return '﻿' + [head, ...body].join('\r\n');
}

function atlasDownload(filename, data, type = 'text/csv;charset=utf-8') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// URL dari pengguna untuk href: hanya http(s), path relatif, atau file prototipe (idb:). Sama dengan atlasSafeUrl aplikasi.
function atlasSafeUrl(url) {
  const s = String(url || '').trim();
  if (!s || /[\x00-\x1F\x7F]/.test(s)) return '';
  if (/^https?:\/\//i.test(s) || /^idb:/i.test(s)) return s;
  const head = s.slice(0, s.search(/[/?#]/) === -1 ? s.length : s.search(/[/?#]/));
  return head.includes(':') ? '' : s;
}

// Satu set ikon garis 1,5px dengan ujung siku (dari mockup), hanya di navigasi dan aksi tunggal.
const ATLAS_ICONS = {
  ringkasan: 'M2 2.75h5v5h-5zM9 2.75h5v3h-5zM9 7.75h5v5.5h-5zM2 9.75h5v3.5h-5z',
  viewer: 'M8 2.25a5.75 5.75 0 1 1 0 11.5a5.75 5.75 0 0 1 0-11.5zM2.25 8c0 1.4 2.6 2.5 5.75 2.5s5.75-1.1 5.75-2.5M8 2.25c-1.5 1.6-1.5 9.9 0 11.5',
  temuan: 'M3.25 14V2.25M3.25 2.75h9l-2 3.25 2 3.25h-9',
  tag: 'M2.25 2.25h6l5.5 5.5-6 6-5.5-5.5zM5.5 5.5h.01',
  tautan: 'M4 11.5a2 2 0 1 0 0 .01M12 4.5a2 2 0 1 0 0 .01M5.5 10l5-4.5',
  scene: 'M1.75 3.25h12.5v9.5H1.75zM1.75 10l3.5-3 3 2.5 2-1.5 4 3',
  laporan: 'M3.25 1.75h6.5l3 3v9.5h-9.5zM9.75 1.75v3h3M5.5 8.25h5M5.5 10.75h5',
  prosedur: 'M5.5 3.75h8M5.5 8h8M5.5 12.25h8M2 3.75l.9.9 1.6-1.6M2 8l.9.9 1.6-1.6M2 12.25l.9.9 1.6-1.6',
  pengguna: 'M8 2.25a2.75 2.75 0 1 1 0 5.5a2.75 2.75 0 0 1 0-5.5zM2.75 13.75c.5-2.6 2.6-4 5.25-4s4.75 1.4 5.25 4',
  pengaturan: 'M2 4.25h7M12 4.25h2M2 11.75h2M7 11.75h7M9 2.5v3.5M4 10v3.5',
  cari: 'M7 2.25a4.75 4.75 0 1 1 0 9.5a4.75 4.75 0 0 1 0-9.5zM10.5 10.5l3.25 3.25',
  tema: 'M8 2.25a5.75 5.75 0 1 0 5.75 5.75A4.25 4.25 0 0 1 8 2.25z',
  plus: 'M8 3v10M3 8h10', minus: 'M3 8h10',
  layar: 'M2.25 6V2.25H6M10 2.25h3.75V6M13.75 10v3.75H10M6 13.75H2.25V10',
  kiri: 'M10 3 5 8l5 5', kanan: 'M6 3l5 5-5 5',
  unduh: 'M8 2.25v8M4.75 7 8 10.25 11.25 7M2.75 13.25h10.5',
  refresh: 'M13 4.5A5.5 5.5 0 1 0 13.5 9M13.25 1.75v3h-3',
  tutup: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  ulang: 'M3 5.5h7.5a3 3 0 0 1 0 6H6M5.5 3 3 5.5 5.5 8',
};
// Nama prototipe diambil dari ATLAS_ICONS; nama aplikasi (mis. eye, eye-off) dari
// peta bersama icons.js. className dipakai beberapa tombol ikon di bingkai.
function atlasIcon(name, size = 16, className = '') {
  const d = (window.ATLAS_ICON_PATHS && window.ATLAS_ICON_PATHS[name]) || ATLAS_ICONS[name] || '';
  return `<svg class="icon${className ? ' ' + className : ''}" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="${d}"/></svg>`;
}

// ---------- toast ----------
// success/info hilang sendiri; error/warning menetap dengan tombol tutup (aturan version 13.0.0).
const atlasToast = (() => {
  const AUTO_MS = { success: 4500, info: 4500, warning: 0, error: 0 };
  const MAX_VISIBLE = 5;
  function container() {
    let wrap = document.getElementById('atlasToastContainer');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'atlasToastContainer'; wrap.className = 'atlas-toasts';
      wrap.setAttribute('role', 'status'); wrap.setAttribute('aria-live', 'polite');
      document.body.appendChild(wrap);
    }
    return wrap;
  }
  function dismiss(el) { if (el && el.parentNode) el.remove(); }
  function show(type, message, opts = {}) {
    const wrap = container();
    while (wrap.children.length >= MAX_VISIBLE) dismiss(wrap.firstElementChild);
    const el = document.createElement('div');
    el.className = `atlas-toast ${type}`;
    el.dataset.seq = String(window.__atlasToastSeq = (window.__atlasToastSeq || 0) + 1); // nomor urut, dipakai uji
    const msg = document.createElement('span'); msg.className = 'atlas-toast-msg'; msg.textContent = String(message ?? '');
    el.appendChild(msg);
    const ms = opts.timeout ?? AUTO_MS[type];
    if (!ms) {
      const close = document.createElement('button');
      close.type = 'button'; close.className = 'atlas-toast-close'; close.setAttribute('aria-label', 'Close message'); close.innerHTML = atlasIcon('tutup', 14);
      close.addEventListener('click', () => dismiss(el));
      el.appendChild(close);
    } else {
      setTimeout(() => dismiss(el), ms);
    }
    wrap.appendChild(el);
    return el;
  }
  return {
    show, dismiss, clear: () => { const w = document.getElementById('atlasToastContainer'); if (w) w.innerHTML = ''; },
    success: (m, o) => show('success', m, o), error: (m, o) => show('error', m, o),
    warning: (m, o) => show('warning', m, o), info: (m, o) => show('info', m, o),
    // Menampilkan pesan dari balasan controller; mengembalikan true bila sukses.
    respond(result, fallback = 'Something went wrong.') {
      if (result && result.status === 'success') { show('success', result.message || 'Success.'); return true; }
      show('error', atlasErrText(result, fallback)); return false;
    },
    connectionError: () => show('error', 'Could not connect to the server. Try again. (Code E-001)'),
  };
})();

// ---------- dialog (pengganti window.confirm / window.prompt) ----------
const atlasDialog = (() => {
  let backdrop = null, settle = null, opener = null;
  function build() {
    backdrop = document.createElement('div');
    backdrop.className = 'atlas-dialog-backdrop'; backdrop.hidden = true;
    backdrop.innerHTML = `<div class="atlas-dialog" role="dialog" aria-modal="true" aria-labelledby="atlasDialogTitle">
      <h2 id="atlasDialogTitle"></h2><p class="atlas-dialog-msg"></p>
      <div class="atlas-dialog-field" hidden><label for="atlasDialogInput"></label><input id="atlasDialogInput" class="input"><span class="err" id="atlasDialogErr" hidden></span></div>
      <div class="atlas-dialog-actions"><button type="button" class="btn" data-dialog-cancel></button><button type="button" class="btn primary" data-dialog-ok></button></div>
    </div>`;
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) finish(null); });
    backdrop.querySelector('[data-dialog-cancel]').addEventListener('click', () => finish(null));
    backdrop.querySelector('[data-dialog-ok]').addEventListener('click', () => finish(true));
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(null); return; }
      if (e.key === 'Enter' && e.target.id === 'atlasDialogInput') { e.preventDefault(); finish(true); return; }
      if (e.key === 'Tab') {
        const f = [...backdrop.querySelectorAll('button, input')].filter((x) => !x.closest('[hidden]'));
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
  }
  function finish(ok) {
    if (!backdrop || backdrop.hidden) return;
    const input = backdrop.querySelector('#atlasDialogInput');
    const isPrompt = !backdrop.querySelector('.atlas-dialog-field').hidden;
    backdrop.hidden = true;
    const s = settle; settle = null;
    if (opener && document.contains(opener)) opener.focus();
    if (s) s(isPrompt ? (ok ? input.value : null) : !!ok);
  }
  function open({ title = 'Confirm', message = '', confirmText = 'Continue', cancelText = 'Cancel', danger = false, prompt = null }) {
    if (!backdrop) build();
    if (settle) finish(null);
    opener = document.activeElement;
    backdrop.querySelector('#atlasDialogTitle').textContent = title;
    backdrop.querySelector('.atlas-dialog-msg').textContent = message;
    const field = backdrop.querySelector('.atlas-dialog-field');
    field.hidden = !prompt;
    if (prompt) {
      field.querySelector('label').textContent = prompt.label || '';
      const input = field.querySelector('input');
      input.type = prompt.type || 'text'; input.value = prompt.value || '';
    }
    const ok = backdrop.querySelector('[data-dialog-ok]');
    ok.textContent = confirmText; ok.classList.toggle('danger-fill', !!danger);
    backdrop.querySelector('[data-dialog-cancel]').textContent = cancelText;
    backdrop.hidden = false;
    (prompt ? field.querySelector('input') : backdrop.querySelector('[data-dialog-cancel]')).focus();
    return new Promise((resolve) => { settle = resolve; });
  }
  return { open, finish };
})();
const atlasConfirm = (opts) => atlasDialog.open(opts);
const atlasPrompt = (opts) => atlasDialog.open({ confirmText: 'Save', ...opts, prompt: { label: opts.label || opts.message, value: opts.value, type: opts.type } });

// Waktu lokal "YYYY-MM-DD HH:MM" dari Date, angka milidetik, atau string ISO.
function atlasLocalIso(v) {
  const d = v instanceof Date ? v : new Date(typeof v === 'number' ? v : String(v || ''));
  if (Number.isNaN(d.getTime())) return String(v || '');
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Ikon tag bawaan aplikasi (pin). Nilai data tag, bukan hiasan UI; tampil sebagai titik pelat di hotspot.
const ATLAS_TAG_ICON_DEFAULT = '\u{1F4CC}';
// Ikon tag: nilai yang tersimpan tetap emoji (data lama dan aplikasi lain membacanya),
// tetapi layar menampilkan ikon outline + nama, bukan emoji. Urutan = pilihan di formulir.
const ATLAS_TAG_ICONS = [
  ['\u{1F4CC}', 'pin', 'Pin'], ['\u2139\uFE0F', 'info', 'Information'], ['\u2B50', 'star', 'Star'],
  ['\u{1F3DB}', 'building', 'Building'], ['\u{1F333}', 'leaf', 'Tree'], ['\u{1F697}', 'car', 'Vehicle'],
  ['\u{1F3E0}', 'home', 'House'], ['\u26A0\uFE0F', 'alert', 'Warning'], ['\u{1F4F7}', 'camera', 'Camera'],
  ['\u{1F3B5}', 'music', 'Sound'], ['\u{1F4A1}', 'bulb', 'Light'], ['\u2699', 'gear', 'Machine'],
  ['\u{1F529}', 'bolt', 'Bolt'], ['\u26A1', 'lightning', 'Electrical'], ['\u{1F321}', 'thermometer', 'Temperature'],
  ['\u{1F4A7}', 'droplet', 'Water'], ['\u{1F525}', 'flame', 'Fire'], ['\u{1F9EA}', 'flask', 'Sample'],
  ['\u{1F4E1}', 'satellite', 'Antenna'], ['\u{1F6E2}', 'database', 'Oil drum'], ['\u{1F527}', 'wrench', 'Tool'],
  ['\u{1F4A8}', 'wind', 'Air or gas'], ['\u{1F3ED}', 'factory', 'Plant'], ['\u2697\uFE0F', 'flask', 'Chemical'],
];
// Nilai emoji -> { icon, label }. Nilai tak dikenal jatuh ke pin, labelnya "Other".
function atlasTagIcon(value) {
  const hit = ATLAS_TAG_ICONS.find(([v]) => v === value);
  return hit ? { icon: hit[1], label: hit[2] } : { icon: 'pin', label: 'Other' };
}

// ---------- avatar inisial (warna dari nama, sama di semua layar) ----------
function atlasAvatarHtml(username) {
  const hue = [...String(username)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  const initials = String(username).replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase();
  return `<span class="avatar" style="--h:${hue}" aria-hidden="true">${escapeHtml(initials)}</span>`;
}

// ---------- formulir: deteksi perubahan (port js/frontend/utils.js:332-355) ----------
function atlasSnapshot(root) {
  const state = {};
  if (!root) return state;
  root.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.disabled || (!el.name && !el.id)) return;
    const key = el.id || el.name;
    if (el.type === 'file') state[key] = el.dataset.prevFile || (el.files && el.files.length ? 'baru:' + el.files[0].name : '');
    else if (el.type === 'checkbox') state[key] = el.checked ? '1' : '0';
    else if (el.type === 'radio') { if (el.checked) state[el.name] = el.value; }
    else state[key] = el.value;
  });
  return state;
}
function atlasIsDirty(root, baseline) {
  const now = atlasSnapshot(root);
  return Object.keys(now).some((key) => now[key] !== (baseline || {})[key]);
}

Object.assign(window, { atlasPlural, ATLAS_TAG_ICON_DEFAULT, ATLAS_TAG_ICONS, atlasTagIcon, atlasLocalIso, atlasAvatarHtml, escapeHtml, atlasHeading, atlasFmt, atlasCsv, atlasDownload, atlasSafeUrl, atlasIcon, atlasToast, atlasDialog, atlasConfirm, atlasPrompt, atlasSnapshot, atlasIsDirty, atlasErrCode, atlasErrText, atlasItemErr });

// Label jenis temuan = nilai database (bahasa Inggris sesuai CHECK constraint).
const ATLAS_OBS_TYPE_LABEL = {
  'Asset Integrity Issue': 'Asset Integrity Issue', Scaffolding: 'Scaffolding', 'Access Control': 'Access Control', 'Safety Hazard': 'Safety Hazard',
  Environmental: 'Environmental', Corrosion: 'Corrosion', 'Leak / Spill': 'Leak / Spill', 'Equipment Damage': 'Equipment Damage',
  Housekeeping: 'Housekeeping', 'Work Permit': 'Work Permit', Other: 'Other',
};
const ATLAS_OBS_TYPE_ICON = {
  'Asset Integrity Issue': 'bolt', Scaffolding: 'scaffold', 'Access Control': 'fence', 'Safety Hazard': 'alert',
  Environmental: 'leaf', Corrosion: 'flask', 'Leak / Spill': 'droplet', 'Equipment Damage': 'wrench',
  Housekeeping: 'sparkle', 'Work Permit': 'permit', Other: 'clipboard',
};
// Kunci pendek status temuan untuk atribut data-status (warna biru/kuning/hijau).
const ATLAS_STATUS_KEY = { Open: 'open', 'In Progress': 'progress', Closed: 'closed' };
function atlasObsTypeHtml(type, size = 13) {
  const icon = ATLAS_OBS_TYPE_ICON[type] || 'clipboard';
  return `<span class="obs-type" data-obs-icon="${icon}">${atlasIcon(icon, size)}${escapeHtml(ATLAS_OBS_TYPE_LABEL[type] || type || '-')}</span>`;
}

// ---------- dropdown berikon ----------
// Pengganti <select> ketika opsinya perlu ikon (mis. jenis temuan). options = [[nilai, label, namaIkon]];
// namaIkon kosong berarti opsi tanpa ikon. Nilai terpilih disimpan di input tersembunyi ber-id `id`
// supaya atlasSnapshot, EF.values, dan EF.restore tetap membacanya seperti isian biasa.
function atlasIselectFace(icon, label) {
  return icon ? `<span class="obs-type" data-obs-icon="${escapeHtml(icon)}">${atlasIcon(icon, 13)}${escapeHtml(label)}</span>` : escapeHtml(label);
}
function atlasIconSelectHtml(id, options, value, opt = {}) {
  const cls = opt.className || 'input sm';
  const attrs = opt.listLabel ? ` aria-label="${escapeHtml(opt.listLabel)}"` : '';
  const pick = options.find((o) => o[0] === value) || options[0];
  const li = ([v, label, icon]) => `<li role="option" data-value="${escapeHtml(v)}" data-label="${escapeHtml(label)}" data-icon="${escapeHtml(icon || '')}" aria-selected="${v === pick[0]}" tabindex="-1">${atlasIselectFace(icon, label)}</li>`;
  return `<div class="iselect" data-iselect>
    <input type="hidden" id="${escapeHtml(id)}" value="${escapeHtml(pick[0])}">
    <button type="button" class="${cls} iselect-btn" id="${escapeHtml(id)}-btn" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${escapeHtml(id)}-list"${attrs}>
      <span class="iselect-face">${atlasIselectFace(pick[2], pick[1])}</span>${atlasIcon('chevron-down', 14, 'iselect-chev')}</button>
    <ul class="iselect-menu" id="${escapeHtml(id)}-list" role="listbox"${attrs} tabindex="-1" hidden>${options.map(li).join('')}</ul>
  </div>`;
}
function atlasSyncIconSelect(wrap) {
  const input = wrap && wrap.querySelector('input[type="hidden"]');
  const face = wrap && wrap.querySelector('.iselect-face');
  if (!input || !face) return;
  const list = [...wrap.querySelectorAll('.iselect-menu [role="option"]')];
  const pick = list.find((o) => o.dataset.value === input.value) || list[0];
  if (!pick) return;
  face.innerHTML = atlasIselectFace(pick.dataset.icon, pick.dataset.label || '');
  list.forEach((o) => o.setAttribute('aria-selected', o === pick ? 'true' : 'false'));
}
function atlasSyncIconSelects(root = document) {
  root.querySelectorAll('[data-iselect]').forEach(atlasSyncIconSelect);
}
let atlasIconSelectOpen = null;
function atlasWireIconSelects(root = document) {
  root.querySelectorAll('[data-iselect]').forEach((wrap) => {
    if (wrap.dataset.wired) return;
    wrap.dataset.wired = '1';
    const input = wrap.querySelector('input[type="hidden"]');
    const btn = wrap.querySelector('.iselect-btn');
    const menu = wrap.querySelector('.iselect-menu');
    const opts = () => [...menu.querySelectorAll('[role="option"]')];
    const api = {
      wrap, menu,
      close(focusBtn = false) {
        if (menu.hidden) return;
        menu.hidden = true;
        wrap.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        if (atlasIconSelectOpen === api) atlasIconSelectOpen = null;
        if (focusBtn) btn.focus();
      },
    };
    function place() {
      const r = btn.getBoundingClientRect();
      menu.style.left = `${r.left}px`;
      menu.style.width = `${r.width}px`;
      menu.style.top = '';
      menu.style.bottom = '';
      menu.hidden = false;
      const below = window.innerHeight - r.bottom - 8;
      const above = r.top - 8;
      const up = r.bottom + menu.offsetHeight + 8 > window.innerHeight && above > below;
      menu.style.maxHeight = `${Math.min(400, Math.max(120, Math.floor(up ? above : below)))}px`;
      if (up) menu.style.bottom = `${window.innerHeight - r.top + 4}px`;
      else menu.style.top = `${r.bottom + 4}px`;
    }
    function open(at) {
      if (atlasIconSelectOpen && atlasIconSelectOpen !== api) atlasIconSelectOpen.close(false);
      atlasIconSelectOpen = api;
      wrap.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
      place();
      const list = opts();
      if (!list.length) return;
      const i = typeof at === 'number' ? (at + list.length) % list.length : list.findIndex((o) => o.dataset.value === input.value);
      const el = list[i < 0 ? 0 : i] || list[0];
      el.focus();
      el.scrollIntoView({ block: 'nearest' });
    }
    function choose(v) {
      if (input.value !== v) {
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      atlasSyncIconSelect(wrap);
      api.close(true);
    }
    btn.addEventListener('click', () => { if (menu.hidden) open(); else api.close(true); });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const list = opts();
        const cur = list.findIndex((o) => o.dataset.value === input.value);
        open(e.key === 'ArrowUp' ? (cur < 0 ? list.length - 1 : cur - 1) : cur + 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        if (menu.hidden) open();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        api.close(true);
      }
    });
    menu.addEventListener('keydown', (e) => {
      const list = opts();
      const i = list.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        if (!list.length) return;
        const next = i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        list[next].focus();
        list[next].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        e.stopPropagation();
        if (!list.length) return;
        const end = e.key === 'Home' ? list[0] : list[list.length - 1];
        end.focus();
        end.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        if (i >= 0) choose(list[i].dataset.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        api.close(true);
      } else if (e.key === 'Tab') {
        api.close(false);
      }
    });
    menu.addEventListener('click', (e) => {
      const li = e.target.closest('[role="option"]');
      if (li) choose(li.dataset.value);
    });
    input.addEventListener('input', () => atlasSyncIconSelect(wrap));
    input.addEventListener('change', () => atlasSyncIconSelect(wrap));
    atlasSyncIconSelect(wrap);
  });
}
document.addEventListener('pointerdown', (e) => {
  if (atlasIconSelectOpen && !atlasIconSelectOpen.wrap.contains(e.target)) atlasIconSelectOpen.close(false);
});
document.addEventListener('scroll', (e) => {
  if (atlasIconSelectOpen && e.target !== atlasIconSelectOpen.menu) atlasIconSelectOpen.close(false);
}, true);
window.addEventListener('resize', () => { if (atlasIconSelectOpen) atlasIconSelectOpen.close(false); });
const ATLAS_IS_VIDEO = (p) => /\.(mp4|webm|mov|m4v)$/i.test(String(p));

// ---------- lightbox lampiran (foto/video) ----------
const atlasLightbox = (() => {
  let box = null, list = [], idx = 0, opener = null;
  function build() {
    box = document.createElement('div');
    box.className = 'atlas-lightbox'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Observation attachment');
    box.innerHTML = `<div class="lb-stage"><img alt="Observation attachment" hidden><video controls hidden></video></div>
      <div class="lb-bar"><button type="button" class="btn sm" data-lb="prev">${atlasIcon('kiri', 14)}Previous</button><span class="lb-count"></span>
      <button type="button" class="btn sm" data-lb="next">Next${atlasIcon('kanan', 14)}</button><button type="button" class="btn sm primary" data-lb="close">Close</button></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lb]');
      if (b) { if (b.dataset.lb === 'close') close(); else show(idx + (b.dataset.lb === 'next' ? 1 : -1)); }
      else if (e.target === box) close();
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'ArrowRight') show(idx + 1);
      if (e.key === 'ArrowLeft') show(idx - 1);
    });
  }
  async function show(i) {
    idx = (i + list.length) % list.length;
    const img = box.querySelector('img'), vid = box.querySelector('video');
    const url = await atlasFileUrl(list[idx]);
    const video = ATLAS_IS_VIDEO(list[idx]);
    img.hidden = video; vid.hidden = !video;
    if (video) { vid.src = url; img.removeAttribute('src'); } else { img.src = url; vid.pause(); vid.removeAttribute('src'); }
    box.querySelector('.lb-count').textContent = `${idx + 1} of ${list.length}`;
    box.querySelectorAll('[data-lb="prev"],[data-lb="next"]').forEach((b) => { b.hidden = list.length < 2; });
  }
  function close() {
    if (!box || box.hidden) return;
    box.hidden = true; box.querySelector('video').pause();
    if (opener && document.contains(opener)) opener.focus();
  }
  return {
    open(paths, start = 0) {
      if (!box) build();
      list = paths.slice(); opener = document.activeElement;
      box.hidden = false; show(start);
      box.querySelector('[data-lb="close"]').focus();
    },
    close,
  };
})();
Object.assign(window, { ATLAS_OBS_TYPE_LABEL, ATLAS_OBS_TYPE_ICON, ATLAS_STATUS_KEY, atlasObsTypeHtml, atlasIconSelectHtml, atlasWireIconSelects, atlasSyncIconSelect, atlasSyncIconSelects, ATLAS_IS_VIDEO, atlasLightbox });

// ------------------------------------------------------------------
// Palet dokumen laporan (Hallmark/Console).
//
// Floor 48 minta semua warna lewat token di :root. Berkas ini DIKECUALIKAN
// dengan sengaja: isinya bukan UI aplikasi, melainkan badan dokumen yang
// dikirim sebagai email dan dicetak jadi PDF. Klien email (Outlook, Gmail)
// dan perender PDF tidak mendukung custom property, jadi nilainya harus
// mentah. Supaya tetap satu sumber, semuanya dikumpulkan di sini dan
// disetel mengikuti tema terang aplikasi — dokumen tercetak selalu di atas
// kertas putih, jadi tidak ada versi gelapnya.
// ------------------------------------------------------------------
const ATLAS_RP_INK = {
  // Nilai hex dari token Furrow tema terang (PDF/email tidak bisa membaca var CSS).
  // Pasangan teks/latar dicek minimal 4.5:1, termasuk badge 11px.
  text:    '#14110f',   // --ink
  meta:    '#3b3734',   // --ink-soft
  faint:   '#5a544f',   // --ink-faint
  line:    '#d8d4cb',   // --border
  head:    '#ebe6db',   // --surface-alt, kepala tabel
  zebra:   '#f9f6f1',   // baris selang-seling
  sheet:   '#ffffff',   // kertas cetak
  brand:   '#245877',   // --brand, warna instrumen (7.67:1 di putih)
  brandBg: '#dceaf4',   // --brand-tint (brand di atasnya 6.25:1)
  amber:   '#b53900',   // --amber-line, warna aksi manusia sebagai teks
  amberBg: '#ffdcc8',   // --amber-tint (amber di atasnya 4.60:1)
  ok:      '#1d6835',   // --success
  okBg:    '#d6f0da',   // --success-tint
  bad:     '#ac2722',   // --danger
  badBg:   '#ffe4e0',   // --danger-tint
};

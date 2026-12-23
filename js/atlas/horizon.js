// ==========================================
// PITA CAKRAWALA 360°: tick derajat, arah mata angin, sektor pandang, dan tanda tag / temuan / tautan /
// langkah prosedur pada yaw-nya. Dengan north_offset posisi = arah kompas (atlasHeading); tanpa itu
// posisi = yaw mentah dan label U/T/S/B disembunyikan.
// atlasHorizon(el, opts) -> { update(partialOpts) }
// ==========================================
const atlasHorizonInstances = new WeakMap();
function atlasHorizon(el, opts) {
  const existing = atlasHorizonInstances.get(el);
  if (existing) { existing.update(opts); return existing; }
  let o = { marks: [], fov: null, northOffset: null, dark: false, big: false, onPick: null, ...opts };
  const n360 = (v) => ((v % 360) + 360) % 360;
  const hasNorth = () => o.northOffset !== null && o.northOffset !== undefined && o.northOffset !== '';
  const deg = (yaw) => (hasNorth() ? atlasHeading(yaw, o.northOffset) : n360(yaw));
  const pct = (yaw) => deg(yaw) / 360 * 100;

  function ticks() {
    let s = '';
    for (let d = 0; d < 360; d += 15) { const h = d % 90 === 0 ? 7 : d % 45 === 0 ? 5 : 3; s += `<line x1="${d}" x2="${d}" y1="${10 - h}" y2="10"/>`; }
    return `<svg class="hz-ticks" viewBox="0 0 360 10" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
  }
  function fovHtml() {
    if (!o.fov) return '';
    const start = n360(deg(o.fov.yaw) - o.fov.width / 2), end = start + o.fov.width;
    const parts = end <= 360 ? [[start, o.fov.width]] : [[start, 360 - start], [0, end - 360]];
    return parts.map(([s, w]) => `<span class="hz-fov" style="left:${s / 3.6}%;width:${w / 3.6}%"></span>`).join('');
  }
  // Lebar pita dalam piksel; dipakai untuk menghitung jarak aman antarlabel (dulu ambang tetap 7%,
  // sehingga label bertumpuk di pita sempit). Huruf label mono 13px: sekitar 7.8px per karakter.
  const widthPx = () => el.clientWidth || el.getBoundingClientRect().width || 600;
  // Lebar hanya diukur bila ada label/nomor langkah yang posisinya bergantung pada lebar, dan memakai
  // lebar terakhir dari ResizeObserver bila ada (dibaca setelah tata letak selesai). Membaca clientWidth
  // tepat setelah DOM diubah memaksa tata letak ulang di tengah render scene.
  let knownW = 0;
  const LAB_ROWS = 3, CHAR_PX = 7.8, LAB_GAP_PX = 10, STEP_PX = 26;
  function marksHtml() {
    let measured = null;
    const width = () => (measured === null ? (measured = knownW || widthPx()) : measured);
    const rowEnds = [];   // ujung kanan (dalam %) label terakhir per baris
    let labRows = 0;
    const tags = o.marks.filter((m) => m.kind === 'tag').map((m) => ({ ...m, x: pct(m.yaw) })).sort((a, b) => a.x - b.x).map((m) => {
      let lab = '';
      if (o.big && m.label) {
        const half = ((String(m.label).length * CHAR_PX + LAB_GAP_PX) / width() * 100) / 2;
        const edge = m.x - half < 0 ? ' at-left' : m.x + half > 100 ? ' at-right' : '';
        const left = edge === ' at-left' ? m.x : edge === ' at-right' ? m.x - half * 2 : m.x - half;
        let row = -1;
        for (let r = 0; r < LAB_ROWS; r++) { if (rowEnds[r] === undefined || left > rowEnds[r]) { row = r; break; } }
        // Tidak ada baris yang muat: label dilewati, tick tetap ada dan namanya ada di title.
        if (row !== -1) {
          rowEnds[row] = left + half * 2;
          labRows = Math.max(labRows, row + 1);
          lab = `<span class="hz-lab r${row}${edge}">${escapeHtml(m.label)}</span>`;
        }
      }
      return `<span class="hz-tag" style="left:${m.x}%" title="${escapeHtml(m.label || '')}">${lab}</span>`;
    }).join('');
    const obs = o.marks.filter((m) => m.kind === 'obs').map((m) => `<span class="hz-obs" data-status="${escapeHtml(m.status || '')}" style="left:${pct(m.yaw)}%" title="${escapeHtml(m.label || '')}"></span>`).join('');
    const links = o.marks.filter((m) => m.kind === 'link').map((m) => `<span class="hz-link" style="left:${pct(m.yaw)}%" title="${escapeHtml(m.label || '')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 7 5 3l3.5 4"/></svg></span>`).join('');
    // Nomor langkah yang berdekatan naik ke baris berikutnya supaya tidak bertumpuk.
    const rowEnd = [];
    const steps = o.marks.filter((m) => m.kind === 'step').map((m) => ({ ...m, x: pct(m.yaw) })).sort((a, b) => a.x - b.x).map((m) => {
      const gap = STEP_PX / width() * 100;
      let row = rowEnd.findIndex((e) => m.x - e > gap); if (row === -1) { row = rowEnd.length; rowEnd.push(m.x); } else rowEnd[row] = m.x;
      return `<span class="hz-step" style="left:${m.x}%;bottom:${12 + row * 22}px">${escapeHtml(m.label)}</span>`;
    }).join('');
    return { html: tags + obs + links + steps, stepRows: rowEnd.length, labRows, width: measured };
  }
  function render() {
    const m = marksHtml();
    el.className = `hz${o.big ? ' big' : ''}${o.dark ? ' dark' : ''}${o.onPick ? ' pickable' : ''}`;
    // Pita besar (Viewer) berlajur: huruf arah di bawah garis dasar (16px), tanda di atasnya (16px), lalu satu baris
    // label 16px per baris yang terpakai. Tinggi mengikuti jumlah baris label supaya tidak ada ruang kosong.
    el.style.height = o.big ? `${32 + Math.max(1, m.labRows) * 16 + 2}px`
      : m.stepRows > 1 ? `${38 + m.stepRows * 22}px` : m.labRows > 2 ? `${30 + m.labRows * 14}px` : '';
    // null = keluaran tidak bergantung pada lebar, jadi perubahan ukuran tidak perlu render ulang.
    lastW = m.width;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', o.label || '360-degree horizon');
    const cards = hasNorth() ? [['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([c, d]) => `<span class="hz-card" style="left:${d / 3.6}%${d === 0 ? ';transform:none' : ''}">${c}</span>`).join('') : (o.big ? '<span class="hz-nonorth">North direction not set</span>' : '');
    el.innerHTML = `<span class="hz-fovs">${fovHtml()}</span>${ticks()}${o.big ? cards : ''}${m.html}`;
  }
  const onClick = (e) => {
    if (!o.onPick) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const d = Math.max(0, Math.min(359.9, (e.clientX - r.left) / r.width * 360));
    let yaw = hasNorth() ? d - Number(o.northOffset) : d;
    yaw = n360(yaw); if (yaw > 180) yaw -= 360;
    o.onPick(yaw);
  };
  el.addEventListener('click', onClick);
  let lastW = null;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    knownW = widthPx();
    if (lastW !== null && Math.abs(knownW - lastW) > 24) render();
  }) : null;
  if (ro) ro.observe(el);
  render();
  const instance = {
    update(next) {
      const onlyFov = next && Object.keys(next).length === 1 && 'fov' in next;
      o = { ...o, ...next };
      if (onlyFov) { const f = el.querySelector('.hz-fovs'); if (f) { f.innerHTML = fovHtml(); return; } }
      render();
    },
    destroy() {
      el.removeEventListener('click', onClick);
      if (ro) ro.disconnect();
      if (atlasHorizonInstances.get(el) === instance) atlasHorizonInstances.delete(el);
    },
  };
  atlasHorizonInstances.set(el, instance);
  return instance;
}
window.atlasHorizon = atlasHorizon;

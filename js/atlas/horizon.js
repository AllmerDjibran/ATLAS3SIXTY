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
  function marksHtml() {
    const lastX = [-99, -99];
    const tags = o.marks.filter((m) => m.kind === 'tag').map((m) => ({ ...m, x: pct(m.yaw) })).sort((a, b) => a.x - b.x).map((m) => {
      let lab = '';
      if (o.big && m.label) {
        const row = m.x - lastX[0] > 7 ? 0 : m.x - lastX[1] > 7 ? 1 : 0;
        lastX[row] = m.x;
        const edge = m.x < 4 ? ' at-left' : m.x > 96 ? ' at-right' : '';
        lab = `<span class="hz-lab r${row}${edge}">${escapeHtml(m.label)}</span>`;
      }
      return `<span class="hz-tag" style="left:${m.x}%" title="${escapeHtml(m.label || '')}">${lab}</span>`;
    }).join('');
    const obs = o.marks.filter((m) => m.kind === 'obs').map((m) => `<span class="hz-obs" data-status="${escapeHtml(m.status || '')}" style="left:${pct(m.yaw)}%" title="${escapeHtml(m.label || '')}"></span>`).join('');
    const links = o.marks.filter((m) => m.kind === 'link').map((m) => `<span class="hz-link" style="left:${pct(m.yaw)}%" title="${escapeHtml(m.label || '')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 7 5 3l3.5 4"/></svg></span>`).join('');
    // Nomor langkah yang berdekatan naik ke baris berikutnya supaya tidak bertumpuk.
    const rowEnd = [];
    const steps = o.marks.filter((m) => m.kind === 'step').map((m) => ({ ...m, x: pct(m.yaw) })).sort((a, b) => a.x - b.x).map((m) => {
      let row = rowEnd.findIndex((e) => m.x - e > 2.4); if (row === -1) { row = rowEnd.length; rowEnd.push(m.x); } else rowEnd[row] = m.x;
      return `<span class="hz-step" style="left:${m.x}%;bottom:${12 + row * 22}px">${escapeHtml(m.label)}</span>`;
    }).join('');
    return { html: tags + obs + links + steps, stepRows: rowEnd.length };
  }
  function render() {
    const m = marksHtml();
    el.className = `hz${o.big ? ' big' : ''}${o.dark ? ' dark' : ''}${o.onPick ? ' pickable' : ''}`;
    el.style.height = m.stepRows > 1 ? `${38 + m.stepRows * 22}px` : '';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', o.label || 'Cakrawala 360 derajat');
    const cards = hasNorth() ? [['U', 0], ['T', 90], ['S', 180], ['B', 270]].map(([c, d]) => `<span class="hz-card" style="left:${d / 3.6}%${d === 0 ? ';transform:none' : ''}">${c}</span>`).join('') : (o.big ? '<span class="hz-nonorth">Arah utara belum diatur</span>' : '');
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
      if (atlasHorizonInstances.get(el) === instance) atlasHorizonInstances.delete(el);
    },
  };
  atlasHorizonInstances.set(el, instance);
  return instance;
}
window.atlasHorizon = atlasHorizon;

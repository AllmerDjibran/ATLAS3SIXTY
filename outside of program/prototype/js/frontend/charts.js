// ==========================================
// GRAFIK RINGKASAN (setara dashRingChart dan dashBarChart di dashboard.js aplikasi), gaya baru:
// tanpa emoji, warna hanya dari token CSS. Keduanya mengembalikan string HTML; semua nama di-escape.
// atlasRing(items, colors, { label, names }) -> cincin + legenda "nilai (persen)"
// atlasBars(items, { empty }) -> daftar batang horizontal (kelas bar-rows)
// ==========================================
function atlasRing(items, colors = {}, { label = '', names = {} } = {}) {
  const total = items.reduce((a, i) => a + i.value, 0);
  if (!total) return '<p class="muted chart-empty">Belum ada data.</p>';
  const R = 44, C = 2 * Math.PI * R;
  const color = (n) => colors[n] || 'var(--chart-mark)';
  let off = 0;
  const segs = items.filter((i) => i.value > 0).map((i) => {
    const len = i.value / total * C;
    const seg = `<circle cx="56" cy="56" r="${R}" fill="none" stroke="${color(i.name)}" stroke-width="14" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 56 56)"/>`;
    off += len;
    return seg;
  }).join('');
  const legend = items.map((i) => `<li><i style="background:${color(i.name)}"></i><span>${escapeHtml(names[i.name] || i.name)}</span><span class="num">${i.value} <span class="muted">(${Math.round(i.value / total * 100)}%)</span></span></li>`).join('');
  return `<div class="ring"><svg viewBox="0 0 112 112" role="img" aria-label="${escapeHtml(label)}, total ${total}">
    <circle cx="56" cy="56" r="${R}" fill="none" stroke="var(--chart-track)" stroke-width="14"/>${segs}
    <text x="56" y="62" text-anchor="middle" class="ring-total">${total}</text></svg><ul class="ring-legend">${legend}</ul></div>`;
}

function atlasBars(items, { empty = 'Belum ada data.' } = {}) {
  if (!items.length) return `<p class="muted chart-empty">${escapeHtml(empty)}</p>`;
  const max = Math.max(1, ...items.map((i) => i.value));
  return `<ul class="bar-rows">${items.map((i) => `<li><span class="bl" title="${escapeHtml(i.name)}">${escapeHtml(i.name)}</span><span class="num">${i.value}</span><span class="bt" aria-hidden="true"><i style="width:${(i.value / max * 100).toFixed(1)}%"></i></span></li>`).join('')}</ul>`;
}

Object.assign(window, { atlasRing, atlasBars });

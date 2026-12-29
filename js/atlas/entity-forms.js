// ==========================================
// FORMULIR TAG, TEMUAN, DAN TAUTAN SCENE yang dipakai bersama oleh Viewer (viewer-edit.js) dan layar Scene
// (scene-page.js). Isi field, data yang dikirim ke controller, unggahan datasheet/lampiran, dan hapus
// ada di sini supaya kedua layar memakai aturan yang sama. Setara formulir Tag, Observation, dan Nav Link
// di partials/configPage.php aplikasi.
// ==========================================
(() => {
  const TAG_FIELDS = ['label', 'description', 'equipment_id', 'manufacturer', 'model', 'spec', 'location', 'install_date', 'datasheet_url', 'pi_tag', 'pi_unit', 'pi_var_name', 'pi_stale_minutes', 'link', 'icon'];
  // Pilihan ikon tag, sama dengan TAG_ICON_OPTIONS di tag-management.js aplikasi (urutan sama). Nilai data
  // yang dipilih pengguna, bukan hiasan UI.
  // Nilai ikon tag (emoji tersimpan di DB); tampilannya lewat atlasTagIcon(), bukan emoji.
  const TAG_ICONS = ATLAS_TAG_ICONS.map(([v]) => v);
  const SYMBOLS = ATLAS_LINK_SYMBOLS;
  const NOUN = { tag: 'tag', obs: 'observation', link: 'link' };
  const OBS_STATUSES = ['Open', 'In Progress', 'Closed'];
  const r1 = (v) => Math.round(Number(v) * 10) / 10;
  const hasPos = (pos) => !!pos && pos.pitch !== null && pos.pitch !== undefined && pos.pitch !== '' && pos.yaw !== null && pos.yaw !== undefined && pos.yaw !== '';
  const posText = (pos) => (hasPos(pos) ? `Position pitch ${r1(pos.pitch)}°, yaw ${r1(pos.yaw)}°` : 'Not set yet');
  const field = (id, label, value, attrs = '') => `<div class="field"><label for="${id}">${label}</label><input class="input sm" id="${id}" value="${escapeHtml(value ?? '')}" ${attrs}></div>`;

  // ---------- data yang dikirim ke controller ----------
  const tagData = (t, sceneId, over = {}) => {
    const f = { tag_id: t ? String(t.id) : '', scene_id: String(sceneId), pitch: String(t ? t.pitch : ''), yaw: String(t ? t.yaw : '') };
    TAG_FIELDS.forEach((k) => { f[k] = t && t[k] !== null && t[k] !== undefined ? String(t[k]) : ''; });
    return { ...f, ...over };
  };
  const obsData = (o, sceneId, over = {}) => ({
    action: 'save', id: o ? String(o.id) : '', scene_id: String(sceneId), title: o ? o.title : '', description: o ? o.description || '' : '',
    pitch: String(o ? o.pitch : ''), yaw: String(o ? o.yaw : ''), status: o ? o.status : 'Open', type: o ? o.type : 'Other', pic: o ? o.pic || '' : '', due_date: o ? o.due_date || '' : '',
    found_at: o ? o.found_at || '' : '', ...over,
  });
  const linkData = (l, sceneId, over = {}) => ({
    nav_link_id: l ? String(l.id) : '', scene_id: String(sceneId), target_scene_id: l ? String(l.target_scene_id) : '', label: l ? l.label || '' : '',
    symbol: l ? l.symbol || 'up' : 'up', pitch: String(l ? l.pitch : ''), yaw: String(l ? l.yaw : ''),
    target_pitch: l && l.target_pitch !== null ? String(l.target_pitch) : '', target_yaw: l && l.target_yaw !== null ? String(l.target_yaw) : '', ...over,
  });

  // ---------- isi formulir ----------
  function tagFields(t) {
    return `${field('tf-label', 'Tag number <span class="req" aria-hidden="true">*</span>', t ? t.label : '', 'required maxlength="200" autocomplete="off"')}
        <div class="form-grid"><div class="field"><label for="tf-icon">Icon</label><select class="input" id="tf-icon">${TAG_ICONS.map((i) => `<option value="${i}" data-icon="${atlasTagIcon(i).icon}" ${(t && t.icon ? t.icon : ATLAS_TAG_ICON_DEFAULT) === i ? 'selected' : ''}>${atlasTagIcon(i).label}</option>`).join('')}</select></div>
          ${field('tf-link', 'Link', t ? t.link : '', 'inputmode="url" placeholder="https://…"')}</div>
        <div class="field"><label for="tf-description">Description</label><textarea class="input" id="tf-description" rows="2">${escapeHtml(t ? t.description || '' : '')}</textarea></div>
        <div class="form-grid">${field('tf-equipment_id', 'Equipment ID', t ? t.equipment_id : '')}${field('tf-install_date', 'Install date', t ? t.install_date : '', 'type="date"')}
          ${field('tf-manufacturer', 'Manufacturer', t ? t.manufacturer : '')}${field('tf-model', 'Model', t ? t.model : '')}
          ${field('tf-spec', 'Specification', t ? t.spec : '')}${field('tf-location', 'Location', t ? t.location : '')}
          ${field('tf-pi_tag', 'PI point', t ? t.pi_tag : '', 'placeholder="e.g. CDU.PI1011.PV"')}${field('tf-pi_unit', 'PI unit', t ? t.pi_unit : '')}
          ${field('tf-pi_var_name', 'PI variable name', t ? t.pi_var_name : '')}
          <div class="field"><label for="tf-pi_stale_minutes">PI stale limit (minutes)</label><input class="input" id="tf-pi_stale_minutes" inputmode="numeric" value="${escapeHtml(t && t.pi_stale_minutes !== null && t.pi_stale_minutes !== undefined ? String(t.pi_stale_minutes) : '')}" aria-describedby="tf-stale-h"><span class="hint" id="tf-stale-h">Leave empty to use the default limit from Settings.</span></div></div>
        ${field('tf-datasheet_url', 'URL datasheet', t && t.datasheet_url && !String(t.datasheet_url).startsWith('idb:') ? t.datasheet_url : '', 'inputmode="url" placeholder="https://…"')}
        <div class="field"><label for="tf-ds-file">Datasheet (PDF)</label><input type="file" id="tf-ds-file" accept="application/pdf,.pdf" class="input sm" aria-describedby="tf-ds-h">
          <span class="hint" id="tf-ds-h">${t && t.datasheet_url ? 'A datasheet already exists. Choose a file to replace it.' : 'Up to 20 MB.'} If both a URL and a file are given, the file is used.</span></div>`;
  }
  // Sekarang dalam format <input type="datetime-local"> (jam lokal, tanpa detik).
  const localInputNow = () => { const d = AtlasClock.now(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  function obsFields(o) {
    const now = localInputNow();
    const types = Object.keys(ATLAS_OBS_TYPE_LABEL).map((x) => [x, ATLAS_OBS_TYPE_LABEL[x], ATLAS_OBS_TYPE_ICON[x]]);
    return `${field('of-title', 'Title <span class="req" aria-hidden="true">*</span>', o ? o.title : '', 'required maxlength="200" autocomplete="off"')}
        <div class="form-grid">
          <div class="field"><label for="of-type">Type</label><select class="input sm" id="of-type" data-icon-tone="obs">${types.map(([v, l, ic]) => `<option value="${v}" data-icon="${ic}" ${(o ? o.type : 'Other') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label for="of-status">Status</label><select class="input sm" id="of-status">${OBS_STATUSES.map((x) => `<option value="${x}" ${(o ? o.status : 'Open') === x ? 'selected' : ''}>${atlasStatusLabel[x]}</option>`).join('')}</select></div>
          ${field('of-pic', 'PIC', o ? o.pic : '', 'maxlength="100"')}${field('of-due', 'Due date', o ? o.due_date : '', 'type="date"')}
          <div class="field full"><label for="of-found">Found</label><input class="input sm" type="datetime-local" id="of-found" value="${escapeHtml(o ? atlasUtcToLocalInput(o.found_at) : now)}" max="${now}" aria-describedby="of-found-h">
            <span class="hint" id="of-found-h">When the problem was found. Defaults to now.</span></div>
        </div>
        <div class="field"><label for="of-description">Description</label><textarea class="input" id="of-description" rows="3" maxlength="5000">${escapeHtml(o ? o.description || '' : '')}</textarea></div>
        <div class="field"><label for="of-media">Photo or video attachments</label><input type="file" id="of-media" class="input sm" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.m4v" multiple aria-describedby="of-media-h">
          <span class="hint" id="of-media-h">Photos JPG/PNG/WEBP up to 8 MB, videos MP4/WEBM/MOV up to 25 MB, at most 5.</span>
          <div class="att-list" id="of-att"></div></div>`;
  }
  // d = linkData(...); others = scene tujuan yang boleh dipilih; arrivalBtn = tombol pengatur pandangan saat tiba.
  function linkFields(d, others, arrivalBtn) {
    return `<div class="field"><label for="lf-target">Target scene <span class="req" aria-hidden="true">*</span></label><select class="input sm" id="lf-target" required aria-required="true"><option value="">Choose scene</option>${others.map((s) => `<option value="${s.id}" ${String(d.target_scene_id) === String(s.id) ? 'selected' : ''}>${escapeHtml(s.scene_id)}  ${escapeHtml(s.title)}</option>`).join('')}</select></div>
        ${field('lf-label', 'Arrow label', d.label, 'maxlength="200" autocomplete="off" placeholder="e.g. To column T-101"')}
        <div class="field"><label for="lf-symbol">Arrow direction</label><select class="input sm" id="lf-symbol">${SYMBOLS.map(([v, t]) => `<option value="${v}" data-icon="arrow-${v}" ${d.symbol === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <fieldset class="arrival"><legend>View on arrival</legend>
          <div class="form-grid">${field('lf-tyaw', 'Yaw', d.target_yaw, 'inputmode="decimal"')}${field('lf-tpitch', 'Pitch', d.target_pitch, 'inputmode="decimal"')}</div>
          ${arrivalBtn}</fieldset>`;
  }

  // ---------- perilaku formulir ----------
  // Memilih scene tujuan mengisi pandangan saat tiba dengan pandangan awal scene itu bila masih kosong.
  function wireLinkTarget(form, scenes) {
    form.querySelector('#lf-target').addEventListener('change', (e) => {
      const t = scenes.find((s) => String(s.id) === e.target.value);
      if (t && !form.querySelector('#lf-tyaw').value) { form.querySelector('#lf-tyaw').value = Math.round(t.default_yaw ?? 0); form.querySelector('#lf-tpitch').value = Math.round(t.default_pitch ?? 0); }
    });
  }
  const collectLink = (form, d) => ({ ...d, target_scene_id: form.querySelector('#lf-target').value, label: form.querySelector('#lf-label').value, symbol: form.querySelector('#lf-symbol').value, target_yaw: form.querySelector('#lf-tyaw').value, target_pitch: form.querySelector('#lf-tpitch').value });

  // Daftar lampiran temuan: media (array path) diubah langsung; onChange dipanggil setiap ada perubahan.
  function wireObsMedia(form, media, onChange = () => {}) {
    const list = form.querySelector('#of-att');
    async function draw() {
      list.innerHTML = media.map((p, i) => `<span class="att">${ATLAS_IS_VIDEO(p) ? '<span class="att-video">Video</span>' : `<img data-src="${escapeHtml(p)}" alt="Attachment ${i + 1}">`}<button type="button" class="att-x" data-rm="${i}" aria-label="Remove attachment ${i + 1}">${atlasIcon('tutup', 12)}</button></span>`).join('');
      list.querySelectorAll('img[data-src]').forEach(async (img) => { img.src = await atlasFileUrl(img.dataset.src); });
      list.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { media.splice(Number(b.dataset.rm), 1); onChange(); draw(); }));
    }
    form.querySelector('#of-media').addEventListener('change', async (e) => {
      for (const file of [...e.target.files]) {
        if (media.length >= 5) { atlasToast.error('At most 5 media per observation. (Code E-008)'); break; }
        const up = await atlasApi('observationController.php', { method: 'POST', form: { action: 'upload_media' }, files: { file } });
        if (up.status !== 'success') { atlasToast.error(atlasErrText(up)); continue; }
        media.push(up.path); onChange();
      }
      e.target.value = '';
      draw();
    });
    draw();
  }

  // ---------- simpan & hapus (mengembalikan balasan controller) ----------
  // Balasan dengan upload:true berarti unggahan file gagal; pesan cukup ditampilkan di formulir.
  async function saveTag(form, t, sceneId, pos) {
    // Urutan datasheet: file baru, lalu URL yang diisi, lalu file unggahan lama (URL kosong tidak menghapusnya).
    const old = t ? t.datasheet_url || '' : '';
    const url = form.querySelector('#tf-datasheet_url').value.trim();
    let datasheet = url || (String(old).startsWith('idb:') ? old : '');
    const file = form.querySelector('#tf-ds-file').files[0];
    if (file) {
      const up = await atlasApi('tagController.php', { method: 'POST', form: { action: 'upload_datasheet' }, files: { datasheet: file } });
      if (up.status !== 'success') return { ...up, upload: true };
      datasheet = up.path;
    }
    const over = { pitch: String(pos.pitch), yaw: String(pos.yaw), datasheet_url: datasheet };
    ['label', 'icon', 'link', 'description', 'equipment_id', 'install_date', 'manufacturer', 'model', 'spec', 'location', 'pi_tag', 'pi_unit', 'pi_var_name', 'pi_stale_minutes'].forEach((k) => { over[k] = form.querySelector('#tf-' + k).value; });
    return atlasApi('tagController.php', { method: 'POST', form: tagData(t, sceneId, over) });
  }
  function saveObs(form, o, sceneId, pos, media) {
    const foundEl = form.querySelector('#of-found');
    return atlasApi('observationController.php', { method: 'POST', form: obsData(o, sceneId, {
      title: form.querySelector('#of-title').value, type: form.querySelector('#of-type').value, status: form.querySelector('#of-status').value,
      pic: form.querySelector('#of-pic').value, due_date: form.querySelector('#of-due').value, description: form.querySelector('#of-description').value,
      pitch: String(pos.pitch), yaw: String(pos.yaw), has_media_field: '1', media_paths: media,
      // Found hanya dikirim bila diubah: kosong = server memakai waktu input (baru) atau nilai lama (edit).
      // Jadi jam PC yang lebih cepat tidak membuat nilai bawaan ditolak, dan detik nilai lama tidak hilang.
      found_at: foundEl.value !== foundEl.defaultValue ? atlasLocalInputToUtc(foundEl.value) : '',
    }) });
  }
  function saveLink(form, d, pos) {
    return atlasApi('navLinkController.php', { method: 'POST', form: { ...collectLink(form, d), pitch: String(pos.pitch), yaw: String(pos.yaw) } });
  }
  // Memindah penanda ke posisi baru tanpa mengubah isian lain.
  function move(kind, item, sceneId, pitch, yaw) {
    const pos = { pitch: String(pitch), yaw: String(yaw) };
    if (kind === 'tag') return atlasApi('tagController.php', { method: 'POST', form: tagData(item, sceneId, pos) });
    if (kind === 'obs') return atlasApi('observationController.php', { method: 'POST', form: obsData(item, sceneId, pos) });
    return atlasApi('navLinkController.php', { method: 'POST', form: linkData(item, sceneId, pos) });
  }
  // Konfirmasi lalu hapus. null bila dibatalkan.
  async function remove(kind, item, sceneCode) {
    const name = kind === 'tag' ? item.label : kind === 'obs' ? item.title : item.label || 'this link';
    const ok = await atlasConfirm({ title: `Delete ${NOUN[kind]}?`, message: `${name} will be deleted from scene ${sceneCode}.${kind === 'obs' ? ' Its attachments and status history are deleted too.' : ''}`, confirmText: `Delete ${NOUN[kind]}`, danger: true });
    if (!ok) return null;
    if (kind === 'tag') return atlasApi('tagController.php', { method: 'DELETE', form: { id: String(item.id) } });
    if (kind === 'obs') return atlasApi('observationController.php', { method: 'POST', form: { action: 'delete', id: String(item.id) } });
    return atlasApi('navLinkController.php', { method: 'DELETE', form: { id: String(item.id) } });
  }

  // Isian formulir (kecuali file) untuk disimpan sementara lalu dipulihkan, mis. saat pindah ke Viewer.
  function values(form) {
    const v = {};
    form.querySelectorAll('input[id], select[id], textarea[id]').forEach((el) => { if (el.type !== 'file') v[el.id] = el.value; });
    return v;
  }
  function restore(form, v) {
    Object.entries(v || {}).forEach(([id, val]) => { const el = form.querySelector('#' + id); if (el && el.type !== 'file') el.value = val; });
  }

  window.AtlasEntityForms = {
    TAG_ICONS, SYMBOLS, NOUN, OBS_STATUSES, r1, hasPos, posText,
    tagData, obsData, linkData, tagFields, obsFields, linkFields,
    wireLinkTarget, collectLink, wireObsMedia, saveTag, saveObs, saveLink, move, remove, values, restore,
  };
})();

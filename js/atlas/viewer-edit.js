// ==========================================
// MENGEDIT DI VIEWER (admin & contributor): menaruh, mengubah, memindah, dan menghapus tag, temuan,
// dan tautan scene langsung di panorama; pandangan awal dan arah utara scene.
// Setara mode penempatan di tag-editor.js, nav-link-management.js, dan observation-management.js aplikasi.
// ==========================================
(() => {
  const V = AtlasViewer;
  const EF = AtlasEntityForms;   // field, simpan, dan hapus bersama layar Scene (entity-forms.js)
  const NOUN = EF.NOUN;
  let mode = null;      // { kind, item? } item = penanda yang sedang dipindah
  let arrival = null;   // { draft, originId, targetId } saat memilih pandangan kedatangan tautan
  let down = null;
  let pick = null;      // { resolve, text, back } permintaan "pilih titik" dari layar lain (editor prosedur)
  const r1 = (v) => Math.round(Number(v) * 10) / 10;
  const n360 = (v) => ((v % 360) + 360) % 360;

  // ---------- toolbar ----------
  function toolbar() {
    const el = document.getElementById('viewerEdit'); if (!el) return;
    if (!AtlasShell.canWrite()) { el.innerHTML = ''; return; }
    if (arrival) {
      el.innerHTML = `<div class="edit-banner"><span>Turn the panorama to the direction people arrive in ${escapeHtml(V.state.scene.scene_id)}, then use this direction.</span>
        <button type="button" class="btn sm primary" id="arrivalUse">Use current heading</button><button type="button" class="btn sm" id="arrivalCancel">Cancel</button></div>`;
      el.querySelector('#arrivalUse').addEventListener('click', () => finishArrival(true));
      el.querySelector('#arrivalCancel').addEventListener('click', () => finishArrival(false));
      return;
    }
    if (mode) {
      const what = mode.kind === 'pick' ? (pick ? pick.text : 'the point') : mode.item ? `the new position of this ${NOUN[mode.kind]}` : `the new ${NOUN[mode.kind]}`;
      el.innerHTML = `<div class="edit-banner"><span>Click a point in the panorama for ${what}. Enter places it at the center of the view, Esc cancels.</span><button type="button" class="btn sm" id="placeCancel">Cancel</button></div>`;
      el.querySelector('#placeCancel').addEventListener('click', cancel);
      return;
    }
    el.innerHTML = `<div class="edit-group" role="group" aria-label="Add marker">
        <button type="button" class="btn sm on-photo" id="addTag" data-requires="write">${atlasIcon('plus', 14)}Tag</button>
        <button type="button" class="btn sm on-photo" id="addObs" data-requires="write">${atlasIcon('plus', 14)}Observation</button>
        <button type="button" class="btn sm on-photo" id="addLink" data-requires="write">${atlasIcon('plus', 14)}Link</button>
      </div>
      <div class="edit-group" role="group" aria-label="Scene settings">
        <button type="button" class="btn sm on-photo" id="setDefaultView" data-requires="write" title="This scene opens facing the current direction">Set as initial view</button>
        <button type="button" class="btn sm on-photo" id="setNorth" data-requires="write" title="The current direction is north">This direction is north</button>
      </div>`;
    el.querySelector('#addTag').addEventListener('click', () => start('tag'));
    el.querySelector('#addObs').addEventListener('click', () => start('obs'));
    el.querySelector('#addLink').addEventListener('click', () => start('link'));
    el.querySelector('#setDefaultView').addEventListener('click', () => saveScene('view'));
    el.querySelector('#setNorth').addEventListener('click', () => saveScene('north'));
  }

  // ---------- mode penempatan ----------
  function start(kind, item = null) {
    if (!V.loaded || !V.state.scene) return;
    mode = { kind, item, sceneId: V.state.scene.id };
    V.setInspector(null);
    document.getElementById('pano').classList.add('placing');
    toolbar();
    document.getElementById('pano').focus?.();
  }
  function cancel() {
    if (mode && mode.kind === 'pick' && pick) { const p = pick; pick = null; mode = null; location.hash = '#' + p.back; p.resolve(null); return; }
    mode = null;
    const p = document.getElementById('pano'); if (p) p.classList.remove('placing');
    toolbar();
  }
  async function placed(pitch, yaw) {
    const m = mode;
    if (!m || !V.loaded || m.sceneId !== V.state.scene?.id) return;
    if (m.kind === 'pick') { const p = pick; pick = null; mode = null; if (p) { location.hash = '#' + p.back; p.resolve({ pitch, yaw, sceneId: V.state.scene.id }); } return; }
    cancel();
    if (m.item) return move(m.kind, m.item, pitch, yaw);
    if (m.kind === 'tag') return tagForm(null, { pitch, yaw });
    if (m.kind === 'obs') return obsForm(null, { pitch, yaw });
    return linkForm(null, { pitch, yaw });
  }
  function wirePano() {
    const pano = document.getElementById('pano'); if (!pano) return;
    pano.tabIndex = -1;
    pano.addEventListener('pointerdown', (e) => { down = mode && e.target.closest('#panoView') ? { x: e.clientX, y: e.clientY } : null; }, true);
    pano.addEventListener('pointerup', (e) => {
      if (!mode || !down || !e.target.closest('#panoView')) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
      if (moved > 4) return;
      const [pitch, yaw] = V.pannellum.mouseEventToCoords(e);
      placed(r1(pitch), r1(yaw));
    }, true);
  }

  // ---------- simpan ----------
  async function after(result, select, sceneId) {
    if (!atlasToast.respond(result)) return false;
    if (AtlasShell.current() !== 'viewer' || sceneId !== V.state.scene?.id) { AtlasShell.dataChanged(); return true; }
    V.setInspector(null);
    await V.reload();
    if (select && AtlasShell.current() === 'viewer' && sceneId === V.state.scene?.id) V.select(select.kind, select.id);
    V.skipNextDataChanged = true;
    AtlasShell.dataChanged();
    return true;
  }
  async function move(kind, item, pitch, yaw) {
    const r = await EF.move(kind, item, item.scene_id, pitch, yaw);
    await after(r, kind === 'link' ? null : { kind, id: item.id }, item.scene_id);
  }
  async function remove(kind, item) {
    const r = await EF.remove(kind, item, V.state.scene.scene_id);
    if (!r) return;
    if (await after(r, null, item.scene_id) && item.scene_id === V.state.scene?.id) V.select(null);
  }
  async function saveScene(what) {
    const s = V.state.scene, v = V.current();
    const form = {
      id: String(s.id), sceneId: s.scene_id, title: s.title, area: s.area || '', latitude: String(s.latitude ?? ''), longitude: String(s.longitude ?? ''),
      captureDateTime: s.capture_date || '', hfov: String(s.h_fov ?? ''), cfgNorthOffset: s.north_offset === null ? '' : String(s.north_offset),
      default_yaw: String(s.default_yaw ?? ''), default_pitch: String(s.default_pitch ?? ''),
    };
    if (what === 'view') { form.default_yaw = String(r1(v.yaw)); form.default_pitch = String(r1(v.pitch)); }
    else form.cfgNorthOffset = String(Math.round(n360(-v.yaw)) % 360);
    const r = await atlasApi('configFormController.php', { method: 'POST', form });
    await after(r, null, s.id);
  }

  // ---------- formulir ----------
  function formShell(title, sub, body, id) {
    return `<section><form id="${id}" class="edit-form" novalidate>
      <h2 class="sel-title" style="margin:0">${escapeHtml(title)}</h2><p class="small muted">${sub}</p>
      ${body}
      <span class="err" id="${id}-err" role="alert" hidden></span>
      <div class="form-actions"><button type="button" class="btn" data-form-cancel>Cancel</button><button type="submit" class="btn primary">Save</button></div>
    </form></section>`;
  }
  function wireForm(el, id, onSubmit) {
    const form = el.querySelector('#' + id);
    const sceneId = V.state.scene.id;
    const base = atlasSnapshot(form);
    form.querySelector('[data-form-cancel]').addEventListener('click', () => { V.setInspector(null); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.isConnected || !V.loaded || sceneId !== V.state.scene?.id || form.querySelector('button[type=submit]').disabled) return;
      if (form.dataset.editing === '1' && !atlasIsDirty(form, base) && !form.dataset.forceDirty) { atlasToast.info('No changes to save'); return; }
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      try { await onSubmit(form); } finally { btn.disabled = false; }
    });
    const first = form.querySelector('input:not([type=hidden]), select, textarea'); if (first) first.focus();
    return form;
  }
  const posText = EF.posText;
  // Balasan gagal: pesan di formulir; toast juga, kecuali gagal unggah file.
  const failed = (form, id, r) => { const err = form.querySelector('#' + id + '-err'); err.textContent = atlasErrText(r); err.hidden = false; if (!r.upload) atlasToast.respond(r); };

  function tagForm(t, pos) {
    const sceneId = t ? t.scene_id : V.state.scene.id;
    pos = pos || { pitch: t.pitch, yaw: t.yaw };
    V.setInspector(async (el) => {
      el.innerHTML = formShell(t ? `Edit tag ${t.label}` : 'New tag', posText(pos), EF.tagFields(t), 'tagForm');
      const form = wireForm(el, 'tagForm', async (form) => {
        form.querySelector('#tagForm-err').hidden = true;
        const r = await EF.saveTag(form, t, sceneId, pos);
        if (r.status !== 'success') { failed(form, 'tagForm', r); return; }
        await after(r, { kind: 'tag', id: t ? t.id : r.id }, sceneId);
      });
      if (t) form.dataset.editing = '1';
    });
  }

  function obsForm(o, pos) {
    const sceneId = o ? o.scene_id : V.state.scene.id;
    pos = pos || { pitch: o.pitch, yaw: o.yaw };
    const media = o && o.media ? o.media.slice() : [];
    V.setInspector(async (el) => {
      el.innerHTML = formShell(o ? 'Edit observation' : 'New observation', posText(pos), EF.obsFields(o), 'obsForm');
      const form = wireForm(el, 'obsForm', async (form) => {
        form.querySelector('#obsForm-err').hidden = true;
        const r = await EF.saveObs(form, o, sceneId, pos, media);
        if (r.status !== 'success') { failed(form, 'obsForm', r); return; }
        await after(r, { kind: 'obs', id: r.data.id }, sceneId);
      });
      if (o) form.dataset.editing = '1';
      EF.wireObsMedia(form, media, () => { form.dataset.forceDirty = '1'; });
    });
  }

  function linkForm(l, pos, draft = null) {
    pos = pos || { pitch: l.pitch, yaw: l.yaw };
    const d = draft || EF.linkData(l, V.state.scene.id, { pitch: String(pos.pitch), yaw: String(pos.yaw) });
    V.setInspector(async (el) => {
      const others = V.state.scenes.filter((s) => s.id !== V.state.scene.id);
      el.innerHTML = formShell(l ? 'Edit scene link' : 'New scene link', posText(pos), EF.linkFields(d, others, '<button type="button" class="btn sm" id="lf-arrival">Set from target scene</button>'), 'linkForm');
      const form = wireForm(el, 'linkForm', async (form) => {
        form.querySelector('#linkForm-err').hidden = true;
        const r = await EF.saveLink(form, d, pos);
        if (r.status !== 'success') { failed(form, 'linkForm', r); return; }
        await after(r, null, Number(d.scene_id));
      });
      if (l) form.dataset.editing = '1';
      if (draft) form.dataset.forceDirty = '1';
      EF.wireLinkTarget(form, V.state.scenes);
      form.querySelector('#lf-arrival').addEventListener('click', () => {
        const c = EF.collectLink(form, d);
        if (!c.target_scene_id) { const err = form.querySelector('#linkForm-err'); err.textContent = 'Choose a target scene first.'; err.hidden = false; return; }
        arrival = { draft: c, item: l, pos, originId: V.state.scene.id, targetId: Number(c.target_scene_id) };
        V.setInspector(null);
        V.open(arrival.targetId, { arrival: true, yaw: c.target_yaw === '' ? undefined : Number(c.target_yaw), pitch: c.target_pitch === '' ? undefined : Number(c.target_pitch) });
      });
    });
  }
  async function finishArrival(use) {
    const a = arrival; if (!a) return;
    if (use) { const v = V.current(); a.draft.target_yaw = String(Math.round(v.yaw)); a.draft.target_pitch = String(Math.round(v.pitch)); }
    arrival = null;
    const opened = await V.open(a.originId, { yaw: Number(a.pos.yaw), pitch: Number(a.pos.pitch) });
    if (opened && AtlasShell.current() === 'viewer' && V.state.scene?.id === a.originId) linkForm(a.item, a.pos, a.draft);
  }

  // ---------- aksi di panel penanda terpilih ----------
  V.on('inspector-rendered', (el) => {
    if (!AtlasShell.canWrite()) return;
    const sel = V.state.selected;
    const acts = el.querySelector('#selActions');
    if (sel && acts) {
      const item = (sel.kind === 'tag' ? V.state.tags : V.state.obs).find((x) => x.id === sel.id);
      if (item) {
        const statusSel = sel.kind === 'obs' ? `<label class="sr" for="selStatus">Change status</label><select class="select" id="selStatus" data-requires="write">${['Open', 'In Progress', 'Closed'].map((x) => `<option value="${x}" ${item.status === x ? 'selected' : ''}>${atlasStatusLabel[x]}</option>`).join('')}</select>` : '';
        acts.insertAdjacentHTML('afterbegin', `${statusSel}<button type="button" class="btn sm" id="selEdit" data-requires="write">Edit</button><button type="button" class="btn sm" id="selMove" data-requires="write">Move</button><button type="button" class="btn sm text danger" id="selDelete" data-requires="write">Delete</button>`);
        acts.querySelector('#selEdit').addEventListener('click', () => (sel.kind === 'tag' ? tagForm(item) : obsForm(item)));
        acts.querySelector('#selMove').addEventListener('click', () => start(sel.kind, item));
        acts.querySelector('#selDelete').addEventListener('click', () => remove(sel.kind, item));
        const ss = acts.querySelector('#selStatus');
        if (ss) ss.addEventListener('change', async () => {
          const r = await atlasApi('observationController.php', { method: 'POST', form: { action: 'set_status', id: String(item.id), status: ss.value } });
          // Gagal simpan: kotak kembali ke status yang tersimpan, supaya pilihan yang sama bisa dicoba lagi.
          if (!await after(r, { kind: 'obs', id: item.id }, item.scene_id)) ss.value = item.status;
        });
      }
    }
    if (V.state.links.length) {
      el.insertAdjacentHTML('beforeend', `<section aria-labelledby="h-links"><h2 class="section-title" id="h-links">Links from this scene</h2>
        <ul class="link-mini">${V.state.links.map((l) => `<li><span><span class="plate">${escapeHtml(l.target_scene_name)}</span> ${escapeHtml(l.label || '')}</span>
          <span class="link-acts"><button type="button" class="btn sm text" data-l-edit="${l.id}" data-requires="write">Edit</button><button type="button" class="btn sm text" data-l-move="${l.id}" data-requires="write">Move</button><button type="button" class="btn sm text danger" data-l-del="${l.id}" data-requires="write">Delete</button></span></li>`).join('')}</ul></section>`);
      const find = (id) => V.state.links.find((x) => x.id === Number(id));
      el.querySelectorAll('[data-l-edit]').forEach((b) => b.addEventListener('click', () => linkForm(find(b.dataset.lEdit))));
      el.querySelectorAll('[data-l-move]').forEach((b) => b.addEventListener('click', () => start('link', find(b.dataset.lMove))));
      el.querySelectorAll('[data-l-del]').forEach((b) => b.addEventListener('click', () => remove('link', find(b.dataset.lDel))));
    }
  });

  V.onHotspotClick = () => (mode || arrival ? false : undefined);
  let pendingMode = null; // mode titipan dari layar lain (mis. "Catat temuan" di Ringkasan)
  let pendingEdit = null; // titipan "Ubah" dari layar Temuan atau Tautan: { kind, id }
  let resumeMode = null; // penempatan baru yang dilanjutkan setelah pengguna membuka scene lain
  V.on('mounted', ({ intent }) => {
    mode = null; arrival = null; resumeMode = null;
    const w = AtlasShell.canWrite();
    pendingMode = intent && intent.mode && w ? intent.mode : null;
    pendingEdit = !w || !intent ? null : intent.edit && intent.select ? intent.select : intent.editLink ? { kind: 'link', id: intent.editLink } : null;
    toolbar(); wirePano();
  });
  V.on('scene-opened', () => {
    toolbar();
    if (pendingMode) { const m = pendingMode; pendingMode = null; start(m); return; }
    if (pendingEdit) {
      const e = pendingEdit; pendingEdit = null;
      const list = e.kind === 'tag' ? V.state.tags : e.kind === 'obs' ? V.state.obs : V.state.links;
      const item = list.find((x) => x.id === Number(e.id));
      if (item) (e.kind === 'tag' ? tagForm : e.kind === 'obs' ? obsForm : linkForm)(item);
      return;
    }
    if (resumeMode) {
      const m = resumeMode; resumeMode = null;
      if (m.kind !== 'pick' || pick) start(m.kind, m.item);
    }
  });
  V.on('scene-opening', ({ opts }) => {
    // Pindah scene saat menaruh item baru tidak membatalkan niat; mode dilanjutkan di scene baru.
    resumeMode = mode && !arrival && !mode.item ? mode : null;
    mode = null; down = null;
    if (!opts.arrival) arrival = null;
    if (!V.simulation) V.setInspector(null);
    document.getElementById('pano')?.classList.remove('placing');
  });
  V.on('unmounted', () => {
    mode = null; arrival = null; pendingMode = null; pendingEdit = null; resumeMode = null;
    if (pick) { const p = pick; pick = null; p.resolve(null); }
  });
  document.addEventListener('keydown', (e) => {
    if (AtlasShell.current() !== 'viewer') return;
    // Target bisa berupa document (bukan Element) bila tidak ada yang terfokus; closest() tidak ada di sana.
    const at = e.target instanceof Element ? e.target : document.body;
    if (e.key === 'Escape' && mode && !at.closest('.atlas-dialog, .atlas-lightbox')) { e.preventDefault(); cancel(); }
    if (e.key === 'Enter' && mode && !at.closest('input, textarea, select, button')) { e.preventDefault(); const v = V.current(); placed(r1(v.pitch), r1(v.yaw)); }
  });
  // Meminta pengguna memilih satu titik di panorama; kembali ke rute `back` dengan {pitch, yaw, sceneId} atau null.
  function requestPick(sceneId, text, back) {
    if (pick) { pick.resolve(null); pick = null; mode = null; }
    return new Promise((resolve) => {
      pick = { resolve, text, back };
      if (AtlasShell.current() === 'viewer') {
        V.open(sceneId).then((ok) => { if (pick?.resolve === resolve) { if (ok) start('pick'); else { pick = null; resolve(null); } } });
      } else { V.queue({ sceneId, mode: 'pick' }); location.hash = '#viewer'; }
    });
  }
  window.AtlasViewerEdit = { start, cancel, tagForm, obsForm, linkForm, requestPick };
})();

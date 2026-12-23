// ==========================================
// TAUTAN SCENE (setara halaman Nav Links aplikasi, komposisi baru): pertanyaan layar = "Bisakah setiap scene
// dicapai dan ditinggalkan?". Hitungan keluar/masuk dan catatan dihitung dari navLinkController.
// ==========================================
(() => {
  let sel = null, area = '', sceneFilter = '', q = '';

  async function render(sheet) {
    const [sc, ln, tg, ob] = await Promise.all([atlasApi('getScenes.php'), atlasApi('navLinkController.php?all=1'), atlasApi('tagController.php?all=1'), atlasApi('observationController.php')]);
    if (!sheet.isConnected) return;
    paint(sheet, { scenes: atlasRequire(sc).slice().sort((a, b) => a.id - b.id), links: atlasRequire(ln), tags: atlasRequire(tg), obs: atlasRequire(ob) });
  }

  function paint(sheet, data, update = '') {
    if (!sheet.isConnected) return;
    const { scenes, links, tags, obs } = data;
    if (!scenes.some((s) => s.id === sel)) sel = (scenes.find((s) => !links.some((l) => l.scene_id === s.id)) || scenes[0] || {}).id ?? null;
    const out = (id) => links.filter((l) => l.scene_id === id);
    const inc = (id) => links.filter((l) => l.target_scene_id === id);
    const deadEnds = scenes.filter((s) => !out(s.id).length);
    const unreachable = scenes.filter((s) => !inc(s.id).length);
    const areaOf = (id) => (scenes.find((s) => s.id === id) || {}).area || 'No area';
    const areas = [...new Set(scenes.map((s) => s.area || 'No area'))];
    if (area && !areas.includes(area)) area = '';
    if (sceneFilter) {
      const picked = scenes.find((s) => String(s.id) === sceneFilter);
      if (!picked || (area && (picked.area || 'No area') !== area)) sceneFilter = '';
    }
    const sceneOptions = scenes.filter((s) => !area || (s.area || 'No area') === area);
    const islands = areas.length > 1 ? areas.filter((a) => !links.some((l) => (areaOf(l.scene_id) === a) !== (areaOf(l.target_scene_id) === a))) : [];
    // Daftar scene bisa ratusan; ringkas agar kalimat pembuka tidak mendorong tabel keluar layar.
    const names = (arr) => (arr.length > 4
      ? `${arr.slice(0, 4).map((s) => escapeHtml(s.scene_id)).join(', ')} and ${atlasPlural(arr.length - 4, 'other scene', 'other scenes')}`
      : arr.map((s) => escapeHtml(s.scene_id)).join(', '));
    const notes = [];
    if (deadEnds.length) notes.push(`<strong>${names(deadEnds)} ${deadEnds.length === 1 ? 'has' : 'have'} no outgoing links.</strong>`);
    if (unreachable.length) notes.push(`<strong>${names(unreachable)} cannot be reached.</strong>`);
    if (islands.length) notes.push(`Area ${islands.map((a) => escapeHtml(a.toLowerCase())).join(' and ')} ${islands.length === 1 ? 'is' : 'are'} not connected to other areas yet.`);
    const s = scenes.find((x) => x.id === sel);
    const write = AtlasShell.canWrite();
    const html = `<div class="view page-view">
      <section class="page-head">
        <div class="title-row">
          <div><h1>Scene links</h1><p class="sub">${atlasPlural(links.length, 'link', 'links')} between ${atlasPlural(scenes.length, 'scene', 'scenes')}. ${notes.join(' ') || 'Every scene can be reached and left.'}</p></div>
          <div class="actions">${write && s ? `<button type="button" class="btn primary" id="linkAdd" data-requires="write">Add link from ${escapeHtml(s.scene_id)}</button>` : ''}</div>
        </div>
        ${scenes.length ? `<div class="toolbar">
          <div class="filter">${atlasIcon('cari')}<label class="sr" for="linkQ">Search scenes</label><input id="linkQ" placeholder="Search ID, title, or area" value="${escapeHtml(q)}" autocomplete="off"></div>
          <label class="sr" for="linkArea">Area</label>
          <select class="select" id="linkArea"><option value="">All areas</option>${areas.map((a) => `<option ${area === a ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}</select>
          <label class="sr" for="linkScene">Scene</label>
          <select class="select" id="linkScene"><option value="">All scenes</option>${sceneOptions.map((x) => `<option value="${x.id}" ${String(x.id) === sceneFilter ? 'selected' : ''}>${escapeHtml(x.scene_id)} ${escapeHtml(x.title || '')}</option>`).join('')}</select>
          <span class="grow"></span><span class="count" id="linkCount">${atlasPlural(scenes.length, 'scene', 'scenes')}</span>
        </div>` : ''}
      </section>
      ${scenes.length ? `<div class="split pane-split links-split">
        <section class="page-table links-table" aria-label="Scene list and link counts">
          <table class="data" id="linkTable"><thead><tr><th>Scene</th><th class="num">Out</th><th class="num">In</th><th>Notes</th></tr></thead><tbody>
            ${scenes.map((x) => { const o = out(x.id).length, i = inc(x.id).length; const note = !o ? '<span class="neg">No outgoing links</span>' : !i ? '<span class="neg">No incoming links</span>' : islands.includes(x.area || 'No area') ? '<span class="muted">Only within area</span>' : '';
              return `<tr class="row-link" tabindex="0" data-sel="${x.id}" data-q="${escapeHtml([x.scene_id, x.title, x.area || 'No area'].join(' '))}" data-area="${escapeHtml(x.area || 'No area')}" aria-current="${x.id === sel}"><td><span class="plate">${escapeHtml(x.scene_id)}</span> <span style="margin-left:8px">${escapeHtml(x.title)}</span></td><td class="num">${o}</td><td class="num">${i}</td><td>${note}</td></tr>`; }).join('')}
          </tbody></table>
          <p class="muted small" id="linkNoMatch" hidden>No scenes match the search.</p>
        </section>
        ${s ? `<article class="detail" aria-labelledby="h-tl">
          <div class="head">
            <div class="sel-kind"><span class="plate">${escapeHtml(s.scene_id)}</span><span class="muted">${escapeHtml(s.area || 'No area')}</span></div>
            <h2 id="h-tl">${escapeHtml(s.title)}</h2>
          </div>
          <div class="body">
            <div id="tlHorizon"></div>
            <div><h3 class="section-title">Out of this scene</h3>
              ${out(s.id).length ? `<div class="scroll-5-table"><table class="data"><thead><tr><th>Arrow label</th><th>Target</th><th class="num">Yaw</th><th></th></tr></thead><tbody>${out(s.id).map((l) => `<tr><td>${escapeHtml(l.label || '-')}</td><td><span class="plate">${escapeHtml(l.target_scene_name)}</span></td><td class="num">${Math.round(l.yaw)}°</td>
                <td class="row-acts">${write ? `<button type="button" class="btn sm text" data-edit-link="${l.id}" data-requires="write">Edit</button><button type="button" class="btn sm text danger" data-del-link="${l.id}" data-requires="write">Delete</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
              : `<div class="empty"><span class="grow">No outgoing arrows yet. People who enter ${escapeHtml(s.scene_id)} must use the scene list to move on.</span></div>`}
            </div>
            <div><h3 class="section-title">Into this scene</h3>
              ${inc(s.id).length ? `<div class="scroll-5-table"><table class="data"><thead><tr><th>From</th><th>Arrow label</th></tr></thead><tbody>${inc(s.id).map((l) => `<tr><td><span class="plate">${escapeHtml(l.scene_code)}</span></td><td>${escapeHtml(l.label || '-')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No scene links here yet.</p>'}
            </div>
          </div>
        </article>` : ''}
      </div>` : '<div class="empty"><span class="grow">No scenes yet, so no links yet.</span></div>'}
    </div>`;
    if (!update) sheet.innerHTML = html;
    else {
      const next = document.createElement('template');
      next.innerHTML = html;
      const parts = ['.page-head .actions', '.links-split .detail'];
      if (update === 'data') parts.push('.page-head .sub', '#linkTable tbody');
      for (const selector of parts) {
        const target = sheet.querySelector(selector), source = next.content.querySelector(selector);
        if (target && source) target.innerHTML = source.innerHTML;
      }
      sheet.querySelectorAll('#linkTable [data-sel]').forEach((tr) => tr.setAttribute('aria-current', String(Number(tr.dataset.sel) === sel)));
    }
    if (s) atlasHorizon(sheet.querySelector('#tlHorizon'), { marks: [
      ...tags.filter((t) => t.scene_id === s.id).map((t) => ({ kind: 'tag', yaw: Number(t.yaw), label: t.label })),
      ...obs.filter((o) => o.scene_id === s.id && o.status !== 'Closed').map((o) => ({ kind: 'obs', yaw: Number(o.yaw), label: o.title, status: ATLAS_STATUS_KEY[o.status] || 'open' })),
      ...out(s.id).map((l) => ({ kind: 'link', yaw: Number(l.yaw), label: l.label })),
    ], fov: { yaw: Number(s.default_yaw || 0), width: 90 }, northOffset: s.north_offset, big: true, label: `Positions of tags, observations, and link arrows in ${s.scene_id}` });
    sheet.querySelectorAll('tr[data-sel]').forEach((tr) => {
      const go = () => { const id = Number(tr.dataset.sel); if (sel !== id) { sel = id; paint(sheet, data, 'selection'); } };
      tr.onclick = go;
      tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
    const linkQ = sheet.querySelector('#linkQ');
    if (linkQ) {
      const linkArea = sheet.querySelector('#linkArea');
      const linkScene = sheet.querySelector('#linkScene');
      const rows = [...sheet.querySelectorAll('#linkTable tbody tr')];
      const noMatch = sheet.querySelector('#linkNoMatch');
      const count = sheet.querySelector('#linkCount');
      const applyFilter = () => {
        const needle = q.trim().toLowerCase();
        let shown = 0;
        for (const tr of rows) {
          const hit = (!needle || tr.dataset.q.toLowerCase().includes(needle)) && (!area || tr.dataset.area === area)
            && (!sceneFilter || tr.dataset.sel === sceneFilter);
          tr.hidden = !hit;
          if (hit) shown++;
        }
        noMatch.hidden = shown > 0;
        count.textContent = `${shown} of ${atlasPlural(rows.length, 'scene', 'scenes')}`;
      };
      const fillScenes = () => {
        const options = scenes.filter((x) => !area || (x.area || 'No area') === area);
        linkScene.innerHTML = `<option value="">All scenes</option>${options.map((x) => `<option value="${x.id}" ${String(x.id) === sceneFilter ? 'selected' : ''}>${escapeHtml(x.scene_id)} ${escapeHtml(x.title || '')}</option>`).join('')}`;
      };
      linkQ.oninput = () => { q = linkQ.value; applyFilter(); };
      linkArea.onchange = () => {
        area = linkArea.value;
        const picked = scenes.find((x) => String(x.id) === sceneFilter);
        if (sceneFilter && area && (picked?.area || 'No area') !== area) sceneFilter = '';
        fillScenes();
        applyFilter();
      };
      linkScene.onchange = () => {
        sceneFilter = linkScene.value;
        if (sceneFilter && Number(sceneFilter) !== sel) {
          sel = Number(sceneFilter);
          paint(sheet, data, 'selection');
        }
        applyFilter();
      };
      applyFilter();
    }
    const add = sheet.querySelector('#linkAdd');
    if (add) add.addEventListener('click', () => { AtlasViewer.queue({ sceneId: sel, mode: 'link' }); location.hash = '#viewer'; });
    sheet.querySelectorAll('[data-edit-link]').forEach((b) => b.addEventListener('click', () => { AtlasViewer.queue({ sceneId: sel, editLink: Number(b.dataset.editLink) }); location.hash = '#viewer'; }));
    sheet.querySelectorAll('[data-del-link]').forEach((b) => b.addEventListener('click', async () => {
      const l = links.find((x) => x.id === Number(b.dataset.delLink));
      const ok = await atlasConfirm({ title: 'Delete link?', message: `Arrow "${l.label || 'no label'}" from ${l.scene_code} to ${l.target_scene_name} will be deleted.`, confirmText: 'Delete link', danger: true });
      if (!ok) return;
      const r = await atlasApi('navLinkController.php', { method: 'DELETE', form: { id: String(l.id) } });
      if (atlasToast.respond(r)) {
        data.links = data.links.filter((link) => link.id !== l.id);
        paint(sheet, data, 'data');
        await AtlasShell.dataChanged();
      }
    }));
  }
  AtlasShell.register('tautan', { render });
})();

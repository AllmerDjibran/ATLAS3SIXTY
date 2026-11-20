// ==========================================
// PENGATURAN (khusus admin): PI Historian (piController.php action=settings
// dan action=test), email laporan (reportController.php email_config / save_email_config, email uji lewat send_email).
// Kata sandi PI dan SMTP tidak pernah dikirim balik ke browser; kolomnya kosong dan diisi hanya untuk mengganti.
// ==========================================
(() => {
  const esc = escapeHtml;
  const star = ' <span class="req" aria-hidden="true">*</span>';
  let piTestText = null;   // hasil "Uji koneksi" terakhir, tampil sampai pengguna pindah layar

  async function render(sheet) {
    const [pi, em, lg, tg] = await Promise.all([atlasApi('piController.php?action=settings'),
      atlasApi('reportController.php?what=email_config'), atlasApi('reportController.php?what=log'), atlasApi('tagController.php?all=1')]);
    if (!sheet.isConnected) return;
    const p = atlasRequire(pi), m = atlasRequire(em);
    const lastMail = atlasRequire(lg).find((l) => l.action === 'email');
    const piPoints = atlasRequire(tg).filter((t) => t.pi_tag).length;
    const smMissingPublicBase = (m.smtp_host || '').trim() !== '' && !(m.public_base || '').trim();
    const inp = (id, label, v, extra = '') => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" value="${esc(v ?? '')}" ${extra}></div>`;
    const passPh = (has, env) => (env ? 'Dikelola lewat environment server'
      : (has ? 'Tersimpan. Isi untuk mengganti' : 'Belum diisi'));

    sheet.innerHTML = `<div class="view settings-view">
      <section class="page-head settings-head"><div class="title-row"><div><h1>Pengaturan</h1><p class="sub">Berlaku untuk semua pengguna. Hanya admin yang bisa mengubah.</p></div></div></section>

      <div class="settings-row">
        <div class="label-col"><h2>PI Historian</h2><p>Nilai live di Viewer dibaca lewat server ATLAS. Browser tidak pernah menghubungi PI langsung.</p>
          <div class="summary well"><p class="small muted">${piPoints} tag punya titik PI. Nilai dibaca dari PI Web API memakai pengaturan di samping.</p></div></div>
        <form class="settings-panel" id="piForm" novalidate>
          ${inp('piUrl', `Alamat PI Web API${star}`, p.baseUrl, 'placeholder="https://server/piwebapi" aria-required="true"')}
          <div class="form-grid">${inp('piUser', `Nama pengguna${star}`, p.username, 'autocomplete="off" aria-required="true"')}
            <div class="field"><label for="piPass">Kata sandi${p.hasPassword ? '' : star}</label><input class="input" id="piPass" type="password" autocomplete="new-password" placeholder="${passPh(p.hasPassword, p.passwordManagedByEnv)}" aria-describedby="piPass-h" aria-required="${p.hasPassword ? 'false' : 'true'}" ${p.passwordManagedByEnv ? 'disabled' : ''}><span class="hint" id="piPass-h">${p.passwordManagedByEnv ? 'Dikelola lewat environment ATLAS_PI_PASSWORD di server.' : 'Tidak pernah dikirim kembali ke browser.'}</span></div></div>
          <div class="form-grid">
            <div class="field"><label for="piPoll">Interval baca</label><div class="inline-unit"><input class="input" id="piPoll" style="width:96px" value="${p.pollInterval ?? 60}" inputmode="numeric"><span class="muted">detik</span></div><span class="hint">5 sampai 3600 detik.</span></div>
            <div class="field"><label for="piStale">Nilai dianggap expired setelah</label><div class="inline-unit"><input class="input" id="piStale" style="width:96px" value="${p.staleMinutes ?? 5}" inputmode="numeric"><span class="muted">menit</span></div><span class="hint">Batas bawaan untuk tag yang tidak punya batas sendiri.</span></div>
          </div>
          <label class="switch-row"><span class="t"><b>Abaikan verifikasi sertifikat TLS</b><p>Hanya untuk server PI dengan sertifikat buatan sendiri.</p></span><span class="toggle"><input type="checkbox" id="piTls" ${p.insecureTls ? 'checked' : ''} aria-label="Abaikan verifikasi sertifikat TLS"><span></span></span></label>
          ${piTestText ? `<div class="well small" id="piTestResult" role="status">${esc(piTestText)}</div>` : ''}
          <div class="foot"><button type="button" class="btn" id="piTest">Uji koneksi</button><button type="submit" class="btn primary" id="piSave">Simpan</button></div>
        </form>
      </div>

      <div class="settings-row">
        <div class="label-col"><h2>Email laporan</h2><p>Server SMTP untuk mengirim laporan dari layar Laporan.</p>
          <div class="summary well"><p class="small">Pengirim: <b>${esc(m.smtp_from || m.smtp_user || 'belum diisi')}</b></p>
            <p class="small muted" style="margin-top:4px">${lastMail ? `Terakhir terkirim ${esc(atlasFmt.dateTime(atlasLocalIso(lastMail.timestamp)))}.` : 'Belum ada email terkirim.'}</p></div></div>
        <form class="settings-panel" id="smForm" novalidate>
          ${smMissingPublicBase ? `<div class="alert warning small" style="margin-bottom:12px;padding:10px 12px;background:rgba(217,119,6,0.1);border-left:3px solid #d97706;border-radius:4px;display:flex;align-items:flex-start;gap:8px" role="alert">
            <span style="font-size:16px;line-height:1">⚠️</span>
            <div><b>URL Publik Laporan Belum Disetel</b><br>
            Tautan laporan dalam email akan menggunakan host lokal pengirim yang mungkin tidak dapat diakses penerima di luar jaringan. Disarankan mengisi <i>URL Publik Aplikasi</i> di bawah.</div>
          </div>` : ''}
          <div class="form-grid">${inp('smHost', `Host SMTP${star}`, m.smtp_host, 'aria-required="true"')}${inp('smPort', 'Port', m.smtp_port, 'inputmode="numeric"')}${inp('smUser', `Nama pengguna${star}`, m.smtp_user, 'autocomplete="off" aria-required="true"')}
            <div class="field"><label for="smPass">Kata sandi${m.hasPassword ? '' : star}</label><input class="input" id="smPass" type="password" autocomplete="new-password" placeholder="${passPh(m.hasPassword, m.passwordManagedByEnv)}" aria-describedby="smPass-h" aria-required="${m.hasPassword ? 'false' : 'true'}" ${m.passwordManagedByEnv ? 'disabled' : ''}><span class="hint" id="smPass-h">${m.passwordManagedByEnv ? 'Dikelola lewat environment ATLAS_SMTP_PASSWORD di server.' : ''}</span></div></div>
          ${inp('smFrom', `Alamat pengirim${star}`, m.smtp_from, 'autocomplete="off" aria-required="true"')}
          ${inp('smPublicBase', 'URL Publik Aplikasi (mis. https://atlas.pertamina.com)', m.public_base, 'placeholder="https://atlas.pertamina.com"')}
          <label class="switch-row"><span class="t"><b>Pakai TLS (STARTTLS)</b><p>Port 465 otomatis memakai SMTPS.</p></span><span class="toggle"><input type="checkbox" id="smTls" ${m.use_tls ? 'checked' : ''} aria-label="Pakai TLS"><span></span></span></label>
          <div class="foot"><button type="button" class="btn" id="smTest">Kirim email uji</button><button type="submit" class="btn primary" id="smSave">Simpan</button></div>
        </form>
      </div>
    </div>`;

    const NO_CHANGE = 'Tidak ada perubahan untuk disimpan';

    // ---------- PI ----------
    const piForm = sheet.querySelector('#piForm'), piBase = atlasSnapshot(piForm);
    piForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!atlasIsDirty(piForm, piBase)) { atlasToast.info(NO_CHANGE); return; }
      const v = (id) => piForm.querySelector(id).value;
      const r = await atlasApi('piController.php', { method: 'POST', form: { action: 'settings', base_url: v('#piUrl').trim(), username: v('#piUser').trim(), password: v('#piPass'),
        poll_interval: v('#piPoll').trim(), stale_minutes: v('#piStale').trim(), insecure_tls: piForm.querySelector('#piTls').checked ? '1' : '' } });
      if (atlasToast.respond(r)) { piTestText = null; AtlasShell.refresh(); }
    });
    sheet.querySelector('#piTest').addEventListener('click', async () => {
      if (atlasIsDirty(piForm, piBase)) { atlasToast.warning('Simpan pengaturan PI dulu, lalu uji koneksi.'); return; }
      const r = await atlasApi('piController.php?action=test');
      if (r.status !== 'success') { atlasToast.respond(r); return; }
      piTestText = r.message;
      AtlasShell.refresh();
    });

    // ---------- email ----------
    const smForm = sheet.querySelector('#smForm'), smBase = atlasSnapshot(smForm);
    smForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!atlasIsDirty(smForm, smBase)) { atlasToast.info(NO_CHANGE); return; }
      const v = (id) => smForm.querySelector(id).value;
      const r = await atlasApi('reportController.php', { method: 'POST', json: { action: 'save_email_config', config: {
        smtp_host: v('#smHost'), smtp_port: v('#smPort'), smtp_user: v('#smUser'), smtp_password: v('#smPass'), smtp_from: v('#smFrom'),
        public_base: v('#smPublicBase').trim(), use_tls: smForm.querySelector('#smTls').checked } } });
      if (atlasToast.respond(r)) AtlasShell.refresh();
    });
    sheet.querySelector('#smTest').addEventListener('click', async () => {
      if (atlasIsDirty(smForm, smBase)) { atlasToast.warning('Simpan pengaturan email dulu, lalu kirim email uji.'); return; }
      const to = (m.smtp_from || m.smtp_user || '').trim();
      if (!to) { atlasToast.warning('Isi alamat pengirim dulu. Email uji dikirim ke alamat itu.'); return; }
      const now = atlasLocalIso(AtlasClock.now());
      const html = `<div style="font-family:'IBM Plex Sans',Arial,sans-serif;font-size:13px;color:#131416;padding:16px"><p style="margin:0 0 8px">Email uji dari ATLAS 3SIXTY.</p><p style="margin:0;color:#5d5f60">Dikirim ${esc(atlasFmt.dateTime(now))} lewat ${esc(m.smtp_host || '-')}:${esc(String(m.smtp_port || ''))}. Bila email ini sampai, pengaturan SMTP sudah benar.</p></div>`;
      const r = await atlasApi('reportController.php', { method: 'POST', json: { action: 'send_email', to: [to], subject: 'Email uji ATLAS 3SIXTY', html } });
      if (atlasToast.respond(r)) AtlasShell.refresh();
    });
  }

  AtlasShell.register('pengaturan', { render, unmount() { if (location.hash !== '#pengaturan') piTestText = null; } });
})();

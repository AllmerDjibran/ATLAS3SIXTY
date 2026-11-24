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
    const passPh = (has, env) => (env ? 'Managed through a server environment variable'
      : (has ? 'Saved. Fill in to replace' : 'Not set'));

    sheet.innerHTML = `<div class="view settings-view">
      <section class="page-head settings-head"><div class="title-row"><div><h1>Settings</h1><p class="sub">Applies to all users. Only admins can change them.</p></div></div></section>

      <div class="settings-row">
        <div class="label-col"><h2>PI Historian</h2><p>Live values in the Viewer are read through the ATLAS server. The browser never contacts PI directly.</p>
          <div class="summary well"><p class="small muted">${atlasPlural(piPoints, 'tag has', 'tags have')} a PI point. Values are read from PI Web API using the settings alongside.</p></div></div>
        <form class="settings-panel" id="piForm" novalidate>
          ${inp('piUrl', `PI Web API address${star}`, p.baseUrl, 'placeholder="https://server/piwebapi" aria-required="true"')}
          <div class="form-grid">${inp('piUser', `Username${star}`, p.username, 'autocomplete="off" aria-required="true"')}
            <div class="field"><label for="piPass">Password${p.hasPassword ? '' : star}</label><input class="input" id="piPass" type="password" autocomplete="new-password" placeholder="${passPh(p.hasPassword, p.passwordManagedByEnv)}" aria-describedby="piPass-h" aria-required="${p.hasPassword ? 'false' : 'true'}" ${p.passwordManagedByEnv ? 'disabled' : ''}><span class="hint" id="piPass-h">${p.passwordManagedByEnv ? 'Managed through the ATLAS_PI_PASSWORD environment variable on the server.' : 'Never sent back to the browser.'}</span></div></div>
          <div class="form-grid">
            <div class="field"><label for="piPoll">Read interval</label><div class="inline-unit"><input class="input" id="piPoll" style="width:96px" value="${p.pollInterval ?? 60}" inputmode="numeric"><span class="muted">seconds</span></div><span class="hint">5 to 3600 seconds.</span></div>
            <div class="field"><label for="piStale">Values are considered stale after</label><div class="inline-unit"><input class="input" id="piStale" style="width:96px" value="${p.staleMinutes ?? 5}" inputmode="numeric"><span class="muted">minutes</span></div><span class="hint">Default limit for tags without their own limit.</span></div>
          </div>
          <label class="switch-row"><span class="t"><b>Skip TLS certificate verification</b><p>Only for PI servers with self-signed certificates.</p></span><span class="toggle"><input type="checkbox" id="piTls" ${p.insecureTls ? 'checked' : ''} aria-label="Skip TLS certificate verification"><span></span></span></label>
          ${piTestText ? `<div class="well small" id="piTestResult" role="status">${esc(piTestText)}</div>` : ''}
          <div class="foot"><button type="button" class="btn" id="piTest">Test connection</button><button type="submit" class="btn primary" id="piSave">Save</button></div>
        </form>
      </div>

      <div class="settings-row">
        <div class="label-col"><h2>Report email</h2><p>SMTP server for sending reports from the Reports page.</p>
          <div class="summary well"><p class="small">Sender: <b>${esc(m.smtp_from || m.smtp_user || 'not set')}</b></p>
            <p class="small muted" style="margin-top:4px">${lastMail ? `Last sent ${esc(atlasFmt.dateTime(atlasLocalIso(lastMail.timestamp)))}.` : 'No emails sent yet.'}</p></div></div>
        <form class="settings-panel" id="smForm" novalidate>
          ${smMissingPublicBase ? `<div class="alert warning small" style="margin-bottom:12px;padding:10px 12px;background:rgba(217,119,6,0.1);border-left:3px solid #d97706;border-radius:4px;display:flex;align-items:flex-start;gap:8px" role="alert">
            <span style="font-size:16px;line-height:1">⚠️</span>
            <div><b>Public report URL not set</b><br>
            Report links in emails will use the sender's local host, which recipients outside the network may not be able to reach. Fill in <i>Public app URL</i> below.</div>
          </div>` : ''}
          <div class="form-grid">${inp('smHost', `Host SMTP${star}`, m.smtp_host, 'aria-required="true"')}${inp('smPort', 'Port', m.smtp_port, 'inputmode="numeric"')}${inp('smUser', `Username${star}`, m.smtp_user, 'autocomplete="off" aria-required="true"')}
            <div class="field"><label for="smPass">Password${m.hasPassword ? '' : star}</label><input class="input" id="smPass" type="password" autocomplete="new-password" placeholder="${passPh(m.hasPassword, m.passwordManagedByEnv)}" aria-describedby="smPass-h" aria-required="${m.hasPassword ? 'false' : 'true'}" ${m.passwordManagedByEnv ? 'disabled' : ''}><span class="hint" id="smPass-h">${m.passwordManagedByEnv ? 'Managed through the ATLAS_SMTP_PASSWORD environment variable on the server.' : ''}</span></div></div>
          ${inp('smFrom', `Sender address${star}`, m.smtp_from, 'autocomplete="off" aria-required="true"')}
          ${inp('smPublicBase', 'Public app URL (e.g. https://atlas.pertamina.com)', m.public_base, 'placeholder="https://atlas.pertamina.com"')}
          <label class="switch-row"><span class="t"><b>Use TLS (STARTTLS)</b><p>Port 465 uses SMTPS automatically.</p></span><span class="toggle"><input type="checkbox" id="smTls" ${m.use_tls ? 'checked' : ''} aria-label="Use TLS"><span></span></span></label>
          <div class="foot"><button type="button" class="btn" id="smTest">Send test email</button><button type="submit" class="btn primary" id="smSave">Save</button></div>
        </form>
      </div>
    </div>`;

    const NO_CHANGE = 'No changes to save';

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
      if (atlasIsDirty(piForm, piBase)) { atlasToast.warning('Save the PI settings first, then test the connection.'); return; }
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
      if (atlasIsDirty(smForm, smBase)) { atlasToast.warning('Save the email settings first, then send a test email.'); return; }
      const to = (m.smtp_from || m.smtp_user || '').trim();
      if (!to) { atlasToast.warning('Fill in the sender address first. The test email is sent to that address.'); return; }
      const now = atlasLocalIso(AtlasClock.now());
      const html = `<div style="font-family:'IBM Plex Sans',Arial,sans-serif;font-size:13px;color:#131416;padding:16px"><p style="margin:0 0 8px">Test email from ATLAS 3SIXTY.</p><p style="margin:0;color:#5d5f60">Sent ${esc(atlasFmt.dateTime(now))} via ${esc(m.smtp_host || '-')}:${esc(String(m.smtp_port || ''))}. If this email arrives, the SMTP settings are correct.</p></div>`;
      const r = await atlasApi('reportController.php', { method: 'POST', json: { action: 'send_email', to: [to], subject: 'ATLAS 3SIXTY test email', html } });
      if (atlasToast.respond(r)) AtlasShell.refresh();
    });
  }

  AtlasShell.register('pengaturan', { render, unmount() { if (location.hash !== '#pengaturan') piTestText = null; } });
})();

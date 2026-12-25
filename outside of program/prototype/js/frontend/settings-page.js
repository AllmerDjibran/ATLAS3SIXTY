// ==========================================
// PENGATURAN (khusus admin): sesi idle (auth.php set_idle_minutes), PI Historian (piController.php action=settings
// dan action=test), email laporan (reportController.php email_config / save_email_config, email uji lewat send_email).
// Kata sandi PI dan SMTP tidak pernah dikirim balik ke browser; kolomnya kosong dan diisi hanya untuk mengganti.
// ==========================================
(() => {
  const esc = escapeHtml;
  let piTestText = null;   // hasil "Uji koneksi" terakhir, tampil sampai pengguna pindah layar

  async function render(sheet) {
    const [ses, pi, em, lg, tg] = await Promise.all([atlasApi('auth.php?action=session_check'), atlasApi('piController.php?action=settings'),
      atlasApi('reportController.php?what=email_config'), atlasApi('reportController.php?what=log'), atlasApi('tagController.php?all=1')]);
    const idle = ses.idleMinutes || 15;
    const p = pi.status === 'success' ? pi.data : {};
    const m = em.status === 'success' ? em.data : {};
    const lastMail = (lg.status === 'success' ? lg.data : []).find((l) => l.action === 'email');
    const piPoints = (tg.status === 'success' ? tg.data : []).filter((t) => t.pi_tag).length;
    const inp = (id, label, v, extra = '') => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" value="${esc(v ?? '')}" ${extra}></div>`;
    const passPh = (has) => (has ? 'Tersimpan. Isi untuk mengganti' : 'Belum diisi');

    sheet.innerHTML = `<div class="view settings-view">
      <div class="title-row"><div><h1>Pengaturan</h1><p class="sub">Berlaku untuk semua pengguna. Hanya admin yang bisa mengubah.</p></div></div>

      <div class="settings-row">
        <div class="label-col"><h2>Sesi pengguna</h2><p>Pengguna yang tidak aktif keluar otomatis. Satu akun hanya boleh punya satu sesi aktif.</p></div>
        <form class="settings-panel" id="idleForm" novalidate>
          <div class="field"><label for="idle">Keluar otomatis setelah</label>
            <div class="inline-unit"><input class="input" id="idle" style="width:96px" value="${idle}" inputmode="numeric" aria-describedby="idle-h"><span class="muted">menit tanpa aktivitas</span></div>
            <span class="hint" id="idle-h">1 sampai 720 menit. Peringatan muncul 1 menit sebelumnya.</span><span class="err" id="idleErr" role="alert" hidden></span></div>
          <div class="foot"><button type="submit" class="btn primary" id="idleSave">Simpan</button></div>
        </form>
      </div>

      <div class="settings-row">
        <div class="label-col"><h2>PI Historian</h2><p>Nilai live di Viewer dibaca lewat server ATLAS. Browser tidak pernah menghubungi PI langsung.</p>
          <div class="summary well"><span class="pill">Simulasi</span><p class="small muted" style="margin-top:6px">${piPoints} tag punya titik PI. Di prototipe nilainya dibuat secara simulasi, tidak dibaca dari server PI.</p></div></div>
        <form class="settings-panel" id="piForm" novalidate>
          ${inp('piUrl', 'Alamat PI Web API', p.baseUrl, 'placeholder="https://server/piwebapi"')}
          <div class="form-grid">${inp('piUser', 'Nama pengguna', p.username, 'autocomplete="off"')}
            <div class="field"><label for="piPass">Kata sandi</label><input class="input" id="piPass" type="password" autocomplete="new-password" placeholder="${passPh(p.hasPassword)}" aria-describedby="piPass-h"><span class="hint" id="piPass-h">Tidak pernah dikirim kembali ke browser.</span></div></div>
          <div class="form-grid">
            <div class="field"><label for="piPoll">Interval baca</label><div class="inline-unit"><input class="input" id="piPoll" style="width:96px" value="${p.pollInterval ?? 60}" inputmode="numeric"><span class="muted">detik</span></div><span class="hint">5 sampai 3600 detik.</span></div>
            <div class="field"><label for="piStale">Nilai dianggap basi setelah</label><div class="inline-unit"><input class="input" id="piStale" style="width:96px" value="${p.staleMinutes ?? 5}" inputmode="numeric"><span class="muted">menit</span></div><span class="hint">Batas bawaan untuk tag yang tidak punya batas sendiri.</span></div>
          </div>
          <label class="switch-row"><span class="t"><b>Abaikan verifikasi sertifikat TLS</b><p>Hanya untuk server PI dengan sertifikat buatan sendiri.</p></span><span class="toggle"><input type="checkbox" id="piTls" ${p.insecureTls ? 'checked' : ''} aria-label="Abaikan verifikasi sertifikat TLS"><span></span></span></label>
          ${piTestText ? `<div class="well small" id="piTestResult" role="status">${esc(piTestText)}</div>` : ''}
          <div class="foot"><button type="button" class="btn" id="piTest">Uji koneksi</button><button type="submit" class="btn primary" id="piSave">Simpan</button></div>
        </form>
      </div>

      <div class="settings-row">
        <div class="label-col"><h2>Email laporan</h2><p>Server SMTP untuk mengirim laporan dari layar Laporan.</p>
          <div class="summary well"><p class="small">Pengirim: <b>${esc(m.smtp_from || m.smtp_user || 'belum diisi')}</b></p>
            <p class="small muted" style="margin-top:4px">${lastMail ? `Terakhir terkirim ${esc(atlasFmt.dateTime(atlasLocalIso(lastMail.timestamp)))}.` : 'Belum ada email terkirim.'} Di prototipe, email masuk ke Kotak keluar (simulasi), tidak benar-benar dikirim.</p></div></div>
        <form class="settings-panel" id="smForm" novalidate>
          <div class="form-grid">${inp('smHost', 'Host SMTP', m.smtp_host)}${inp('smPort', 'Port', m.smtp_port, 'inputmode="numeric"')}${inp('smUser', 'Nama pengguna', m.smtp_user, 'autocomplete="off"')}
            <div class="field"><label for="smPass">Kata sandi</label><input class="input" id="smPass" type="password" autocomplete="new-password" placeholder="${passPh(m.hasPassword)}"></div></div>
          ${inp('smFrom', 'Alamat pengirim', m.smtp_from, 'autocomplete="off"')}
          <label class="switch-row"><span class="t"><b>Pakai TLS (STARTTLS)</b><p>Port 465 otomatis memakai SMTPS.</p></span><span class="toggle"><input type="checkbox" id="smTls" ${m.use_tls ? 'checked' : ''} aria-label="Pakai TLS"><span></span></span></label>
          <div class="foot"><button type="button" class="btn" id="smTest">Kirim email uji</button><button type="submit" class="btn primary" id="smSave">Simpan</button></div>
        </form>
      </div>
    </div>`;

    const NO_CHANGE = 'Tidak ada perubahan untuk disimpan';

    // ---------- sesi ----------
    const idleForm = sheet.querySelector('#idleForm'), idleErr = sheet.querySelector('#idleErr'), idleIn = sheet.querySelector('#idle');
    const idleBase = atlasSnapshot(idleForm);
    const idleProblem = () => { const v = idleIn.value.trim(); return /^\d+$/.test(v) && +v >= 1 && +v <= 720 ? '' : 'Masukkan jumlah menit antara 1 - 720.'; };
    idleIn.addEventListener('input', () => { if (!idleErr.hidden && !idleProblem()) idleErr.hidden = true; });
    idleForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = idleProblem();
      if (msg) { idleErr.textContent = msg; idleErr.hidden = false; idleIn.focus(); return; }
      if (!atlasIsDirty(idleForm, idleBase)) { atlasToast.info(NO_CHANGE); return; }
      const r = await atlasApi('auth.php', { method: 'POST', form: { action_type: 'set_idle_minutes', idle_minutes: idleIn.value.trim() } });
      if (atlasToast.respond(r)) AtlasShell.refresh();
    });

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
        smtp_host: v('#smHost'), smtp_port: v('#smPort'), smtp_user: v('#smUser'), smtp_password: v('#smPass'), smtp_from: v('#smFrom'), use_tls: smForm.querySelector('#smTls').checked } } });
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

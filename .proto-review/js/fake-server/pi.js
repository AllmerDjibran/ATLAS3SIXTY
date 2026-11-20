// ==========================================
// piController.php (palsu, SIMULASI), meniru piController.php 14.8.0. Prototipe tidak terhubung ke PI Web API.
// POST ?action=batch + JSON {paths:[...]} -> {status, data:[{piTag, value, timestamp, uom, status, simulated}]}
// GET/POST ?action=settings, ?action=test (lihat di bawah).
// Nilai = basis per titik (SIM_BASE, atau hash nama titik) + gelombang sinus ±2% per 60 detik.
// `simulated` adalah tambahan prototipe (PORTING.md).
// ==========================================
(() => {
  // Angka dasar simulasi per titik PI data contoh (dulu disimpan di kolom pi_var_name, yang di aplikasi adalah nama variabel).
  const SIM_BASE = {
    'CDU.PI1011.PV': 12.4, 'CDU.FT1012.PV': 412.6, 'CDU.TI1013.PV': 71.8, 'CDU.TI1043.PV': 341.6, 'CDU.LI1052.PV': 54.2,
    'NHT.TI2011.PV': 296, 'NHT.VI2021.PV': 4.9, 'TK.LI2201.PV': 13.82, 'UTL.PI3102.PV': 18.6,
    '\\\\PTMRU5BPNPPIS01\\1:FC0862.PV': 185.6, '1:FC0862.PV': 185.6, '001-FV-0862': 185.6,
  };
  // Simulasi titik yang berhenti update (tag exception-based yang macet): timestamp-nya tidak pernah maju,
  // supaya penanda "Tidak update" di Viewer bisa diperlihatkan.
  const FROZEN = { 'UTL.PI3102.PV': '2026-10-29T06:00:00.000Z' };
  function base(piTag) {
    const tag = AtlasStore.table('tags').find((t) => t.pi_tag === piTag);
    const uom = tag ? tag.pi_unit || '' : '';
    if (SIM_BASE[piTag] !== undefined) return { value: SIM_BASE[piTag], uom };
    const h = [...piTag].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 10007, 17);
    return { value: (h % 1000) / 10, uom };
  }
  function simulate(piTag) {
    const b = base(piTag);
    const t = AtlasClock.now().getTime() / 1000;
    const phase = ([...piTag].reduce((a, c) => a + c.charCodeAt(0), 0) % 60) / 60 * 2 * Math.PI;
    const wobble = Math.sin((t / 60) * 2 * Math.PI + phase) * 0.02;
    const decimals = String(b.value).includes('.') ? String(b.value).split('.')[1].length : 1;
    const value = Number((b.value * (1 + wobble)).toFixed(Math.max(1, decimals)));
    return { piTag, value, timestamp: FROZEN[piTag] || AtlasClock.now().toISOString(), uom: b.uom, status: 'Good', simulated: true };
  }

  AtlasFakeServer.register('piController.php', async (req) => {
    if (!req.session) return { status: 'error', message: 'Silakan login terlebih dahulu.' };
    if (!fsApproved(req.session)) return { status: 'error', message: 'Akses ditolak. Akun Anda belum disetujui.' };
    const action = req.query.action || req.form.action || '';
    if (req.method === 'POST' && action === 'batch') {
      if (!req.json || typeof req.json !== 'object') return { status: 'error', message: 'Body JSON tidak valid.' };
      const input = req.json.paths ?? [];
      if (!Array.isArray(input)) return { status: 'error', message: 'Field paths harus berupa array.' };
      const paths = [...new Set(input.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean))];
      if (!paths.length) return { status: 'success', data: [] };
      if (paths.length > 100) return { status: 'error', message: 'Maksimal 100 tag per permintaan batch.' };
      if (!fsSetting('pi_base_url').trim()) {
        return { status: 'success', data: paths.map((p) => ({ piTag: p, value: null, timestamp: null, uom: '', status: 'Not Configured', error: 'PI not configured' })) };
      }
      return { status: 'success', data: paths.map(simulate) };
    }

    if (req.method === 'GET' && action === 'settings') {
      return { status: 'success', data: {
        baseUrl: fsSetting('pi_base_url'), username: fsSetting('pi_username'), hasPassword: fsSetting('pi_password') !== '',
        pollInterval: parseInt(fsSetting('pi_poll_interval', '60'), 10) || 60, staleMinutes: parseInt(fsSetting('pi_stale_minutes', '5'), 10) || 5,
        insecureTls: fsSetting('pi_insecure_tls', '0') === '1',
      } };
    }
    if (req.method === 'POST' && action === 'settings') {
      if (!fsIsAdmin(req.session)) return { status: 'error', message: 'Hanya admin yang dapat mengubah pengaturan PI.' };
      const f = req.form;
      const baseUrl = String(f.base_url ?? '').trim();
      // Padanan FILTER_VALIDATE_URL: harus URL lengkap dengan skema dan host.
      if (baseUrl !== '' && !/^[a-z][a-z0-9+.-]*:\/\/[^\s/?#]+[^\s]*$/i.test(baseUrl)) return { status: 'error', message: 'Base URL tidak valid (harus URL lengkap, mis. https://server/piwebapi).' };
      const poll = Math.max(5, Math.min(3600, parseInt(f.poll_interval ?? 60, 10) || 0));
      const stale = parseInt(f.stale_minutes ?? 5, 10) || 0;
      if (stale < 1 || stale > 10080) return { status: 'error', message: 'Batas stale default harus 1..10080 menit.' };
      await AtlasStore.transaction(async () => {
        fsSetSetting('pi_base_url', baseUrl);
        fsSetSetting('pi_username', String(f.username ?? '').trim());
        if (String(f.password ?? '') !== '') fsSetSetting('pi_password', String(f.password));
        fsSetSetting('pi_poll_interval', String(poll));
        fsSetSetting('pi_stale_minutes', String(stale));
        fsSetSetting('pi_insecure_tls', f.insecure_tls && f.insecure_tls !== '0' ? '1' : '0');
        AtlasStore.table('pi_webids').removeWhere(() => true);   // konfigurasi berubah: cache WebId tidak relevan
      });
      return { status: 'success', message: 'Pengaturan PI berhasil diperbarui.' };
    }
    // Uji koneksi: prototipe tidak menghubungi server PI, jadi hasilnya diberi label simulasi.
    if (action === 'test') {
      const base = fsSetting('pi_base_url').trim();
      if (!base) return { status: 'error', message: 'Alamat PI Web API belum diisi.' };
      const host = base.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0];
      return { status: 'success', simulated: true, message: `Uji koneksi disimulasikan: prototipe tidak menghubungi ${host}. Aplikasi sebenarnya memanggil ${base.replace(/\/+$/, '')}/system/versions.` };
    }
    return { status: 'error', message: 'Aksi PI tidak dikenal.' };
  });
})();

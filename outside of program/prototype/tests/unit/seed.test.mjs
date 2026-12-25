import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadServer } from '../lib/load-server.mjs';
import { REPO_ROOT, PROTO_DIR } from '../lib/server.mjs';
// Path seed berawalan prototype/ menunjuk ke berkas bawaan prototipe (lihat atlasFileUrl).
const onDisk = (p) => (String(p).startsWith('prototype/') ? join(PROTO_DIR, p.slice(10)) : join(REPO_ROOT, p));

// Kolom tiap tabel, disalin dari databaseConnection.php dan auth.php (user_presence).
// rp_docs dan rp_outbox adalah tabel khusus prototipe (lihat PORTING.md).
const SCHEMA = {
  users: ['id', 'username', 'password', 'role', 'status', 'created_at', 'updated_at', 'session_token'],
  user_presence: ['username', 'last_seen'],
  scenes: ['id', 'scene_id', 'title', 'area', 'latitude', 'longitude', 'panorama', 'default_yaw', 'default_pitch', 'h_fov', 'north_offset', 'capture_date'],
  nav_links: ['id', 'scene_id', 'target_scene_id', 'label', 'symbol', 'pitch', 'yaw', 'target_pitch', 'target_yaw'],
  observations: ['id', 'observation_id', 'scene_id', 'type', 'status', 'status_change_date', 'title', 'person_in_charge', 'due_date', 'detailed_description', 'pitch', 'yaw', 'created_by', 'created_at', 'updated_at', 'title_or_description'],
  observation_attachments: ['id', 'observation_id', 'file_path', 'file_size', 'created_at'],
  observation_status_history: ['id', 'observation_id', 'status', 'changed_by', 'changed_at'],
  tags: ['id', 'scene_id', 'icon', 'label', 'description', 'link', 'pitch', 'yaw', 'equipment_id', 'manufacturer', 'model', 'spec', 'location', 'install_date', 'datasheet_url', 'pi_tag', 'pi_unit', 'pi_var_name', 'pi_stale_minutes', 'created_at', 'updated_at'],
  procedures: ['id', 'title', 'description', 'steps', 'grading', 'timing', 'enrolled', 'created_by', 'created_at'],
  procedure_runs: ['id', 'scenario_id', 'username', 'start_time', 'end_time', 'step_results', 'score', 'passed', 'timed_out', 'out_of_order', 'created_at'],
  rp_snippets: ['id', 'data', 'updated_at'],
  rp_templates: ['id', 'data', 'updated_at'],
  rp_groups: ['id', 'data', 'updated_at'],
  rp_report_log: ['id', 'action', 'report_title', 'recipients', 'file_name', 'user', 'timestamp'],
  settings: ['key', 'value'],
  login_attempts: ['id', 'username', 'ip', 'attempted_at'],
  rp_docs: ['id', 'name', 'folder', 'path', 'size', 'created_by', 'created_at'],
  rp_outbox: ['id', 'recipients', 'subject', 'html', 'attachment_path', 'attachment_name', 'sent_by', 'sent_at'],
};
const OBS_TYPES = ['Asset Integrity Issue', 'Scaffolding', 'Access Control', 'Safety Hazard', 'Environmental', 'Corrosion', 'Leak / Spill', 'Equipment Damage', 'Housekeeping', 'Work Permit', 'Other'];
const SYMBOLS = ['up', 'down', 'right', 'left', 'up-right', 'up-left', 'down-right', 'down-left'];

const getSeed = async () => (await loadServer()).seed;

test('seedHasEveryTable', async () => {
  const seed = await getSeed();
  assert.deepEqual(Object.keys(seed).sort(), Object.keys(SCHEMA).sort());
});

test('seedTablesMatchSchemaColumns', async () => {
  const seed = await getSeed();
  for (const [table, rows] of Object.entries(seed)) {
    for (const row of rows) {
      const extra = Object.keys(row).filter((k) => !SCHEMA[table].includes(k));
      assert.deepEqual(extra, [], `${table} punya kolom asing: ${extra}`);
    }
  }
});

test('seedForeignKeysResolve', async () => {
  const seed = await getSeed();
  const sceneIds = new Set(seed.scenes.map((s) => s.id));
  for (const t of seed.tags) assert.ok(sceneIds.has(t.scene_id), `tag ${t.label}`);
  for (const l of seed.nav_links) {
    assert.ok(sceneIds.has(l.scene_id) && sceneIds.has(l.target_scene_id), `tautan ${l.id}`);
    assert.notEqual(l.scene_id, l.target_scene_id);
    assert.ok(SYMBOLS.includes(l.symbol));
  }
  for (const o of seed.observations) assert.ok(sceneIds.has(o.scene_id), o.observation_id);
  const obsIds = new Set(seed.observations.map((o) => o.observation_id));
  for (const h of seed.observation_status_history) assert.ok(obsIds.has(h.observation_id));
  const procIds = new Set(seed.procedures.map((p) => p.id));
  for (const r of seed.procedure_runs) assert.ok(procIds.has(r.scenario_id));
  for (const p of seed.procedures) for (const st of JSON.parse(p.steps)) assert.ok(sceneIds.has(Number(st.sceneId)), `langkah ${st.id}`);
});

test('seedStatusesUseDbValues', async () => {
  const seed = await getSeed();
  for (const o of seed.observations) {
    assert.ok(['Open', 'In Progress', 'Closed'].includes(o.status), o.status);
    assert.ok(OBS_TYPES.includes(o.type), o.type);
    assert.match(o.observation_id, /^OBS-\d{8}-[0-9A-F]{6}$/);
  }
  for (const u of seed.users) {
    assert.ok(['admin', 'contributor', 'visitor'].includes(u.role));
    assert.ok(['pending', 'approved', 'rejected'].includes(u.status));
  }
});

test('seedHistoryEndsAtCurrentStatus', async () => {
  const seed = await getSeed();
  for (const o of seed.observations) {
    const hist = seed.observation_status_history.filter((h) => h.observation_id === o.observation_id).sort((a, b) => a.changed_at.localeCompare(b.changed_at));
    assert.ok(hist.length > 0, o.observation_id);
    assert.equal(hist.at(-1).status, o.status, o.observation_id);
  }
});

test('seedPanoramasExist', async () => {
  const seed = await getSeed();
  const used = new Set(seed.scenes.map((s) => s.panorama));
  assert.equal(used.size, 4);
  for (const p of used) assert.ok(existsSync(onDisk(p)), p);
  assert.ok(seed.tags.filter((t) => t.datasheet_url).every((t) => existsSync(onDisk(t.datasheet_url))));
});

test('seedHasDemoAccountsThatLogIn', async () => {
  const { atlasApi, seed } = await loadServer();
  for (const [u, p] of [['admin', 'Admin-Atlas-2026'], ['insp.statik01', 'Kontributor-2026'], ['opr.cdu03', 'Pengunjung-2026']]) {
    const r = await atlasApi('auth.php', { method: 'POST', form: { action_type: 'login', inputUser: u, inputPass: p } });
    assert.equal(r.status, 'success', u);
  }
  assert.equal(seed.users.filter((u) => u.status === 'pending').length, 3);
});

test('seedSceneCountsAndFindings', async () => {
  const seed = await getSeed();
  assert.equal(seed.scenes.length, 12);
  assert.equal(seed.scenes.find((s) => s.scene_id === 'CDU-03').north_offset, null);
  assert.equal(seed.tags.filter((t) => !t.datasheet_url).length, 3);
  const open = seed.observations.filter((o) => o.status !== 'Closed');
  assert.equal(open.length, 11);
  const nht03 = seed.scenes.find((s) => s.scene_id === 'NHT-03').id;
  assert.equal(seed.nav_links.filter((l) => l.scene_id === nht03).length, 0);
});

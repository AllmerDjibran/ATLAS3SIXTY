# Struktur File JavaScript

File asli dipecah menjadi 7 file per bagian fungsionalnya. Karena file-file ini
**bukan** ES module (tidak pakai `import`/`export`), semua tetap berbagi
scope global di browser — jadi **urutan `<script>` di HTML wajib** seperti di
bawah ini, supaya fungsi/variabel yang dipakai lintas-file (`escapeHtml`,
`loadPannellumViewer`, `viewer`, `allScenes`, `fetchData`) sudah tersedia saat
dibutuhkan.

## Urutan load di HTML

```html
<script src="js/frontend/utils.js"></script>
<script src="js/frontend/pannellum-viewer.js"></script>
<script src="js/frontend/tab-management.js"></script>
<script src="js/frontend/image-preview.js"></script>
<script src="js/frontend/map-picker.js"></script>
<script src="js/frontend/scene-management.js"></script>
<script src="js/frontend/user-management.js"></script>
```

## Isi tiap file

| File | Isi | Bergantung pada |
|---|---|---|
| `utils.js` | `escapeHtml()`, `atlasToast` (notifikasi), `atlasConfirm` (modal konfirmasi), `atlasPrompt` (modal input nilai), `atlasSnapshot`/`atlasIsDirty`, `atlasLoadScenes` (request `getScenes.php` bersama) | – |
| `pannellum-viewer.js` | Variabel global `viewer`, `loadPannellumViewer()` | – |
| `tab-management.js` | Tab login/register + tab utama aplikasi (Viewer, Config, Tag Editor, dst) | – |
| `image-preview.js` | Preview gambar panorama saat file dipilih di form Config | – |
| `map-picker.js` | Leaflet map picker untuk input koordinat lat/lng | – |
| `scene-management.js` | Variabel global `allScenes`, CRUD scene (`loadScenes`, `renderSceneList`, `populateForm`), submit/hapus form panorama, search scene | `utils.js`, `pannellum-viewer.js` |
| `user-management.js` | Search user, toggle form tambah akun, submit tambah akun, `fetchData`, update/reset password/hapus user (pesan lewat `atlasToast`) | `utils.js` |

Tidak ada logika di file-file ini yang berjalan di server — semuanya client-side.
Backend tetap berada di file PHP terpisah (`configFormController.php`,
`deleteScene.php`, `getScenes.php`, `getAccounts.php`, `userManagement.php`)
yang dipanggil lewat `fetch()`.

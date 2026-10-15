<?php
// Data Manager = gabungan lama Nav Links + Tag Editor + Observations dalam satu halaman.
// Toggle mode menentukan tabel mana yang ditampilkan.
$dmCanEdit = (($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved');
$dmIsAdmin = ($userRole === 'admin') && ($userStatus === 'approved');
$dmVisible = ($userRole !== 'guest') && ($userStatus === 'approved');
?>
<div id="panelDataManager" class="<?php echo $dmVisible ? '' : 'hidden'; ?> hidden"
     data-visible="<?php echo $dmVisible ? '1' : '0'; ?>"
     data-can-edit="<?php echo $dmCanEdit ? '1' : '0'; ?>" data-admin="<?php echo $dmIsAdmin ? '1' : '0'; ?>">
<div class="te-layout">

    <div class="te-card">
        <div class="te-toolbar">
            <div class="te-toolbar-left">
                <h4 id="dmSectionTitle">👁️ Observations</h4>
            </div>
            <div class="te-toolbar-right">
                <button type="button" id="dmBtnAdd" class="btn-sm hidden">+ Baru</button>
                <button type="button" id="dmBtnPiSettings" class="btn-sm hidden">⚙️ Pengaturan PI</button>
            </div>
        </div>

        <div class="te-toolbar dm-filterbar">
            <div class="te-toolbar-left">
                <select id="dmAreaFilter" title="Filter area">
                    <option value="">Semua area</option>
                </select>
                <select id="dmSceneFilter" title="Filter scene">
                    <option value="">Semua scene</option>
                </select>
                <select id="dmStatusFilter" title="Filter status" class="hidden">
                    <option value="">Semua status</option>
                </select>
                <select id="dmTypeFilter" title="Filter tipe" class="hidden">
                    <option value="">Semua tipe</option>
                </select>
                <input type="text" id="dmSearch" placeholder="Cari...">
                <button type="button" id="dmSearchClear" class="btn-sm hidden">✕</button>
                <span id="dmRowCount" class="te-count"></span>
            </div>
            <div class="te-toolbar-right">
                <button type="button" id="dmBtnSaveAll" class="obs-save hidden">💾 Save All Changes</button>
                <button type="button" id="dmBtnDiscard" class="btn-sm hidden">↩ Discard Changes</button>
                <button type="button" id="dmBtnCsv" class="btn-sm">⬇ Download CSV</button>
            </div>
        </div>

        <div id="dmUnsavedBanner" class="te-unsaved-banner hidden">⚠ Anda memiliki perubahan yang belum disimpan.</div>

        <div class="te-table-wrap">
            <table class="te-table">
                <thead id="dmHead"></thead>
                <tbody id="dmBody"></tbody>
            </table>
            <div id="dmEmpty" class="no-links-text hidden">Tidak ada data yang cocok.</div>
        </div>
    </div>
</div>

<!-- ============ MODAL FORM (latar gelap) ============ -->
<div id="dmModalBackdrop" class="dm-backdrop hidden">

    <!-- Form Nav Link -->
    <div id="dmNavForm" class="dm-modal navlink-form hidden" data-dmform="nav">
        <div class="navlink-form-head">
            <h5 id="dmNavFormTitle">Tambah Nav Link</h5>
            <button type="button" class="btn-sm" data-dmclose title="Tutup">✕</button>
        </div>
        <div class="navlink-form-body">
            <section class="nl-group">
                <h6 class="nl-group-title"><span class="nl-step">1</span> Scene &amp; Tujuan</h6>
                <div class="nl-grid">
                    <div class="nl-field">
                        <label for="dmNavScene">Scene Sumber</label>
                        <select id="dmNavScene"><option value="">Pilih scene...</option></select>
                    </div>
                    <div class="nl-field">
                        <label for="dmNavTarget">Scene Tujuan</label>
                        <select id="dmNavTarget"><option value="">Pilih scene tujuan...</option></select>
                    </div>
                    <div class="nl-field">
                        <label for="dmNavSymbol">Simbol</label>
                        <select id="dmNavSymbol"></select>
                    </div>
                    <div class="nl-field nl-field-wide">
                        <label for="dmNavLabel">Label</label>
                        <input type="text" id="dmNavLabel" placeholder="mis. Menuju Lobi">
                    </div>
                </div>
            </section>

            <section class="nl-group">
                <h6 class="nl-group-title"><span class="nl-step">2</span> Posisi Panah di Scene Sumber</h6>
                <div class="nl-coords">
                    <div class="nl-field">
                        <label for="dmNavPitch">Pitch</label>
                        <input type="number" step="any" id="dmNavPitch" placeholder="Pin dari panorama" readonly>
                    </div>
                    <div class="nl-field">
                        <label for="dmNavYaw">Yaw</label>
                        <input type="number" step="any" id="dmNavYaw" placeholder="Pin dari panorama" readonly>
                    </div>
                    <div class="nl-inline-actions">
                        <button type="button" id="dmNavBtnPin" class="btnOrientation">📍 Pin Posisi di Panorama</button>
                    </div>
                </div>
            </section>

            <section class="nl-group">
                <h6 class="nl-group-title">
                    <span class="nl-step">3</span> Arah Kedatangan di Scene Tujuan
                    <span class="fieldBadge">opsional</span>
                </h6>
                <div class="nl-coords">
                    <div class="nl-field">
                        <label for="dmNavArrPitch">Pitch</label>
                        <input type="number" step="any" id="dmNavArrPitch" placeholder="Default" readonly>
                    </div>
                    <div class="nl-field">
                        <label for="dmNavArrYaw">Yaw</label>
                        <input type="number" step="any" id="dmNavArrYaw" placeholder="Default" readonly>
                    </div>
                    <div class="nl-inline-actions">
                        <button type="button" id="dmNavBtnPinArrival" class="btnOrientation">🎯 Pin Arrival View</button>
                        <button type="button" id="dmNavBtnResetArrival" class="btn-sm" title="Kosongkan, pakai orientasi default">↺ Reset</button>
                    </div>
                </div>
            </section>
        </div>
        <div class="navlink-form-footer">
            <button type="button" data-dmsave>💾 Simpan Link</button>
            <button type="button" class="btn-sm" data-dmclose>✕ Batal</button>
        </div>
    </div>

    <!-- Form Tag lengkap (ID sama dengan form tag Config agar reuse pi-historian.js) -->
    <div id="dmTagForm" class="dm-modal navlink-form hidden" data-dmform="tag">
        <div class="navlink-form-head">
            <h5 id="dmTagFormTitle">Tambah Tag</h5>
            <button type="button" class="btn-sm" data-dmclose title="Tutup">✕</button>
        </div>
        <div class="navlink-form-body">
            <section class="nl-group">
                <h6 class="nl-group-title"><span class="nl-step">1</span> Informasi Dasar</h6>
                <div class="nl-grid">
                    <div class="nl-field">
                        <label for="dmTagScene">Scene</label>
                        <select id="dmTagScene"><option value="">Pilih scene...</option></select>
                    </div>
                    <div class="nl-field">
                        <label for="tagIcon">Ikon</label>
                        <select id="tagIcon"></select>
                    </div>
                    <div class="nl-field nl-field-wide">
                        <label for="tagLabelInput">Label *</label>
                        <input type="text" id="tagLabelInput" maxlength="200" placeholder="mis. Pompa Transfer P-101A">
                    </div>
                </div>
                <div class="nl-field">
                    <label for="tagDescInput">Deskripsi</label>
                    <textarea id="tagDescInput" rows="3" placeholder="Baris biasa = paragraf. Baris berisi | menjadi tabel. Dukung **bold**, *italic*, `code`."></textarea>
                </div>
                <div class="nl-field">
                    <label for="tagLinkInput">Link URL (opsional)</label>
                    <input type="url" id="tagLinkInput" placeholder="https://...">
                </div>
            </section>

            <section class="nl-group">
                <h6 class="nl-group-title"><span class="nl-step">2</span> Posisi Hotspot di Scene Ini</h6>
                <div class="nl-coords">
                    <div class="nl-field">
                        <label for="tagPitchInput">Pitch</label>
                        <input type="number" step="any" id="tagPitchInput" placeholder="Pitch" readonly>
                    </div>
                    <div class="nl-field">
                        <label for="tagYawInput">Yaw</label>
                        <input type="number" step="any" id="tagYawInput" placeholder="Yaw" readonly>
                    </div>
                    <div class="nl-inline-actions">
                        <button type="button" id="dmTagBtnPin" class="btnOrientation">🎯 Atur dari Viewer</button>
                    </div>
                </div>
                <div class="hint">Arahkan crosshair di viewer ke titik equipment, lalu Simpan.</div>
            </section>

            <section class="nl-group">
                <h6 class="nl-group-title">
                    <span class="nl-step">3</span> Data Equipment
                    <span class="fieldBadge">opsional</span>
                </h6>
                <div class="nl-grid">
                    <div class="nl-field">
                        <label for="tagEquipId">Tag Number</label>
                        <input type="text" id="tagEquipId" placeholder="mis. P-101A">
                    </div>
                    <div class="nl-field">
                        <label for="tagManufacturer">Manufacturer</label>
                        <input type="text" id="tagManufacturer">
                    </div>
                    <div class="nl-field">
                        <label for="tagModel">Model</label>
                        <input type="text" id="tagModel">
                    </div>
                    <div class="nl-field">
                        <label for="tagSpec">Spec</label>
                        <input type="text" id="tagSpec" placeholder="mis. 250 m³/h, 12 bar">
                    </div>
                    <div class="nl-field">
                        <label for="tagLocation">Location</label>
                        <input type="text" id="tagLocation">
                    </div>
                    <div class="nl-field">
                        <label for="tagDatasheetUrl">Datasheet URL</label>
                        <input type="url" id="tagDatasheetUrl" placeholder="https://...">
                    </div>
                </div>
            </section>

            <section class="nl-group">
                <h6 class="nl-group-title">
                    <span class="nl-step">4</span> PI Historian
                    <span class="fieldBadge">opsional</span>
                </h6>
                <div class="nl-grid">
                    <div class="nl-field nl-field-wide">
                        <label for="tagPiTag">PI Tag Path</label>
                        <input type="text" id="tagPiTag" placeholder="\\SERVER\UNIT.WORKING_VALUE">
                    </div>
                    <div class="nl-field">
                        <label for="tagPiVarName">Nama Variabel</label>
                        <input type="text" id="tagPiVarName" placeholder="mis. Discharge Pressure">
                    </div>
                    <div class="nl-field">
                        <label for="tagPiUnit">Unit</label>
                        <input type="text" id="tagPiUnit" placeholder="mis. bar">
                    </div>
                </div>
                <div class="pi-preview-row hidden" id="tagPiPreviewWrap">
                    <span class="pi-preview-label">Nilai terakhir:</span>
                    <span id="tagPiPreviewValue" class="pi-preview-value">—</span>
                    <button type="button" id="btnRefreshPiPreview" class="btn-sm">🔄 Cek Nilai</button>
                </div>
            </section>
        </div>
        <div class="navlink-form-footer">
            <button type="button" data-dmsave class="obs-save">💾 Simpan Tag</button>
            <button type="button" class="btn-sm" data-dmclose>✕ Batal</button>
        </div>
    </div>

    <!-- Form Observation -->
    <div id="dmObsForm" class="dm-modal navlink-form hidden" data-dmform="obs">
        <div class="navlink-form-head">
            <h5 id="dmObsFormTitle">Observation Baru</h5>
            <button type="button" class="btn-sm" data-dmclose title="Tutup">✕</button>
        </div>
        <div class="navlink-form-body">
            <section class="nl-group">
                <h6 class="nl-group-title"><span class="nl-step">1</span> Lokasi Marker</h6>
                <div class="nl-field">
                    <label for="dmObsScene">Scene</label>
                    <select id="dmObsScene"><option value="">Pilih scene...</option></select>
                </div>
                <div class="nl-coords">
                    <div class="nl-field">
                        <label for="dmObsPitch">Pitch</label>
                        <input type="number" step="any" id="dmObsPitch" placeholder="Pitch" readonly>
                    </div>
                    <div class="nl-field">
                        <label for="dmObsYaw">Yaw</label>
                        <input type="number" step="any" id="dmObsYaw" placeholder="Yaw" readonly>
                    </div>
                    <div class="nl-inline-actions">
                        <button type="button" id="dmObsBtnPin" class="btnOrientation">🎯 Atur dari Viewer</button>
                    </div>
                </div>
                <div class="hint">Pilih scene, lalu arahkan crosshair di viewer ke titik temuan.</div>
            </section>

            <section class="nl-group">
                <h6 class="nl-group-title"><span class="nl-step">2</span> Detail Temuan</h6>
                <div class="nl-field">
                    <label for="dmObsTitle">Judul</label>
                    <input type="text" id="dmObsTitle" maxlength="200" placeholder="mis. Pagar pembatas rusak">
                </div>
                <div class="nl-field">
                    <label for="dmObsDesc">Deskripsi</label>
                    <textarea id="dmObsDesc" rows="3" placeholder="Jelaskan temuan..."></textarea>
                </div>
                <div class="nl-grid">
                    <div class="nl-field">
                        <label for="dmObsType">Tipe</label>
                        <select id="dmObsType"><option value="">— Tanpa tipe —</option></select>
                    </div>
                    <div class="nl-field">
                        <label for="dmObsStatus">Status</label>
                        <select id="dmObsStatus">
                            <option value="Open">Open</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Closed">Closed</option>
                        </select>
                    </div>
                    <div class="nl-field">
                        <label for="dmObsPic">PIC</label>
                        <input type="text" id="dmObsPic" maxlength="100" placeholder="Penanggung jawab">
                    </div>
                    <div class="nl-field">
                        <label for="dmObsDue">Due Date</label>
                        <input type="date" id="dmObsDue">
                    </div>
                </div>
                <div class="hint" id="dmObsStatusInfo"></div>
            </section>

            <section class="nl-group">
                <h6 class="nl-group-title"><span class="nl-step">3</span> Media <span class="fieldBadge">opsional</span></h6>
                <div class="nl-field">
                    <div id="dmObsMediaList" class="obs-media-preview-list"></div>
                    <input type="file" id="dmObsMediaInput" accept="image/png, image/jpeg, image/webp, video/mp4, video/webm, video/quicktime" multiple>
                    <div id="dmObsMediaHint" class="hint">Maksimal 5 media. Foto JPG/PNG/WEBP maks 8 MB; video MP4/WEBM/MOV maks 25 MB.</div>
                </div>
            </section>
        </div>
        <div class="navlink-form-footer">
            <button type="button" data-dmsave class="obs-save">💾 Simpan Observation</button>
            <button type="button" class="btn-sm" data-dmclose>✕ Batal</button>
        </div>
    </div>

    <!-- Galeri media observation (pratinjau ala Google Drive) -->
    <div id="dmMediaGalleryModal" class="dm-modal dm-media-gallery navlink-form hidden" data-dmform="media">
        <div class="navlink-form-head">
            <h5 id="dmMediaGalleryTitle">Media</h5>
            <button type="button" class="btn-sm" data-dmclose title="Tutup">✕</button>
        </div>
        <div class="navlink-form-body">
            <div id="dmMediaGalleryGrid" class="dm-media-grid"></div>
            <div id="dmMediaGalleryEmpty" class="no-links-text hidden">Observation ini belum punya media.</div>
        </div>
    </div>

    <!-- Modal Pengaturan PI Historian (mount diisi pi-historian.js) -->
    <div id="dmPiModal" class="dm-modal dm-pi-modal navlink-form hidden" data-dmform="pi">
        <div class="navlink-form-head">
            <h5>📊 Pengaturan PI Historian</h5>
            <button type="button" class="btn-sm" data-dmclose title="Tutup">✕</button>
        </div>
        <div class="navlink-form-body">
            <div id="piSettingsMountModal" class="pi-settings-mount"></div>
        </div>
    </div>
</div>
</div>

<?php
// Hanya admin & contributor (approved) yang melihat form tambah/edit.
// Visitor hanya melihat daftar. Hak akses juga dicek di observationController.php.
$canEditObservations = (($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved');
?>
<div id="panelObservations" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden" data-can-edit="<?php echo $canEditObservations ? '1' : '0'; ?>">

    <!-- Daftar observation -->
    <section class="obs-main">
        <div class="obs-toolbar">
            <input type="text" id="obsSearch" placeholder="Cari judul, deskripsi, PIC...">
            <select id="obsFilterStatus" title="Filter status">
                <option value="">Semua status</option>
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Closed">Closed</option>
            </select>
            <select id="obsFilterType" title="Filter tipe">
                <option value="">Semua tipe</option>
            </select>
            <select id="obsFilterScene" title="Filter scene">
                <option value="">Semua scene</option>
            </select>
            <?php if ($canEditObservations): ?>
                <button type="button" id="btnNewObservation" class="btn-sm">+ Observation Baru</button>
            <?php endif; ?>
        </div>

        <div id="obsSummary" class="obs-summary"></div>

        <div id="obsList" class="obs-list">
            <div class="loading-text">Memuat data...</div>
        </div>
    </section>

    <?php if ($canEditObservations): ?>
    <!-- Form tambah / edit observation -->
    <aside id="obsFormPanel" class="obs-form-panel hidden">
        <form id="obsForm" enctype="multipart/form-data" novalidate>
            <div class="obs-form-head">
                <h3 id="obsFormTitle">Observation Baru</h3>
                <button type="button" id="btnCloseObsForm" class="btn-sm" title="Tutup form">✕</button>
            </div>

            <div class="obs-form-body">
                <input type="hidden" id="obsId" name="id">

                <!-- Lokasi marker -->
                <section class="nl-group">
                    <h6 class="nl-group-title"><span class="nl-step">1</span> Lokasi Marker</h6>
                    <div class="nl-field">
                        <label for="obsScene">Scene</label>
                        <select id="obsScene" name="scene_id">
                            <option value="" disabled selected>Pilih scene...</option>
                        </select>
                    </div>
                    <div class="nl-coords">
                        <div class="nl-field">
                            <label for="obsPitch">Pitch</label>
                            <input type="number" step="any" id="obsPitch" name="pitch" placeholder="Pitch" readonly>
                        </div>
                        <div class="nl-field">
                            <label for="obsYaw">Yaw</label>
                            <input type="number" step="any" id="obsYaw" name="yaw" placeholder="Yaw" readonly>
                        </div>
                        <div class="nl-inline-actions">
                            <button type="button" id="btnPickObsPosition" class="btnOrientation" title="Tentukan posisi marker dari viewer">
                                🎯 Atur dari Viewer
                            </button>
                        </div>
                    </div>
                    <div class="hint">Pilih scene, lalu arahkan crosshair di viewer ke titik temuan.</div>
                </section>

                <!-- Detail temuan -->
                <section class="nl-group">
                    <h6 class="nl-group-title"><span class="nl-step">2</span> Detail Temuan</h6>
                    <div class="nl-field">
                        <label for="obsTitle">Judul</label>
                        <input type="text" id="obsTitle" name="title" maxlength="200" placeholder="mis. Pagar pembatas rusak">
                    </div>
                    <div class="nl-field">
                        <label for="obsDescription">Deskripsi</label>
                        <textarea id="obsDescription" name="description" rows="4" placeholder="Jelaskan temuan..."></textarea>
                    </div>
                    <div class="nl-grid">
                        <div class="nl-field">
                            <label for="obsType">Tipe</label>
                            <select id="obsType" name="type">
                                <option value="">— Tanpa tipe —</option>
                            </select>
                        </div>
                        <div class="nl-field">
                            <label for="obsStatus">Status</label>
                            <select id="obsStatus" name="status">
                                <option value="Open">Open</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Closed">Closed</option>
                            </select>
                        </div>
                    </div>
                    <div class="hint" id="obsTypeHint"></div>
                    <div class="hint" id="obsStatusInfo"></div>
                </section>

                <!-- Penanggung jawab & foto -->
                <section class="nl-group">
                    <h6 class="nl-group-title"><span class="nl-step">3</span> Penanggung Jawab &amp; Lampiran</h6>
                    <div class="nl-grid">
                        <div class="nl-field">
                            <label for="obsPic">PIC</label>
                            <input type="text" id="obsPic" name="pic" maxlength="100" placeholder="Penanggung jawab">
                        </div>
                        <div class="nl-field">
                            <label for="obsDue">Due Date</label>
                            <input type="date" id="obsDue" name="due_date">
                        </div>
                    </div>
                    <div class="nl-field">
                        <label for="obsPhoto">Foto <span class="fieldBadge">opsional</span></label>
                        <div id="obsPhotoPreviewWrap" class="obs-photo-preview hidden">
                            <img id="obsPhotoPreview" src="" alt="Pratinjau foto">
                        </div>
                        <input type="file" id="obsPhoto" name="photo" accept="image/png, image/jpeg, image/webp">
                        <label id="obsRemovePhotoWrap" class="obs-check hidden">
                            <input type="checkbox" id="obsRemovePhoto" name="remove_photo" value="1"> Hapus foto saat ini
                        </label>
                        <div class="hint">JPG, PNG, atau WEBP. Maksimal 8 MB.</div>
                    </div>
                </section>
            </div>

            <div class="navlink-form-footer">
                <button type="submit" id="btnSaveObservation" class="obs-save">Simpan Observation</button>
                <button type="button" id="btnCancelObsForm" class="btn-sm">Batal</button>
            </div>
        </form>
    </aside>
    <?php endif; ?>
</div>

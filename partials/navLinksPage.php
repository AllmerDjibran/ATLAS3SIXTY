<!-- Halaman khusus manajemen Nav Link (lintas scene), layout mengacu ke AssetVerse -->
<div id="panelNavLinks" class="<?php echo ((($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
    <div class="te-layout">
        <div class="te-card">
            <div class="te-toolbar">
                <div class="te-toolbar-left">
                    <h4>🔗 Nav Links</h4>
                    <span id="nlxRowCount" class="te-count"></span>
                </div>
                <div class="te-toolbar-right nlx-actions">
                    <label class="nlx-scene-label" for="nlxSceneSelect">Scene Sumber</label>
                    <select id="nlxSceneSelect">
                        <option value="">Pilih scene...</option>
                    </select>
                    <button type="button" id="nlxBtnAdd" class="btn-sm">+ Tambah Link</button>
                </div>
            </div>

            <p class="hint" style="margin:0 0 10px">Klik <strong>+ Tambah Link</strong>, lalu <strong>konfirmasi crosshair di panorama</strong> untuk menempatkan panah.</p>

            <!-- Daftar nav link scene terpilih (baris ala .linkItem AssetVerse) -->
            <div id="nlxList" class="navlinks-list">
                <div class="no-links-text">Pilih scene sumber untuk melihat daftar nav link.</div>
            </div>

            <!-- Form tambah/edit, struktur grup mengikuti form nav link Config -->
            <div id="nlxForm" class="navlink-form hidden">
                <div class="navlink-form-head">
                    <h5 id="nlxFormTitle">Tambah Nav Link</h5>
                </div>

                <div class="navlink-form-body">
                    <section class="nl-group">
                        <h6 class="nl-group-title"><span class="nl-step">1</span> Tujuan &amp; Tampilan</h6>
                        <div class="nl-grid">
                            <div class="nl-field">
                                <label for="nlxTargetScene">Scene Tujuan</label>
                                <select id="nlxTargetScene">
                                    <option value="" disabled selected>Pilih scene tujuan...</option>
                                </select>
                            </div>
                            <div class="nl-field">
                                <label for="nlxSymbol">Simbol</label>
                                <select id="nlxSymbol">
                                    <option value="up">⬆️ Atas</option>
                                    <option value="up-right">↗️ Atas Kanan</option>
                                    <option value="right">➡️ Kanan</option>
                                    <option value="down-right">↘️ Bawah Kanan</option>
                                    <option value="down">⬇️ Bawah</option>
                                    <option value="down-left">↙️ Bawah Kiri</option>
                                    <option value="left">⬅️ Kiri</option>
                                    <option value="up-left">↖️ Atas Kiri</option>
                                </select>
                            </div>
                            <div class="nl-field nl-field-wide">
                                <label for="nlxLabel">Label</label>
                                <input type="text" id="nlxLabel" placeholder="mis. Menuju Lobi">
                            </div>
                        </div>
                    </section>

                    <section class="nl-group">
                        <h6 class="nl-group-title"><span class="nl-step">2</span> Posisi Panah di Scene Sumber</h6>
                        <div class="nl-coords">
                            <div class="nl-field">
                                <label for="nlxPitch">Pitch</label>
                                <input type="number" step="any" id="nlxPitch" placeholder="Pin dari panorama">
                            </div>
                            <div class="nl-field">
                                <label for="nlxYaw">Yaw</label>
                                <input type="number" step="any" id="nlxYaw" placeholder="Pin dari panorama">
                            </div>
                            <div class="nl-inline-actions">
                                <button type="button" id="nlxBtnRepin" class="btnOrientation" title="Tempatkan panah lewat crosshair panorama">
                                    📍 Pin Posisi di Panorama
                                </button>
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
                                <label for="nlxTargetPitch">Pitch</label>
                                <input type="number" step="any" id="nlxTargetPitch" placeholder="Default" readonly>
                            </div>
                            <div class="nl-field">
                                <label for="nlxTargetYaw">Yaw</label>
                                <input type="number" step="any" id="nlxTargetYaw" placeholder="Default" readonly>
                            </div>
                            <div class="nl-inline-actions">
                                <button type="button" id="nlxBtnPinArrival" class="btnOrientation" title="Muat scene tujuan dan arahkan crosshair ke arah kedatangan">
                                    🎯 Pin Arrival View
                                </button>
                                <button type="button" id="nlxBtnResetArrival" class="btn-sm" title="Kosongkan, pakai orientasi default scene tujuan">↺ Reset</button>
                            </div>
                        </div>
                        <div class="hint">Kosongkan untuk memakai orientasi default scene tujuan.</div>
                    </section>
                </div>

                <div class="navlink-form-footer">
                    <button type="button" id="nlxBtnSave">💾 Simpan Link</button>
                    <button type="button" id="nlxBtnCancel" class="btn-sm">✕ Batal</button>
                    <span id="nlxMsg" class="formNote hidden"></span>
                </div>
            </div>
        </div>
    </div>
</div>

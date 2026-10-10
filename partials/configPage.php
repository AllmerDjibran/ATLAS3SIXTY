<div id="panelConfig" class="<?php echo ((($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
    <!-- Form untuk upload panorama -->
    <form id="panoForm" action="configFormController.php" method="POST" enctype="multipart/form-data">
        <!-- Hidden input untuk mode Edit/Update -->
        <input type="hidden" name="id" id="formEditId">

        <div id="imagePreviewWrap">
            <img id="imagePreview" src="" alt="preview" class="hidden" />
            <span id="imagePreviewPlaceholder">No image selected</span>
        </div>

        <input id="panoramaUpload" name="panoramaUpload" type="file" accept=".png, .jpg, .jpeg" required>
        <div class="hint">Equirectangular images, 2:1 ratio (e.g. 4096×2048). JPG/PNG.</div>

        <input id="sceneId" name="sceneId" type="text" placeholder="Scene ID" required>

        <input id="area" name="area" type="text" placeholder="Area">

        <!-- Coordinates Inputs -->
        <input id="latInput" type="number" step="any" min="-90" max="90" name="latitude" placeholder="Latitude" required>
        <input id="lngInput" type="number" step="any" min="-180" max="180" name="longitude" placeholder="Longitude" required>

        <!-- Leaflet Map Container -->
        <div id="coordinatePickerMap"></div>

        <input type="datetime-local" id="captureDateTime" name="captureDateTime">

        <!-- Default Yaw, Pitch & tombol ambil arah pandang dari viewer -->
        <div class="formRow">
            <div class="formCol">
                <label for="default_yaw_input">Default Yaw</label>
                <input type="number" step="any" min="0" max="360" name="default_yaw" id="default_yaw_input" placeholder="Default Yaw">
            </div>
            <div class="formCol">
                <label for="default_pitch_input">Default Pitch</label>
                <input type="number" step="any" min="-90" max="90" name="default_pitch" id="default_pitch_input" placeholder="Default Pitch">
            </div>
            <button type="button" id="btnPickOrientation" class="btnOrientation" title="Atur arah pandang dari viewer">
                🎯 Atur dari Viewer
            </button>
        </div>

        <input type="number" step="any" min="1" max="180" name="hfov" placeholder="H.FOV">

        <!-- North Offset -->
        <div class="field northOffsetField">
            <label for="cfgNorthOffset">
                🧭 North Offset (°)
                <span class="fieldBadge">compass calibration</span>
            </label>
            <div class="northOffsetRow">
                <input type="number" step="1" min="-180" max="360" id="cfgNorthOffset" name="cfgNorthOffset" placeholder="0" />
                <div id="northOffsetDial" title="Drag or click to set North direction">
                    <svg viewBox="0 0 80 80" id="northDialSvg">
                        <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(15,52,96,.15)" stroke-width="2"/>
                        <circle cx="40" cy="40" r="36" fill="none" stroke="#dde3f0" stroke-width="1.5"/>
                        <!-- tick marks -->
                        <line x1="40" y1="5"  x2="40" y2="11" stroke="#0f3460" stroke-width="2"/><!-- N -->
                        <line x1="75" y1="40" x2="69" y2="40" stroke="#ccc" stroke-width="1.5"/><!-- E -->
                        <line x1="40" y1="75" x2="40" y2="69" stroke="#ccc" stroke-width="1.5"/><!-- S -->
                        <line x1="5"  y1="40" x2="11" y2="40" stroke="#ccc" stroke-width="1.5"/><!-- W -->
                        <text x="40" y="3.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel dialN">N</text>
                        <text x="77" y="41.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel">E</text>
                        <text x="40" y="78.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel">S</text>
                        <text x="3"  y="41.5" text-anchor="middle" dominant-baseline="middle" class="dialLabel">W</text>
                        <!-- needle group – rotated by JS -->
                        <g id="northDialNeedle" transform="rotate(0,40,40)">
                            <!-- north (red) half -->
                            <polygon points="40,8 43.5,40 40,35 36.5,40" fill="#e94560"/>
                            <!-- south (white) half -->
                            <polygon points="40,72 43.5,40 40,45 36.5,40" fill="#fff" stroke="#ccc" stroke-width=".5"/>
                            <circle cx="40" cy="40" r="4" fill="#1a1a2e"/>
                        </g>
                    </svg>
                </div>
            </div>
            <div class="hint">
                The panorama yaw where the camera points <strong>True North</strong>.
                Rotate the needle to match your image — the map compass will calibrate automatically.
            </div>
        </div>

        <!-- ========================================================= -->
        <!-- PANEL NAV LINK (di dalam form, di atas tombol Simpan Scene)  -->
        <!-- ========================================================= -->
        <div id="navLinksSection" class="navlinks-section hidden">
            <div class="navlinks-header">
                <div>
                    <h4>🔗 Nav Link</h4>
                    <div class="hint">Hubungkan scene ini dengan scene lain agar pengguna bisa berpindah tempat.</div>
                </div>
                <button type="button" id="btnAddNavLink" class="btn-sm">+ Tambah Nav Link</button>
            </div>

            <div id="navLinksContainer" class="navlinks-list">
                <div class="no-links-text">Belum ada nav link yang ditambahkan.</div>
            </div>

            <!-- Form Tambah/Edit Nav Link -->
            <div id="navLinkFormWrap" class="navlink-form hidden">
                <div class="navlink-form-head">
                    <h5 id="navLinkFormTitle">Tambah Nav Link</h5>
                </div>

                <div class="navlink-form-body">

                    <!-- 1. Tujuan & tampilan -->
                    <section class="nl-group">
                        <h6 class="nl-group-title"><span class="nl-step">1</span> Tujuan &amp; Tampilan</h6>
                        <div class="nl-grid">
                            <div class="nl-field">
                                <label for="navLinkTargetScene">Scene Tujuan</label>
                                <select id="navLinkTargetScene">
                                    <option value="" disabled selected>Pilih scene tujuan...</option>
                                </select>
                            </div>
                            <div class="nl-field">
                                <label for="navLinkSymbol">Simbol</label>
                                <select id="navLinkSymbol">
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
                                <label for="navLinkLabel">Label</label>
                                <input type="text" id="navLinkLabel" placeholder="mis. Menuju Lobi">
                            </div>
                        </div>
                    </section>

                    <!-- 2. Posisi hotspot di scene ini -->
                    <section class="nl-group">
                        <h6 class="nl-group-title"><span class="nl-step">2</span> Posisi Hotspot di Scene Ini</h6>
                        <div class="nl-coords">
                            <div class="nl-field">
                                <label for="navLinkPitchInput">Pitch</label>
                                <input type="number" step="any" id="navLinkPitchInput" placeholder="Pitch" readonly>
                            </div>
                            <div class="nl-field">
                                <label for="navLinkYawInput">Yaw</label>
                                <input type="number" step="any" id="navLinkYawInput" placeholder="Yaw" readonly>
                            </div>
                            <div class="nl-inline-actions">
                                <button type="button" id="btnPickHotspotPosition" class="btnOrientation" title="Atur posisi hotspot dari viewer">
                                    🎯 Atur dari Viewer
                                </button>
                            </div>
                        </div>
                        <div class="hint">Arahkan crosshair di viewer ke titik tempat hotspot akan muncul.</div>
                    </section>

                    <!-- 3. Arah pandang kedatangan di scene tujuan -->
                    <section class="nl-group">
                        <h6 class="nl-group-title">
                            <span class="nl-step">3</span> Arah Kedatangan di Scene Tujuan
                            <span class="fieldBadge">opsional</span>
                        </h6>
                        <div class="nl-coords">
                            <div class="nl-field">
                                <label for="navLinkTargetPitch">Pitch</label>
                                <input type="number" step="any" id="navLinkTargetPitch" placeholder="Default" readonly>
                            </div>
                            <div class="nl-field">
                                <label for="navLinkTargetYaw">Yaw</label>
                                <input type="number" step="any" id="navLinkTargetYaw" placeholder="Default" readonly>
                            </div>
                            <div class="nl-inline-actions">
                                <button type="button" id="btnPickArrivalPosition" class="btnOrientation" title="Atur arah pandang kedatangan dari viewer (memuat sementara scene tujuan)">
                                    🎯 Atur dari Viewer
                                </button>
                                <button type="button" id="btnResetArrivalPosition" class="btn-sm" title="Kosongkan, pakai orientasi default scene tujuan">
                                    ↺ Reset
                                </button>
                            </div>
                        </div>
                        <div class="hint">Kosongkan untuk memakai orientasi default scene tujuan. Pilih scene tujuan terlebih dahulu.</div>
                    </section>
                </div>

                <div class="navlink-form-footer">
                    <button type="button" id="btnSaveNavLink">Simpan Nav Link</button>
                    <button type="button" id="btnCancelNavLink" class="btn-sm">Batal</button>
                </div>
            </div>
        </div>

        <!-- ========================================================= -->
        <!-- PANEL OBSERVATION (di dalam form, di bawah panel Nav Link)   -->
        <!-- Mirip nav link: marker observation muncul di viewer untuk   -->
        <!-- scene yang sedang diedit.                                   -->
        <!-- ========================================================= -->
        <div id="obsConfigSection" class="navlinks-section hidden">
            <div class="navlinks-header">
                <div>
                    <h4>👁️ Observation</h4>
                    <div class="hint">Tandai temuan/observation pada scene ini. Marker tampil di viewer seperti nav link.</div>
                </div>
                <button type="button" id="btnAddConfigObs" class="btn-sm">+ Tambah Observation</button>
            </div>

            <div id="cfgObsContainer" class="navlinks-list">
                <div class="no-links-text">Belum ada observation pada scene ini.</div>
            </div>

            <!-- Form Tambah/Edit Observation -->
            <div id="cfgObsFormWrap" class="navlink-form hidden">
                <div class="navlink-form-head">
                    <h5 id="cfgObsFormTitle">Tambah Observation</h5>
                </div>

                <div class="navlink-form-body">

                    <!-- 1. Detail temuan -->
                    <section class="nl-group">
                        <h6 class="nl-group-title"><span class="nl-step">1</span> Detail Temuan</h6>
                        <div class="nl-field">
                            <label for="cfgObsTitle">Judul</label>
                            <input type="text" id="cfgObsTitle" maxlength="200" placeholder="mis. Pagar pembatas rusak">
                        </div>
                        <div class="nl-field">
                            <label for="cfgObsDesc">Deskripsi</label>
                            <textarea id="cfgObsDesc" rows="3" placeholder="Jelaskan temuan..."></textarea>
                        </div>
                        <div class="nl-grid">
                            <div class="nl-field">
                                <label for="cfgObsType">Tipe</label>
                                <select id="cfgObsType">
                                    <option value="">— Tanpa tipe —</option>
                                </select>
                            </div>
                            <div class="nl-field">
                                <label for="cfgObsStatus">Status</label>
                                <select id="cfgObsStatus">
                                    <option value="Open">Open</option>
                                    <option value="In Progress">In Progress</option>
                                    <option value="Closed">Closed</option>
                                </select>
                            </div>
                            <div class="nl-field">
                                <label for="cfgObsPic">PIC</label>
                                <input type="text" id="cfgObsPic" maxlength="100" placeholder="Penanggung jawab">
                            </div>
                            <div class="nl-field">
                                <label for="cfgObsDue">Due Date</label>
                                <input type="date" id="cfgObsDue">
                            </div>
                        </div>
                    </section>

                    <!-- 2. Posisi marker di scene ini -->
                    <section class="nl-group">
                        <h6 class="nl-group-title"><span class="nl-step">2</span> Posisi Marker di Scene Ini</h6>
                        <div class="nl-coords">
                            <div class="nl-field">
                                <label for="cfgObsPitch">Pitch</label>
                                <input type="number" step="any" id="cfgObsPitch" placeholder="Pitch" readonly>
                            </div>
                            <div class="nl-field">
                                <label for="cfgObsYaw">Yaw</label>
                                <input type="number" step="any" id="cfgObsYaw" placeholder="Yaw" readonly>
                            </div>
                            <div class="nl-inline-actions">
                                <button type="button" id="btnPickCfgObsPosition" class="btnOrientation" title="Tentukan posisi marker dari viewer">
                                    🎯 Atur dari Viewer
                                </button>
                            </div>
                        </div>
                        <div class="hint">Arahkan crosshair di viewer ke titik temuan.</div>
                    </section>

                    <!-- 3. Foto -->
                    <section class="nl-group">
                        <h6 class="nl-group-title">
                            <span class="nl-step">3</span> Foto
                            <span class="fieldBadge">opsional</span>
                        </h6>
                        <div class="nl-field">
                            <div id="cfgObsPhotoPreviewWrap" class="obs-photo-preview hidden">
                                <img id="cfgObsPhotoPreview" src="" alt="Pratinjau foto">
                            </div>
                            <input type="file" id="cfgObsPhoto" accept="image/png, image/jpeg, image/webp">
                            <label id="cfgObsRemovePhotoWrap" class="obs-check hidden">
                                <input type="checkbox" id="cfgObsRemovePhoto" value="1"> Hapus foto saat ini
                            </label>
                            <div class="hint">JPG, PNG, atau WEBP. Maksimal 8 MB.</div>
                        </div>
                    </section>
                </div>

                <div class="navlink-form-footer">
                    <button type="button" id="btnSaveCfgObs" class="obs-save">Simpan Observation</button>
                    <button type="button" id="btnCancelCfgObs" class="btn-sm">Batal</button>
                </div>
            </div>
        </div>

        <!-- Tombol Submit & Tombol Hapus -->
        <div class="formActions">
            <button type="submit">Simpan Scene</button>
            <button type="button" id="btnDeleteScene" class="hidden">Hapus</button>
        </div>
    </form>

    <!-- Sidebar untuk menunjukkan semua data panorama -->
    <aside id="panoSidebar" class="pano-sidebar">
        <div class="sidebar-header">
            <h3>Daftar Scene Panorama</h3>
            <button type="button" id="btnNewScene" class="btn-sm">+ Scene Baru</button>
        </div>
        <div class="search-box">
            <input type="text" id="searchScene" placeholder="Cari Scene ID atau Area..." />
        </div>
        <div id="sceneListContainer" class="scene-list">
            <div class="loading-text">Memuat data...</div>
        </div>
    </aside>
</div>
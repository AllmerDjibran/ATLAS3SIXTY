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
        <!-- PANEL NAV LINK DIPINDAHKAN KE DALAM FORM (DI ATAS TOMBOL) -->
        <!-- ========================================================= -->
        <div id="navLinksSection" class="hidden" style="margin: 20px 0; padding: 15px; border: 1px dashed #ccc; border-radius: 8px; background: #f9f9f9;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                <h4 style="margin: 0;">🔗 Navigasi Tautan (Hotspots / Nav Links)</h4>
                <button type="button" id="btnAddNavLink" class="btn-sm" style="cursor: pointer;">+ Tambah Nav Link</button>
            </div>
            <div class="hint" style="margin-bottom: 10px;">
                Hubungkan scene ini dengan scene panorama lainnya agar pengguna bisa berpindah tempat.
            </div>
            <div id="navLinksContainer" style="display: flex; flex-direction: column; gap: 10px;">
                <div class="no-links-text" style="color: #778; font-style: italic; font-size: 0.9em;">Belum ada nav link yang ditambahkan.</div>
            </div>

            <!-- Form Tambah/Edit Nav Link -->
            <div id="navLinkFormWrap" class="hidden" style="margin-top: 12px; padding: 12px; border: 1px solid #dde3f0; border-radius: 8px; background: #fff;">
                <h5 id="navLinkFormTitle" style="margin: 0 0 10px 0;">Tambah Nav Link</h5>

                <div class="formRow">
                    <div class="formCol">
                        <label for="navLinkTargetScene">Scene Tujuan</label>
                        <select id="navLinkTargetScene">
                            <option value="" disabled selected>Pilih scene tujuan...</option>
                        </select>
                    </div>
                    <div class="formCol">
                        <label for="navLinkSymbol">Simbol</label>
                        <select id="navLinkSymbol">
                            <option value="up">⬆️ Atas</option>
                            <option value="down">⬇️ Bawah</option>
                            <option value="left">⬅️ Kiri</option>
                            <option value="right">➡️ Kanan</option>
                            <option value="info">ℹ️ Info</option>
                        </select>
                    </div>
                </div>

                <label for="navLinkLabel">Label</label>
                <input type="text" id="navLinkLabel" placeholder="mis. Menuju Lobi" style="width: 100%; margin: 4px 0 8px 0;">

                <div class="formRow">
                    <div class="formCol">
                        <label>Posisi Hotspot (Pitch / Yaw)</label>
                        <div style="display:flex; gap:8px; align-items:center;">
                            <input type="number" step="any" id="navLinkPitchInput" placeholder="Pitch" readonly style="background:#f3f5fa;">
                            <input type="number" step="any" id="navLinkYawInput" placeholder="Yaw" readonly style="background:#f3f5fa;">
                            <button type="button" id="btnPickHotspotPosition" class="btnOrientation" title="Atur posisi hotspot dari viewer">
                                🎯 Atur dari Viewer
                            </button>
                        </div>
                    </div>
                </div>

                <div class="formRow">
                    <div class="formCol">
                        <label for="navLinkTargetYaw">Yaw Kedatangan (opsional)</label>
                        <input type="number" step="any" id="navLinkTargetYaw" placeholder="Default scene tujuan" readonly style="background:#f3f5fa;">
                    </div>
                    <div class="formCol">
                        <label for="navLinkTargetPitch">Pitch Kedatangan (opsional)</label>
                        <input type="number" step="any" id="navLinkTargetPitch" placeholder="Default scene tujuan" readonly style="background:#f3f5fa;">
                    </div>
                </div>
                <div style="display:flex; gap:8px; margin: 6px 0;">
                    <button type="button" id="btnPickArrivalPosition" class="btnOrientation" title="Atur arah pandang kedatangan dari viewer (memuat sementara scene tujuan)">
                        🎯 Atur dari Viewer
                    </button>
                    <button type="button" id="btnResetArrivalPosition" class="btn-sm" title="Kosongkan, pakai orientasi default scene tujuan">
                        ↺ Reset
                    </button>
                </div>
                <div class="hint">Kosongkan Yaw/Pitch kedatangan untuk memakai orientasi default scene tujuan. Pilih scene tujuan terlebih dahulu sebelum mengatur dari viewer.</div>

                <div class="formActions" style="margin-top: 10px;">
                    <button type="button" id="btnSaveNavLink">Simpan Nav Link</button>
                    <button type="button" id="btnCancelNavLink" class="btn-sm">Batal</button>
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
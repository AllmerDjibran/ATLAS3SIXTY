<div id="panelConfig" class="<?php echo ((($userRole === 'admin') || ($userRole === 'contributor')) && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden<?php echo (($userRole === 'admin') && ($userStatus === 'approved')) ? ' has-pi' : ''; ?>">
    <!-- Kolom KIRI: daftar scene panorama -->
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
    <!-- Kolom TENGAH: form scene + section nav link / observation / tag -->
    <div class="config-main">
        <!-- Form untuk upload panorama -->
    <form id="panoForm" action="configFormController.php" method="POST" enctype="multipart/form-data">
        <!-- Hidden input untuk mode Edit/Update -->
        <input type="hidden" name="id" id="formEditId">

        <div id="imagePreviewWrap">
            <img id="imagePreview" src="" alt="preview" class="hidden" />
            <span id="imagePreviewPlaceholder">No image selected</span>
        </div>

        <label for="panoramaUpload" class="fieldLabel">Gambar Panorama</label>
        <input id="panoramaUpload" name="panoramaUpload" type="file" accept=".png, .jpg, .jpeg" required>
        <div class="hint">Equirectangular images, 2:1 ratio (e.g. 4096×2048). JPG/PNG.</div>

        <div class="formRow">
            <div class="formCol">
                <label for="sceneId">Scene ID</label>
                <input id="sceneId" name="sceneId" type="text" placeholder="Scene ID" required>
            </div>
            <div class="formCol">
                <label for="area">Area</label>
                <input id="area" name="area" type="text" placeholder="Area">
            </div>
        </div>

        <!-- Coordinates Inputs + tombol EXIF di sebelah barisnya (ala AssetVerse) -->
        <div class="formRow">
            <div class="formCol">
                <label for="latInput">Latitude</label>
                <input id="latInput" type="number" step="any" min="-90" max="90" name="latitude" placeholder="Latitude" required>
            </div>
            <div class="formCol">
                <label for="lngInput">Longitude</label>
                <input id="lngInput" type="number" step="any" min="-180" max="180" name="longitude" placeholder="Longitude" required>
            </div>
            <div class="exifBtns">
                <button type="button" id="btnReadExif" class="btn-sm" title="Ambil GPS & tanggal pemotretan dari metadata EXIF gambar JPEG">🛰 Baca GPS &amp; Tanggal (EXIF)</button>
                <button type="button" id="btnUseExif" class="btn-sm btnUseExif hidden" title="Terapkan koordinat & tanggal hasil baca EXIF ke form">📥 Gunakan Koordinat &amp; Tanggal Gambar</button>
            </div>
        </div>
        <div id="exifHint" class="hint"></div>
        <div id="exifSource" class="hint hidden"></div>

        <!-- Leaflet Map Container -->
        <div id="coordinatePickerMap"></div>

        <div class="formRow">
            <div class="formCol">
                <label for="captureDateTime">Tanggal &amp; Waktu Captur</label>
                <input type="datetime-local" id="captureDateTime" name="captureDateTime">
            </div>
            <div class="formCol">
                <label for="hfovInput">H.FOV (°)</label>
                <input type="number" step="any" min="1" max="180" name="hfov" id="hfovInput" placeholder="H.FOV">
            </div>
        </div>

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

        <!-- Tombol Submit & Tombol Hapus -->
        <div class="formActions">
            <button type="submit">Simpan Scene</button>
            <button type="button" id="btnDeleteScene" class="hidden">Hapus</button>
        </div>
    </form>

        <!-- Modal perbandingan data form vs data gambar (EXIF) -->
        <div id="exifModal" class="exif-modal hidden" role="dialog" aria-modal="true" aria-labelledby="exifModalTitle">
            <div class="exif-modal-card">
                <div class="exif-modal-head">
                    <h5 id="exifModalTitle">Gunakan koordinat &amp; tanggal dari gambar?</h5>
                    <button type="button" id="btnCloseExifModal" class="btn-sm" title="Tutup">✕</button>
                </div>
                <div class="exif-modal-body">
                    <div class="exif-compare">
                        <div class="exif-col">
                            <div class="exif-col-title">📝 Data di form sekarang</div>
                            <div class="exif-row"><span class="exif-k">Latitude</span><span class="exif-v" data-side="cur-lat">—</span></div>
                            <div class="exif-row"><span class="exif-k">Longitude</span><span class="exif-v" data-side="cur-lng">—</span></div>
                            <div class="exif-row"><span class="exif-k">Tanggal &amp; jam</span><span class="exif-v" data-side="cur-dt">—</span></div>
                            <div class="exif-map" id="exifMapCur"></div>
                        </div>
                        <div class="exif-col exif-col--img">
                            <div class="exif-col-title">🛰 Data dari gambar <small id="exifModalFileName"></small></div>
                            <div class="exif-row"><span class="exif-k">Latitude</span><span class="exif-v" data-side="img-lat">—</span></div>
                            <div class="exif-row"><span class="exif-k">Longitude</span><span class="exif-v" data-side="img-lng">—</span></div>
                            <div class="exif-row"><span class="exif-k">Tanggal &amp; jam</span><span class="exif-v" data-side="img-dt">—</span></div>
                            <div class="exif-map" id="exifMapImg"></div>
                        </div>
                    </div>
                    <div class="hint" id="exifModalNote"></div>
                </div>
                <div class="exif-modal-foot">
                    <button type="button" id="btnExifOverwrite">Ganti pakai data gambar</button>
                    <button type="button" id="btnExifCancel" class="btn-sm">Batal</button>
                </div>
            </div>
        </div>

        <!-- ========================================================= -->
        <!-- PANEL NAV LINK (di luar form scene, di bawahnya)              -->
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
        <!-- PANEL OBSERVATION (di luar form scene)                        -->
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

                    <!-- 3. Media (foto/video) -->
                    <section class="nl-group">
                        <h6 class="nl-group-title">
                            <span class="nl-step">3</span> Media
                            <span class="fieldBadge">opsional</span>
                        </h6>
                        <div class="nl-field">
                            <div id="cfgObsMediaList" class="obs-media-preview-list"></div>
                            <input type="file" id="cfgObsMediaInput" accept="image/png, image/jpeg, image/webp, video/mp4, video/webm, video/quicktime" multiple>
                            <div id="cfgObsMediaHint" class="hint">Maksimal 5 media. Foto JPG/PNG/WEBP maks 8 MB; video MP4/WEBM/MOV maks 25 MB.</div>
                        </div>
                    </section>
                </div>

                <div class="navlink-form-footer">
                    <button type="button" id="btnSaveCfgObs" class="obs-save">Simpan Observation</button>
                    <button type="button" id="btnCancelCfgObs" class="btn-sm">Batal</button>
                </div>
            </div>
        </div>

        <!-- ========================================================= -->
        <!-- PANEL INFO TAG (di luar form scene)                           -->
        <!-- ========================================================= -->
        <div id="tagsConfigSection" class="navlinks-section hidden">
            <div class="navlinks-header">
                <div>
                    <h4>📌 Info Tag</h4>
                    <div class="hint">Tandai peralatan/area pada scene ini. Hotspot tag tampil di viewer dan bisa terhubung ke PI Historian.</div>
                </div>
                <button type="button" id="btnAddConfigTag" class="btn-sm">+ Tambah Tag</button>
            </div>

            <div id="tagsContainer" class="navlinks-list">
                <div class="no-links-text">Belum ada tag pada scene ini.</div>
            </div>

            <!-- Form Tambah/Edit Tag -->
            <div id="tagFormWrap" class="navlink-form hidden">
                <div class="navlink-form-head">
                    <h5 id="tagFormTitle">Tambah Tag</h5>
                </div>

                <div class="navlink-form-body">

                    <!-- 1. Informasi dasar -->
                    <section class="nl-group">
                        <h6 class="nl-group-title"><span class="nl-step">1</span> Informasi Dasar</h6>
                        <div class="nl-grid">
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
                            <textarea id="tagDescInput" rows="3" placeholder="Baris biasa = paragraf. Baris berisi | akan otomatis menjadi tabel. Dukung **bold**, *italic*, `code`."></textarea>
                        </div>
                        <div class="nl-field">
                            <label for="tagLinkInput">Link URL (opsional)</label>
                            <input type="url" id="tagLinkInput" placeholder="https://...">
                        </div>
                    </section>

                    <!-- 2. Posisi hotspot di scene ini -->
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
                                <button type="button" id="btnPickTagPosition" class="btnOrientation" title="Atur posisi tag dari viewer">
                                    🎯 Atur dari Viewer
                                </button>
                            </div>
                        </div>
                        <div class="hint">Arahkan crosshair di viewer ke titik equipment, lalu Simpan.</div>
                    </section>

                    <!-- 3. Data equipment -->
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
                                <label for="tagInstallDate">Install Date</label>
                                <input type="date" id="tagInstallDate">
                            </div>
                        </div>
                        <div class="nl-field">
                            <label for="tagDatasheetUrl">Datasheet URL</label>
                            <input type="url" id="tagDatasheetUrl" placeholder="https://...">
                        </div>
                    </section>

                    <!-- 4. PI Historian -->
                    <section class="nl-group">
                        <h6 class="nl-group-title">
                            <span class="nl-step">4</span> PI Historian
                            <span class="fieldBadge">opsional</span>
                        </h6>
                        <div class="nl-grid">
                            <div class="nl-field nl-field-wide">
                                <label for="tagPiTag">PI Tag Path</label>
                                <input type="text" id="tagPiTag" data-pi-tag-input placeholder="\\SERVER\UNIT.WORKING_VALUE">
                            </div>
                            <div class="nl-field">
                                <label for="tagPiVarName">Nama Variabel</label>
                                <input type="text" id="tagPiVarName" placeholder="mis. Discharge Pressure">
                            </div>
                            <div class="nl-field">
                                <label for="tagPiUnit">Unit</label>
                                <input type="text" id="tagPiUnit" placeholder="mis. bar">
                            </div>
                            <div class="nl-field">
                                <label for="tagPiStale">Batas Stale (menit)</label>
                                <input type="number" id="tagPiStale" min="1" max="10080" step="1"
                                    placeholder="default pengaturan PI" data-pi-stale-input>
                            </div>
                        </div>
                        <div class="pi-preview-row hidden" data-pi-preview>
                            <span class="pi-preview-label">Nilai terakhir:</span>
                            <span class="pi-preview-value" data-pi-preview-value>—</span>
                            <button type="button" class="btn-sm" data-pi-refresh>🔄 Cek Nilai</button>
                        </div>
                        <div class="hint">Isi PI Tag Path agar popup tag menampilkan nilai proses live (perlu konfigurasi PI di tab Tag Editor).</div>
                    </section>
                </div>

                <div class="navlink-form-footer">
                    <button type="button" id="btnSaveTag" class="obs-save">Simpan Tag</button>
                    <button type="button" id="btnCancelTag" class="btn-sm">Batal</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Kolom KANAN: pengaturan PI Historian (admin saja) -->
    <?php if (($userRole === 'admin') && ($userStatus === 'approved')): ?>
    <aside class="pi-sidebar">
        <div class="pi-settings-card">
            <h4>📊 Pengaturan PI Historian</h4>
            <div id="piSettingsMountConfig" class="pi-settings-mount"></div>
        </div>
    </aside>
    <?php endif; ?>
</div>
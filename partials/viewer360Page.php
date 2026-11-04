<div id="panelViewer" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
    
    <!-- Panel Pemilih Scene di Pojok Kiri Atas -->
    <div id="sceneSelectorPanel">
        <label for="sceneSelect">Pilih Scene:</label>
        <select id="sceneSelect" onchange="onSceneChange(this)">
            <option value="" disabled selected>Memuat scene...</option>
        </select>

        <!-- Pencarian tag & observation realtime (viewer-tag-search.js) -->
        <div id="tagSearchBar">
            <div id="tagSearchWrap">
                <span id="tagSearchIcon">🔍</span>
                <input id="tagSearchInput" type="text" placeholder="Cari tag / observation…" autocomplete="off" />
                <button type="button" id="tagSearchClear" class="hidden" title="Bersihkan">✕</button>
            </div>
            <div id="tagSearchResults" class="hidden"></div>
        </div>
    </div>

    <!-- Container untuk Pannellum Viewer -->
    <div id="panorama"></div>

    <!-- Status pemuatan panorama: unduh (progress bar) atau muat (spinner) -->
    <div id="panoStatus" class="hidden" role="status" aria-live="polite">
        <div class="pano-status-spinner" aria-hidden="true"></div>
        <div class="pano-status-text">Memuat panorama…</div>
        <div class="pano-status-bar" aria-hidden="true"><div class="pano-status-fill"></div></div>
        <div class="pano-status-detail" aria-live="off"></div>
    </div>

    <!-- Panel Kontrol Kustom Baru (Zoom In, Zoom Out, Fullscreen) di Pojok Kiri Bawah -->
    <div id="customViewerControls">
        <button type="button" id="customZoomIn" title="Perbesar (Zoom In)">+</button>
        <button type="button" id="customZoomOut" title="Perkecil (Zoom Out)">-</button>
        <button type="button" id="customFullscreen" title="Layar Penuh (Fullscreen)">⛶</button>
    </div>

    <!-- Panel Gabungan Peta Leaflet & Kompas di Pojok Kanan Bawah -->
    <div id="mapCompassOverlay">
        <div id="miniMapContainer"></div>

        <!-- Kompas + sektor FOV arah pandang, mengikuti yaw/hfov viewer Pannellum -->
        <div id="viewerCompass" title="Arah Utara">
            <svg id="fovSvg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="1"/>
                <line x1="50" y1="7"  x2="50" y2="13" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
                <line x1="81.1" y1="18.9" x2="76.5" y2="23.5" stroke="rgba(255,255,255,.25)" stroke-width="1"/>
                <line x1="93" y1="50" x2="87" y2="50" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
                <line x1="81.1" y1="81.1" x2="76.5" y2="76.5" stroke="rgba(255,255,255,.25)" stroke-width="1"/>
                <line x1="50" y1="93" x2="50" y2="87" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
                <line x1="18.9" y1="81.1" x2="23.5" y2="76.5" stroke="rgba(255,255,255,.25)" stroke-width="1"/>
                <line x1="7"  y1="50" x2="13" y2="50" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
                <line x1="18.9" y1="18.9" x2="23.5" y2="23.5" stroke="rgba(255,255,255,.25)" stroke-width="1"/>
                <text x="50" y="5"  text-anchor="middle" dominant-baseline="middle" class="compass-label cardinal">N</text>
                <text x="96" y="52" text-anchor="middle" dominant-baseline="middle" class="compass-label">E</text>
                <text x="50" y="98" text-anchor="middle" dominant-baseline="middle" class="compass-label">S</text>
                <text x="4"  y="52" text-anchor="middle" dominant-baseline="middle" class="compass-label">W</text>
                <!-- Sektor FOV + jarum arah – diputar oleh viewer-minimap.js sesuai yaw-northOffset -->
                <g id="fovArcGroup" transform="rotate(0,50,50)">
                    <path id="fovArc" d="" fill="rgba(233,69,96,0.28)" stroke="#e94560" stroke-width="1.5" stroke-linejoin="round"/>
                    <line x1="50" y1="50" x2="50" y2="8" stroke="#e94560" stroke-width="2" stroke-linecap="round"/>
                    <circle cx="50" cy="50" r="3.5" fill="#e94560"/>
                </g>
            </svg>
            <div id="fovYawLabel">0°</div>
            <div id="fovCardinal">North</div>
        </div>
    </div>

    <!-- Overlay Mode Penentuan Yaw & Pitch -->
    <div id="orientationPickerOverlay" class="picker-overlay hidden">

        <!-- Instruksi di Atas -->
        <div class="picker-instr">
            Geser (drag) panorama hingga titik tengah (crosshair) mengarah ke posisi default yang diinginkan.
        </div>

        <!-- Crosshair di Tengah Layar -->
        <div class="picker-crosshair"><span></span></div>

        <!-- Tombol Kontrol di Bawah -->
        <div class="picker-actions">
            <button type="button" id="btnCancelOrientation" class="picker-cancel">Cancel</button>
            <button type="button" id="btnSaveOrientation" class="picker-save">Simpan</button>
        </div>
    </div>

    <!-- Overlay Mode Penentuan Posisi Hotspot / Arah Pandang Kedatangan Nav Link -->
    <div id="hotspotPickerOverlay" class="picker-overlay hidden">

        <!-- Instruksi di Atas -->
        <div id="hotspotPickerInstruction" class="picker-instr">
            Geser (drag) panorama hingga titik tengah (crosshair) mengarah ke posisi hotspot yang diinginkan.
        </div>

        <!-- Crosshair di Tengah Layar -->
        <div class="picker-crosshair"><span></span></div>

        <!-- Tombol Kontrol di Bawah -->
        <div class="picker-actions">
            <button type="button" id="btnCancelHotspotPicker" class="picker-cancel">Cancel</button>
            <button type="button" id="btnSaveHotspotPicker" class="picker-save">Simpan</button>
        </div>
    </div>

    <!-- Window Detail Info Tag (dibuka saat hotspot tag diklik di viewer) -->
    <div id="tagPopup" class="hidden">
        <div id="tagPopupInner" class="tag-popup-card">
            <div class="tag-popup-head">
                <span id="tagPopupIcon" class="tag-popup-icon">📌</span>
                <span id="tagPopupLabel" class="tag-popup-title"></span>
                <button type="button" id="tagPopupClose" class="tag-popup-close" title="Tutup">✕</button>
            </div>
            <div class="tag-popup-body">
                <div id="tagPopupDesc" class="tag-popup-desc"></div>
                <!-- Section Equipment & PI disuntikkan oleh pi-historian.js -->
                <a id="tagPopupLink" class="tag-popup-link hidden" href="#" target="_blank" rel="noopener">🔗 Buka detail lengkap</a>
            </div>
        </div>
    </div>
</div>
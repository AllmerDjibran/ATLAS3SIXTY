<div id="panelViewer" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden" style="position: relative;">
    
    <!-- Panel Pemilih Scene di Pojok Kiri Atas -->
    <div id="sceneSelectorPanel">
        <label for="sceneSelect">Pilih Scene:</label>
        <select id="sceneSelect" onchange="onSceneChange(this)">
            <option value="" disabled selected>Memuat scene...</option>
        </select>
    </div>

    <!-- Container untuk Pannellum Viewer -->
    <div id="panorama" style="width: 100%; height: 100%; border-radius: 0;"></div>

    <!-- Panel Kontrol Kustom Baru (Zoom In, Zoom Out, Fullscreen) di Pojok Kiri Bawah -->
    <div id="customViewerControls">
        <button type="button" id="customZoomIn" title="Perbesar (Zoom In)">+</button>
        <button type="button" id="customZoomOut" title="Perkecil (Zoom Out)">-</button>
        <button type="button" id="customFullscreen" title="Layar Penuh (Fullscreen)">⛶</button>
    </div>

    <!-- Panel Gabungan Peta Leaflet & Kompas di Pojok Kanan Bawah -->
    <div id="mapCompassOverlay">
        <div id="miniMapContainer"></div>

        <!-- Kompas arah pandang, mengikuti yaw viewer Pannellum -->
        <div id="viewerCompass" title="Arah Utara">
            <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
                <circle cx="20" cy="20" r="18" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1" />
                <g id="viewerCompassNeedle">
                    <polygon points="20,4 24,20 20,17 16,20" fill="#e5484d" />
                    <polygon points="20,36 24,20 20,23 16,20" fill="#cfd8dc" />
                    <text x="20" y="11" text-anchor="middle" font-size="7" font-weight="700" fill="#fff">N</text>
                </g>
            </svg>
        </div>
    </div>

    <!-- Overlay Mode Penentuan Yaw & Pitch -->
    <div id="orientationPickerOverlay" class="hidden" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 500; pointer-events: none; display: flex; flex-direction: column; justify-content: space-between; align-items: center; box-sizing: border-box; padding: 30px;">
        
        <!-- Instruksi di Atas -->
        <div style="background: rgba(15, 52, 96, 0.85); color: white; padding: 10px 20px; border-radius: 8px; font-family: sans-serif; font-size: 14px; box-shadow: 0 4px 12px rgba(0,0,0,0.3); pointer-events: auto;">
            Geser (drag) panorama hingga titik tengah (crosshair) mengarah ke posisi default yang diinginkan.
        </div>

        <!-- Crosshair di Tengah Layar -->
        <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); pointer-events: none;">
            <div style="width: 20px; height: 20px; border: 2px solid rgba(233, 69, 96, 0.9); border-radius: 50%; position: relative;">
                <div style="position: absolute; top: 8px; left: -4px; width: 28px; height: 4px; background: rgba(233, 69, 96, 0.9);"></div>
                <div style="position: absolute; top: -4px; left: 8px; width: 4px; height: 28px; background: rgba(233, 69, 96, 0.9);"></div>
            </div>
        </div>

        <!-- Tombol Kontrol di Bawah -->
        <div style="background: rgba(26, 26, 46, 0.9); padding: 12px 20px; border-radius: 10px; display: flex; gap: 15px; pointer-events: auto; box-shadow: 0 4px 20px rgba(0,0,0,0.4);">
            <button type="button" id="btnCancelOrientation" style="background: #475569; color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: bold;">Cancel</button>
            <button type="button" id="btnSaveOrientation" style="background: #e94560; color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: bold;">Simpan</button>
        </div>
    </div>

    <!-- Overlay Mode Penentuan Posisi Hotspot / Arah Pandang Kedatangan Nav Link -->
    <div id="hotspotPickerOverlay" class="hidden" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 500; pointer-events: none; display: flex; flex-direction: column; justify-content: space-between; align-items: center; box-sizing: border-box; padding: 30px;">

        <!-- Instruksi di Atas -->
        <div id="hotspotPickerInstruction" style="background: rgba(15, 52, 96, 0.85); color: white; padding: 10px 20px; border-radius: 8px; font-family: sans-serif; font-size: 14px; box-shadow: 0 4px 12px rgba(0,0,0,0.3); pointer-events: auto; text-align: center; max-width: 80%;">
            Geser (drag) panorama hingga titik tengah (crosshair) mengarah ke posisi hotspot yang diinginkan.
        </div>

        <!-- Crosshair di Tengah Layar -->
        <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); pointer-events: none;">
            <div style="width: 20px; height: 20px; border: 2px solid rgba(233, 69, 96, 0.9); border-radius: 50%; position: relative;">
                <div style="position: absolute; top: 8px; left: -4px; width: 28px; height: 4px; background: rgba(233, 69, 96, 0.9);"></div>
                <div style="position: absolute; top: -4px; left: 8px; width: 4px; height: 28px; background: rgba(233, 69, 96, 0.9);"></div>
            </div>
        </div>

        <!-- Tombol Kontrol di Bawah -->
        <div style="background: rgba(26, 26, 46, 0.9); padding: 12px 20px; border-radius: 10px; display: flex; gap: 15px; pointer-events: auto; box-shadow: 0 4px 20px rgba(0,0,0,0.4);">
            <button type="button" id="btnCancelHotspotPicker" style="background: #475569; color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: bold;">Cancel</button>
            <button type="button" id="btnSaveHotspotPicker" style="background: #e94560; color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: bold;">Simpan</button>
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
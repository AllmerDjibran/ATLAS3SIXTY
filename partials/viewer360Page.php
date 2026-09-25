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
</div>
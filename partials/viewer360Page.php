<div id="panelViewer" class="<?php echo (($userRole !== 'guest') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden" style="position: relative;">
    
    <!-- Panel Pemilih Scene di Pojok Kiri Atas -->
    <div id="sceneSelectorPanel">
        <label for="sceneSelect">Pilih Scene:</label>
        <select id="sceneSelect" onchange="onSceneChange(this)">
            <option value="" disabled selected>Memuat scene...</option>
        </select>
    </div>

    <!-- Container untuk Pannellum Viewer -->
    <div id="panorama" style="width: 100%; height: 500px; border-radius: 8px; margin-bottom: 20px;"></div>
</div>
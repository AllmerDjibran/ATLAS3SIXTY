// ==========================================
// PANNELLUM VIEWER
// ==========================================
let viewer = null;

function loadPannellumViewer(imagePath, defaultYaw = 0, defaultPitch = 0, hfov = 100, northOffset = 0) {
    if (viewer) {
        viewer.destroy();
    }
    viewer = pannellum.viewer('panorama', {
        "type": "equirectangular",
        "panorama": imagePath,
        "autoLoad": true,
        "yaw": parseFloat(defaultYaw) || 0,
        "pitch": parseFloat(defaultPitch) || 0,
        "hfov": parseFloat(hfov) || 100,
        "compass": true,
        "northOffset": parseFloat(northOffset) || 0,
        "showControls": true
    });
}

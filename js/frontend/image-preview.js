// ==========================================
// PREVIEW GAMBAR PANORAMA (CONFIG)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const panoramaUpload = document.getElementById('panoramaUpload');
    const imagePreview = document.getElementById('imagePreview');
    const imagePreviewPlaceholder = document.getElementById('imagePreviewPlaceholder');
    const northIndicator = document.getElementById('northIndicator');

    if (panoramaUpload) {
        panoramaUpload.addEventListener('change', function(event) {
            const file = event.target.files[0];
            if (file) {
                const imageUrl = URL.createObjectURL(file);
                imagePreview.src = imageUrl;
                imagePreview.classList.remove('hidden');
                if (northIndicator) northIndicator.classList.remove('hidden');
                if (imagePreviewPlaceholder) imagePreviewPlaceholder.classList.add('hidden');
            }
        });
    }
});

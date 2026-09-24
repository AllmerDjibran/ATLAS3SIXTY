// ==========================================
// 1. GLOBAL VARIABLES & PANNELUM VIEWER
// ==========================================
let viewer = null;
let allScenes = [];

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

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}


// ==========================================
// 2. MAIN DOM CONTENT LOADED
// ==========================================
document.addEventListener('DOMContentLoaded', () => {

    // ------------------------------------------
    // A. MANAJEMEN TAB & PANEL (AUTH & MAIN APP)
    // ------------------------------------------
    const tabLogin      = document.getElementById('tabLogin');
    const tabRegister   = document.getElementById('tabRegister');
    const panelLogin    = document.getElementById('panelLogin');
    const panelRegister = document.getElementById('panelRegister');

    function switchTab(target) {
        if (target === 'login') {
            tabLogin.classList.add('tabActive');
            tabRegister.classList.remove('tabActive');
            panelLogin.classList.remove('hidden');
            panelRegister.classList.add('hidden');
        } else if (target === 'register') {
            tabRegister.classList.add('tabActive');
            tabLogin.classList.remove('tabActive');
            panelRegister.classList.remove('hidden');
            panelLogin.classList.add('hidden');
        }
    }

    if (tabLogin) tabLogin.addEventListener('click', () => switchTab('login'));
    if (tabRegister) tabRegister.addEventListener('click', () => switchTab('register'));

    // Tab Utama Aplikasi
    const tabs = [
        document.getElementById('tabViewer'),
        document.getElementById('tabConfig'),
        document.getElementById('tabTagEditor'),
        document.getElementById('tabObservations'),
        document.getElementById('tabReports'),
        document.getElementById('tabProcedures'),
        document.getElementById('tabDashboard'),
        document.getElementById('tabUsers')
    ];

    const panels = [
        document.getElementById('panelViewer'),
        document.getElementById('panelConfig'),
        document.getElementById('panelTagEditor'),
        document.getElementById('panelObservations'),
        document.getElementById('panelReports'),
        document.getElementById('panelProcedures'),
        document.getElementById('panelDashboard'),
        document.getElementById('panelUsers')
    ];

    const targetMap = { 'Viewer': 0, 'Config': 1, 'Tag Editor': 2, 'Observations': 3, 'Reports': 4, 'Procedures': 5, 'Dashboard': 6, 'Users': 7 };

    function switchTab2(targetName) {
        const activeIdx = targetMap[targetName];
        tabs.forEach((tab, index) => {
            if (tab) tab.classList.toggle('tabActive', index === activeIdx);
        });
        panels.forEach((panel, index) => {
            if (panel) panel.classList.toggle('hidden', index !== activeIdx);
        });
    }

    Object.keys(targetMap).forEach(key => {
        const btn = document.getElementById(`tab${key.replace(/\s+/g, '')}`);
        if (btn) btn.addEventListener('click', () => switchTab2(key));
    });


    // ------------------------------------------
    // B. REAL-TIME SEARCH (USERS)
    // ------------------------------------------
    const searchInputUser = document.getElementById('searchUsername');
    if (searchInputUser) {
        let searchTimeout;
        searchInputUser.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            const keyword = this.value;
            searchTimeout = setTimeout(() => {
                fetchData(1, keyword);
            }, 300);
        });
    }


    // ------------------------------------------
    // C. PREVIEW GAMBAR & PETA (CONFIG)
    // ------------------------------------------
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

    // Leaflet Map Picker
    const mapContainer = document.getElementById('coordinatePickerMap');
    if (mapContainer) {
        const pickerMap = L.map('coordinatePickerMap').setView([-7.9826, 112.6308], 13);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(pickerMap);

        let marker = null;
        const latInput = document.getElementById('latInput');
        const lngInput = document.getElementById('lngInput');

        pickerMap.on('click', function(e) {
            const lat = e.latlng.lat.toFixed(6);
            const lng = e.latlng.lng.toFixed(6);
            latInput.value = lat;
            lngInput.value = lng;

            if (marker) {
                marker.setLatLng(e.latlng);
            } else {
                marker = L.marker(e.latlng, { draggable: true }).addTo(pickerMap);
                marker.on('dragend', function(event) {
                    const pos = event.target.getLatLng();
                    latInput.value = pos.lat.toFixed(6);
                    lngInput.value = pos.lng.toFixed(6);
                });
            }
        });

        function updateMarkerFromInputs() {
            const lat = parseFloat(latInput.value);
            const lng = parseFloat(lngInput.value);
            if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
                const newLatLng = [lat, lng];
                if (marker) {
                    marker.setLatLng(newLatLng);
                } else {
                    marker = L.marker(newLatLng, { draggable: true }).addTo(pickerMap);
                }
                pickerMap.panTo(newLatLng);
            }
        }

        latInput.addEventListener('change', updateMarkerFromInputs);
        lngInput.addEventListener('change', updateMarkerFromInputs);
    }


    // ------------------------------------------
    // D. SCENE MANAGEMENT & CONFIG FORM
    // ------------------------------------------
    loadScenes();

    const searchSceneInput = document.getElementById("searchScene");
    const panoForm = document.getElementById("panoForm");
    const btnDeleteScene = document.getElementById("btnDeleteScene");
    const btnNewScene = document.getElementById("btnNewScene");

    if (btnNewScene) {
        btnNewScene.addEventListener("click", () => {
            panoForm.reset();
            
            const editIdInput = document.getElementById('formEditId') || panoForm.querySelector("input[name='id']");
            if (editIdInput) editIdInput.value = "";

            if (panoramaUpload) panoramaUpload.setAttribute("required", "required");

            if (imagePreview) {
                imagePreview.src = "";
                imagePreview.classList.add("hidden");
            }
            if (imagePreviewPlaceholder) {
                imagePreviewPlaceholder.classList.remove("hidden");
                imagePreviewPlaceholder.style.display = "block";
            }

            if (btnDeleteScene) btnDeleteScene.classList.add("hidden");
            document.querySelectorAll(".scene-item").forEach(el => el.classList.remove("active"));
        });
    }

    if (panoForm) {
        panoForm.addEventListener("submit", async function(e) {
            e.preventDefault();
            const formData = new FormData(panoForm);
            try {
                const response = await fetch("configFormController.php", { method: "POST", body: formData });
                const result = await response.json();
                alert(result.message);
                if (result.status === "success") loadScenes();
            } catch (error) {
                console.error("Error:", error);
                alert("Terjadi kesalahan koneksi saat menyimpan data.");
            }
        });
    }

    if (btnDeleteScene) {
        btnDeleteScene.addEventListener("click", async () => {
            const hiddenIdInput = document.getElementById('formEditId') || panoForm.querySelector("input[name='id']");
            const sceneIdVal = document.getElementById("sceneId").value;

            if (!hiddenIdInput || !hiddenIdInput.value) {
                alert("Tidak ada scene yang dipilih untuk dihapus.");
                return;
            }

            if (!confirm(`Apakah Anda benar-benar ingin menghapus panorama "${sceneIdVal}"?`)) return;

            try {
                const formData = new FormData();
                formData.append("id", hiddenIdInput.value);
                const response = await fetch("deleteScene.php", { method: "POST", body: formData });
                const result = await response.json();
                
                alert(result.message);
                if (result.status === "success") {
                    if (btnNewScene) btnNewScene.click();
                    loadScenes();
                }
            } catch (error) {
                console.error("Error:", error);
                alert("Terjadi kesalahan koneksi saat menghapus data.");
            }
        });
    }

    if (searchSceneInput) {
        searchSceneInput.addEventListener("input", (e) => {
            const keyword = e.target.value.toLowerCase();
            const filtered = allScenes.filter(scene => 
                scene.scene_id.toLowerCase().includes(keyword) || 
                (scene.area && scene.area.toLowerCase().includes(keyword))
            );
            renderSceneList(filtered);
        });
    }


    // ------------------------------------------
    // E. USER MANAGEMENT TOGGLE & ADD FORM
    // ------------------------------------------
    const btnToggleAddForm = document.getElementById('btnToggleAddForm');
    const btnCloseAddForm = document.getElementById('btnCloseAddForm');
    const addAccountFormContainer = document.getElementById('addAccountFormContainer');

    if (btnToggleAddForm && addAccountFormContainer) {
        btnToggleAddForm.addEventListener('click', () => addAccountFormContainer.classList.toggle('hidden'));
    }
    if (btnCloseAddForm && addAccountFormContainer) {
        btnCloseAddForm.addEventListener('click', () => addAccountFormContainer.classList.add('hidden'));
    }

    const addAccountForm = document.getElementById('addAccountForm');
    if (addAccountForm) {
        addAccountForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            const formData = new FormData(addAccountForm);
            try {
                const response = await fetch('userManagement.php', { method: 'POST', body: formData });
                const result = await response.json();
                showAlertMessage(result.message, result.status === 'success');

                if (result.status === 'success') {
                    addAccountForm.reset();
                    if (addAccountFormContainer) addAccountFormContainer.classList.add('hidden');
                    fetchData(1);
                }
            } catch (error) {
                console.error('Error:', error);
            }
        });
    }
});


// ==========================================
// 3. SCENE FUNCTIONS & HELPERS
// ==========================================

function loadScenes() {
    const container = document.getElementById('sceneListContainer');
    if (!container) return;
    
    container.innerHTML = '<div class="loading-text">Memuat data...</div>';

    fetch('getScenes.php')
        .then(response => response.json())
        .then(result => {
            if (result.status === 'success') {
                allScenes = result.data;
                renderSceneList(allScenes);
            } else {
                container.innerHTML = `<div class="loading-text" style="color:red;">Gagal memuat: ${result.message}</div>`;
            }
        })
        .catch(error => {
            console.error('Error fetching scenes:', error);
            container.innerHTML = '<div class="loading-text" style="color:red;">Terjadi kesalahan koneksi.</div>';
        });
}

function renderSceneList(scenes) {
    const container = document.getElementById('sceneListContainer');
    if (!container) return;

    container.innerHTML = '';
    if (scenes.length === 0) {
        container.innerHTML = '<div class="empty-text">Belum ada scene tersedia.</div>';
        return;
    }

    scenes.forEach((scene, index) => {
        const item = document.createElement('div');
        item.className = 'scene-item';
        item.dataset.id = scene.id;

        item.innerHTML = `
            <div class="scene-item-info">
                <strong>${escapeHtml(scene.scene_id)}</strong>
                <small>${escapeHtml(scene.area || 'Tanpa Area')}</small>
            </div>
        `;

        item.addEventListener('click', function() {
            document.querySelectorAll('.scene-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');

            loadPannellumViewer(
                scene.panorama, 
                scene.default_yaw, 
                scene.default_pitch, 
                scene.h_fov, 
                scene.north_offset
            );

            populateForm(scene);
        });

        container.appendChild(item);

        // Otomatis muat scene pertama sebagai default di viewer saat pertama kali dimuat
        if (index === 0) {
            loadPannellumViewer(
                scene.panorama, 
                scene.default_yaw, 
                scene.default_pitch, 
                scene.h_fov, 
                scene.north_offset
            );
            populateForm(scene);
            item.classList.add('active');
        }
    });
}

function populateForm(scene) {
    let editIdInput = document.getElementById('formEditId');
    const panoForm = document.getElementById('panoForm');
    
    if (!editIdInput && panoForm) {
        editIdInput = document.createElement("input");
        editIdInput.type = "hidden";
        editIdInput.name = "id";
        editIdInput.id = "formEditId";
        panoForm.appendChild(editIdInput);
    }
    if (editIdInput) editIdInput.value = scene.id;

    const panoUploadInput = document.getElementById('panoramaUpload');
    if (panoUploadInput) {
        panoUploadInput.removeAttribute('required');
    }

    document.getElementById('sceneId').value = scene.scene_id || '';
    document.getElementById('area').value = scene.area || '';
    
    const latInput = document.getElementById('latInput');
    const lngInput = document.getElementById('lngInput');
    if (latInput) latInput.value = scene.latitude || '';
    if (lngInput) lngInput.value = scene.longitude || '';
    
    document.getElementById('captureDateTime').value = scene.capture_date || '';
    
    const yawInput = document.querySelector('input[name="default_yaw"]');
    if (yawInput) yawInput.value = scene.default_yaw || '';

    const pitchInput = document.querySelector('input[name="default_pitch"]');
    if (pitchInput) pitchInput.value = scene.default_pitch || '';

    const hfovInput = document.querySelector('input[name="hfov"]');
    if (hfovInput) hfovInput.value = scene.h_fov || '';

    const northOffsetInput = document.getElementById('cfgNorthOffset');
    if (northOffsetInput) northOffsetInput.value = scene.north_offset || '';

    const btnDelete = document.getElementById('btnDeleteScene');
    if (btnDelete) btnDelete.classList.remove('hidden');

    const imgPreview = document.getElementById('imagePreview');
    const placeholder = document.getElementById('imagePreviewPlaceholder');
    if (imgPreview && placeholder && scene.panorama) {
        imgPreview.src = scene.panorama;
        imgPreview.classList.remove('hidden');
        placeholder.classList.add('hidden');
    }
}


// ==========================================
// 4. GLOBAL FUNCTIONS & EVENT DELEGATION (USERS)
// ==========================================

function fetchData(page = 1, search = '') {
    fetch(`getAccounts.php?ajax=true&page=${page}&search_username=${encodeURIComponent(search)}`)
        .then(response => response.json())
        .then(data => {
            const tableBody = document.getElementById('tableBody');
            const paginationContainer = document.getElementById('paginationContainer');
            
            if (tableBody) tableBody.innerHTML = data.htmlRows;
            if (paginationContainer) paginationContainer.innerHTML = data.htmlPagination;
        })
        .catch(error => console.error('Gagal mengambil data:', error));
}

function showAlertMessage(message, isSuccess = true) {
    let alertContainer = document.getElementById('userAlertContainer');
    
    if (!alertContainer) {
        alertContainer = document.createElement('div');
        alertContainer.id = 'userAlertContainer';
        document.body.appendChild(alertContainer);
    }

    alertContainer.style.cssText = `
        position: fixed;
        top: 75px;
        left: 20px;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-width: 350px;
        pointer-events: none;
    `;

    const alertItem = document.createElement('div');
    const bg = isSuccess ? '#d4edda' : '#f8d7da';
    const color = isSuccess ? '#155724' : '#721c24';

    alertItem.style.cssText = `
        padding: 12px 16px; 
        background: ${bg}; 
        color: ${color}; 
        border-radius: 6px; 
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.15);
        opacity: 1; 
        transform: translateY(0);
        transition: opacity 0.5s ease, transform 0.5s ease;
        pointer-events: auto;
    `;
    alertItem.textContent = message;

    alertContainer.appendChild(alertItem);

    setTimeout(() => {
        alertItem.style.opacity = '0';
        alertItem.style.transform = 'translateY(-10px)';
        setTimeout(() => {
            alertItem.remove();
        }, 500);
    }, 2000);
}

// Global Event Delegation untuk Tabel User (Update, Reset Password, Hapus)
document.addEventListener('click', async function(e) {
    const btnUpdate = e.target.closest('.btnUpdateUser');
    const btnReset = e.target.closest('.btnResetPass');
    const btnDelete = e.target.closest('.btnDeleteUser');

    if (btnUpdate) {
        const userId = btnUpdate.getAttribute('data-id');
        const formData = new FormData();
        formData.append('action', 'update_user');
        formData.append('id', userId);
        formData.append('username', document.getElementById(`input-username-${userId}`).value);
        formData.append('status', document.getElementById(`input-status-${userId}`).value);
        formData.append('role', document.getElementById(`input-role-${userId}`).value);

        await sendUserDataAction(formData);
    }

    if (btnReset) {
        const userId = btnReset.getAttribute('data-id');
        const username = btnReset.getAttribute('data-username');
        
        let newPass = prompt(`Masukkan password baru untuk user ${username}:`);
        if (newPass === null) return; 
        if (newPass.trim() === "") {
            alert("Password baru tidak boleh kosong!");
            return;
        }
        
        if (!confirm(`Simpan password baru untuk user ${username}?`)) return;

        const formData = new FormData();
        formData.append('action', 'reset_password');
        formData.append('id', userId);
        formData.append('new_password', newPass);

        await sendUserDataAction(formData);
    }

    if (btnDelete) {
        const userId = btnDelete.getAttribute('data-id');
        if (!confirm("Apakah Anda benar-benar ingin menghapus akun ini?")) return;

        const formData = new FormData();
        formData.append('action', 'delete_user');
        formData.append('id', userId);

        await sendUserDataAction(formData);
    }
});

async function sendUserDataAction(formData) {
    try {
        const response = await fetch('userManagement.php', { method: 'POST', body: formData });
        const result = await response.json();
        
        showAlertMessage(result.message, result.status === 'success');
        if (result.status === 'success' && typeof fetchData === 'function') {
            fetchData(1);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Terjadi kesalahan koneksi.');
    }
}
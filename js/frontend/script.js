document.addEventListener('DOMContentLoaded', () => {
    // ==========================================
    // 1. MANAJEMEN TAB & PANEL (AUTH & MAIN APP)
    // ==========================================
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


    // ==========================================
    // 2. REAL-TIME SEARCH (USERS)
    // ==========================================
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


    // ==========================================
    // 3. PREVIEW GAMBAR & PETA (CONFIG)
    // ==========================================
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


    // ==========================================
    // 4. SCENE MANAGEMENT & CONFIG FORM
    // ==========================================
    const sceneListContainer = document.getElementById("sceneListContainer");
    const searchSceneInput = document.getElementById("searchScene");
    const panoForm = document.getElementById("panoForm");
    const btnDeleteScene = document.getElementById("btnDeleteScene");
    const btnNewScene = document.getElementById("btnNewScene");

    let allScenes = [];

    async function loadScenes() {
        if (!sceneListContainer) return;
        try {
            const response = await fetch("getScenes.php");
            const result = await response.json();
            if (result.status === "success") {
                allScenes = result.data;
                renderSceneList(allScenes);
            } else {
                sceneListContainer.innerHTML = `<div class="error-text">Gagal memuat data.</div>`;
            }
        } catch (error) {
            console.error("Error:", error);
            sceneListContainer.innerHTML = `<div class="error-text">Terjadi kesalahan koneksi.</div>`;
        }
    }

    function renderSceneList(scenes) {
        if (!sceneListContainer) return;
        if (scenes.length === 0) {
            sceneListContainer.innerHTML = `<div class="empty-text">Belum ada scene tersimpan.</div>`;
            return;
        }

        sceneListContainer.innerHTML = scenes.map(scene => `
            <div class="scene-item" data-id="${scene.id}" data-scenejson='${JSON.stringify(scene)}'>
                <div class="scene-title">${escapeHtml(scene.scene_id)}</div>
                <div class="scene-area">${escapeHtml(scene.area || 'Tanpa Area')}</div>
            </div>
        `).join("");

        document.querySelectorAll(".scene-item").forEach(item => {
            item.addEventListener("click", function() {
                document.querySelectorAll(".scene-item").forEach(el => el.classList.remove("active"));
                this.classList.add("active");
                populateForm(JSON.parse(this.getAttribute("data-scenejson")));
            });
        });
    }

    function populateForm(data) {
        document.getElementById("sceneId").value = data.scene_id || "";
        document.getElementById("area").value = data.area || "";
        document.getElementById("captureDateTime").value = data.capture_date || "";
        document.querySelector("[name='default_yaw']").value = data.default_yaw || "";
        document.querySelector("[name='default_pitch']").value = data.default_pitch || "";
        document.querySelector("[name='hfov']").value = data.h_fov || "";
        document.getElementById("cfgNorthOffset").value = data.north_offset || 0;
        
        if (panoramaUpload) panoramaUpload.removeAttribute("required");

        if (data.panorama) {
            imagePreview.src = data.panorama;
            imagePreview.classList.remove("hidden");
            if (imagePreviewPlaceholder) imagePreviewPlaceholder.style.display = "none";
        }

        let hiddenIdInput = panoForm.querySelector("input[name='id']");
        if (!hiddenIdInput) {
            hiddenIdInput = document.createElement("input");
            hiddenIdInput.type = "hidden";
            hiddenIdInput.name = "id";
            panoForm.appendChild(hiddenIdInput);
        }
        hiddenIdInput.value = data.id;

        if (btnDeleteScene) btnDeleteScene.classList.remove("hidden");
    }

    if (btnNewScene) {
        btnNewScene.addEventListener("click", () => {
            panoForm.reset();
            imagePreview.src = "";
            imagePreview.classList.add("hidden");
            if (imagePreviewPlaceholder) imagePreviewPlaceholder.style.display = "block";
            document.querySelectorAll(".scene-item").forEach(el => el.classList.remove("active"));
            
            if (panoramaUpload) panoramaUpload.setAttribute("required", "required");

            let hiddenIdInput = panoForm.querySelector("input[name='id']");
            if (hiddenIdInput) hiddenIdInput.value = "";

            if (btnDeleteScene) btnDeleteScene.classList.add("hidden");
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
            const hiddenIdInput = panoForm.querySelector("input[name='id']");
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

    loadScenes();


    // ==========================================
    // 5. USER MANAGEMENT TOGGLE & ADD FORM
    // ==========================================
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
// 6. GLOBAL FUNCTIONS & EVENT DELEGATION
// ==========================================

function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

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
    
    // Jika container belum ada di HTML, buat secara otomatis
    if (!alertContainer) {
        alertContainer = document.createElement('div');
        alertContainer.id = 'userAlertContainer';
        document.body.appendChild(alertContainer);
    }

    // Atur posisi fixed di pojok kiri atas (di bawah navbar) dengan z-index tinggi
    alertContainer.style.cssText = `
        position: fixed;
        top: 75px; /* Ubah angka ini jika navbar Anda lebih tinggi atau lebih rendah */
        left: 20px;
        z-index: 9999; /* Layer terpisah di atas form/konten */
        display: flex;
        flex-direction: column; /* Menumpuk ke bawah secara otomatis */
        gap: 8px; /* Jarak antar notifikasi */
        max-width: 350px;
        pointer-events: none; /* Supaya area kosong tidak menghalangi klik ke elemen di bawahnya */
    `;

    // Buat elemen notifikasi satuan (toast)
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
        pointer-events: auto; /* Agar notifikasi tetap interaktif */
    `;
    alertItem.textContent = message;

    // Masukkan ke dalam container (akan otomatis menumpuk ke bawah)
    alertContainer.appendChild(alertItem);

    // Proses Fade Out setelah tepat 2 detik (2000 ms)
    setTimeout(() => {
        alertItem.style.opacity = '0';
        alertItem.style.transform = 'translateY(-10px)'; // Efek geser sedikit ke atas saat menghilang
        
        // Hapus elemen dari DOM setelah animasi transisi selesai (0.5 detik)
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
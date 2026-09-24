document.addEventListener('DOMContentLoaded', () => {
    // 1. Ambil elemen tombol tab dan panel dari HTML
    //elemen di bagian register/login
    const tabLogin      = document.getElementById('tabLogin');
    const tabRegister   = document.getElementById('tabRegister');
    const panelLogin    = document.getElementById('panelLogin');
    const panelRegister = document.getElementById('panelRegister');

    //elemen di aplikasi utama setelah login
    const tabViewer         = document.getElementById('tabViewer');
    const tabConfig         = document.getElementById('tabConfig');
    const tabTagEditor      = document.getElementById('tabTagEditor');
    const tabObservations   = document.getElementById('tabObservations');
    const tabReports        = document.getElementById('tabReports');
    const tabProcedures     = document.getElementById('tabProcedures');
    const tabDashboard      = document.getElementById('tabDashboard');
    const tabUsers          = document.getElementById('tabUsers');

    const panelViewer         = document.getElementById('panelViewer');
    const panelConfig         = document.getElementById('panelConfig');
    const panelTagEditor      = document.getElementById('panelTagEditor');
    const panelObservations   = document.getElementById('panelObservations');
    const panelReports        = document.getElementById('panelReports');
    const panelProcedures     = document.getElementById('panelProcedures');
    const panelDashboard      = document.getElementById('panelDashboard');
    const panelUsers          = document.getElementById('panelUsers');

    // 2. Fungsi untuk melakukan switch panel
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

    function switchTab2(target) {
        const tabs = [tabViewer, tabConfig, tabTagEditor, tabObservations, tabReports, tabProcedures, tabDashboard, tabUsers];
        const panels = [panelViewer, panelConfig, panelTagEditor, panelObservations, panelReports, panelProcedures, panelDashboard, panelUsers];
        
        const targetMap = { 'Viewer': 0, 'Config': 1, 'Tag Editor': 2, 'Observations': 3, 'Reports': 4, 'Procedures': 5, 'Dashboard': 6, 'Users': 7 };
        const activeIdx = targetMap[target];

        tabs.forEach((tab, index) => {
            if (tab) {
                if (index === activeIdx) tab.classList.add('tabActive');
                else tab.classList.remove('tabActive');
            }
        });

        panels.forEach((panel, index) => {
            if (panel) {
                if (index === activeIdx) panel.classList.remove('hidden');
                else panel.classList.add('hidden');
            }
        });
    }

    // 3. Pasang Event Listener ke tombol tab
    if (tabLogin) tabLogin.addEventListener('click', () => switchTab('login'));
    if (tabRegister) tabRegister.addEventListener('click', () => switchTab('register'));

    if (tabViewer) tabViewer.addEventListener('click', () => switchTab2('Viewer'));
    if (tabConfig) tabConfig.addEventListener('click', () => switchTab2('Config'));
    if (tabTagEditor) tabTagEditor.addEventListener('click', () => switchTab2('Tag Editor'));
    if (tabObservations) tabObservations.addEventListener('click', () => switchTab2('Observations'));
    if (tabReports) tabReports.addEventListener('click', () => switchTab2('Reports'));
    if (tabProcedures) tabProcedures.addEventListener('click', () => switchTab2('Procedures'));
    if (tabDashboard) tabDashboard.addEventListener('click', () => switchTab2('Dashboard'));
    if (tabUsers) tabUsers.addEventListener('click', () => switchTab2('Users'));

    // 4. Real-time Search Input Handler (Users)
    const searchInputUser = document.getElementById('searchUsername');
    if (searchInputUser) {
        let searchTimeout;
        searchInputUser.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            let keyword = this.value;
            searchTimeout = setTimeout(() => {
                fetchData(1, keyword);
            }, 300);
        });
    }

    // 5. Preview gambar di halaman config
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
                imagePreviewPlaceholder.classList.add('hidden');
            }
        });
    }

    // 6. Map di halaman config (Leaflet)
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

    // 7. Interaksi Sidebar, Form Load, Submit AJAX & Delete Scene (Halaman Config)
    const sceneListContainer = document.getElementById("sceneListContainer");
    const searchSceneInput = document.getElementById("searchScene");
    const panoForm = document.getElementById("panoForm");
    const btnDeleteScene = document.getElementById("btnDeleteScene");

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
                const sceneData = JSON.parse(this.getAttribute("data-scenejson"));
                populateForm(sceneData);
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

        if (btnDeleteScene) {
            btnDeleteScene.classList.remove("hidden");
        }
    }

    const btnNewScene = document.getElementById("btnNewScene");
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

            if (btnDeleteScene) {
                btnDeleteScene.classList.add("hidden");
            }
        });
    }

    // --- SUBMIT FORM AJAX (Menetap di Halaman Config & Refresh Sidebar) ---
    if (panoForm) {
        panoForm.addEventListener("submit", async function(e) {
            e.preventDefault(); // Cegah halaman reload / pindah ke halaman JSON
            const formData = new FormData(panoForm);

            try {
                const response = await fetch("configFormController.php", {
                    method: "POST",
                    body: formData
                });

                const result = await response.json();
                if (result.status === "success") {
                    alert(result.message);
                    loadScenes(); // Perbarui sidebar secara langsung
                } else {
                    alert("Gagal: " + result.message);
                }
            } catch (error) {
                console.error("Error:", error);
                alert("Terjadi kesalahan koneksi saat menyimpan data.");
            }
        });
    }

    // --- TOMBOL HAPUS (DELETE SCENE) ---
    if (btnDeleteScene) {
        btnDeleteScene.addEventListener("click", async () => {
            const hiddenIdInput = panoForm.querySelector("input[name='id']");
            const sceneIdVal = document.getElementById("sceneId").value;

            if (!hiddenIdInput || !hiddenIdInput.value) {
                alert("Tidak ada scene yang dipilih untuk dihapus.");
                return;
            }

            const isConfirmed = confirm(`Apakah Anda benar-benar ingin menghapus panorama "${sceneIdVal}"?`);
            if (!isConfirmed) return;

            try {
                const formData = new FormData();
                formData.append("id", hiddenIdInput.value);

                const response = await fetch("deleteScene.php", {
                    method: "POST",
                    body: formData
                });

                const result = await response.json();
                if (result.status === "success") {
                    alert(result.message);
                    if (btnNewScene) btnNewScene.click();
                    loadScenes();
                } else {
                    alert("Gagal menghapus: " + result.message);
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

    function escapeHtml(str) {
        return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    }

    loadScenes();
});

// Fungsi Global untuk Fetch Data AJAX (Pencarian & Paginasi User)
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

// Script untuk toggle form tambah akun
const btnToggleAddForm = document.getElementById('btnToggleAddForm');
if (btnToggleAddForm) {
    btnToggleAddForm.addEventListener('click', function() {
        const formContainer = document.getElementById('addAccountFormContainer');
        if (formContainer) formContainer.classList.toggle('hidden');
    });
}

const btnCloseAddForm = document.getElementById('btnCloseAddForm');
if (btnCloseAddForm) {
    btnCloseAddForm.addEventListener('click', function() {
        const formContainer = document.getElementById('addAccountFormContainer');
        if (formContainer) formContainer.classList.add('hidden');
    });
}

// Fungsi untuk mengaktifkan input edit username
function enableEditUsername(userId) {
    const spanName = document.getElementById('username-text-' + userId);
    const inputName = document.getElementById('username-input-' + userId);
    
    if (spanName && inputName) {
        if (spanName.style.display !== 'none') {
            spanName.style.display = 'none';
            inputName.style.display = 'inline-block';
            inputName.focus();
        } else {
            spanName.style.display = 'inline';
            inputName.style.display = 'none';
        }
    }
}
document.addEventListener('DOMContentLoaded', () => {
    // 1. Ambil elemen tombol tab dan panel dari HTML
    //elemen di bagian register/login
    const tabLogin      = document.getElementById('tabLogin');
    const tabRegister   = document.getElementById('tabRegister');
    const panelLogin    = document.getElementById('panelLogin');
    const panelRegister = document.getElementById('panelRegister');

    //elemen di aplikasi utama setelah login
    //tombol
    const tabViewer         = document.getElementById('tabViewer');
    const tabConfig         = document.getElementById('tabConfig');
    const tabTagEditor      = document.getElementById('tabTagEditor');
    const tabObservations   = document.getElementById('tabObservations');
    const tabReports        = document.getElementById('tabReports');
    const tabProcedures     = document.getElementById('tabProcedures');
    const tabDashboard      = document.getElementById('tabDashboard');
    const tabUsers          = document.getElementById('tabUsers');

    //panel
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
        if (target === 'Viewer') {
            tabViewer.classList.add('tabActive');
            tabConfig.classList.remove('tabActive');
            tabTagEditor.classList.remove('tabActive');
            tabObservations.classList.remove('tabActive');
            tabReports.classList.remove('tabActive');
            tabProcedures.classList.remove('tabActive');
            tabDashboard.classList.remove('tabActive');
            tabUsers.classList.remove('tabActive');

            panelViewer.classList.remove('hidden');
            panelConfig.classList.add('hidden');
            panelTagEditor.classList.add('hidden');
            panelObservations.classList.add('hidden');
            panelReports.classList.add('hidden');
            panelProcedures.classList.add('hidden');
            panelDashboard.classList.add('hidden');
            panelUsers.classList.add('hidden');

        } else if (target === 'Config') {
            tabViewer.classList.remove('tabActive');
            tabConfig.classList.add('tabActive');
            tabTagEditor.classList.remove('tabActive');
            tabObservations.classList.remove('tabActive');
            tabReports.classList.remove('tabActive');
            tabProcedures.classList.remove('tabActive');
            tabDashboard.classList.remove('tabActive');
            tabUsers.classList.remove('tabActive');

            panelViewer.classList.add('hidden');
            panelConfig.classList.remove('hidden');
            panelTagEditor.classList.add('hidden');
            panelObservations.classList.add('hidden');
            panelReports.classList.add('hidden');
            panelProcedures.classList.add('hidden');
            panelDashboard.classList.add('hidden');
            panelUsers.classList.add('hidden');

        } else if (target === 'Tag Editor') {
            tabViewer.classList.remove('tabActive');
            tabConfig.classList.remove('tabActive');
            tabTagEditor.classList.add('tabActive');
            tabObservations.classList.remove('tabActive');
            tabReports.classList.remove('tabActive');
            tabProcedures.classList.remove('tabActive');
            tabDashboard.classList.remove('tabActive');
            tabUsers.classList.remove('tabActive');

            panelViewer.classList.add('hidden');
            panelConfig.classList.add('hidden');
            panelTagEditor.classList.remove('hidden');
            panelObservations.classList.add('hidden');
            panelReports.classList.add('hidden');
            panelProcedures.classList.add('hidden');
            panelDashboard.classList.add('hidden');
            panelUsers.classList.add('hidden');

        } else if (target === 'Observations') {
            tabViewer.classList.remove('tabActive');
            tabConfig.classList.remove('tabActive');
            tabTagEditor.classList.remove('tabActive');
            tabObservations.classList.add('tabActive');
            tabReports.classList.remove('tabActive');
            tabProcedures.classList.remove('tabActive');
            tabDashboard.classList.remove('tabActive');
            tabUsers.classList.remove('tabActive');

            panelViewer.classList.add('hidden');
            panelConfig.classList.add('hidden');
            panelTagEditor.classList.add('hidden');
            panelObservations.classList.remove('hidden');
            panelReports.classList.add('hidden');
            panelProcedures.classList.add('hidden');
            panelDashboard.classList.add('hidden');
            panelUsers.classList.add('hidden');

        } else if (target === 'Reports') {
            tabViewer.classList.remove('tabActive');
            tabConfig.classList.remove('tabActive');
            tabTagEditor.classList.remove('tabActive');
            tabObservations.classList.remove('tabActive');
            tabReports.classList.add('tabActive');
            tabProcedures.classList.remove('tabActive');
            tabDashboard.classList.remove('tabActive');
            tabUsers.classList.remove('tabActive');

            panelViewer.classList.add('hidden');
            panelConfig.classList.add('hidden');
            panelTagEditor.classList.add('hidden');
            panelObservations.classList.add('hidden');
            panelReports.classList.remove('hidden');
            panelProcedures.classList.add('hidden');
            panelDashboard.classList.add('hidden');
            panelUsers.classList.add('hidden');

        } else if (target === 'Procedures') {
            tabViewer.classList.remove('tabActive');
            tabConfig.classList.remove('tabActive');
            tabTagEditor.classList.remove('tabActive');
            tabObservations.classList.remove('tabActive');
            tabReports.classList.remove('tabActive');
            tabProcedures.classList.add('tabActive');
            tabDashboard.classList.remove('tabActive');
            tabUsers.classList.remove('tabActive');

            panelViewer.classList.add('hidden');
            panelConfig.classList.add('hidden');
            panelTagEditor.classList.add('hidden');
            panelObservations.classList.add('hidden');
            panelReports.classList.add('hidden');
            panelProcedures.classList.remove('hidden');
            panelDashboard.classList.add('hidden');
            panelUsers.classList.add('hidden');

        } else if (target === 'Dashboard') {
            tabViewer.classList.remove('tabActive');
            tabConfig.classList.remove('tabActive');
            tabTagEditor.classList.remove('tabActive');
            tabObservations.classList.remove('tabActive');
            tabReports.classList.remove('tabActive');
            tabProcedures.classList.remove('tabActive');
            tabDashboard.classList.add('tabActive');
            tabUsers.classList.remove('tabActive');

            panelViewer.classList.add('hidden');
            panelConfig.classList.add('hidden');
            panelTagEditor.classList.add('hidden');
            panelObservations.classList.add('hidden');
            panelReports.classList.add('hidden');
            panelProcedures.classList.add('hidden');
            panelDashboard.classList.remove('hidden');
            panelUsers.classList.add('hidden');

        } else if (target === 'Users') {
            tabViewer.classList.remove('tabActive');
            tabConfig.classList.remove('tabActive');
            tabTagEditor.classList.remove('tabActive');
            tabObservations.classList.remove('tabActive');
            tabReports.classList.remove('tabActive');
            tabProcedures.classList.remove('tabActive');
            tabDashboard.classList.remove('tabActive');
            tabUsers.classList.add('tabActive');

            panelViewer.classList.add('hidden');
            panelConfig.classList.add('hidden');
            panelTagEditor.classList.add('hidden');
            panelObservations.classList.add('hidden');
            panelReports.classList.add('hidden');
            panelProcedures.classList.add('hidden');
            panelDashboard.classList.add('hidden');
            panelUsers.classList.remove('hidden');

        }
    }

    // 3. Pasang Event Listener ke tombol tab
    //elemen di bagian register/login
    if (tabLogin) tabLogin.addEventListener('click', () => switchTab('login'));
    if (tabRegister) tabRegister.addEventListener('click', () => switchTab('register'));

    //elemen di aplikasi utama setelah login
    if (tabViewer) tabViewer.addEventListener('click', () => switchTab2('Viewer'));
    if (tabConfig) tabConfig.addEventListener('click', () => switchTab2('Config'));
    if (tabTagEditor) tabTagEditor.addEventListener('click', () => switchTab2('Tag Editor'));
    if (tabObservations) tabObservations.addEventListener('click', () => switchTab2('Observations'));
    if (tabReports) tabReports.addEventListener('click', () => switchTab2('Reports'));
    if (tabProcedures) tabProcedures.addEventListener('click', () => switchTab2('Procedures'));
    if (tabDashboard) tabDashboard.addEventListener('click', () => switchTab2('Dashboard'));
    if (tabUsers) tabUsers.addEventListener('click', () => switchTab2('Users'));


    // 4. Real-time Search Input Handler
    const searchInput = document.getElementById('searchUsername');
    if (searchInput) {
        let searchTimeout;
        searchInput.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            let keyword = this.value;

            // Debounce selama 300ms agar tidak berlebihan melakuan request ke server
            searchTimeout = setTimeout(() => {
                fetchData(1, keyword);
            }, 300);
        });
    }
});

// 5. Fungsi Global untuk Fetch Data AJAX (Pencarian & Paginasi)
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
document.getElementById('btnToggleAddForm').addEventListener('click', function() {
    const formContainer = document.getElementById('addAccountFormContainer');
    formContainer.classList.toggle('hidden');
});
document.getElementById('btnCloseAddForm').addEventListener('click', function() {
    document.getElementById('addAccountFormContainer').classList.add('hidden');
});

// Fungsi Tombol Pensil Edit Username (Contoh Interaksi Sederhana)
function enableEditUsername(userId) {
    const spanName = document.getElementById('username-text-' + userId);
    const inputName = document.getElementById('username-input-' + userId);
    
    if (spanName.style.display !== 'none') {
        spanName.style.display = 'none';
        inputName.style.display = 'inline-block';
        inputName.focus();
    } else {
        spanName.style.display = 'inline';
        inputName.style.display = 'none';
    }
}

// Fungsi untuk mengaktifkan input edit username
function enableEditUsername(userId) {
    const spanName = document.getElementById('username-text-' + userId);
    const inputName = document.getElementById('username-input-' + userId);
    
    if (spanName.style.display !== 'none') {
        spanName.style.display = 'none';
        inputName.style.display = 'inline-block';
        inputName.focus();
    } else {
        spanName.style.display = 'inline';
        inputName.style.display = 'none';
    }
}

// Untuk preview gambar di halaman config
const panoramaUpload = document.getElementById('panoramaUpload');
const imagePreview = document.getElementById('imagePreview');
const imagePreviewPlaceholder = document.getElementById('imagePreviewPlaceholder');
const northIndicator = document.getElementById('northIndicator');

panoramaUpload.addEventListener('change', function(event) {
    const file = event.target.files[0];
    
    if (file) {
        // Membuat URL sementara untuk file gambar yang dipilih
        const imageUrl = URL.createObjectURL(file);
        
        // Masukkan URL ke atribut src tag <img>
        imagePreview.src = imageUrl;
        
        // Tampilkan gambar dan indikator utara, lalu sembunyikan placeholder
        imagePreview.classList.remove('hidden');
        if (northIndicator) northIndicator.classList.remove('hidden');
        imagePreviewPlaceholder.classList.add('hidden');
    }
});



// Untuk map di halaman config

// 1. Initialize the map (centered on a default location, e.g., Malang)
const pickerMap = L.map('coordinatePickerMap').setView([-7.9826, 112.6308], 13);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
}).addTo(pickerMap);

let marker = null;

// Grab input references
const latInput = document.getElementById('latInput');
const lngInput = document.getElementById('lngInput');

// 2. Handle map clicks to drop/move the marker and fill inputs
pickerMap.on('click', function(e) {
    const lat = e.latlng.lat.toFixed(6);
    const lng = e.latlng.lng.toFixed(6);

    // Update input values
    latInput.value = lat;
    lngInput.value = lng;

    // Move or create the marker
    if (marker) {
        marker.setLatLng(e.latlng);
    } else {
        marker = L.marker(e.latlng, { draggable: true }).addTo(pickerMap);
        
        // Optional: Update inputs if the user drags the marker around
        marker.on('dragend', function(event) {
            const pos = event.target.getLatLng();
            latInput.value = pos.lat.toFixed(6);
            lngInput.value = pos.lng.toFixed(6);
        });
    }
});

// 3. Optional: Allow manual typing in inputs to update the marker position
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
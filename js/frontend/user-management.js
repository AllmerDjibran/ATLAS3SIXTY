// ==========================================
// USER MANAGEMENT (SEARCH, CRUD, ALERT)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {

    // ---- Real-time Search ----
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

    // ---- Toggle Form Tambah Akun ----
    const btnToggleAddForm = document.getElementById('btnToggleAddForm');
    const btnCloseAddForm = document.getElementById('btnCloseAddForm');
    const addAccountFormContainer = document.getElementById('addAccountFormContainer');

    if (btnToggleAddForm && addAccountFormContainer) {
        btnToggleAddForm.addEventListener('click', () => addAccountFormContainer.classList.toggle('hidden'));
    }
    if (btnCloseAddForm && addAccountFormContainer) {
        btnCloseAddForm.addEventListener('click', () => addAccountFormContainer.classList.add('hidden'));
    }

    // ---- Form Tambah Akun ----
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

// ---- Event Delegation: Update, Reset Password, Hapus User ----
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

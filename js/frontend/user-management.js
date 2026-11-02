// ==========================================
// USER MANAGEMENT (SEARCH, CRUD, NOTIFIKASI TOAST)
// Notifikasi memakai atlasToast/atlasConfirm dari utils.js.
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    acctLocalizeTimes();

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

    // ---- Paginasi (tombol dirender server dengan data-page) ----
    const paginationContainer = document.getElementById('paginationContainer');
    if (paginationContainer) {
        paginationContainer.addEventListener('click', (e) => {
            const link = e.target.closest('a.pg-link');
            if (!link) return;
            e.preventDefault();
            fetchData(parseInt(link.dataset.page, 10) || 1, searchInputUser ? searchInputUser.value : '');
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
                atlasToast.respond(result, 'Akun gagal ditambahkan.');

                if (result.status === 'success') {
                    addAccountForm.reset();
                    if (addAccountFormContainer) addAccountFormContainer.classList.add('hidden');
                    fetchData(1);
                }
            } catch (error) {
                console.error('Error:', error);
                atlasToast.connectionError('menambahkan akun');
            }
        });
    }
});

function fetchData(page = 1, search = '') {
    fetch(`getAccounts.php?ajax=true&page=${page}&search_username=${encodeURIComponent(search)}`)
        .then(response => response.json())
        .then(data => {
            if (data.status === 'error') {
                atlasToast.error(data.message || 'Gagal memuat daftar akun.');
                return;
            }
            const tableBody = document.getElementById('tableBody');
            const paginationContainer = document.getElementById('paginationContainer');

            if (tableBody) tableBody.innerHTML = data.htmlRows;
            if (paginationContainer) paginationContainer.innerHTML = data.htmlPagination;
            acctLocalizeTimes();
        })
        .catch(error => console.error('Gagal mengambil data:', error));
}

// Kolom "Dibuat"/"Diubah" datang sebagai UTC naive dari server (data-utc),
// jadi ditampilkan ulang dalam zona waktu browser.
function acctLocalizeTimes() {
    document.querySelectorAll('.acct-date[data-utc]').forEach(cell => {
        const utc = cell.dataset.utc;
        if (!utc || cell.dataset.localized === '1') return;
        const local = atlasLocalDateTime(utc);
        if (local && local !== utc) {
            cell.textContent = local;
            cell.dataset.localized = '1';
        }
    });
}

// Nilai awal kontrol baris tabel akun (baris dirender dari HTML server):
// - input  -> defaultValue (atribut value saat render)
// - select -> option yang punya atribut selected (atau option pertama bila tak ada)
// Dipakai aturan "Tidak ada perubahan untuk disimpan" saat tombol Simpan baris ditekan.
function acctOriginalValue(el) {
    if (!el) return '';
    if (el.tagName === 'SELECT') {
        const selected = Array.from(el.options).find(o => o.hasAttribute('selected'));
        return selected ? selected.value : (el.options.length ? el.options[0].value : '');
    }
    return el.defaultValue || '';
}

// ---- Event Delegation: Update, Reset Password, Hapus User ----
document.addEventListener('click', async function(e) {
    const btnUpdate = e.target.closest('.btnUpdateUser');
    const btnReset = e.target.closest('.btnResetPass');
    const btnDelete = e.target.closest('.btnDeleteUser');

    if (btnUpdate) {
        const userId = btnUpdate.getAttribute('data-id');
        const usernameInput = document.getElementById(`input-username-${userId}`);
        const statusSelect = document.getElementById(`input-status-${userId}`);
        const roleSelect = document.getElementById(`input-role-${userId}`);

        // Bandingkan nilai sekarang dengan nilai bawaan hasil render server.
        const unchanged =
            usernameInput.value === acctOriginalValue(usernameInput) &&
            statusSelect.value === acctOriginalValue(statusSelect) &&
            roleSelect.value === acctOriginalValue(roleSelect);
        if (unchanged) {
            atlasToast.noChange();
            return;
        }

        const formData = new FormData();
        formData.append('action', 'update_user');
        formData.append('id', userId);
        formData.append('username', usernameInput.value);
        formData.append('status', statusSelect.value);
        formData.append('role', roleSelect.value);

        await sendUserDataAction(formData, 'menyimpan perubahan akun');
    }

    if (btnReset) {
        const userId = btnReset.getAttribute('data-id');
        const username = btnReset.getAttribute('data-username');

        const newPass = await atlasPrompt({
            title: 'Reset password',
            message: 'Tentukan password baru untuk user ' + username + '.',
            label: 'Password baru',
            inputType: 'password',
            confirmText: 'Simpan'
        });
        if (newPass === null) return;
        if (newPass.trim() === '') {
            atlasToast.warning('Password baru tidak boleh kosong.');
            return;
        }

        const formData = new FormData();
        formData.append('action', 'reset_password');
        formData.append('id', userId);
        formData.append('new_password', newPass);

        await sendUserDataAction(formData, 'mereset password akun');
    }

    if (btnDelete) {
        const userId = btnDelete.getAttribute('data-id');
        const username = document.getElementById(`input-username-${userId}`)?.value
            || btnDelete.getAttribute('data-username') || '';

        const lanjut = await atlasConfirm({
            message: 'Hapus akun "' + username + '"? Tindakan ini tidak dapat dibatalkan.'
        });
        if (!lanjut) return;

        const formData = new FormData();
        formData.append('action', 'delete_user');
        formData.append('id', userId);

        await sendUserDataAction(formData, 'menghapus akun');
    }
});

async function sendUserDataAction(formData, aksi = 'menyimpan data akun') {
    try {
        const response = await fetch('userManagement.php', { method: 'POST', body: formData });
        const result = await response.json();

        atlasToast.respond(result, 'Gagal memproses data akun.');
        if (result.status === 'success' && typeof fetchData === 'function') {
            fetchData(1);
        }
    } catch (error) {
        console.error('Error:', error);
        atlasToast.connectionError(aksi);
    }
}

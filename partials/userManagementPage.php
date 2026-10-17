<div id="panelUsers" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
    <!-- Pengaturan Session Idle Timeout -->
    <div id="idleTimeoutCard">
        <strong class="acct-title">⏱ Session Idle Timeout</strong>
        <label class="acct-inline-label" for="idleMinutesInput">Menit
            <input type="number" id="idleMinutesInput" min="1" max="720" value="<?php echo htmlspecialchars((string) (pv_idleMinutes($pdo) ?? 15)); ?>">
        </label>
        <button type="button" id="btnApplyIdleMinutes" class="btn-sm">Terapkan</button>
    </div>

    <div class="acct-toolbar">
        <!-- searchbar username -->
        <input type="text" id="searchUsername" placeholder="Cari username..." autocomplete="off">

        <!-- Tombol Tambah Akun -->
        <button type="button" id="btnToggleAddForm" class="btn-sm">+ Tambah Akun</button>
    </div>

    <!-- Form Tambah Akun (hidden secara default) -->
    <div id="addAccountFormContainer" class="hidden">
        <h4>Form Tambah Akun Baru</h4>
        <form id="addAccountForm">
            <input type="hidden" name="action" value="add_user">

            <div class="acct-field">
                <label for="addUsername">Username</label>
                <input type="text" id="addUsername" name="username" placeholder="Username" required>
            </div>
            <div class="acct-field">
                <label for="addPassword">Password</label>
                <input type="password" id="addPassword" name="password" placeholder="Password" required>
                <button type="button" class="loginTogglePwd" tabindex="-1" onclick="this.previousElementSibling.type=this.previousElementSibling.type==='password'?'text':'password';this.textContent=this.previousElementSibling.type==='password'?'👁':'🙈'">👁</button>
            </div>
            <div class="acct-field">
                <label for="addRole">Role</label>
                <select id="addRole" name="role" required>
                    <option value="">Pilih Role</option>
                    <option value="admin">Admin</option>
                    <option value="contributor">Contributor</option>
                    <option value="visitor">Visitor</option>
                </select>
            </div>

            <div class="acct-field-actions">
                <button type="submit">Simpan</button>
                <button type="button" id="btnCloseAddForm">Batal</button>
            </div>
        </form>
    </div>

    <!-- Container untuk Tabel -->
    <div id="tableContainer">
        <table>
            <thead>
                <tr>
                    <th>No</th>
                    <th>Username</th>
                    <th>Status</th>
                    <th>Role</th>
                    <th>Tanggal Dibuat</th>
                    <th>Tanggal Diubah</th>
                    <th>Aksi</th>
                </tr>
            </thead>
            <tbody id="tableBody">
                <?php
                // Daftar akun hanya dirender untuk admin yang approved
                if ($userRole === 'admin' && $userStatus === 'approved') {
                    include 'getAccounts.php';
                }
                ?>
            </tbody>
        </table>

        <!-- Navigasi Paginasi -->
        <div id="paginationContainer">
            <?php echo $initialPagination ?? ''; ?>
        </div>
    </div>
</div>

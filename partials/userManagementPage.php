<div id="panelUsers" class="<?php echo (($userRole === 'admin') && ($userStatus === 'approved')) ? '' : 'hidden'; ?> hidden">
    <!-- Area Notifikasi Pesan AJAX -->
    <div id="userAlertContainer" style="margin-bottom: 10px;"></div>

    <!-- Pengaturan Session Idle Timeout -->
    <div id="idleTimeoutCard" style="background: #f8f9fa; padding: 12px 15px; border: 1px solid #ddd; border-radius: 6px; margin-bottom: 15px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <strong style="font-size: .9rem;">⏱ Session Idle Timeout</strong>
        <label style="font-size: .85rem;">Menit:
            <input type="number" id="idleMinutesInput" min="1" max="720" value="<?php echo htmlspecialchars((string) (pv_idleMinutes($pdo) ?? 15)); ?>" style="padding: 6px; width: 80px;">
        </label>
        <button type="button" id="btnApplyIdleMinutes" style="padding: 6px 14px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;">Terapkan</button>
        <span id="idleTimeoutMsg" class="hidden" style="font-size: .85rem;"></span>
    </div>

    <div style="margin-bottom: 15px;">
        <!-- searchbar username -->
        <input type="text" id="searchUsername" placeholder="Cari username..." autocomplete="off" style="padding: 6px; width: 250px;">
        
        <!-- Tombol Tambah Akun di kanan atas -->
        <button type="button" id="btnToggleAddForm" style="padding: 6px 14px; background: #28a745; color: white; border: none; border-radius: 4px; cursor: pointer;">+ Tambah Akun</button>
    </div>

    <!-- Form Tambah Akun (Hidden secara default) -->
    <div id="addAccountFormContainer" class="hidden" style="background: #f8f9fa; padding: 15px; border: 1px solid #ddd; border-radius: 6px; margin-bottom: 15px;">
        <h4 style="margin-top: 0;">Form Tambah Akun Baru</h4>
        <!-- HAPUS atribut action, gunakan id untuk AJAX -->
        <form id="addAccountForm">
            <input type="hidden" name="action" value="add_user">
            
            <div style="display: inline-block; margin-right: 10px;">
                <input type="text" name="username" placeholder="Username" required style="padding: 6px; width: 180px;">
            </div>
            <div style="display: inline-block; margin-right: 10px;">
                <input type="password" name="password" placeholder="Password" required style="padding: 6px; width: 180px;">
                <button type="button" class="loginTogglePwd" tabindex="-1" onclick="this.previousElementSibling.type=this.previousElementSibling.type==='password'?'text':'password';this.textContent=this.previousElementSibling.type==='password'?'👁':'🙈'">👁</button>
            </div>
            <div style="display: inline-block; margin-right: 10px;">
                <select name="role" required style="padding: 6px; width: 120px;">
                    <option value="">Pilih Role</option>
                    <option value="admin">Admin</option>
                    <option value="contributor">contributor</option>
                    <option value="visitor">Visitor</option>
                </select>
            </div>
            <button type="submit" style="padding: 6px 12px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;">Simpan</button>
            <button type="button" id="btnCloseAddForm" style="padding: 6px 12px; background: #6c757d; color: white; border: none; border-radius: 4px; cursor: pointer;">Batal</button>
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
                <?php include 'getAccounts.php'; ?>
            </tbody>
        </table>

        <!-- Navigasi Paginasi -->
        <div id="paginationContainer" style="margin-top: 15px;">
            <?php echo $initialPagination ?? ''; ?>
        </div>
    </div>
</div>
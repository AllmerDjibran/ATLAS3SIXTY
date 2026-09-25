<!-- halaman untuk user yang pending -->
<div id="pendingUsers" class="<?php echo ($userStatus === 'pending') ? '' : 'hidden'; ?>">
    <p>Akun anda dalam status pending, mohon tunggu. Anda bisa konfirmasi ke admin</p>
</div>

<!-- halaman untuk user yang rejected -->
<div id="rejectedUsers" class="<?php echo ($userStatus === 'rejected') ? '' : 'hidden'; ?>">
    <p>Akun anda telah ditolak akses. Bila anda merasa bahwa ada kesalahan mohon konfirmasi ke admin</p>
</div>
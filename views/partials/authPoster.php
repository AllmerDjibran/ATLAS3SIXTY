<?php
// Poster layar Masuk dan halaman tunggu. Latar dengan gambar yang sama (diburamkan di CSS)
// mengisi sisa kanan pada jendela yang lebih lebar dari 16:9, supaya poster tidak terpotong.
$pvPoster = pv_asset('assets/brand/login-poster.jpg');
?>
<div class="auth-photo" style="background-image:url('<?= $pvPoster ?>')">
    <img src="<?= $pvPoster ?>" width="1600" height="904" fetchpriority="high" alt="Pertamina poster: Atlas3Sixty, HSC section, Production, RU V Balikpapan. A person in a VR headset looks at a hologram of the refinery.">
</div>

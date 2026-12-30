<?php
// Poster klien untuk layar Masuk dan halaman tunggu: berkas asli 1600x904, dan versi lebar
// 2048x904 dan 2600x904 (langit di tengah dilapangkan) untuk jendela di atas 9:5 dan 9:4.
// Batasnya sama dengan .auth di CSS.
$pvPoster = pv_asset('assets/brand/login-poster.jpg');
?>
<div class="auth-photo">
    <picture>
        <source media="(min-width: 1000px) and (min-aspect-ratio: 9/4)" srcset="<?= pv_asset('assets/brand/login-poster-ultrawide.jpg') ?>">
        <source media="(min-width: 1000px) and (min-aspect-ratio: 9/5)" srcset="<?= pv_asset('assets/brand/login-poster-wide.jpg') ?>">
        <img src="<?= $pvPoster ?>" width="1600" height="904" fetchpriority="high" alt="Pertamina poster: Atlas3Sixty, HSC section, Production, RU V Balikpapan. A person in a VR headset looks at a hologram of the refinery.">
    </picture>
</div>

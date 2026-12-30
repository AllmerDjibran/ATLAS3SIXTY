<?php
// Poster layar Masuk dan halaman tunggu.
// Desktop memakai versi seamless ultrawide (3088x904) dengan inti 1600x904 tepat di tengah,
// sehingga layar lebih lebar dari 16:9 (termasuk browser 2:1 dan ultrawide 21:9–32:9)
// menampilkan lanjutan gambar asli tanpa pita blur, blok warna, atau gradien gelap.
// HP & tablet memakai poster 16:9 asli (1600x904) yang lebih ringan untuk banner atas.
$pvPoster = pv_asset('assets/brand/login-poster.jpg');
$pvPosterWide = pv_asset('assets/brand/login-poster-wide.jpg');
?>
<div class="auth-photo">
    <picture>
        <source media="(hover: none) and (pointer: coarse), (max-aspect-ratio: 1/1)" srcset="<?= $pvPoster ?>" width="1600" height="904">
        <img src="<?= $pvPosterWide ?>" width="3088" height="904" fetchpriority="high" alt="Pertamina poster: Atlas3Sixty, HSC section, Production, RU V Balikpapan. A person in a VR headset looks at a hologram of the refinery.">
    </picture>
</div>

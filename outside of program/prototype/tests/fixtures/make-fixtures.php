<?php
// Membuat gambar uji untuk prototipe (jalankan: php -d memory_limit=1024M make-fixtures.php, lalu node inject-exif.mjs).
// pano-exif.jpg 2048x1024 (EXIF disisipkan inject-exif.mjs), pano-4x3.jpg 1600x1200, pano-huge.jpg 9000x4500, not-image.jpg,
// tile.png 256x256, pano-noexif.jpg 2048x1024 tanpa EXIF, pano-2x1.png 2048x1024.
function pano($w, $h, $path, $label) {
    $im = imagecreatetruecolor($w, $h);
    for ($y = 0; $y < $h; $y++) {
        $t = $y / $h;
        $c = imagecolorallocate($im, (int)(120 + 80 * $t), (int)(160 - 40 * $t), (int)(200 - 120 * $t));
        imageline($im, 0, $y, $w, $y, $c);
    }
    $line = imagecolorallocate($im, 20, 20, 22);
    for ($x = 0; $x <= $w; $x += (int)($w / 36)) imageline($im, $x, 0, $x, $h, $line);
    for ($y = 0; $y <= $h; $y += (int)($h / 18)) imageline($im, 0, $y, $w, $y, $line);
    $white = imagecolorallocate($im, 255, 255, 255);
    imagestring($im, 5, 20, (int)($h / 2), $label, $white);
    imagejpeg($im, $path, 70);
    imagedestroy($im);
}
pano(2048, 1024, __DIR__ . '/pano-exif.jpg', 'ATLAS uji 2048x1024');
pano(1600, 1200, __DIR__ . '/pano-4x3.jpg', 'Bukan panorama 4:3');
pano(9000, 4500, __DIR__ . '/pano-huge.jpg', 'ATLAS uji 9000x4500');
file_put_contents(__DIR__ . '/not-image.jpg', "ini bukan gambar\n");
echo "ok\n";

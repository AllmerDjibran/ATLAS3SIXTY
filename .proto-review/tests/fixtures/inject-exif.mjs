// Menyisipkan blok EXIF (GPS -1.24010, 116.81330; DateTimeOriginal 2026:10:28 09:15:00) ke pano-exif.jpg.
// Struktur TIFF little-endian: IFD0 -> Exif IFD (0x9003) dan GPS IFD (0x0001-0x0004).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const file = join(dirname(fileURLToPath(import.meta.url)), 'pano-exif.jpg');
const jpg = readFileSync(file);
if (jpg[0] !== 0xFF || jpg[1] !== 0xD8) throw new Error('bukan JPEG');
if (jpg.includes(Buffer.from('Exif\0\0'))) { console.log('sudah ada EXIF'); process.exit(0); }
const t = Buffer.alloc(178);
t.write('II', 0); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4);
const entry = (off, tag, type, count, value) => { t.writeUInt16LE(tag, off); t.writeUInt16LE(type, off + 2); t.writeUInt32LE(count, off + 4); t.writeUInt32LE(value, off + 8); };
// IFD0 @8: 2 entri -> berakhir @38
t.writeUInt16LE(2, 8); entry(10, 0x8769, 4, 1, 38); entry(22, 0x8825, 4, 1, 76); t.writeUInt32LE(0, 34);
// Exif IFD @38: 1 entri -> data tanggal @56 (20 byte)
t.writeUInt16LE(1, 38); entry(40, 0x9003, 2, 20, 56); t.writeUInt32LE(0, 52);
t.write('2026:10:28 09:15:00\0', 56, 'ascii');
// GPS IFD @76: 4 entri -> data lat @130, lon @154
t.writeUInt16LE(4, 76);
entry(78, 0x0001, 2, 2, 0); t.write('S\0', 86, 'ascii');
entry(90, 0x0002, 5, 3, 130);
entry(102, 0x0003, 2, 2, 0); t.write('E\0', 110, 'ascii');
entry(114, 0x0004, 5, 3, 154);
t.writeUInt32LE(0, 126);
const rat = (off, pairs) => pairs.forEach(([n, d], i) => { t.writeUInt32LE(n, off + i * 8); t.writeUInt32LE(d, off + i * 8 + 4); });
rat(130, [[1, 1], [14, 1], [2436, 100]]);     // 1° 14' 24.36" S  = -1.24010
rat(154, [[116, 1], [48, 1], [4788, 100]]);   // 116° 48' 47.88" E = 116.81330
const head = Buffer.from('Exif\0\0', 'ascii');
const len = 2 + head.length + t.length;
const app1 = Buffer.concat([Buffer.from([0xFF, 0xE1, len >> 8, len & 0xFF]), head, t]);
writeFileSync(file, Buffer.concat([jpg.subarray(0, 2), app1, jpg.subarray(2)]));
console.log('ok');

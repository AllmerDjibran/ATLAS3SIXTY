// ==========================================
// BACA EXIF (GPS + DateTimeOriginal) dari 128 KB pertama JPEG.
// atlasParseExif disalin apa adanya dari _parseExifGps di js/frontend/image-preview.js aplikasi;
// pembacanya memakai Blob.arrayBuffer() supaya bisa diuji di Node.
// atlasReadExif(file) -> Promise<{lat, lon, captureDate} | null>
// ==========================================
async function atlasReadExif(file) {
  try {
    return atlasParseExif(await file.slice(0, 131072).arrayBuffer());
  } catch (err) {
    return null;
  }
}

function atlasParseExif(buffer) {
    const view = new DataView(buffer);
    if (view.getUint16(0) !== 0xFFD8) return null;   // JPEG SOI

    let offset = 2;
    while (offset < view.byteLength - 2) {
        const marker = view.getUint16(offset);
        offset += 2;
        if (marker === 0xFFE1) {                     // APP1 – EXIF
            const segLen = view.getUint16(offset);
            const segEnd = offset + segLen;
            offset += 2;
            if (view.getUint32(offset) !== 0x45786966) { offset = segEnd; continue; }  // "Exif"
            if (view.getUint16(offset + 4) !== 0x0000)  { offset = segEnd; continue; }
            const tiffBase = offset + 6;
            const le = view.getUint16(tiffBase) === 0x4949;   // 'II' = little-endian

            const get16 = (o) => view.getUint16(tiffBase + o, le);
            const get32 = (o) => view.getUint32(tiffBase + o, le);
            const readAscii = (dataOff, len) => {
                let s = '';
                for (let i = 0; i < len - 1; i++) {
                    const c = view.getUint8(tiffBase + dataOff + i);
                    if (c === 0) break;
                    s += String.fromCharCode(c);
                }
                return s;
            };

            let ifdOff = get32(4);
            const ifd0Count = get16(ifdOff);
            let gpsIfdOff = null;
            let exifIfdOff = null;
            let dateTime = null;

            for (let i = 0; i < ifd0Count; i++) {
                const entOff = ifdOff + 2 + i * 12;
                const tag = get16(entOff);
                const type = get16(entOff + 2);
                const count = get32(entOff + 4);
                if (tag === 0x8825) gpsIfdOff = get32(entOff + 8);
                if (tag === 0x8769) exifIfdOff = get32(entOff + 8);
                if (tag === 0x0132 && type === 2) {   // DateTime
                    dateTime = count > 4 ? readAscii(get32(entOff + 8), count)
                                         : readAscii(entOff + 8 - tiffBase, count);
                }
            }

            // DateTimeOriginal (0x9003) lebih akurat daripada IFD0 DateTime
            if (exifIfdOff !== null) {
                const exifCount = get16(exifIfdOff);
                for (let i = 0; i < exifCount; i++) {
                    const entOff = exifIfdOff + 2 + i * 12;
                    const tag = get16(entOff);
                    const type = get16(entOff + 2);
                    const count = get32(entOff + 4);
                    if (tag === 0x9003 && type === 2) {
                        dateTime = readAscii(get32(entOff + 8), count);
                        break;
                    }
                }
            }

            // "YYYY:MM:DD HH:MM:SS" → ISO
            let captureDate = null;
            if (dateTime) {
                const m = dateTime.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
                if (m) captureDate = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
            }

            let lat = null, lon = null;
            if (gpsIfdOff !== null) {
                const gpsCount = get16(gpsIfdOff);
                const gpsTags = {};
                for (let i = 0; i < gpsCount; i++) {
                    const entOff = gpsIfdOff + 2 + i * 12;
                    const tag = get16(entOff);
                    const type = get16(entOff + 2);
                    const count = get32(entOff + 4);
                    const valOff = entOff + 8;
                    if (type === 2) {          // ASCII – LatRef / LonRef inline
                        gpsTags[tag] = String.fromCharCode(view.getUint8(tiffBase + entOff + 8));
                    } else if (type === 5) {   // RATIONAL – Lat/Lon DMS
                        const dataOff = get32(valOff);
                        const rats = [];
                        for (let r = 0; r < count; r++) {
                            const num = get32(dataOff + r * 8);
                            const den = get32(dataOff + r * 8 + 4);
                            rats.push(den !== 0 ? num / den : 0);
                        }
                        gpsTags[tag] = rats;
                    }
                }
                const latArr = gpsTags[0x0002];
                const lonArr = gpsTags[0x0004];
                if (latArr && lonArr && latArr.length >= 3) {
                    const dmsToDecimal = ([d, m, s]) => d + m / 60 + s / 3600;
                    lat = dmsToDecimal(latArr);
                    lon = dmsToDecimal(lonArr);
                    if (gpsTags[0x0001] === 'S') lat = -lat;
                    if (gpsTags[0x0003] === 'W') lon = -lon;
                }
            }

            if (lat === null && captureDate === null) return null;
            return { lat, lon, captureDate };

        } else if ((marker & 0xFF00) === 0xFF00) {
            offset += view.getUint16(offset);        // segmen lain – lewati
        } else {
            break;
        }
    }
    return null;
}
window.atlasReadExif = atlasReadExif;
window.atlasParseExif = atlasParseExif;

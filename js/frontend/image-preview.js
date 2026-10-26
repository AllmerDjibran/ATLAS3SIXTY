// ==========================================
// PREVIEW GAMBAR PANORAMA + BACA EXIF GPS/TANGGAL (CONFIG)
// ==========================================

// Baca 128 KB pertama JPEG lalu parse EXIF GPS + DateTimeOriginal (port AssetVerse)
function _readExifGps(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onerror = () => resolve(null);
        reader.onload = (ev) => {
            try {
                resolve(_parseExifGps(ev.target.result));
            } catch (err) {
                resolve(null);
            }
        };
        reader.readAsArrayBuffer(file.slice(0, 131072));
    });
}

function _parseExifGps(buffer) {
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

document.addEventListener('DOMContentLoaded', () => {
    const panoramaUpload = document.getElementById('panoramaUpload');
    if (!panoramaUpload) return;

    const imagePreview = document.getElementById('imagePreview');
    const imagePreviewPlaceholder = document.getElementById('imagePreviewPlaceholder');
    const northIndicator = document.getElementById('northIndicator');
    const btnReadExif = document.getElementById('btnReadExif');
    const btnUseExif = document.getElementById('btnUseExif');
    const exifHint = document.getElementById('exifHint');
    const exifSource = document.getElementById('exifSource');
    const exifModal = document.getElementById('exifModal');

    let lastFile = null;        // gambar yang jadi sumber pembacaan EXIF
    let echoedFile = false;     // true = file scene yang sudah tersimpan, bukan pilihan baru user
    let pendingExif = null;     // hasil EXIF terakhir, menunggu tombol "Gunakan" ditekan
    let readToken = 0;          // hasil baca yang datang setelah file berganti harus dibuang
    let objectUrl = null;
    const modalMaps = [];

    function isJpeg(file) {
        return file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
    }

    function setExifHint(text, isError) {
        if (!exifHint) return;
        exifHint.textContent = text;
        exifHint.style.color = isError ? 'var(--danger)' : 'var(--success)';
    }

    function setSourceLabel() {
        if (!exifSource) return;
        if (!lastFile) {
            exifSource.textContent = '';
            exifSource.classList.add('hidden');
            return;
        }
        exifSource.textContent = echoedFile
            ? `📎 File scene ini: ${lastFile.name} — tetap dipakai bila Anda tidak memilih file baru`
            : `📎 File terpilih: ${lastFile.name}`;
        exifSource.classList.remove('hidden');
    }

    function showPreview(file) {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
        }
        if (!file) {
            if (imagePreview) imagePreview.classList.add('hidden');
            if (northIndicator) northIndicator.classList.add('hidden');
            if (imagePreviewPlaceholder) imagePreviewPlaceholder.classList.remove('hidden');
            return;
        }
        objectUrl = URL.createObjectURL(file);
        if (imagePreview) {
            imagePreview.src = objectUrl;
            imagePreview.classList.remove('hidden');
        }
        if (northIndicator) northIndicator.classList.remove('hidden');
        if (imagePreviewPlaceholder) imagePreviewPlaceholder.classList.add('hidden');
    }

    function clearPendingExif() {
        pendingExif = null;
        readToken++;
        if (btnUseExif) btnUseExif.classList.add('hidden');
    }

    // Pasang file ke input "choose file" agar namanya terlihat.
    // Assignment programatis tidak memicu event change, jadi tidak dianggap upload baru.
    function attachFile(file, isEcho) {
        const dt = new DataTransfer();
        if (file) dt.items.add(file);
        panoramaUpload.files = dt.files;
        lastFile = file || null;
        echoedFile = !!file && !!isEcho;
        clearPendingExif();
        setSourceLabel();
        showPreview(file);
        // Status lama tidak berlaku lagi untuk file pilihan baru
        if (!isEcho && exifHint) exifHint.textContent = '';
    }

    function describeExif(e) {
        const parts = [];
        if (e.lat !== null && e.lon !== null) parts.push(`GPS ${e.lat.toFixed(6)}, ${e.lon.toFixed(6)}`);
        if (e.captureDate) parts.push(`Tanggal ${e.captureDate.replace('T', ' ')}`);
        return 'EXIF terbaca — ' + parts.join(' | ') +
            '. Tekan "Gunakan Koordinat & Tanggal Gambar" untuk menerapkannya.';
    }

    function readExif() {
        if (!lastFile) {
            setExifHint('Pilih file gambar terlebih dahulu.', true);
            return;
        }
        if (!isJpeg(lastFile)) {
            clearPendingExif();
            setExifHint('EXIF GPS & tanggal hanya tersedia pada file JPEG.', true);
            return;
        }
        setExifHint('Membaca EXIF…', false);
        const token = ++readToken;
        _readExifGps(lastFile).then(exif => {
            if (token !== readToken) return;
            if (!exif) {
                clearPendingExif();
                setExifHint('Tidak ada data EXIF (GPS/tanggal) di gambar ini.', true);
                return;
            }
            pendingExif = Object.assign({ fileName: lastFile.name }, exif);
            if (btnUseExif) btnUseExif.classList.remove('hidden');
            setExifHint(describeExif(pendingExif), false);
        });
    }

    function formValues() {
        const latEl = document.getElementById('latInput');
        const lngEl = document.getElementById('lngInput');
        const dateEl = document.getElementById('captureDateTime');
        return {
            latEl, lngEl, dateEl,
            lat: (latEl && latEl.value) || '',
            lng: (lngEl && lngEl.value) || '',
            dt: (dateEl && dateEl.value) || ''
        };
    }

    function applyExif(e) {
        const v = formValues();
        if (e.lat !== null && e.lon !== null) {
            if (v.latEl) v.latEl.value = e.lat.toFixed(6);
            if (v.lngEl) v.lngEl.value = e.lon.toFixed(6);
            if (typeof setMapLocation === 'function') setMapLocation(e.lat, e.lon);
        }
        if (e.captureDate && v.dateEl) v.dateEl.value = e.captureDate.slice(0, 16);
    }

    // Scene yang sedang dibuka langsung disimpan, jadi user tidak perlu
    // scroll ke tombol "Simpan Scene" lagi setelah memakai data gambar.
    async function applyExifAndSave(e) {
        applyExif(e);
        const editId = document.getElementById('formEditId');
        if (!editId || !editId.value || typeof submitPanoForm !== 'function') {
            setExifHint('Koordinat & tanggal gambar diterapkan. Tekan "Simpan Scene" untuk menyimpan.', true);
            return;
        }
        setExifHint('Menyimpan scene dengan data gambar…', false);
        const result = await submitPanoForm();
        if (result && result.status === 'success') {
            setExifHint('Tersimpan — scene kini memakai koordinat & tanggal gambar.', false);
        } else if (result && result.status === 'no_change') {
            setExifHint('Tidak ada perubahan untuk disimpan.', false);
        } else {
            setExifHint((result && result.message) || 'Scene gagal disimpan.', true);
        }
    }

    function useExif() {
        if (!pendingExif) return;
        const v = formValues();
        if (!v.lat && !v.lng && !v.dt) {
            applyExifAndSave(pendingExif);
            return;
        }
        openCompareModal(pendingExif, v);
    }

    // ---------- Modal perbandingan ----------
    function setCell(side, text, isDiff) {
        const el = exifModal && exifModal.querySelector(`[data-side="${side}"]`);
        if (!el) return;
        el.textContent = text || '—';
        el.classList.toggle('exif-v--empty', !text);
        el.classList.toggle('exif-v--diff', !!(text && isDiff));
    }

    function sameCoord(a, b) {
        return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-6;
    }

    function buildMiniMap(el, lat, lng, color) {
        const idx = modalMaps.findIndex(m => m._el === el);
        if (idx !== -1) {
            modalMaps[idx].remove();
            modalMaps.splice(idx, 1);
        }
        el.innerHTML = '';
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            el.classList.add('exif-map--empty');
            el.textContent = 'Belum ada koordinat';
            return;
        }
        el.classList.remove('exif-map--empty');
        const map = L.map(el, {
            zoomControl: false,
            attributionControl: false,
            dragging: false,
            scrollWheelZoom: false,
            doubleClickZoom: false,
            boxZoom: false,
            keyboard: false,
            touchZoom: false
        }).setView([lat, lng], 16);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
        L.circleMarker([lat, lng], { radius: 7, color, fillColor: color, fillOpacity: .85 }).addTo(map);
        map._el = el;
        modalMaps.push(map);
        setTimeout(() => map.invalidateSize(), 60);
    }

    function openCompareModal(exif, cur) {
        if (!exifModal) return;
        const hasGeo = exif.lat !== null && exif.lon !== null;
        const imgLat = hasGeo ? exif.lat.toFixed(6) : '';
        const imgLng = hasGeo ? exif.lon.toFixed(6) : '';
        const imgDt = exif.captureDate ? exif.captureDate.slice(0, 16) : '';

        const curLat = parseFloat(cur.lat);
        const curLng = parseFloat(cur.lng);

        setCell('cur-lat', cur.lat, hasGeo && !!cur.lat && !sameCoord(curLat, exif.lat));
        setCell('cur-lng', cur.lng, hasGeo && !!cur.lng && !sameCoord(curLng, exif.lon));
        setCell('cur-dt', cur.dt ? cur.dt.replace('T', ' ') : '', !!imgDt && imgDt !== cur.dt);
        setCell('img-lat', imgLat, hasGeo && cur.lat !== imgLat);
        setCell('img-lng', imgLng, hasGeo && cur.lng !== imgLng);
        setCell('img-dt', imgDt ? imgDt.replace('T', ' ') : '', !!cur.dt && imgDt !== cur.dt);

        const nameEl = document.getElementById('exifModalFileName');
        if (nameEl) nameEl.textContent = exif.fileName ? `(${exif.fileName})` : '';
        const note = document.getElementById('exifModalNote');
        if (note) {
            note.textContent = 'Data yang ditandai merah akan diganti dengan data gambar. ' +
                'Koordinat & tanggal yang tidak ada di EXIF dibiarkan seperti sekarang.';
        }

        exifModal.classList.remove('hidden');
        buildMiniMap(document.getElementById('exifMapCur'), curLat, curLng, '#12283f');
        buildMiniMap(document.getElementById('exifMapImg'), hasGeo ? exif.lat : NaN, hasGeo ? exif.lon : NaN, '#e94560');
    }

    function closeCompareModal() {
        if (!exifModal) return;
        exifModal.classList.add('hidden');
        while (modalMaps.length) modalMaps.pop().remove();
    }

    // ---------- Wiring ----------
    panoramaUpload.addEventListener('change', () => {
        attachFile(panoramaUpload.files[0] || null, false);
    });

    if (btnReadExif) btnReadExif.addEventListener('click', readExif);
    if (btnUseExif) btnUseExif.addEventListener('click', useExif);
    if (document.getElementById('btnExifOverwrite')) {
        document.getElementById('btnExifOverwrite').addEventListener('click', () => {
            const exif = pendingExif;
            closeCompareModal();
            if (exif) applyExifAndSave(exif);
        });
    }
    ['btnExifCancel', 'btnCloseExifModal'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', closeCompareModal);
    });
    if (exifModal) {
        exifModal.addEventListener('click', e => { if (e.target === exifModal) closeCompareModal(); });
    }

    // Dipakai scene-management.js saat membuka scene yang sudah ada
    window.setScenePanoramaFile = file => attachFile(file, true);
    window.clearPanoramaSelection = () => attachFile(null, false);
    window.panoramaIsEchoed = () => echoedFile;
});

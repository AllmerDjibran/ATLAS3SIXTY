// Pemindai teks antarmuka: memastikan teks yang dilihat pengguna berbahasa Inggris.
// Memeriksa literal string JS (termasuk template literal dan HTML di dalamnya), literal
// string PHP, serta teks HTML di partial. Komentar tidak diperiksa (tetap bahasa Indonesia).
//
// Usage:
//   node tests/js/english-ui.test.js                 # semua berkas antarmuka
//   node tests/js/english-ui.test.js js/atlas/utils.js views   # berkas/folder tertentu
// Keluar dengan kode 1 dan mencetak "berkas:baris: kata  «cuplikan»" bila ada teks Indonesia.
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..', '..');
const DEFAULT_TARGETS = ['js/atlas', 'js/frontend', 'views', 'routes', 'app/Controllers', 'app/Core', 'config', 'index.php'];

// Kata penanda bahasa Indonesia (kata utuh, tidak peka huruf besar). Hindari kata yang juga
// lazim di bahasa Inggris atau nama teknis (scene, tag, data, admin).
const MARKERS = new Set(`
berhasil gagal tidak belum sudah silakan simpan menyimpan disimpan hapus menghapus dihapus batal tambah
menambah ditambahkan ubah mengubah diubah diperbarui perbarui unduh diunduh unggah mengunggah diunggah masuk
keluar pengguna temuan laporan prosedur pengaturan tautan ringkasan sandi dengan untuk atau yang dari akan
tanpa pilih lewat hari bulan tahun baru lama semua isi coba lagi muat ulang menunggu ditolak aktif terbuka
dikerjakan selesai langkah skenario lulus sedang kemarin besok penerima berkas pilihan masukkan wajib diisi
cari kosong halaman tampilkan sembunyikan peringatan galat koneksi terputus menit detik nama peran kirim
dikirim cetak pratinjau riwayat pustaka dokumen ini itu pada oleh saat bisa ada jenis tenggat dibuat terakhir
belakang sebelum sesudah sekarang tunggu persetujuan akun kembali lanjutkan tutup buka ganti sembunyikan
kelompok grup cakupan peralatan keterangan pabrikan lokasi tanggal waktu jumlah nilai titik posisi arah
pandang utara foto lampiran hasil skor peserta tugas tindakan benar salah urutan wajib
opsional batas basi diperbarui terbaca catatan judul deskripsi status kode karakter maksimal harap mohon gunakan sukses
memuat dimuat tersedia tersimpan sebelumnya berikutnya salin disalin masih harus perlu boleh dapat jika bila
agar supaya karena sampai antara setiap setelah baris kolom peta derajat ukuran gambar tampil ditampilkan catat
dicatat lihat banyak terlalu terhubung bukan buruk kualitas respons sendiri lainnya cocok simulasi sini sana dalam luar atas bawah kiri kanan pertama terakhir ulangi memilih dipilih`.split(/\s+/).filter(Boolean));
// 'status' juga kata Inggris; jangan dianggap penanda.
MARKERS.delete('status');
MARKERS.delete('sukses'); // nama kelas CSS .alert.sukses

function loadAllow() {
  const file = path.join(ROOT, 'outside of program/tests/fixtures/english-ui-allow.txt');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map((l) => l.replace(/\s+#.*$/, '').trim())
    .filter((l) => l && !l.startsWith('#'));
}
const ALLOW = loadAllow();

// Literal tanpa spasi yang huruf kecil semua, atau yang memuat karakter selektor/URL, adalah
// pengenal (rute, kelas CSS, id, kunci, path) dan bukan teks yang dibaca pengguna.
function isIdentifier(text) {
  const t = text.trim();
  if (!t) return true;
  if (/\s/.test(t)) return false;
  return /^[a-z0-9_.#:\-]+$/.test(t) || /[\[\]#=\/?&{}()<>]/.test(t);
}

// Teks HTML: buang tag, tetapi pertahankan nilai atribut yang dibaca pengguna.
function htmlText(s) {
  const kept = [];
  s.replace(/\b(?:aria-label|title|placeholder|alt|data-label)\s*=\s*(["'])(.*?)\1/gi, (_, q, v) => { kept.push(v); return ''; });
  // Potongan template bisa berhenti di tengah tag (sebelum ${...}); buang juga tag terpotong di ujungnya.
  return s.replace(/<[^>]*>/g, ' ').replace(/<[^>]*$/, ' ').replace(/^[^<>]*>/, ' ') + ' ' + kept.join(' ');
}

// Komentar di teks HTML partial (<!-- -->) dan di <script> inline (// ..., /* ... */) bukan teks layar.
function stripInlineComments(s) {
  return s.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
}

function findWords(text) {
  let t = text;
  for (const a of ALLOW) t = t.split(a).join(' ');
  const hits = [];
  for (const w of t.split(/[^A-Za-zÀ-ÿ]+/)) {
    if (w.length > 2 && MARKERS.has(w.toLowerCase())) hits.push(w);
  }
  return hits;
}

// ---------- JS: literal string, template literal, regex, komentar ----------
function jsLiterals(src) {
  const out = []; // { line, text }
  let i = 0, line = 1;
  const n = src.length;
  let lastSig = '';
  const tplStack = []; // kedalaman kurung kurawal ${...} per template yang sedang terbuka
  const push = (startLine, text, template) => out.push({ line: startLine, text: template ? htmlText(text) : text });

  function readQuoted(q) {
    const startLine = line; let s = ''; i++;
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') { s += src[i + 1] || ''; i += 2; continue; }
      if (src[i] === '\n') line++;
      s += src[i++];
    }
    i++;
    push(startLine, s, /<[a-z]/i.test(s));
  }
  function readTemplate() {
    // dipanggil saat src[i] adalah backtick pembuka atau lanjutan setelah '}' penutup ${...}
    let startLine = line; let s = ''; i++;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { s += src[i + 1] || ''; i += 2; continue; }
      if (c === '`') { i++; push(startLine, s, true); return; }
      if (c === '$' && src[i + 1] === '{') { push(startLine, s, true); i += 2; tplStack.push(0); return; }
      if (c === '\n') line++;
      s += c; i++;
    }
  }

  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
    if (c === "'" || c === '"') { readQuoted(c); lastSig = 'x'; continue; }
    if (c === '`') { readTemplate(); lastSig = 'x'; continue; }
    if (tplStack.length && c === '{') { tplStack[tplStack.length - 1]++; i++; lastSig = c; continue; }
    if (tplStack.length && c === '}') {
      if (tplStack[tplStack.length - 1] === 0) { tplStack.pop(); i--; readTemplate(); lastSig = 'x'; continue; }
      tplStack[tplStack.length - 1]--; i++; lastSig = c; continue;
    }
    if (c === '/' && (lastSig === '' || '(,=:[!&|?{};+-*%<>~^'.includes(lastSig))) {
      // literal regex: lewati sampai garis miring penutup di luar kelas karakter
      i++; let inClass = false;
      while (i < n) {
        const d = src[i];
        if (d === '\\') { i += 2; continue; }
        if (d === '[') inClass = true; else if (d === ']') inClass = false;
        else if (d === '/' && !inClass) { i++; break; }
        else if (d === '\n') { line++; }
        i++;
      }
      while (i < n && /[a-z]/i.test(src[i])) i++;
      lastSig = 'x'; continue;
    }
    if (!/\s/.test(c)) lastSig = /[A-Za-z0-9_$)\]]/.test(c) ? 'x' : c;
    i++;
  }
  return out;
}

// ---------- PHP: lewat tokenizer PHP sendiri ----------
const PHP_DUMP = `
$out = [];
foreach (array_slice($argv, 1) as $f) {
  $tokens = token_get_all(file_get_contents($f));
  $skipDepth = -1; $depth = 0; $prevFn = '';
  foreach ($tokens as $idx => $t) {
    if (!is_array($t)) {
      if ($t === '(') { $depth++; }
      if ($t === ')') { if ($skipDepth === $depth) $skipDepth = -1; $depth--; }
      continue;
    }
    if ($t[0] === T_STRING) { $prevFn = $t[1]; if (in_array($t[1], ['error_log', 'define'], true)) $skipDepth = $depth + 1; continue; }
    if ($skipDepth !== -1) continue;
    if ($t[0] === T_CONSTANT_ENCAPSED_STRING) {
      $q = $t[1][0]; $b = substr($t[1], 1, -1);
      $out[] = [$f, $t[2], $q === "'" ? str_replace(["\\\\'", '\\\\\\\\'], ["'", '\\\\'], $b) : stripcslashes($b), 0];
    } elseif ($t[0] === T_ENCAPSED_AND_WHITESPACE) {
      $out[] = [$f, $t[2], $t[1], 0];
    } elseif ($t[0] === T_INLINE_HTML) {
      $out[] = [$f, $t[2], $t[1], 1];
    }
  }
}
echo json_encode($out);
`;
function phpLiterals(files) {
  if (!files.length) return [];
  const res = spawnSync('php', ['-r', PHP_DUMP, '--', ...files], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.status !== 0) throw new Error('php tokenizer gagal: ' + res.stderr);
  // argv dari "php -r ... --" dimulai dengan "--"; nama berkas tetap utuh di posisi berikutnya
  // Literal PHP yang memuat tag HTML diperiksa seperti HTML (nama kelas tidak dihitung).
  return JSON.parse(res.stdout).map(([file, line, text, html]) => ({
    file, line, html: !!html,
    text: html ? htmlText(stripInlineComments(text)) : (/<[a-z]/i.test(text) ? htmlText(text) : text),
  }));
}

// ---------- pengumpulan berkas ----------
function expand(target) {
  if (target === '*.php') {
    return fs.readdirSync(ROOT).filter((f) => f.endsWith('.php')).map((f) => path.join(ROOT, f));
  }
  const abs = path.join(ROOT, target);
  if (!fs.existsSync(abs)) throw new Error('Tidak ditemukan: ' + target);
  if (fs.statSync(abs).isDirectory()) {
    const files = [];
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const child = path.join(abs, entry.name);
      if (entry.isDirectory()) files.push(...expand(path.relative(ROOT, child)));
      else if (/\.(js|php)$/.test(entry.name)) files.push(child);
    }
    return files;
  }
  return [abs];
}

function scan(targets) {
  const files = [...new Set(targets.flatMap(expand))].sort();
  const findings = [];
  const report = (file, line, text, html) => {
    if (!html && isIdentifier(text)) return;
    for (const w of findWords(text)) {
      findings.push(`${path.relative(ROOT, file).replace(/\\/g, '/')}:${line}: ${w}  «${text.replace(/\s+/g, ' ').trim().slice(0, 90)}»`);
      break;
    }
  };
  for (const f of files.filter((x) => x.endsWith('.js'))) {
    for (const lit of jsLiterals(fs.readFileSync(f, 'utf8'))) report(f, lit.line, lit.text, false);
  }
  for (const lit of phpLiterals(files.filter((x) => x.endsWith('.php')))) report(lit.file, lit.line, lit.text, lit.html);
  return findings;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const findings = scan(args.length ? args : DEFAULT_TARGETS);
  if (findings.length) {
    console.log(findings.join('\n'));
    console.log(`\nTeks Indonesia ditemukan: ${findings.length} baris`);
    process.exit(1);
  }
  console.log('Teks antarmuka: tidak ada teks Indonesia');
}

module.exports = { scan, jsLiterals, findWords, isIdentifier };

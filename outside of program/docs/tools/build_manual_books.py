"""Membangun buku panduan Atlas 3Sixty per peran dari master outside of program/docs/MANUAL_BOOK.md.

Master memakai penanda HTML (tidak tampil di markdown):
  <!-- role:admin --> ... <!-- /role -->        hanya Admin
  <!-- role:kontributor --> ... <!-- /role -->  Kontributor dan Admin
  <!-- book:pengunjung --> ... <!-- /book -->   hanya buku yang disebut

Skrip menyaring penanda, membuang bab kosong, menomori ulang bab, membuat
daftar isi baru, memperbarui tautan internal, lalu menulis markdown, DOCX, dan PDF.
Menu Help di aplikasi mengunduh PDF-nya; DOCX adalah sumber PDF itu.
DOCX dibuat dari templat Word di outside of program/docs/templates/ (sampul,
gaya, header/footer); ubah desain di sana, ubah isi di MANUAL_BOOK.md.
Jalankan dari akar repo:

  py -3 "outside of program/docs/tools/build_manual_books.py"

Cukup pustaka standar Python. PDF dan nomor halaman daftar isi dibuat oleh Microsoft
Word. Tanpa Word, PDF tidak diperbarui dan skrip berakhir dengan kode 1.
Tanpa argumen = bangun semua buku.
"""
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree
from xml.sax.saxutils import escape

DOCS_DIR = Path(__file__).resolve().parent.parent   # outside of program/docs
ROOT = DOCS_DIR.parents[1]                          # akar aplikasi
MASTER = DOCS_DIR / "MANUAL_BOOK.md"
TEMPLATES_DIR = DOCS_DIR / "templates"

BOOKS = [
    {
        "key": "admin",
        "role": "admin",
        "md": "MANUAL_ADMIN.md",
        "docx": "docs/Buku_Panduan_Admin_ATLAS_3SIXTY.docx",
        "title": "Buku Panduan Admin Atlas 3Sixty",
        "untuk": "Admin Atlas 3Sixty",
        "isi": "Panduan memakai seluruh fitur aplikasi ditambah pengelolaan akun, pengaturan, dan pelaporan",
        "sasaran": "Admin",
    },
    {
        "key": "kontributor",
        "role": "kontributor",
        "md": "MANUAL_KONTRIBUTOR.md",
        "docx": "docs/Buku_Panduan_Kontributor_ATLAS_3SIXTY.docx",
        "title": "Buku Panduan Kontributor Atlas 3Sixty",
        "untuk": "Kontributor Atlas 3Sixty",
        "isi": "Panduan melihat aplikasi dan mencatat data lapangan: temuan, tag, tautan, dan scene",
        "sasaran": "Kontributor",
    },
    {
        "key": "pengunjung",
        "role": "pengunjung",
        "md": "MANUAL_PENGGUNJUNG.md",
        "docx": "docs/Buku_Panduan_Pengunjung_ATLAS_3SIXTY.docx",
        "title": "Buku Panduan Pengunjung Atlas 3Sixty",
        "untuk": "Pengunjung Atlas 3Sixty",
        "isi": "Panduan melihat panorama dan nilai proses, membaca temuan, laporan, dan riwayat, serta menjalankan simulasi",
        "sasaran": "Pengunjung",
    },
]

REF_ALIASES = {
    "siap": "yang-perlu-disiapkan",
    "istilah": "istilah-penting",
    "batas": "batas-file-dan-penyimpanan",
    "nilai": "nilai-proses-dan-email-laporan",
    "masuk": "masuk-keluar-dan-mengenal-dashboard",
    "viewer": "menjelajah-panorama-di-360-viewer",
    "cari": "mencari-tag-scene-atau-temuan",
    "temuan": "membaca-dan-menyaring-temuan",
    "nilai-proses": "membaca-nilai-proses-di-panel-tag",
    "dokumen": "membuka-dokumen-laporan-yang-tersimpan",
    "catat": "mencatat-dan-memperbarui-temuan",
    "tag": "menambah-dan-merawat-tag-peralatan",
    "tautan": "membuat-tautan-antar-scene",
    "scene": "membuat-dan-merawat-scene",
    "laporan": "menyusun-laporan-mencetak-dan-mengunduh-pdf",
    "email": "mengirim-laporan-lewat-email",
    "pustaka": "menyimpan-laporan-dan-mengelola-isinya",
    "simulasi": "menjalankan-simulasi-prosedur",
    "skenario": "membuat-skenario-simulasi",
    "pengguna": "mengelola-akun-pengguna",
    "pengaturan": "mengatur-nilai-proses-dan-email-laporan",
}

# Rujukan ke bab yang hanya ada di buku lain. Nomornya diisi dari buku Admin
# supaya tidak perlu diperbarui manual setiap kali ada bab baru.
REF_FALLBACK = {}

REF_FALLBACK_LABELS = {
    "scene": "buku Admin/Kontributor bagian {}",
    "tautan": "buku Admin/Kontributor bagian {}",
    "catat": "buku Kontributor bagian {}",
    "tag": "buku Admin/Kontributor bagian {}",
    "pustaka": "buku Admin bagian {}",
    "skenario": "buku Admin bagian {}",
    "pengguna": "buku Admin bagian {}",
    "pengaturan": "buku Admin bagian {}",
}


def fill_ref_fallback(admin_lines):
    """Isi REF_FALLBACK dengan nomor bab dari buku Admin (buku terlengkap)."""
    numbers = {}
    for line in admin_lines:
        m = re.match(r"^### (\d+\.\d+)\s+(.*)$", line)
        if m:
            numbers[slugify(m.group(2))] = m.group(1)
    for key, label in REF_FALLBACK_LABELS.items():
        number = numbers.get(REF_ALIASES[key])
        if not number:
            raise ValueError("Bab rujukan tidak ditemukan di buku Admin: " + key)
        REF_FALLBACK[key] = label.format(number)


def slugify(text: str) -> str:
    text = text.strip().lower()
    text = re.sub(r"[`*_]", "", text)
    text = re.sub(r"[^\w\s-]", "", text, flags=re.UNICODE)
    return re.sub(r"\s+", "-", text).strip("-")


def bookmark_name(anchor: str) -> str:
    return "sec_" + re.sub(r"[^0-9A-Za-z_]", "_", anchor)


# ---------------------------------------------------------------- penyaringan
def split_blocks(lines):
    blocks = []
    i, n = 0, len(lines)
    while i < n:
        line = lines[i]
        stripped = line.strip()
        if stripped == "":
            i += 1
            continue
        if stripped.startswith("```"):
            j = i + 1
            while j < n and not lines[j].strip().startswith("```"):
                j += 1
            blocks.append(("code", lines[i:j + 1]))
            i = j + 1
            continue
        if stripped.startswith("<!--"):
            blocks.append(("marker", [line]))
            i += 1
            continue
        j = i
        while (
            j < n
            and lines[j].strip() != ""
            and not lines[j].strip().startswith("```")
            and not lines[j].strip().startswith("<!--")
        ):
            j += 1
        chunk = lines[i:j]
        first = chunk[0].strip()
        if first.startswith("#"):
            kind = "heading"
        elif first == "---":
            kind = "rule"
        elif first.startswith("|"):
            kind = "table"
        elif re.match(r"^(?:[-*]|\d+\.)\s+", first):
            kind = "list"
        elif first.startswith(">"):
            kind = "quote"
        else:
            kind = "paragraph"
        blocks.append((kind, chunk))
        i = j
    return blocks


def visible(conditions, role):
    for kind, value in conditions:
        if kind == "role":
            if role == "lengkap":
                continue
            if value == role or (value == "kontributor" and role == "admin"):
                continue
            return False
        if kind == "book":
            if role != "lengkap" and role not in value:
                return False
    return True


def filter_blocks(blocks, role):
    kept, stack = [], []
    for kind, chunk in blocks:
        if kind == "marker":
            text = chunk[0].strip()
            if text.startswith("<!-- role:"):
                value = text[len("<!-- role:"):].split("-->")[0].strip()
                stack.append(("role", value))
            elif text.startswith("<!-- book:"):
                value = text[len("<!-- book:"):].split("-->")[0].strip()
                stack.append(("book", [x.strip() for x in value.split(",")]))
            elif text in ("<!-- /role -->", "<!-- /book -->"):
                stack.pop()
            continue
        if visible(stack, role):
            kept.append((kind, chunk))
    return kept


def drop_empty_chapters(kept):
    result = []
    for index, (kind, chunk) in enumerate(kept):
        if kind == "heading" and chunk[0].startswith("## "):
            has_content = False
            for kind2, chunk2 in kept[index + 1:]:
                if kind2 == "heading" and chunk2[0].startswith("## "):
                    break
                if kind2 == "rule":
                    continue
                if kind2 == "heading" or kind2 in ("paragraph", "table", "list", "quote", "code"):
                    has_content = True
                    break
            if not has_content and not is_toc_heading(heading_text(chunk)):
                continue
        result.append((kind, chunk))
    return result


def heading_text(chunk):
    return re.sub(r"^#+\s+", "", chunk[0]).strip()


def is_toc_heading(text):
    return bool(re.match(r"^(?:\d+\.\s*)?Daftar Isi$", text))


def ref_key(text):
    return slugify(re.sub(r"^\d+(?:\.\d+)*\s*", "", text))


def renumber(kept):
    """Nomori ulang H2/H3. Kembalikan peta slug lama -> teks judul baru dan nomor rujukan."""
    h2 = h3 = 0
    mapping, refs = {}, {}
    for kind, chunk in kept:
        if kind != "heading":
            continue
        line = chunk[0]
        text = heading_text(chunk)
        if is_toc_heading(text):
            continue
        if line.startswith("## "):
            h2 += 1
            h3 = 0
            new = f"{h2}. {re.sub(r'^\d+\.\s*', '', text)}"
            chunk[0] = "## " + new
            mapping[slugify(text)] = new
            refs[ref_key(text)] = str(h2)
        elif line.startswith("### "):
            h3 += 1
            new = f"{h2}.{h3} {re.sub(r'^\d+\.\d+\s*', '', text)}"
            chunk[0] = "### " + new
            mapping[slugify(text)] = new
            refs[ref_key(text)] = f"{h2}.{h3}"
    for alias, target in REF_ALIASES.items():
        if target in refs:
            refs[alias] = refs[target]
    return mapping, refs


REF_RE = re.compile(r"\{\{ref:([a-z0-9-]+)\}\}")


def resolve_refs(kept, refs):
    missing = []

    def replace(match):
        key = match.group(1)
        value = refs.get(key) or REF_FALLBACK.get(key)
        if not value:
            missing.append(key)
            return key
        return value

    for kind, chunk in kept:
        if kind in ("heading", "rule", "code"):
            continue
        for i, line in enumerate(chunk):
            if "{{ref:" in line:
                chunk[i] = REF_RE.sub(replace, line)
    if missing:
        raise ValueError("Rujukan tidak ditemukan: " + ", ".join(sorted(set(missing))))


LINK_RE = re.compile(r"\[([^\]]+)\]\(#([^)]+)\)")


def rewrite_links(kept, mapping):
    def replace(match):
        label, target = match.group(1), match.group(2)
        new_text = mapping.get(target)
        if not new_text:
            return label
        if re.match(r"^Bagian\s+\d+(?:\.\d+)?$", label):
            number = new_text.split(" ", 1)[0].rstrip(".")
            label = f"Bagian {number}"
        return f"[{label}](#{slugify(new_text)})"

    for kind, chunk in kept:
        if kind == "heading":
            continue
        for i, line in enumerate(chunk):
            chunk[i] = LINK_RE.sub(replace, line)


def strip_toc(kept):
    result, skipping = [], False
    for kind, chunk in kept:
        if kind == "heading" and chunk[0].startswith("## "):
            text = heading_text(chunk)
            if is_toc_heading(text):
                skipping = True
                result.append((kind, chunk))
                continue
            skipping = False
        if skipping:
            continue
        result.append((kind, chunk))
    return result


def build_toc(kept):
    entries = []
    for kind, chunk in kept:
        if kind != "heading":
            continue
        line = chunk[0]
        text = heading_text(chunk)
        if is_toc_heading(text):
            continue
        anchor = slugify(text)
        if line.startswith("## "):
            entries.append(f"- [{text}](#{anchor})")
        elif line.startswith("### "):
            entries.append(f"   - [{text}](#{anchor})")
    return entries


def insert_toc(kept, toc_lines):
    result = []
    for kind, chunk in kept:
        result.append((kind, chunk))
        if kind == "heading" and is_toc_heading(heading_text(chunk)):
            result.append(("list", toc_lines))
    return result


def replace_rows(kept, book):
    for kind, chunk in kept:
        if kind != "table":
            continue
        for i, line in enumerate(chunk):
            if book["untuk"] and line.startswith("| Untuk |"):
                chunk[i] = f"| Untuk | {book['untuk']} |"
            if book["isi"] and line.startswith("| Isi |"):
                chunk[i] = f"| Isi | {book['isi']} |"
            if book["sasaran"] and line.startswith("| Pengguna sasaran |"):
                chunk[i] = f"| Pengguna sasaran | {book['sasaran']} |"


def compose(lines, book):
    blocks = split_blocks(lines)
    kept = filter_blocks(blocks, book["role"])
    kept = drop_empty_chapters(kept)
    kept = strip_toc(kept)
    mapping, refs = renumber(kept)
    rewrite_links(kept, mapping)
    resolve_refs(kept, refs)
    kept = insert_toc(kept, build_toc(kept))
    replace_rows(kept, book)
    if book["md"]:
        for kind, chunk in kept:
            if kind == "heading" and chunk[0].startswith("# "):
                chunk[0] = "# " + book["title"]
                break
    out = []
    for _, chunk in kept:
        out.extend(chunk)
        out.append("")
    return out


def master_meta(lines):
    version = date = manual = ""
    for line in lines:
        if line.startswith("| Versi aplikasi |"):
            version = line.split("|")[2].strip()
        elif line.startswith("| Tanggal dokumen |"):
            date = line.split("|")[2].strip()
        elif line.startswith("| Versi manual |"):
            manual = line.split("|")[2].strip()
    return version, date, manual


# ---------------------------------------------------------------------- DOCX
# Templat Word di templates/ (sampul, tabel informasi, gaya, header/footer) dipakai
# apa adanya; skrip hanya mengisi versi, daftar isi, dan isi bab.

TEXT_WIDTH = 9026
FONT = '<w:rFonts w:ascii="Arial" w:cs="Arial" w:eastAsia="Arial" w:hAnsi="Arial"/>'
MONO = '<w:rFonts w:ascii="Consolas" w:cs="Consolas" w:eastAsia="Consolas" w:hAnsi="Consolas"/>'
BODY_P = '<w:keepNext w:val="false"/><w:spacing w:after="140" w:line="300"/>'
CELL_P = '<w:keepNext/><w:spacing w:after="0" w:line="260"/>'
CALLOUTS = {
    "Perlu diingat": ("D9822B", "FFF8EE"),
    "Catatan": ("5B6B82", "EEF2F7"),
    "Saran": ("5B6B82", "EEF2F7"),
}
NO_BORDER = [("none", "FFFFFF", 0)] * 4
GRID_BORDER = [("single", "C9D1DC", 4)] * 4
SIDES = ("top", "left", "bottom", "right")
INLINE_RE = re.compile(r"\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)")
ITEM_RE = re.compile(r"^(\s*)(?:[-*]|(\d+)\.)\s+(.*)$")


def run(text, bold=False, italic=False, color=None, size=None, shade=None, mono=False, underline=False):
    rpr = MONO if mono else FONT
    if bold:
        rpr += "<w:b/><w:bCs/>"
    if italic:
        rpr += "<w:i/><w:iCs/>"
    if color:
        rpr += f'<w:color w:val="{color}"/>'
    if size:
        rpr += f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/>'
    if underline:
        rpr += '<w:u w:val="single"/>'
    if shade:
        rpr += f'<w:shd w:fill="{shade}" w:color="auto" w:val="clear"/>'
    return f'<w:r><w:rPr>{rpr}</w:rPr><w:t xml:space="preserve">{escape(text)}</w:t></w:r>'


def inline(text, links, **style):
    out, pos = [], 0
    for m in INLINE_RE.finditer(text):
        if m.start() > pos:
            out.append(run(text[pos:m.start()], **style))
        bold, code, label, target = m.groups()
        if bold is not None:
            out.append(inline(bold, links, **{**style, "bold": True}))
        elif code is not None:
            if code.startswith("["):   # isian yang masih harus diisi pemilik aplikasi
                out.append(run(code, **{**style, "italic": True, "color": "8A6D3B", "shade": "FFF4E0"}))
            else:
                out.append(run(code, **{**style, "mono": True}))
        else:
            name = links.get(target[1:]) if target.startswith("#") else None
            if not name:
                raise ValueError("Tautan tanpa tujuan: " + target)
            inner = inline(label, links, **{**style, "color": "0563C1", "underline": True})
            out.append(f'<w:hyperlink w:anchor="{name}" w:history="1">{inner}</w:hyperlink>')
        pos = m.end()
    if pos < len(text):
        out.append(run(text[pos:], **style))
    return "".join(out)


def para(content, ppr=BODY_P):
    return f"<w:p><w:pPr>{ppr}</w:pPr>{content}</w:p>"


def spacer(after):
    return para("", f'<w:spacing w:after="{after}" w:line="120" w:lineRule="exact"/>')


def cell(width, content, borders, fill=None, margin=(70, 110, 70, 110), valign="top"):
    edges = "".join(
        f'<w:{side} w:val="{val}" w:color="{color}" w:sz="{size}"/>'
        for side, (val, color, size) in zip(SIDES, borders)
    )
    shading = f'<w:shd w:fill="{fill}" w:color="auto" w:val="clear"/>' if fill else ""
    margins = "".join(f'<w:{side} w:type="dxa" w:w="{w}"/>' for side, w in zip(SIDES, margin))
    return (
        f'<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="{width}"/><w:tcBorders>{edges}</w:tcBorders>'
        f'{shading}<w:tcMar>{margins}</w:tcMar><w:vAlign w:val="{valign}"/></w:tcPr>{content}</w:tc>'
    )


def table(widths, rows):
    grid = "".join(f'<w:gridCol w:w="{w}"/>' for w in widths)
    borders = "".join(
        f'<w:{side} w:val="single" w:color="auto" w:sz="4"/>'
        for side in (*SIDES, "insideH", "insideV")
    )
    return (
        f'<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="{TEXT_WIDTH}"/><w:tblBorders>{borders}</w:tblBorders>'
        f'</w:tblPr><w:tblGrid>{grid}</w:tblGrid>{"".join(rows)}</w:tbl>'
    )


def plain(text):
    return re.sub(r"[*`]|\]\([^)]*\)|\[", "", text)


def column_widths(rows):
    """Tiap kolom cukup untuk kata terpanjangnya; sisanya dibagi menurut panjang teks."""
    columns = range(len(rows[0]))
    lowest = [
        max(1200, 115 * max((len(w) for r in rows for w in plain(r[i]).split()), default=0) + 250)
        for i in columns
    ]
    weight = [min(max(max(len(plain(r[i])) for r in rows), 5), 60) for i in columns]
    rest = TEXT_WIDTH - sum(lowest)
    widths = [low + rest * w // sum(weight) for low, w in zip(lowest, weight)]
    widths[-1] += TEXT_WIDTH - sum(widths)
    return widths


def data_table(chunk, links):
    rows = [[c.strip() for c in line.strip().strip("|").split("|")] for line in chunk]
    del rows[1]   # baris pemisah | --- |
    if any(len(r) != len(rows[0]) for r in rows):
        raise ValueError("Jumlah kolom tabel tidak sama: " + chunk[0])
    widths = column_widths(rows)
    out = []
    for n, row in enumerate(rows):
        head = n == 0
        fill = "1F2A44" if head else ("F7F9FB" if n % 2 == 0 else None)
        style = {"size": 19, **({"bold": True, "color": "FFFFFF"} if head else {})}
        # Tabel pendek dijaga utuh; tabel panjang boleh pecah agar judulnya tidak tertinggal sendirian.
        keep = n == 0 or (len(rows) <= 12 and n < len(rows) - 1)
        ppr = CELL_P if keep else CELL_P.replace("<w:keepNext/>", "")
        cells = "".join(
            cell(w, para(inline(text, links, **style), ppr), GRID_BORDER, fill)
            for w, text in zip(widths, row)
        )
        repeat = "<w:tblHeader/>" if head else ""
        out.append(f"<w:tr><w:trPr><w:cantSplit/>{repeat}</w:trPr>{cells}</w:tr>")
    return table(widths, out)


def box(content, color, fill):
    borders = [("none", "FFFFFF", 0), ("single", color, 24), ("none", "FFFFFF", 0), ("none", "FFFFFF", 0)]
    inner = cell(TEXT_WIDTH, content, borders, fill, (110, 200, 110, 160))
    return table([TEXT_WIDTH], [f"<w:tr><w:trPr><w:cantSplit/></w:trPr>{inner}</w:tr>"])


def prerequisite(text, links):
    label = cell(1700, para(run("Prasyarat", bold=True, color="FFFFFF", size=19), CELL_P),
                 NO_BORDER, "1F2A44", (90, 140, 90, 100), "center")
    value = cell(TEXT_WIDTH - 1700, para(inline(text, links, size=19), CELL_P),
                 NO_BORDER, "EEF2F7", (90, 140, 90, 140), "center")
    return table([1700, TEXT_WIDTH - 1700], [f"<w:tr><w:trPr><w:cantSplit/></w:trPr>{label}{value}</w:tr>"])


def list_items(chunk):
    items = []
    for line in chunk:
        m = ITEM_RE.match(line)
        if m:
            items.append([1 if len(m[1]) >= 2 else 0, m[2], m[3].strip()])
        else:   # sambungan butir sebelumnya
            items[-1][2] += " " + line.strip()
    return items


def render_body(lines):
    """Ubah markdown bab (mulai "## 1.") menjadi XML. Kembalikan xml, daftar judul, awal nomor."""
    blocks = split_blocks(lines)
    first = next(i for i, (kind, chunk) in enumerate(blocks)
                 if kind == "heading" and re.match(r"^## \d+\. ", chunk[0]))
    headings, links = [], {}
    for kind, chunk in blocks[first:]:
        if kind == "heading":
            text = heading_text(chunk)
            name = f"sec{len(headings) + 1}"
            headings.append((len(chunk[0].split()[0]), text, name))
            links[slugify(text)] = name

    out, starts, number = [], [], 0
    for kind, chunk in blocks[first:]:
        joined = " ".join(line.strip() for line in chunk)
        if kind == "heading":
            level, text, name = headings[number]
            number += 1
            extra = "<w:pageBreakBefore/>" if level == 2 else ""
            out.append(
                f'<w:p><w:pPr><w:pStyle w:val="Heading{level - 1}"/>{extra}</w:pPr>'
                f'<w:bookmarkStart w:id="{number}" w:name="{name}"/>{run_plain(text)}'
                f'<w:bookmarkEnd w:id="{number}"/></w:p>'
            )
        elif kind == "rule":
            continue
        elif kind == "table":
            out += [data_table(chunk, links), spacer(200)]
        elif kind == "code":
            content = "".join(
                para(run(line.rstrip(), mono=True, size=18), '<w:spacing w:after="50" w:line="260"/>')
                for line in chunk[1:-1]
            )
            out += [spacer(60), box(content, "5B6B82", "EEF2F7"), spacer(200)]
        elif kind == "list":
            num_id = None
            for level, start, text in list_items(chunk):
                if start and num_id is None:
                    num_id = 3 + len(starts)
                    starts.append(int(start))
                use = num_id if start else 2   # 2 = bulatan milik templat
                ppr = (f'<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="{0 if start else level}"/>'
                       f'<w:numId w:val="{use}"/></w:numPr><w:spacing w:after="70" w:line="288"/>')
                out.append(para(inline(text, links), ppr))
            out.append(spacer(80))
        elif kind == "paragraph":
            sub = re.fullmatch(r"\*\*([^*]+?):?\*\*", joined)
            lead = re.match(r"^\*\*(Prasyarat|Perlu diingat|Catatan|Saran):\*\*\s*(.+)$", joined)
            if sub:
                out.append(f'<w:p><w:pPr><w:pStyle w:val="Heading3"/></w:pPr>{run_plain(sub[1])}</w:p>')
            elif lead and lead[1] == "Prasyarat":
                out += [prerequisite(lead[2], links), spacer(200)]
            elif lead:
                color, fill = CALLOUTS[lead[1]]
                content = para(run(lead[1] + "  ", bold=True, color=color, size=20)
                               + inline(lead[2], links, size=20),
                               '<w:spacing w:after="0" w:line="280"/>')
                out += [spacer(60), box(content, color, fill), spacer(200)]
            elif re.fullmatch(r"\*[^*].*[^*]\*", joined):
                out.append(para(
                    run(joined[1:-1], italic=True, color="5B6B82", size=20),
                    '<w:pBdr><w:top w:val="single" w:color="D9822B" w:sz="8" w:space="8"/></w:pBdr>'
                    '<w:spacing w:before="480"/>'))
            else:
                out.append(para(inline(joined, links)))
        else:
            raise ValueError(f"Blok markdown belum didukung ({kind}): {chunk[0]}")
    return "".join(out), headings, starts


def run_plain(text):
    """Judul: gaya Heading mengatur warna dan ukuran."""
    return f'<w:r><w:rPr>{FONT}</w:rPr><w:t xml:space="preserve">{escape(plain(text))}</w:t></w:r>'


def toc_xml(headings, pages):
    dirty = ' w:dirty="true"' if pages is None else ""
    begin = (
        f'<w:r><w:fldChar w:fldCharType="begin"{dirty}/></w:r>'
        '<w:r><w:instrText xml:space="preserve">TOC \\h \\o &quot;1-2&quot;</w:instrText></w:r>'
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
    )
    end = '<w:r><w:fldChar w:fldCharType="end"/></w:r>'
    entries = "".join(
        f'<w:p><w:pPr><w:pStyle w:val="TOC{level - 1}"/><w:tabs>'
        f'<w:tab w:val="right" w:leader="dot" w:pos="{TEXT_WIDTH}"/></w:tabs></w:pPr>'
        f'{begin if i == 0 else ""}<w:hyperlink w:anchor="{name}" w:history="1">'
        f'<w:r><w:t xml:space="preserve">{escape(plain(text))}</w:t></w:r><w:r><w:tab/></w:r>'
        f'<w:r><w:t>{(pages or {}).get(name, "")}</w:t></w:r></w:hyperlink>'
        f'{end if i == len(headings) - 1 else ""}</w:p>'
        for i, (level, text, name) in enumerate(headings)
    )
    return f'<w:sdt><w:sdtPr><w:alias w:val="Daftar Isi"/></w:sdtPr><w:sdtContent>{entries}</w:sdtContent></w:sdt>'


def set_values(xml, values):
    """Ganti teks tepat sesudah label (kotak sampul dan tabel Informasi Dokumen)."""
    label, seen = None, set()

    def replace(m):
        nonlocal label
        if label:
            seen.add(label)
            new, label = escape(values[label]), None
            return m[1] + new + m[3]
        if m[2] in values:
            label = m[2]
        return m[0]

    xml = re.sub(r"(<w:t(?: [^>]*)?>)([^<]*)(</w:t>)", replace, xml)
    if seen != set(values):
        raise ValueError("Label tidak ada di templat: " + ", ".join(set(values) - seen))
    return xml


def numbering_xml(xml, starts):
    """Satu w:num per daftar bernomor, supaya tiap daftar mulai di angkanya sendiri."""
    abstract = re.search(r'<w:num w:numId="3"[^>]*>\s*<w:abstractNumId w:val="(\d+)"/>', xml)[1]
    xml = re.sub(r'<w:num w:numId="(?:[3-9]|\d\d+)"[^>]*>.*?</w:num>', "", xml, flags=re.S)
    nums = "".join(
        f'<w:num w:numId="{3 + i}"><w:abstractNumId w:val="{abstract}"/>'
        f'<w:lvlOverride w:ilvl="0"><w:startOverride w:val="{start}"/></w:lvlOverride></w:num>'
        for i, start in enumerate(starts)
    )
    return xml.replace("</w:numbering>", nums + "</w:numbering>")


PAGE_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
try {
  $word.Visible = $false; $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($env:ATLAS_DOCX, $false, $true)
  $doc.Repaginate()
  # 17 = PDF; argumen terakhir 1 = penanda (bookmark) PDF dari judul.
  if ($env:ATLAS_PDF) { $doc.ExportAsFixedFormat($env:ATLAS_PDF, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1) }
  foreach ($b in $doc.Bookmarks) { '{0}={1}' -f $b.Name, $b.Range.Information(1) }
  $doc.Close($false)
} finally { $word.Quit() }
"""


def word_pages(path, pdf=""):
    """Nomor halaman tiap judul menurut Microsoft Word (dibuka baca-saja). {} bila Word tidak ada.
    Bila pdf diisi, dokumen sekaligus diekspor ke berkas itu."""
    try:
        done = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", PAGE_SCRIPT],
            env={**os.environ, "ATLAS_DOCX": str(path), "ATLAS_PDF": str(pdf)},
            capture_output=True, text=True, errors="replace", timeout=300,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        print("  PERINGATAN: Word tidak dapat dijalankan:", error)
        return {}
    if done.returncode:
        print("  PERINGATAN: Word gagal:", done.stderr.strip()[:300])
    return {name: int(page) for name, page in re.findall(r"^(sec\d+)=(\d+)\s*$", done.stdout, re.M)}


def write_package(template, target, parts):
    with zipfile.ZipFile(template) as source, zipfile.ZipFile(target, "w") as out:
        for info in source.infolist():
            if not info.is_dir():
                data = parts[info.filename].encode("utf-8") if info.filename in parts else source.read(info)
                out.writestr(info, data, zipfile.ZIP_DEFLATED)


def build_docx(lines, book, version, date, manual, target):
    template = TEMPLATES_DIR / f"template_{book['key']}.docx"
    with zipfile.ZipFile(template) as source:
        read = lambda name: source.read(name).decode("utf-8")
        document, numbering = read("word/document.xml"), read("word/numbering.xml")
        header, settings = read("word/header1.xml"), read("word/settings.xml")
        styles = read("word/styles.xml")

    head = document[:document.index("<w:sdt>")]
    tail = document[document.rindex("<w:sectPr"):]
    head = set_values(head, {
        "Versi manual": manual, "Versi aplikasi": version, "Tanggal dokumen": date,
        "Untuk": book["untuk"], "Isi": book["isi"],
    })
    # Label kotak sampul tertutup tepi gelap gambar bila jaraknya 964.
    head = head.replace('w:before="964"', 'w:before="1360"', 1)
    body, headings, starts = render_body(lines)

    parts = {
        "word/numbering.xml": numbering_xml(numbering, starts),
        "word/header1.xml": re.sub(r"(Versi manual )\d+(?:\.\d+)*", r"\g<1>" + manual, header),
        # Jarak daftar isi dirapatkan sedikit supaya daftar isi Admin muat satu halaman.
        "word/styles.xml": styles.replace('w:after="20" w:before="110"', 'w:after="20" w:before="60"')
                                 .replace('w:after="10" w:before="0"', 'w:after="0" w:before="0"'),
    }

    def write(pages):
        parts["word/document.xml"] = head + toc_xml(headings, pages) + body + tail
        # Nomor halaman sudah terisi: Word tidak perlu meminta "update fields" saat dibuka.
        parts["word/settings.xml"] = (
            settings if pages is None else re.sub(r"<w:updateFields[^>]*/>", "", settings))
        for xml in parts.values():
            # Hanya memeriksa XML buatan skrip ini sendiri (dari templat lokal), bukan masukan luar.
            ElementTree.fromstring(xml.encode("utf-8"))   # XML rusak gagal di sini, bukan di Word
        write_package(template, target, parts)

    shown = "".join(re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>", body))
    if "**" in shown or "{{" in shown:
        raise ValueError("Sisa markup markdown di DOCX " + book["key"])

    write({})   # sementara tanpa nomor halaman, untuk diukur Word
    pages = word_pages(target)
    missing = [name for _, _, name in headings if name not in pages]
    write(None if missing else pages)
    return len(headings), starts, not missing


def main():
    wanted = set(sys.argv[1:])
    master_lines = MASTER.read_text(encoding="utf-8").splitlines()
    version, date, manual = master_meta(master_lines)

    fill_ref_fallback(compose(master_lines, BOOKS[0]))

    failed = False
    for book in BOOKS:
        if wanted and book["key"] not in wanted:
            continue
        lines = compose(master_lines, book)
        target_md = DOCS_DIR / book["md"]
        target_md.write_text("\n".join(lines).rstrip("\n") + "\n", encoding="utf-8")
        print(f"MD   {book['md']} ({len(lines)} baris)")
        target_docx = ROOT / book["docx"]
        headings, starts, paged = build_docx(lines, book, version, date, manual, target_docx)
        print(f"DOCX {book['docx']} ({target_docx.stat().st_size} bytes) "
              f"judul={headings} daftar bernomor={len(starts)}")
        if not paged:
            print("  PERINGATAN: nomor halaman daftar isi belum terisi; "
                  "buka di Word lalu setujui pembaruan field.")
        target_pdf = target_docx.with_suffix(".pdf")
        before = target_pdf.stat().st_mtime_ns if target_pdf.exists() else 0
        if paged:
            word_pages(target_docx, target_pdf)
        if target_pdf.exists() and target_pdf.stat().st_mtime_ns != before:
            print(f"PDF  docs/{target_pdf.name} ({target_pdf.stat().st_size} bytes)")
        else:
            print(f"  PERINGATAN: docs/{target_pdf.name} tidak diperbarui.")
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

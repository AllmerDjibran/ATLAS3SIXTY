#!/usr/bin/env python3
"""Membangun buku panduan ATLAS 3SIXTY per peran dari master outside of program/docs/MANUAL_BOOK.md.

Master memakai penanda HTML (tidak tampil di markdown):
  <!-- role:admin --> ... <!-- /role -->        hanya Admin
  <!-- role:kontributor --> ... <!-- /role -->  Kontributor dan Admin
  <!-- book:pengunjung --> ... <!-- /book -->   hanya buku yang disebut

Skrip menyaring penanda, membuang bab kosong, menomori ulang bab, membuat
daftar isi baru, memperbarui tautan internal, lalu menulis markdown dan DOCX.
Jalankan dari akar repo:

  py -3 "outside of program/docs/tools/build_manual_books.py"

Butuh python-docx. Tanpa argumen = bangun semua buku.
"""
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.shared import Cm, Pt, RGBColor

DOCS_DIR = Path(__file__).resolve().parent.parent   # outside of program/docs
ROOT = DOCS_DIR.parents[1]                          # akar aplikasi
MASTER = DOCS_DIR / "MANUAL_BOOK.md"

ACCENT = RGBColor(0x0B, 0x5C, 0xAD)
INK = RGBColor(0x13, 0x14, 0x16)
MUTED = RGBColor(0x5D, 0x5F, 0x60)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
HEADER_FILL = "0B5CAD"
CODE_FILL = "F2F3F4"
QUOTE_FILL = "F4F7FB"
BORDER = "D7DBDF"

BOOKS = [
    {
        "key": "admin",
        "role": "admin",
        "md": "MANUAL_ADMIN.md",
        "docx": "docs/Buku_Panduan_Admin_ATLAS_3SIXTY.docx",
        "title": "Buku Panduan Admin ATLAS 3SIXTY",
        "subtitle": "Panduan lengkap untuk Admin: seluruh fitur, akun, pengaturan, dan pelaporan",
        "header": "ATLAS 3SIXTY · Buku Panduan Admin",
        "untuk": "Admin ATLAS 3SIXTY",
        "isi": "Panduan memakai seluruh fitur aplikasi ditambah pengelolaan akun, pengaturan, dan pelaporan",
        "sasaran": "Admin",
    },
    {
        "key": "kontributor",
        "role": "kontributor",
        "md": "MANUAL_KONTRIBUTOR.md",
        "docx": "docs/Buku_Panduan_Kontributor_ATLAS_3SIXTY.docx",
        "title": "Buku Panduan Kontributor ATLAS 3SIXTY",
        "subtitle": "Panduan mencatat dan merawat data lapangan",
        "header": "ATLAS 3SIXTY · Buku Panduan Kontributor",
        "untuk": "Kontributor ATLAS 3SIXTY",
        "isi": "Panduan melihat aplikasi dan mencatat data lapangan: temuan, tag, tautan, dan scene",
        "sasaran": "Kontributor",
    },
    {
        "key": "pengunjung",
        "role": "pengunjung",
        "md": "MANUAL_PENGGUNJUNG.md",
        "docx": "docs/Buku_Panduan_Pengunjung_ATLAS_3SIXTY.docx",
        "title": "Buku Panduan Pengunjung ATLAS 3SIXTY",
        "subtitle": "Panduan melihat panorama dan nilai proses, membaca temuan dan laporan, serta menjalankan simulasi",
        "header": "ATLAS 3SIXTY · Buku Panduan Pengunjung",
        "untuk": "Pengunjung ATLAS 3SIXTY",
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
    version = date = ""
    for line in lines:
        if line.startswith("| Versi aplikasi |"):
            version = line.split("|")[2].strip()
        elif line.startswith("| Tanggal dokumen |"):
            date = line.split("|")[2].strip()
    return version, date


# ---------------------------------------------------------------------- DOCX
def add_field(paragraph, instruction: str, placeholder: str = "1"):
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {instruction} "
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    text = OxmlElement("w:t")
    text.text = placeholder
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    for el in (begin, instr, separate, text, end):
        run._r.append(el)


PPR_AFTER_SHD = (
    "w:tabs", "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap",
    "w:overflowPunct", "w:topLinePunct", "w:autoSpaceDE", "w:autoSpaceDN",
    "w:bidi", "w:adjustRightInd", "w:snapToGrid", "w:spacing", "w:ind",
    "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc",
    "w:textDirection", "w:textAlignment", "w:textboxTightWrap",
    "w:outlineLvl", "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr",
    "w:pPrChange",
)

RPR_AFTER_SHD = (
    "w:fitText", "w:vertAlign", "w:rtl", "w:cs", "w:em", "w:lang",
    "w:eastAsianLayout", "w:specVanish", "w:oMath",
)

TCPR_AFTER_SHD = (
    "w:noWrap", "w:tcMar", "w:textDirection", "w:tcFitText", "w:vAlign",
    "w:hideMark", "w:headers", "w:cellIns", "w:cellDel", "w:cellMerge",
    "w:tcPrChange",
)

TBLPR_AFTER_W = (
    "w:jc", "w:tblCellSpacing", "w:tblInd", "w:tblBorders", "w:shd",
    "w:tblLayout", "w:tblCellMar", "w:tblLook", "w:tblCaption",
    "w:tblDescription", "w:tblPrChange",
)

TRPR_AFTER_CANTSPLIT = (
    "w:trHeight", "w:tblHeader", "w:tblCellSpacing", "w:jc", "w:hidden",
    "w:ins", "w:del", "w:trPrChange",
)


def set_cell_shading(cell, fill: str):
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:shd")):
        tc_pr.remove(old)
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tc_pr.insert_element_before(shd, *TCPR_AFTER_SHD)


def set_paragraph_border(paragraph, edge: str, color: str, size: int, space: int = 1):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = p_pr.find(qn("w:pBdr"))
    if p_bdr is None:
        p_bdr = OxmlElement("w:pBdr")
        p_pr.insert_element_before(p_bdr, "w:shd", *PPR_AFTER_SHD)
    border = OxmlElement(f"w:{edge}")
    border.set(qn("w:val"), "single")
    border.set(qn("w:sz"), str(size))
    border.set(qn("w:space"), str(space))
    border.set(qn("w:color"), color)
    p_bdr.append(border)


def set_paragraph_shading(paragraph, fill: str):
    p_pr = paragraph._p.get_or_add_pPr()
    for old in p_pr.findall(qn("w:shd")):
        p_pr.remove(old)
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    p_pr.insert_element_before(shd, *PPR_AFTER_SHD)


def set_run_shading(run, fill: str):
    r_pr = run._r.get_or_add_rPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    r_pr.insert_element_before(shd, *RPR_AFTER_SHD)


def iter_runs(paragraph):
    from docx.text.run import Run
    for r in paragraph._p.iter(qn("w:r")):
        yield Run(r, paragraph)


class Converter:
    def __init__(self, lines, target, book, footer):
        self.lines = lines
        self.target = target
        self.book = book
        self.footer = footer
        self.doc = Document()
        self.anchor_map = {}
        self.current_ordered_num = None
        self.current_list_kind = None
        self.bullet_num = None
        self.link_count = 0
        self.missing_links = []
        self._setup_document()
        self._scan_headings()

    def _setup_document(self):
        doc = self.doc
        sec = doc.sections[0]
        sec.page_width = Cm(21)
        sec.page_height = Cm(29.7)
        sec.top_margin = Cm(1.9)
        sec.bottom_margin = Cm(1.9)
        sec.left_margin = Cm(2.0)
        sec.right_margin = Cm(2.0)
        sec.header_distance = Cm(0.9)
        sec.footer_distance = Cm(0.9)
        sec.different_first_page_header_footer = True

        styles = doc.styles
        normal = styles["Normal"]
        normal.font.name = "Calibri"
        normal.font.size = Pt(10.5)
        normal.font.color.rgb = INK
        normal.paragraph_format.space_after = Pt(5)
        normal.paragraph_format.line_spacing = 1.12
        r_pr = normal.element.get_or_add_rPr()
        r_fonts = r_pr.find(qn("w:rFonts"))
        if r_fonts is None:
            r_fonts = OxmlElement("w:rFonts")
            r_pr.append(r_fonts)
        r_fonts.set(qn("w:ascii"), "Calibri")
        r_fonts.set(qn("w:hAnsi"), "Calibri")
        r_fonts.set(qn("w:eastAsia"), "Calibri")
        lang = OxmlElement("w:lang")
        lang.set(qn("w:val"), "id-ID")
        r_pr.append(lang)

        title = styles["Title"]
        title.font.name = "Calibri"
        title.font.size = Pt(27)
        title.font.bold = True
        title.font.color.rgb = ACCENT
        title.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        title.paragraph_format.space_before = Pt(90)
        title.paragraph_format.space_after = Pt(10)
        t_pr = title.element.get_or_add_pPr()
        for p_bdr in t_pr.findall(qn("w:pBdr")):
            t_pr.remove(p_bdr)

        h1 = styles["Heading 1"]
        h1.font.name = "Calibri"
        h1.font.size = Pt(17.5)
        h1.font.bold = True
        h1.font.color.rgb = ACCENT
        h1.paragraph_format.space_before = Pt(6)
        h1.paragraph_format.space_after = Pt(8)
        h1.paragraph_format.keep_with_next = True
        h1.paragraph_format.page_break_before = True

        h2 = styles["Heading 2"]
        h2.font.name = "Calibri"
        h2.font.size = Pt(13)
        h2.font.bold = True
        h2.font.color.rgb = INK
        h2.paragraph_format.space_before = Pt(13)
        h2.paragraph_format.space_after = Pt(4)
        h2.paragraph_format.keep_with_next = True

        self._build_header_footer(sec)
        cp = doc.core_properties
        cp.title = self.book["title"]
        cp.subject = self.book["subtitle"]
        cp.author = "ATLAS 3SIXTY"
        cp.category = "Panduan pengguna"
        cp.language = "id-ID"
        cp.comments = "Disusun untuk " + (self.book["sasaran"] or "semua peran") + " ATLAS 3SIXTY."

    def _build_header_footer(self, sec):
        header = sec.header
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hr = hp.add_run(self.book["header"])
        hr.font.name = "Calibri"
        hr.font.size = Pt(8.5)
        hr.font.color.rgb = MUTED
        set_paragraph_border(hp, "bottom", BORDER, 4, 4)

        footer = sec.footer
        fp = footer.paragraphs[0]
        fp.paragraph_format.tab_stops.add_tab_stop(Cm(17.0), WD_TAB_ALIGNMENT.RIGHT)
        left = fp.add_run(self.footer + "\t")
        left.font.name = "Calibri"
        left.font.size = Pt(8.5)
        left.font.color.rgb = MUTED
        r = fp.add_run("Halaman ")
        r.font.size = Pt(8.5)
        r.font.color.rgb = MUTED
        add_field(fp, "PAGE")
        r = fp.add_run(" dari ")
        r.font.size = Pt(8.5)
        r.font.color.rgb = MUTED
        add_field(fp, "NUMPAGES")
        for run in fp.runs:
            run.font.size = Pt(8.5)
            run.font.color.rgb = MUTED

    def _scan_headings(self):
        for line in self.lines:
            m = re.match(r"^(#{2,3})\s+(.*)$", line)
            if m:
                self.anchor_map[slugify(m.group(2))] = bookmark_name(slugify(m.group(2)))

    def _add_hyperlink(self, paragraph, label: str, url: str, bold: bool = False):
        self.link_count += 1
        if url.startswith("#"):
            anchor = url[1:]
            target = self.anchor_map.get(anchor)
            if not target:
                self.missing_links.append(url)
                self._add_plain(paragraph, label, bold)
                return
            hyperlink = OxmlElement("w:hyperlink")
            hyperlink.set(qn("w:anchor"), target)
            hyperlink.set(qn("w:history"), "1")
        else:
            r_id = paragraph.part.relate_to(url, RT.HYPERLINK, is_external=True)
            hyperlink = OxmlElement("w:hyperlink")
            hyperlink.set(qn("r:id"), r_id)
            hyperlink.set(qn("w:history"), "1")
        run = paragraph.add_run(label)
        run.bold = bold
        run.font.color.rgb = ACCENT
        run.font.underline = True
        hyperlink.append(run._r)
        paragraph._p.append(hyperlink)

    def _add_plain(self, paragraph, text: str, bold: bool = False):
        if text:
            run = paragraph.add_run(text)
            run.bold = bold

    def _add_inline(self, paragraph, text: str, bold: bool = False, size=None, color=None):
        i, n = 0, len(text)
        buffer = []
        while i < n:
            ch = text[i]
            if ch == "`":
                end = text.find("`", i + 1)
                if end != -1:
                    self._add_plain(paragraph, "".join(buffer), bold)
                    buffer = []
                    run = paragraph.add_run(text[i + 1:end])
                    run.bold = bold
                    run.font.name = "Consolas"
                    run.font.size = Pt((size or 10.5) - 1)
                    if color:
                        run.font.color.rgb = color
                    set_run_shading(run, CODE_FILL)
                    i = end + 1
                    continue
            if text.startswith("**", i):
                end = text.find("**", i + 2)
                if end != -1:
                    self._add_plain(paragraph, "".join(buffer), bold)
                    buffer = []
                    self._add_inline(paragraph, text[i + 2:end], True, size, color)
                    i = end + 2
                    continue
            if ch == "[":
                match = re.match(r"\[([^\]]+)\]\(([^)]+)\)", text[i:])
                if match:
                    self._add_plain(paragraph, "".join(buffer), bold)
                    buffer = []
                    self._add_hyperlink(paragraph, match.group(1), match.group(2), bold)
                    i += match.end()
                    continue
            buffer.append(ch)
            i += 1
        self._add_plain(paragraph, "".join(buffer), bold)
        if size or color:
            for run in iter_runs(paragraph):
                if size and not run.font.size:
                    run.font.size = Pt(size)
                if color and not run.font.color.rgb:
                    run.font.color.rgb = color

    def _next_ids(self):
        numbering = self.doc.part.numbering_part.element
        abstract_ids = [int(el.get(qn("w:abstractNumId"))) for el in numbering.findall(qn("w:abstractNum"))]
        num_ids = [int(el.get(qn("w:numId"))) for el in numbering.findall(qn("w:num"))]
        return (max(abstract_ids, default=0) + 1, max(num_ids, default=0) + 1)

    def _append_numbering(self, abstract_xml: str, num_id: int, abstract_id: int):
        numbering = self.doc.part.numbering_part.element
        from docx.oxml import parse_xml
        from docx.oxml.ns import nsdecls
        abstract = parse_xml(abstract_xml)
        first_num = numbering.find(qn("w:num"))
        if first_num is not None:
            first_num.addprevious(abstract)
        else:
            numbering.append(abstract)
        num = parse_xml(
            f'<w:num {nsdecls("w")} w:numId="{num_id}"><w:abstractNumId w:val="{abstract_id}"/></w:num>'
        )
        numbering.append(num)

    def _new_ordered_num(self):
        from docx.oxml.ns import nsdecls
        abstract_id, num_id = self._next_ids()
        levels = ""
        for level in range(3):
            left = 567 + level * 454
            levels += (
                f'<w:lvl w:ilvl="{level}"><w:start w:val="1"/>'
                '<w:numFmt w:val="decimal"/>'
                f'<w:lvlText w:val="%{level + 1}."/>'
                '<w:lvlJc w:val="left"/>'
                f'<w:pPr><w:ind w:left="{left}" w:hanging="284"/></w:pPr></w:lvl>'
            )
        xml = (
            f'<w:abstractNum {nsdecls("w")} w:abstractNumId="{abstract_id}">'
            '<w:multiLevelType w:val="hybridMultilevel"/>' + levels +
            '</w:abstractNum>'
        )
        self._append_numbering(xml, num_id, abstract_id)
        return num_id

    def _get_bullet_num(self):
        from docx.oxml.ns import nsdecls
        if self.bullet_num is not None:
            return self.bullet_num
        abstract_id, num_id = self._next_ids()
        chars = ["•", "–", "◦"]
        levels = ""
        for level, char in enumerate(chars):
            left = 567 + level * 454
            levels += (
                f'<w:lvl w:ilvl="{level}"><w:start w:val="1"/>'
                '<w:numFmt w:val="bullet"/>'
                f'<w:lvlText w:val="{char}"/>'
                '<w:lvlJc w:val="left"/>'
                '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr>'
                f'<w:pPr><w:ind w:left="{left}" w:hanging="284"/></w:pPr></w:lvl>'
            )
        xml = (
            f'<w:abstractNum {nsdecls("w")} w:abstractNumId="{abstract_id}">'
            '<w:multiLevelType w:val="hybridMultilevel"/>' + levels +
            '</w:abstractNum>'
        )
        self._append_numbering(xml, num_id, abstract_id)
        self.bullet_num = num_id
        return num_id

    def _apply_numbering(self, paragraph, num_id: int, level: int):
        p_pr = paragraph._p.get_or_add_pPr()
        num_pr = OxmlElement("w:numPr")
        ilvl = OxmlElement("w:ilvl")
        ilvl.set(qn("w:val"), str(level))
        nid = OxmlElement("w:numId")
        nid.set(qn("w:val"), str(num_id))
        num_pr.append(ilvl)
        num_pr.append(nid)
        p_pr.insert_element_before(
            num_pr, "w:suppressLineNumbers", "w:pBdr", "w:shd", "w:tabs",
            "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap", "w:overflowPunct",
            "w:topLinePunct", "w:autoSpaceDE", "w:autoSpaceDN", "w:bidi",
            "w:adjustRightInd", "w:snapToGrid", "w:spacing", "w:ind",
            "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc",
            "w:textDirection", "w:textAlignment", "w:textboxTightWrap",
            "w:outlineLvl", "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr",
            "w:pPrChange",
        )

    def _add_heading(self, level: int, text: str):
        if level == 1:
            p = self.doc.add_paragraph(style="Title")
            self._add_inline(p, text)
            sub = self.doc.add_paragraph()
            sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
            sub.paragraph_format.space_after = Pt(28)
            r = sub.add_run(self.book["subtitle"])
            r.font.size = Pt(12)
            r.font.color.rgb = MUTED
            return
        style = "Heading 1" if level == 2 else "Heading 2"
        p = self.doc.add_paragraph(style=style)
        if level == 2:
            set_paragraph_border(p, "bottom", BORDER, 6, 3)
        name = bookmark_name(slugify(text))
        start = OxmlElement("w:bookmarkStart")
        start.set(qn("w:id"), str(len(self.doc.paragraphs) + 1000))
        start.set(qn("w:name"), name)
        p._p.append(start)
        self._add_inline(p, text)
        end = OxmlElement("w:bookmarkEnd")
        end.set(qn("w:id"), start.get(qn("w:id")))
        p._p.append(end)

    def _add_paragraph(self, text: str):
        p = self.doc.add_paragraph()
        self._add_inline(p, text)
        return p

    def _add_list_item(self, kind: str, level: int, text: str):
        if kind == "ol" and (self.current_list_kind != "ol" or self.current_ordered_num is None):
            self.current_ordered_num = self._new_ordered_num()
        self.current_list_kind = "ol" if kind == "ol" else "ul"
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.08
        self._add_inline(p, text)
        if kind == "ol":
            self._apply_numbering(p, self.current_ordered_num, level)
        else:
            self._apply_numbering(p, self._get_bullet_num(), level)

    def _add_rule(self):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(6)
        set_paragraph_border(p, "bottom", BORDER, 6, 1)

    def _add_quote(self, lines):
        p = self.doc.add_paragraph()
        p.paragraph_format.left_indent = Cm(0.6)
        p.paragraph_format.right_indent = Cm(0.3)
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(8)
        p.paragraph_format.line_spacing = 1.1
        set_paragraph_border(p, "left", "0B5CAD", 18, 8)
        set_paragraph_shading(p, QUOTE_FILL)
        text = " ".join(line.lstrip(">").strip() for line in lines)
        self._add_inline(p, text)
        for run in iter_runs(p):
            run.italic = True
            run.font.color.rgb = RGBColor(0x33, 0x38, 0x3D)

    def _add_code(self, code_lines):
        for idx, line in enumerate(code_lines):
            p = self.doc.add_paragraph()
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.0
            p.paragraph_format.left_indent = Cm(0.25)
            p.paragraph_format.keep_with_next = idx < len(code_lines) - 1
            set_paragraph_shading(p, CODE_FILL)
            run = p.add_run(line if line else " ")
            run.font.name = "Consolas"
            run.font.size = Pt(8.5)
            run.font.color.rgb = INK
        spacer = self.doc.add_paragraph()
        spacer.paragraph_format.space_after = Pt(4)
        spacer.paragraph_format.line_spacing = 1.0

    def _configure_table(self, table, rows, header=True):
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = True
        tbl_pr = table._tbl.tblPr
        for old in tbl_pr.findall(qn("w:tblW")):
            tbl_pr.remove(old)
        tbl_w = OxmlElement("w:tblW")
        tbl_w.set(qn("w:w"), "5000")
        tbl_w.set(qn("w:type"), "pct")
        tbl_pr.insert_element_before(tbl_w, *TBLPR_AFTER_W)
        for old in tbl_pr.findall(qn("w:tblCellMar")):
            tbl_pr.remove(old)
        mar = OxmlElement("w:tblCellMar")
        for side in ("top", "left", "bottom", "right"):
            el = OxmlElement(f"w:{side}")
            el.set(qn("w:w"), "70")
            el.set(qn("w:type"), "dxa")
            mar.append(el)
        tbl_pr.insert_element_before(
            mar, "w:tblLook", "w:tblCaption", "w:tblDescription", "w:tblPrChange"
        )

        for r_idx, row in enumerate(table.rows):
            tr_pr = row._tr.get_or_add_trPr()
            for old in tr_pr.findall(qn("w:cantSplit")):
                tr_pr.remove(old)
            cant = OxmlElement("w:cantSplit")
            tr_pr.insert_element_before(cant, *TRPR_AFTER_CANTSPLIT)
            if header and r_idx == 0:
                for old in tr_pr.findall(qn("w:tblHeader")):
                    tr_pr.remove(old)
                repeat = OxmlElement("w:tblHeader")
                repeat.set(qn("w:val"), "true")
                tr_pr.insert_element_before(
                    repeat, "w:tblCellSpacing", "w:jc", "w:hidden", "w:ins",
                    "w:del", "w:trPrChange",
                )
            for cell in row.cells:
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                if header and r_idx == 0:
                    set_cell_shading(cell, HEADER_FILL)
                for p in cell.paragraphs:
                    p.paragraph_format.space_before = Pt(0)
                    p.paragraph_format.space_after = Pt(0)
                    p.paragraph_format.line_spacing = 1.0
                    for run in iter_runs(p):
                        run.font.size = Pt(8.8)
                        if header and r_idx == 0:
                            run.font.color.rgb = WHITE
                            run.bold = True

    def _add_table(self, block):
        data = []
        for line in block:
            line = line.strip()
            if re.match(r"^\|?\s*:?-{2,}", line):
                continue
            if line.startswith("|"):
                line = line[1:]
            if line.endswith("|"):
                line = line[:-1]
            data.append([cell.strip() for cell in line.split("|")])
        if not data:
            return
        cols = max(len(r) for r in data)
        table = self.doc.add_table(rows=len(data), cols=cols)
        table.style = "Table Grid"
        for r_idx, row in enumerate(data):
            for c_idx in range(cols):
                text = row[c_idx] if c_idx < len(row) else ""
                cell = table.cell(r_idx, c_idx)
                p = cell.paragraphs[0]
                self._add_inline(p, text, bold=(r_idx == 0), size=8.8,
                                 color=WHITE if r_idx == 0 else INK)
        self._configure_table(table, data, header=True)
        spacer = self.doc.add_paragraph()
        spacer.paragraph_format.space_after = Pt(2)
        spacer.paragraph_format.line_spacing = 1.0

    def _is_block_start(self, line: str) -> bool:
        stripped = line.strip()
        if stripped == "":
            return True
        if re.match(r"^#{1,3}\s+", line):
            return True
        if re.match(r"^---+\s*$", line):
            return True
        if stripped.startswith("```") or line.startswith(">"):
            return True
        if line.lstrip().startswith("|"):
            return True
        if re.match(r"^\s*\d+\.\s+", line):
            return True
        if re.match(r"^\s*[-*]\s+", line):
            return True
        return False

    def _collect_continuation(self, start: int, text: str):
        j = start
        parts = [text.rstrip()]
        while j < len(self.lines):
            nxt = self.lines[j]
            if not nxt[:1].isspace() or self._is_block_start(nxt):
                break
            parts.append(nxt.strip())
            j += 1
        return " ".join(p for p in parts if p), j

    def convert(self):
        i = 0
        para_lines = []

        def flush_para():
            nonlocal para_lines
            if para_lines:
                self._add_paragraph(" ".join(x.strip() for x in para_lines))
                para_lines = []

        def close_list():
            self.current_list_kind = None
            self.current_ordered_num = None

        while i < len(self.lines):
            line = self.lines[i]

            if line.strip() == "":
                flush_para()
                close_list()
                i += 1
                continue

            m = re.match(r"^(#{1,3})\s+(.*)$", line)
            if m:
                flush_para()
                close_list()
                self._add_heading(len(m.group(1)), m.group(2).strip())
                i += 1
                continue

            if re.match(r"^---+\s*$", line):
                flush_para()
                close_list()
                self._add_rule()
                i += 1
                continue

            if line.lstrip().startswith("```"):
                flush_para()
                close_list()
                i += 1
                code = []
                while i < len(self.lines) and not self.lines[i].lstrip().startswith("```"):
                    code.append(self.lines[i])
                    i += 1
                i += 1
                self._add_code(code)
                continue

            if line.startswith(">"):
                flush_para()
                close_list()
                quote = []
                while i < len(self.lines) and self.lines[i].startswith(">"):
                    quote.append(self.lines[i])
                    i += 1
                self._add_quote(quote)
                continue

            if line.lstrip().startswith("|"):
                flush_para()
                close_list()
                block = []
                while i < len(self.lines) and self.lines[i].lstrip().startswith("|"):
                    block.append(self.lines[i])
                    i += 1
                self._add_table(block)
                continue

            m_ol = re.match(r"^(\s*)\d+\.\s+(.*)$", line)
            if m_ol:
                flush_para()
                indent = len(m_ol.group(1))
                level = 0 if indent < 2 else 1
                text, j = self._collect_continuation(i + 1, m_ol.group(2))
                self._add_list_item("ol", level, text)
                i = j
                continue

            m_ul = re.match(r"^(\s*)[-*]\s+(.*)$", line)
            if m_ul:
                flush_para()
                indent = len(m_ul.group(1))
                level = 0 if indent < 2 else 1
                text, j = self._collect_continuation(i + 1, m_ul.group(2))
                self._add_list_item("ul", level, text)
                i = j
                continue

            para_lines.append(line)
            i += 1

        flush_para()
        self.doc.save(self.target)


def main():
    wanted = set(sys.argv[1:])
    master_lines = MASTER.read_text(encoding="utf-8").splitlines()
    version, date = master_meta(master_lines)
    footer = f"Versi {version} · {date}"

    fill_ref_fallback(compose(master_lines, BOOKS[0]))

    for book in BOOKS:
        if wanted and book["key"] not in wanted:
            continue
        lines = compose(master_lines, book)
        if book["md"]:
            target_md = DOCS_DIR / book["md"]
            target_md.write_text("\n".join(lines).rstrip("\n") + "\n", encoding="utf-8")
            print(f"MD   {book['md']} ({len(lines)} baris)")
        target_docx = ROOT / book["docx"]
        conv = Converter(lines, target_docx, book, footer)
        conv.convert()
        print(
            f"DOCX {book['docx']} ({target_docx.stat().st_size} bytes) "
            f"tautan={conv.link_count} hilang={len(conv.missing_links)}"
        )
        for url in conv.missing_links:
            print("  MISSING", url)


if __name__ == "__main__":
    main()

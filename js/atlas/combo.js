// Dropdown yang bisa diketik untuk setiap <select> (revisi klien 17.4.0).
// <select> asli tetap ada (tersembunyi) sebagai penyimpan nilai, jadi kode halaman tetap membaca
// select.value dan mendengar event change. Di sebelahnya dipasang input combobox + daftar pilihan:
// pengguna bisa menggulir daftar penuh atau mengetik untuk menyaring. Semua opsi sudah ada di
// browser, jadi menyaring tidak memanggil server.
(() => {
  const BIG = 200; // daftar lebih panjang dari ini disaring setelah ketikan berhenti
  const DELAY = 100; // ms
  const VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const INDEX = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
  let seq = 0;
  let current = null; // combo yang menunya sedang terbuka (hanya satu)

  function atlasCombo(select) {
    if (select.dataset.combo || select.multiple) return;
    select.dataset.combo = '1';
    const id = `combo${++seq}`;
    // Kelas tampilan select (select/input, sm) dipindah ke input; "changed" dibaca langsung dari select lewat CSS.
    const cls = [...select.classList].filter((c) => c !== 'changed');
    if (!cls.includes('select') && !cls.includes('input')) cls.push('input');
    const wrap = document.createElement('div');
    wrap.className = 'combo';
    wrap.innerHTML = `<span class="combo-ico" hidden></span>`
      + `<input class="${escapeHtml(cls.join(' '))} combo-input" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list" autocomplete="off" spellcheck="false">`
      + `<button type="button" class="combo-btn" tabindex="-1" aria-hidden="true">${atlasIcon('chevron-down', 14)}</button>`
      + `<ul class="combo-menu" role="listbox" id="${id}-list" hidden></ul>`;
    const ico = wrap.querySelector('.combo-ico'), input = wrap.querySelector('input'), btn = wrap.querySelector('.combo-btn'), menu = wrap.querySelector('ul');
    const label = select.labels && select.labels[0];
    if (label) {
      if (!label.id) label.id = `${select.id || id}-lbl`;
      input.setAttribute('aria-labelledby', label.id);
      menu.setAttribute('aria-labelledby', label.id);
    } else if (select.getAttribute('aria-label')) {
      input.setAttribute('aria-label', select.getAttribute('aria-label'));
    }
    if (select.required || select.getAttribute('aria-required') === 'true') input.setAttribute('aria-required', 'true');
    select.classList.add('combo-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.after(wrap);

    let shown = []; // opsi (HTMLOptionElement) yang bisa dipilih di menu, urut tampil
    let active = -1;
    let query = '';
    let timer = 0;
    let pending = false; // ketikan pada daftar panjang belum disaring
    const picked = () => (select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null);
    // Ikon jenis temuan (data-icon-tone="obs") memakai warna per jenis dari .obs-type[data-obs-icon], sama dengan tabel.
    const iconHtml = (name) => (select.dataset.iconTone === 'obs' ? `<span class="obs-type" data-obs-icon="${escapeHtml(name)}">${atlasIcon(name, 14)}</span>` : atlasIcon(name, 14));

    // Teks, ikon, dan status input mengikuti select. Saat menu terbuka teks ketikan tidak ditimpa.
    function sync() {
      const o = picked();
      const blank = !o || o.value === '';
      if (current !== api) input.value = blank ? '' : o.text;
      input.placeholder = o && blank ? o.text : '';
      const icon = o && o.dataset.icon;
      ico.innerHTML = icon ? iconHtml(icon) : '';
      ico.hidden = !icon;
      wrap.classList.toggle('has-ico', !!icon);
      input.disabled = select.disabled;
      if (select.disabled && current === api) close();
    }

    function items(q) {
      const n = norm(q), out = [];
      for (const el of select.children) {
        if (el.tagName === 'OPTGROUP') {
          const opts = [...el.children].filter((o) => o.tagName === 'OPTION' && !o.hidden);
          const hit = !n || norm(el.label).includes(n) ? opts : opts.filter((o) => norm(o.text).includes(n));
          if (hit.length) out.push(el, ...hit);
        } else if (el.tagName === 'OPTION' && !el.hidden && (!n || norm(el.text).includes(n))) out.push(el);
      }
      return out;
    }
    function render(q) {
      query = q;
      const list = items(q), cur = picked();
      shown = [];
      let html = '';
      for (const x of list) {
        if (x.tagName === 'OPTGROUP') { html += `<li role="presentation" class="combo-group">${escapeHtml(x.label)}</li>`; continue; }
        const face = `${x.dataset.icon ? iconHtml(x.dataset.icon) : ''}<span>${escapeHtml(x.text)}</span>`;
        if (x.disabled) { html += `<li role="option" aria-disabled="true" aria-selected="false">${face}</li>`; continue; }
        html += `<li role="option" id="${id}-o${shown.length}" data-i="${shown.length}" aria-selected="${x === cur}">${face}</li>`;
        shown.push(x);
      }
      menu.innerHTML = html || '<li role="presentation" class="combo-empty">No matches</li>';
      setActive(norm(q) ? (shown.length ? 0 : -1) : shown.indexOf(cur));
    }
    function setActive(i) {
      menu.querySelector('.active')?.classList.remove('active');
      active = i;
      const li = i >= 0 ? menu.querySelector(`#${id}-o${i}`) : null;
      if (!li) { input.removeAttribute('aria-activedescendant'); return; }
      li.classList.add('active');
      input.setAttribute('aria-activedescendant', li.id);
      // Gulir menu saja (bukan halaman) agar opsi aktif terlihat.
      const top = li.offsetTop, bottom = top + li.offsetHeight;
      if (top < menu.scrollTop) menu.scrollTop = top;
      else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
    }
    // Menu fixed di bawah input, pindah ke atas bila ruang di bawah kurang; selalu di dalam layar.
    function place() {
      const r = wrap.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const w = Math.min(Math.max(r.width, 180), vw - 16);
      menu.style.width = `${w}px`;
      menu.style.left = `${Math.max(8, Math.min(r.left, vw - 8 - w))}px`;
      const below = vh - r.bottom - 8, above = r.top - 8;
      const up = Math.min(menu.scrollHeight, 400) > below && above > below;
      menu.style.maxHeight = `${Math.max(120, Math.min(400, Math.floor(up ? above : below)))}px`;
      menu.style.top = up ? '' : `${r.bottom + 4}px`;
      menu.style.bottom = up ? `${vh - r.top + 4}px` : '';
    }
    const onScroll = (e) => { if (e.target !== menu) place(); };
    const outside = (e) => { if (!wrap.contains(e.target)) close(); };

    function open(q = '') {
      if (input.disabled) return;
      if (current && current !== api) current.close();
      // Halaman boleh mengisi opsi tepat sebelum daftar dibaca (mis. #linkScene).
      select.dispatchEvent(new Event('atlas-combo-open'));
      current = api;
      menu.hidden = false;
      wrap.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      render(q);
      place();
      setActive(active);
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('scroll', onScroll, true);
      window.addEventListener('resize', place);
    }
    // Menutup menu selalu mengembalikan teks ke opsi terpilih: nilai bebas tidak pernah diterima.
    function close() {
      if (current !== api) return;
      current = null;
      clearTimeout(timer);
      pending = false;
      menu.hidden = true;
      menu.innerHTML = '';
      shown = []; active = -1; query = '';
      wrap.classList.remove('open');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
      sync();
    }
    function choose(i) {
      if (shown[i]) pick(shown[i]);
    }
    function pick(o) {
      const before = select.selectedIndex;
      o.selected = true;
      close();
      if (select.selectedIndex !== before) {
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    const api = { wrap, close };

    // Hanya <select> yang terdengar oleh halaman; ketikan di input tidak menandai form berubah.
    input.addEventListener('input', (e) => {
      e.stopPropagation();
      if (current !== api) { open(input.value); return; }
      clearTimeout(timer);
      if (select.options.length > BIG) { pending = true; timer = setTimeout(flush, DELAY); } else render(input.value);
    });
    // Saring ketikan yang masih menunggu jeda, agar Enter/Tab/panah memakai daftar terbaru.
    function flush() {
      if (!pending) return;
      clearTimeout(timer);
      pending = false;
      render(input.value);
    }
    input.addEventListener('change', (e) => e.stopPropagation());
    input.addEventListener('focus', () => input.select());
    // Meninggalkan kotak: teks yang sama persis dengan satu opsi diterima, teks lain dikembalikan
    // ke pilihan sebelumnya. Nilai bebas tidak pernah diterima.
    input.addEventListener('blur', () => {
      const n = current === api ? norm(input.value) : '';
      const hit = n ? [...select.options].filter((o) => !o.disabled && !o.hidden && norm(o.text) === n) : [];
      if (hit.length === 1) pick(hit[0]); else close();
    });
    input.addEventListener('click', () => { if (current !== api) { open(); input.select(); } });
    input.addEventListener('keydown', (e) => {
      const isOpen = current === api;
      if (isOpen && /^(Enter|Tab|ArrowDown|ArrowUp)$/.test(e.key)) flush();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!isOpen) { open(); return; }
        if (!shown.length) return;
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setActive(active < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.min(shown.length - 1, Math.max(0, active + step)));
      } else if (e.key === 'Enter') {
        // Seperti <select> asli, Enter tidak pernah men-submit form: menu tertutup dibuka.
        e.preventDefault();
        if (!isOpen) open();
        else if (active >= 0) choose(active); else close();
      } else if (e.key === 'Escape') {
        if (!isOpen) return; // menu tertutup: Esc boleh diteruskan ke halaman
        e.preventDefault();
        e.stopPropagation(); // jangan ikut membatalkan mode Viewer atau menutup panel
        close();
        input.select();
      } else if (e.key === 'Tab' && isOpen) {
        // Tab memilih opsi yang disorot (pola combobox ARIA), lalu fokus pindah seperti biasa.
        if (active >= 0) choose(active); else close();
      }
    });
    // Klik di menu/chevron tidak memindah fokus dari input (blur akan menutup menu sebelum klik).
    menu.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    menu.addEventListener('click', (e) => {
      const li = e.target.closest('[data-i]');
      if (li) choose(Number(li.dataset.i));
    });
    btn.addEventListener('click', () => {
      if (current === api) { close(); return; }
      input.focus();
      open();
    });
    // Fokus ke select (klik label, atau kode yang memfokuskan field pertama) diteruskan ke input.
    select.addEventListener('focus', () => input.focus());
    select.addEventListener('change', sync);
    Object.defineProperty(select, 'value', { configurable: true, get() { return VALUE.get.call(this); }, set(v) { VALUE.set.call(this, v); sync(); } });
    Object.defineProperty(select, 'selectedIndex', { configurable: true, get() { return INDEX.get.call(this); }, set(v) { INDEX.set.call(this, v); sync(); } });
    new MutationObserver(() => { sync(); if (current === api) render(query); })
      .observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled'] });
    sync();
    if (document.activeElement === select) input.focus();
  }

  function scan(node) {
    if (node.tagName === 'SELECT') atlasCombo(node);
    else node.querySelectorAll('select').forEach(atlasCombo);
  }
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) scan(n);
    // Menu yang inputnya hilang (pindah rute) ditutup agar listener dokumen ikut lepas.
    if (current && !current.wrap.isConnected) current.close();
  }).observe(document.body, { childList: true, subtree: true });
  scan(document.body);
  window.atlasCombo = atlasCombo;
})();

  /* ── Icons: every icon is a real one from the system's symbol sheet, referenced by id ───────────────────────── */
  var PICTOS = DATA.pictograms || [];
  if ((DATA.icons || []).length || PICTOS.length) {
    hr(); foundationLink('iconography'); navCount('iconography', DATA.icons.length + PICTOS.length);   // Iconography, name and address alike (the owner's, 3 December 2026), with how many icons, as Tokens and Typography say theirs (the owner's, 9 December 2026)
    var is = section('iconography', 'Foundations', 'Iconography', null);
    foundationLead(is, [DATA.icons.length ? plural(DATA.icons.length, 'icon', 'icons') : '', PICTOS.length ? plural(PICTOS.length, 'pictogram', 'pictograms') : ''].filter(Boolean).join(' and ') + ' of the system, each at its own size.');
    // Every icon out of the page at the top right, as the Tokens page exports its tokens: one SVG file per icon (a .zip),
    // or the system's sheet. A sheet of <symbol>s alone draws nothing where it is opened (a symbol shows only where a
    // <use> calls it), so the sheet carries a grid of every icon too: it opens showing them, and still serves as a sprite.
    var FIG = DATA.iconFigma || {};
    var boxOf = function (id) { var sym = document.getElementById(id), vb = sym && sym.getAttribute('viewBox'); if (!vb) return null; var p = vb.split(/[\s,]+/); return Number(p[3]) || Number(p[2]) || null; };   // an icon's size is its height: one drawn wider than tall (26 × 24) is still 24
    // The box an icon is drawn on is its size only when it is one the system keeps: Figma gives it, the icon's name says it
    // (m/close), or enough of the icons share it. A few drawn on a box of their own (192, 512 × 539.675) are the same
    // icons on another canvas, and the system's icon component draws them all alike: so does this page, at the usual size.
    var ICON_MOST = 96, ICON_SHARE = 0.05, FALLBACK = 24;
    var BOXES = {}; (DATA.icons || []).forEach(function (id) { var n = FIG[id] && FIG[id].size || boxOf(id); if (n) BOXES[n] = (BOXES[n] || 0) + 1; });
    var isSize = function (n) { return n % 1 === 0 && n <= ICON_MOST && BOXES[n] >= DATA.icons.length * ICON_SHARE; };
    var USUAL = Object.keys(BOXES).map(Number).filter(isSize).sort(function (a, b) { return BOXES[b] - BOXES[a] || a - b; })[0] || FALLBACK;
    var own = function (id) { if (FIG[id] && FIG[id].size) return FIG[id].size; var n = boxOf(id); return !n || isSize(n) || (iconSizeName(id) && n <= ICON_MOST) ? n : USUAL; };
    var SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';
    var fileBase = String(DATA.title || 'design-system').replace(/[^\w-]+/g, '-').toLowerCase();
    var symOf = function (id) { var sym = document.getElementById(id); return sym && sym.tagName.toLowerCase() === 'symbol' ? sym : null; };
    // One icon on its own: the symbol's drawing in an <svg> of the size Figma gives it, its viewBox and paint kept.
    var iconFile = function (id) {
      var sym = symOf(id); if (!sym) return null;
      var n = own(id), vb = sym.getAttribute('viewBox'), at = Array.prototype.filter.call(sym.attributes, function (a) { return a.name !== 'id' && a.name !== 'viewBox'; }).map(function (a) { return ' ' + a.name + '="' + esc(a.value) + '"'; }).join('');
      return '<svg ' + SVG_NS + (n ? ' width="' + n + '" height="' + n + '"' : '') + (vb ? ' viewBox="' + esc(vb) + '"' : '') + at + '>' + sym.innerHTML + '</svg>\n';
    };
    var iconSheet = function () {
      var ids = DATA.icons.filter(symOf), cols = 10, cell = 40, rows = Math.ceil(ids.length / cols) || 1;
      var grid = ids.map(function (id, i) { var n = Math.min(own(id) || 24, cell - 8), x = (i % cols) * cell + (cell - n) / 2, y = Math.floor(i / cols) * cell + (cell - n) / 2; return '<use href="#' + esc(id) + '" xlink:href="#' + esc(id) + '" x="' + x + '" y="' + y + '" width="' + n + '" height="' + n + '"/>'; }).join('\n');
      return '<svg ' + SVG_NS + ' xmlns:xlink="http://www.w3.org/1999/xlink" width="' + cols * cell + '" height="' + rows * cell + '" viewBox="0 0 ' + cols * cell + ' ' + rows * cell + '">\n<defs>\n' + ids.map(function (id) { return symOf(id).outerHTML; }).join('\n') + '\n</defs>\n' + grid + '\n</svg>\n';
    };
    // A .zip whose files are stored as they are (no compression), which every system opens.
    var CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
    var crc32 = function (b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    var zipOf = function (files) {
      var enc = new TextEncoder(), parts = [], dir = [], off = 0;
      var le = function (n, w) { var a = new Uint8Array(w); for (var i = 0; i < w; i++) a[i] = (n >>> (8 * i)) & 0xFF; return a; };
      var cat = function (arr) { var len = arr.reduce(function (s, a) { return s + a.length; }, 0), out = new Uint8Array(len), p = 0; arr.forEach(function (a) { out.set(a, p); p += a.length; }); return out; };
      files.forEach(function (f) {
        var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
        var common = [le(20, 2), le(0x0800, 2), le(0, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2)];
        var head = cat([le(0x04034b50, 4)].concat(common, [name]));
        dir.push(cat([le(0x02014b50, 4), le(20, 2)].concat(common, [le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4), name])));
        parts.push(head, data); off += head.length + data.length;
      });
      var cd = cat(dir);
      return cat(parts.concat([cd, cat([le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(cd.length, 4), le(off, 4), le(0, 2)])]));
    };
    // A file's name is the icon's name in Figma, made safe for a disk; two that end up the same are told apart.
    var iconFiles = function () {
      var seen = {};
      return DATA.icons.map(function (id) {
        var text = iconFile(id); if (!text) return null;
        var base = String((FIG[id] && FIG[id].name) || id).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || id, name = base, k = 2;
        while (seen[name.toLowerCase()]) name = base + '-' + k++;
        seen[name.toLowerCase()] = true;
        return [name + '.svg', text];
      }).filter(Boolean);
    };
    var ICON_FILES = [
      ['each', 'One SVG per icon', fileBase + '-icons.zip', 'Every icon in a file of its own, at its size, named as in Figma'],
      ['sheet', 'Sprite sheet', fileBase + '-icons.svg', 'Every icon as a <symbol> by its id, shown on a grid when the file is opened']
    ];
    var dl = document.createElement('div'); dl.className = 'cc-section-actions';
    dl.appendChild(menuButton({ id: 'cc-icon-files', aria: 'Export the icons', lead: DOWNLOAD_SVG, cls: 'cc-icon-dl', menuCls: 'cc-tk-menu',
      items: ICON_FILES.map(function (f) { return { key: f[0], label: f[1], sub: f[2], title: f[3] }; }),
      onChoose: function (k) {
        if (k === 'each') saveFile(ICON_FILES[0][2], 'application/zip', zipOf(iconFiles()));
        else if (k === 'sheet') saveFile(ICON_FILES[1][2], 'image/svg+xml', iconSheet());
      } }));
    if (DATA.icons.length) (is.querySelector(':scope > h2') || is).appendChild(dl);
    // Each icon at the size Figma gives it, named as in Figma; the symbol's own viewBox when Figma does not list it (own, above).
    var idm = document.createElement('div'); is.appendChild(idm);
    // Its stroke widths are tokens, listed on the Tokens page with the rest: this page is the icon library alone (the
    // owner's, 1 December 2026).
    // Grouped by each icon's own size (the small set, the large set), as the system draws them: one card per size, the
    // size as its head, the icons on a grid of equal cells so they line up across and down.
    function drawIcons() {
      var groups = {}, order = [];
      DATA.icons.forEach(function (id) { var n = own(id) || 0; if (!groups[n]) { groups[n] = []; order.push(n); } groups[n].push(id); });
      order.sort(function (a, b) { return a - b; });
      idm.className = 'cc-token-cards';
      idm.innerHTML = order.map(function (n) {
        // The size's name when most of its icons carry the same one (m-close-m: "m · 24px").
        var names = {}; groups[n].forEach(function (id) { var k = iconSizeName(id); if (k) names[k] = (names[k] || 0) + 1; });
        var top = Object.keys(names).sort(function (a, b) { return names[b] - names[a]; })[0], sn = top && names[top] * 2 > groups[n].length ? top + '  ·  ' : '';
        return '<div class="pg-inspect cc-icon-card"><div class="pg-inspect-head">' + (n ? sn + n + 'px' : 'Other sizes') + '</div><div class="cc-icon-grid">' + groups[n].map(function (id) {
          var at = n || '', name = FIG[id] && FIG[id].name;
          return '<div class="icon-chip"><svg aria-hidden="true"' + (at ? ' width="' + at + '" height="' + at + '" style="width:' + at + 'px;height:' + at + 'px"' : '') + '><use href="#' + esc(id) + '"/></svg><span class="color-chip-value">' + esc(name || id) + '</span></div>';
        }).join('') + '</div></div>';
      }).join('');
    }
    drawIcons();
    // The pictograms after the icons, the first of them and the rest at once: drawn when the page is shown, since their
    // drawings are in a file of their own.
    if (PICTOS.length) {
      var pic = document.createElement('div'), PIC_SHOWN = 100, picAll = false; pic.className = 'cc-token-cards'; is.appendChild(pic);
      var drawPictos = function () {
        if (needLater('pictograms', function (ok) { if (ok) drawPictos(); else openAgain(LATER.pictograms); })) return;
        var list = picAll ? PICTOS : PICTOS.slice(0, PIC_SHOWN);
        pic.innerHTML = '<div class="pg-inspect cc-icon-card cc-picto-card"><div class="pg-inspect-head">Pictograms</div><div class="cc-icon-grid">' + list.map(function (p) {
          return '<div class="icon-chip"><span class="cc-picto" aria-hidden="true">' + p.svg + '</span><span class="color-chip-value">' + esc(p.id) + '</span></div>';
        }).join('') + '</div>' + (list.length < PICTOS.length ? '<div class="cc-picto-more">' + pillsMore(PICTOS.length - list.length, 'data-pictos-more') + '</div>' : '') + '</div>';
      };
      pic.addEventListener('click', function (e) { if (e.target.closest('[data-pictos-more]')) { picAll = true; drawPictos(); } });
      var picShown = function () { if (/^#iconography/.test(location.hash) && !pic.firstChild) drawPictos(); };
      if (laterHere('pictograms')) drawPictos(); else { window.addEventListener('hashchange', picShown); picShown(); }
    }
  }
  if (!document.getElementById('iconography')) emptyPage('iconography', null, 'Foundations', 'Iconography', 'No icons yet', 'The system\'s icons show here, each at its own size, once it has them.', null, true);

  // Motion is built and reachable by its address, kept off the menu: Identity plays it, and Tokens lists its values.
  (function () { var a = nav.querySelector('a[href="#motion"]'); if (a) a.hidden = true; })();


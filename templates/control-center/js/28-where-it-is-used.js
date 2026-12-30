  // ── Where it is used: a card per product, its own page pictured as it opens with each place the component sits on it
  // marked, linked to the product ─────────────────────────────────────────────────────────────────────────────────────
  // The prototypes from Figma built with it (each screen's imports), as the Prototypes page's own cards, after its products.
  function usedScreensHTML(c) {
    var screens = (DATA.showroom || []).filter(function (s) { return (s.uses || []).indexOf(c.name) >= 0; });
    if (!screens.length) return '';
    return '<div class="cc-card-grid cc-showroom-grid pg-usedin-screens" data-screens="' + esc(screens.map(function (s) { return s.key; }).join(' ')) + '"></div>';
  }
  // Where a component is used is known once the products' pages are read (DATA.productsRead), or once one component is
  // found in one, or on a Showroom screen. Before that, no component's Used in is shown, rather than "not found" for each.
  var USAGE_READ = !!DATA.productsRead || COMPONENTS.some(function (c) { return (c.usage || []).length; }) || (DATA.showroom || []).some(function (s) { return (s.uses || []).length; }) || !!(DATA.unrecorded || []).length;
  // The products whose code or screens use it, or that built their own version of it, as the Products page lists them
  // (DATA.productList): its Products area.
  function usedProducts(c) { return (DATA.productList || []).filter(function (x) { return (x.components || []).some(function (k) { return k.name === c.name; }) || ownVersions(x).some(function (o) { return o.component === c.name; }); }); }
  // The components a product uses that hold this one, at any depth: the nearest ones used, each once.
  function heldInUse(name) {
    var out = [], seen = {}, next = [name]; seen[name] = 1;
    while (next.length) {
      var up = []; next.forEach(function (n) { COMPONENTS.forEach(function (x) { if (seen[x.name] || (x.uses || []).indexOf(n) < 0) return; seen[x.name] = 1; if ((x.usage || []).length) out.push(x.name); else up.push(x.name); }); });
      next = up;
    }
    return out.sort();
  }
  function usedInHTML(c) {
    var u = (c.usage || []).map(function (k) { return typeof k === 'string' ? { key: k, name: k } : k; });
    // One no product writes itself can still be on its pages, inside a component the product does use: said so, with what
    // holds it a link to its own products, never "not found".
    var within = u.length ? [] : heldInUse(c.name);
    if (within.length) return '<p class="cc-info cc-area-na">No product uses it by itself. It comes inside ' + namePills(within, 'data-use-comp') + ', which ' + (within.length === 1 ? 'is' : 'are') + ' used in the products.</p>';
    if (!u.length) return areaInfo('Not found in any of the products\' pages.');   // the prototypes are an area of their own (Prototypes), as in the menu's Adoption
    // A product a tile of the Products page's own grid (cgridItemHTML, as its cards are: the owner's, 13 December 2026),
    // its page pictured with the places the component sits marked, and what it does with it under its name.
    return '<div class="cc-card-grid cc-cgrid cc-prod-grid pg-usedin-prods" aria-label="In the products">' + u.map(function (k) {
      var p = (DATA.products || {})[k.key] || null, boxes = (p && p.boxes && p.boxes[c.name]) || [];
      var pct = function (v, of) { return (Math.round(v / of * 10000) / 100) + '%'; };
      // The picture says nothing the card's words do not: its name is the title beside it and the line under it says
      // where the component is marked, so a screen reader hears each once (alt="", never the name twice).
      var shot = p ? '<div class="pg-shot"><img loading="lazy" src="' + p.shot + '" alt="">' +
        (p.w ? boxes.map(function (b) { return '<span class="pg-mark" style="left:' + pct(b[0], p.w) + ';top:' + pct(b[1], p.h) + ';width:' + pct(b[2], p.w) + ';height:' + pct(b[3], p.h) + '"></span>'; }).join('') : '') + '</div>' : '';
      var where = k.copied ? (k.ownInstead ? 'Carries its own changed copy of it (' + k.ownInstead + ').' : 'Carries a copy of it, the same as the system\'s.') : k.ownInstead ? 'Draws its own instead (' + k.ownInstead + '), and its Tasks say to use this one.' : k.figmaOnly ? 'Its screens use it in Figma, but its code builds it by hand.' : k.codeUnread ? 'Its screens use it in Figma. Its code was not read in this build, so where it is in the code is not known.' : k.places ? (k.places === 1 ? 'Once in its code.' : k.places + ' times in its code.') : '';
      var note = [where, !p || p.from === 'image' ? '' : boxes.length ? (boxes.length === 1 ? 'Marked where it shows when the product opens.' : 'Marked in the ' + boxes.length + ' places it shows when the product opens.') : 'Not on the screen it opens with.'].filter(Boolean).join(' ');
      var href = p ? '#products?panel=' + esc(encodeURIComponent('prod:' + k.key)) : k.href ? esc(k.href) : '';
      return cgridItemHTML({ href: href, cls: 'cc-prod-card', attrs: !p && k.href ? ' target="_blank" rel="noopener"' : '', stageCls: 'cc-prod-thumb', stageAttrs: ' aria-hidden="true"', stage: shot,
        name: esc(k.name), after: note ? '<p class="cc-prod-meta"><span class="pg-dim">' + esc(note) + '</span></p>' : '' });
    }).join('') + '</div>';
  }

  // A component that takes the whole window or most of it (a dialog, a drawer, a full view): its Playground as tall as
  // the page lets it be, so it shows as it opens, never as a strip.
  function isBig(c) { return !!((c.motion && c.motion.overlay) || /(^|\s)(dialog|alertdialog)(\s|$)/.test(c.role || '') || /modal|dialog|drawer|sheet|full\s*-?view|fullscreen|page\b|layout|screen/i.test(c.name || '')); }

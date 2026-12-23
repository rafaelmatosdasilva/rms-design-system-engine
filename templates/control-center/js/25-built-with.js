  // ── Built with: the system's components it is made of, each the card the overview shows (its own preview, drawn
  // small, and its name), linked to its page ──────────────────────────────────────────────────────────────────────────
  // The tiles are the component grid's own (cgridItemHTML), plain tiles under one line, never cards (the owner, 11 December 2026).
  function tileOf(n) { return cgridItemHTML({ href: '#' + esc(cid(n)), cls: 'cc-card', stageCls: 'cc-thumb', stageAttrs: ' aria-hidden="true" data-thumb="' + esc(n) + '"', name: esc(n) }); }
  function builtWithHTML(c) {
    var here = function (n) { return COMPONENTS.some(function (k) { return k.name === n; }); };
    var on = builtUses(c).filter(here), off = builtUses(c).filter(function (n) { return !here(n); });
    // One the code has and this page does not is named, never a tile that opens nothing. A list that may be short says so.
    return (on.length ? '<div class="cc-card-grid cc-cgrid">' + on.map(tileOf).join('') + '</div>' : '')
      + (off.length ? '<p class="pg-par-sum">' + (on.length ? 'And ' : '') + off.map(function (n) { return '<code class="cc-name">' + esc(n) + '</code>'; }).join(', ') + ', which ' + (off.length === 1 ? 'has' : 'have') + ' no page here.</p>' : '')
      + (c.usesUnread ? '<p class="pg-par-sum">This list may be short: its code was not read whole (' + esc(c.usesUnread) + ').</p>' : '');
  }
  function hasBuilt(c) { return builtUses(c).length > 0 || !!c.usesUnread; }
  // What it is built with: the system's components it holds, its own parts aside (they have the Parts area).
  function builtUses(c) { return (c.uses || []).filter(function (n) { return (c.parts || []).indexOf(n) < 0; }); }
  // Its parts: the components only placed inside it, each a card to its own page, then what its page says of each
  // (the root's Parts section, under the part's name), or where to write it.
  function partsHTML(c) {
    var parts = (c.parts || []).map(function (n) { return COMPONENTS.find(function (k) { return k.name === n; }); }).filter(Boolean);
    var cardOf = function (p) { return tileOf(p.name); };
    var page = parts[0] && parts[0].partOf && parts[0].partOf.page;
    var docs = parts.map(function (p) {
      var lines = (p.partOf && p.partOf.docs) || [];
      return '<div class="pg-inspect"><div class="pg-inspect-head"><a class="cc-uses-link" href="#' + esc(cid(p.name)) + '">' + esc(p.name) + '</a></div><table>' +
        (lines.length ? lines.map(function (l) { return '<tr><td>' + esc(l) + '</td></tr>'; }).join('')
          : '<tr><td><span class="pg-dim">Not documented yet. Write it in ' + (page ? esc(page.file) : 'its page in the intent layer') + ', under Parts, as ### ' + esc(p.name) + '.</span></td></tr>') + '</table></div>';
    }).join('');
    return '<p class="pg-par-sum">Placed only inside ' + esc(c.name) + ', never on their own. Each is documented here, in its page\'s Parts section.</p><div class="cc-card-grid cc-cgrid">' + parts.map(cardOf).join('') + '</div><div class="pg-cards">' + docs + '</div>';
  }

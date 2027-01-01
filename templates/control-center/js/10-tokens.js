  /* ── Tokens: every foundation's variables on one page (colors, typography, spacing, radii, motion), grouped as Figma's
     collections, each mode a column; every variable in every mode in one file ──────────────────────────────────── */
  // Every variable Figma has (DATA.allVars: its name, the code's variable when the code declares it, its type, its
  // collection, its value in each mode), else the tokens the foundations show, read where they are drawn.
  function collectionOf(t) { return t.collection || String(t.figma || t.var || '').replace(/^--/, '').split('/')[0] || 'tokens'; }
  var TYPE_LABEL = { colour: 'Colour', typography: 'Typography', spacing: 'Spacing', radius: 'Radius', border: 'Border', shadow: 'Shadow', motion: 'Motion', number: 'Number', boolean: 'Boolean', text: 'Text' };
  var TYPE_ORDER = ['colour', 'typography', 'spacing', 'radius', 'border', 'shadow', 'motion', 'number', 'boolean', 'text'];
  var ALL_TOKENS = (function () {
    if ((DATA.allVars || []).length) return DATA.allVars.map(function (v) { return { figma: v.figma, var: v.var, type: v.type, collection: v.collection, modes: v.modes, values: v.values, aliases: v.aliases || null, description: v.description || '' }; });
    var out = [], seen = {};
    var add = function (t, type) {
      if (!t) return; if (typeof t === 'string') t = { var: t };
      if (!t.var || seen[t.var]) return; seen[t.var] = 1;
      out.push({ figma: t.figma || t.var.replace(/^--/, ''), var: t.var, type: type, value: t.value, collection: collectionOf(t) });
    };
    (TOKENS.colors || []).forEach(function (g) { (g.items || []).forEach(function (t) { add(t, 'colour'); }); });
    (TOKENS.typography || []).forEach(function (st) { ['size', 'weight', 'lh', 'ls', 'textTransform'].forEach(function (k) { if (st[k]) add(st[k], 'typography'); }); });
    if (TOKENS.typeFamily && /^--/.test(TOKENS.typeFamily.var || '')) add(TOKENS.typeFamily, 'typography');
    (TOKENS.spacing || []).forEach(function (t) { add(t, 'spacing'); });
    (TOKENS.radii || []).forEach(function (t) { add(t, 'radius'); });
    ((DATA.motion && DATA.motion.overview) || []).forEach(function (r) { (r.vars || []).forEach(function (v) { add(v, 'motion'); }); });
    return out;
  })();
  // The Tokens page, as Figma's own panel: its collections (All first), the chosen one's groups as a tree, and a table
  // with that collection's own modes as columns; a search and the foundations' filter (Colors, Typography, Spacing,
  // Radii, Motion) narrow what it lists. All collections at once: one table, each collection opening on a row of its own modes.
  // An address of the Dependencies page it was, kept working: the Tokens page's map on the same token, or the components'
  // own on the same component, which the Tokens page's map once started from too.
  (function () {
    var move = function (e) {
      var old = location.hash.indexOf('#dependencies') === 0;
      if (!old && !/^#tokens\?.*(component=|list=components)/.test(location.hash)) return;
      var i = location.hash.indexOf('?'), q = new URLSearchParams(i < 0 ? '' : location.hash.slice(i + 1)), t = q.get('token'), c = q.get('component');
      var to = c || q.get('list') === 'components' ? compMapHash(c) : '#tokens?view=map' + (t ? '&token=' + encodeURIComponent(t).replace(/%2F/g, '/') : '');
      if (e && /^#components/.test(to)) location.replace(to); else history.replaceState(null, '', to);   // an old link pressed on the page: told to every page again, the Components page's own listener came before
    };
    move();   // before the Tokens page reads its address, and before the page opens its first page
    window.addEventListener('hashchange', move);   // first of every page's listeners, so each reads the new address
  })();
  var tkEditOpen = null;   // set by the token map: opens the token editor an address names (panel=tke:<name>)
  var tkPanelOpen = null;   // set by the Tokens page: opens the token panel an address names (panel=tk:<name>)
  var tkFoundation = null;   // set by the Tokens page: a foundation page's own tables (null with no Figma tokens)
  var tkMapHost = null;   // set by the Tokens page: where its Map view is drawn, whether it shows, and its address (12-dependencies.js draws in it)
  var TK_FILTER = [['', 'All'], ['colour', 'Colors'], ['typography', 'Typography'], ['spacing', 'Spacing'], ['radius', 'Radii'], ['motion', 'Motion']];
  var TK_SCREEN = ['watch', 'phone', 'mobile', 'small', 'tablet', 'medium', 'laptop', 'large', 'desktop', 'wide', 'xl'];

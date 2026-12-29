  /* ── Component playground ─────────────────────────────────────────────────────────────────────────────────
     Each component is drawn from the project's own markup (the contract's probe, or the first instance in its own
     pages), else the element its Figma role asks for. Its controls are the props Figma and the code agree on; an
     option applies what the contract's propertyMap says it adds (a class, an attribute), a boolean shows or hides
     the part it names. Below: the tokens behind what is drawn, with its code. */
  // The class a preview draws a component with: its own, or, for one the system defines by id (#tt, kept once in
  // the page for the system's scripts), a class standing for that id whose rules are the id's (idAliasRules).
  function clsName(c) { return /^#/.test(c.cls || '') ? 'cc-id-' + c.cls.slice(1) : c.cls; }
  // The classes a preview adds: a list of valid class tokens, else none. A Figma name used as it is (a status mark, a
  // note in brackets) makes classList.add throw, which would stop the page's script and every playground with it.
  function clsTokens(cls) { var ks = String(cls || '').trim().split(/\s+/).filter(Boolean); return ks.every(function (k) { return /^-?[A-Za-z_][\w-]*$/.test(k); }) ? ks : []; }
  // A class (or several, space-separated) as a selector, each escaped: a name with a bracket, a space or a date in it
  // (Card (2026)) is never an invalid selector that stops what queries it.
  function clsSel(cls) { return String(cls || '').trim().split(/\s+/).filter(Boolean).map(function (k) { return '.' + (window.CSS && CSS.escape ? CSS.escape(k) : k.replace(/[^\w-]/g, '\\$&')); }).join(''); }
  // The ids an instance keeps (the label its group is named by) made unique each time it is drawn, with what points to
  // them inside it, so two copies on the page never share one.
  var ID_N = 0, ID_REFS = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-errormessage', 'aria-activedescendant', 'aria-details', 'aria-flowto', 'for', 'headers', 'list'];
  function uniqueIds(root) {
    var map = {}, n = ++ID_N;
    [root].concat(Array.prototype.slice.call(root.querySelectorAll('[id]'))).forEach(function (el) { if (el.id) { map[el.id] = el.id + '-sg' + n; el.id = map[el.id]; } });
    if (!Object.keys(map).length) return;
    [root].concat(Array.prototype.slice.call(root.querySelectorAll('*'))).forEach(function (el) {
      ID_REFS.forEach(function (a) { var v = el.getAttribute(a); if (v) el.setAttribute(a, v.split(/\s+/).map(function (x) { return map[x] || x; }).join(' ')); });
      // What an icon draws with (a clip path, a mask, a gradient: url(#id)) and what it reuses (<use href="#id">): kept
      // pointing inside this copy, never at the one it was copied from, which may be on a hidden page and not drawn.
      Array.prototype.forEach.call(el.attributes, function (x) {
        var v = x.value;
        if (/url\(\s*['"]?#/.test(v)) { var w = v.replace(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g, function (m, q, id) { return map[id] ? 'url(' + q + '#' + map[id] + q + ')' : m; }); if (w !== v) el.setAttribute(x.name, w); }
        else if ((x.name === 'href' || x.name === 'xlink:href') && v.charAt(0) === '#' && map[v.slice(1)]) el.setAttribute(x.name, '#' + map[v.slice(1)]);
      });
    });
  }
  // A component its own build rendered in each variant (a Vue component): the rendering made with the props set now,
  // else the one nearest them (the default first); what it was not rendered with is set on it as on any other.
  // Each prop is independent: the drawing starts from its build's default case, and each prop set away from it adds
  // what its own case changes on the component's root (size l: class l for s; selected: class selected; disabled: the
  // attribute), so any props set together show together. A prop whose case changes more than the root (a label shown
  // or not) is drawn from its own case, the others' root changes added to it.
  function rootOf(markup) { var t = document.createElement('template'); t.innerHTML = String(markup || '').trim(); return t.content.firstElementChild; }
  function rootChange(a, b) {
    var d = { add: [], remove: [], attrs: {}, drop: [] };
    Array.prototype.forEach.call(b.classList, function (k) { if (!a.classList.contains(k)) d.add.push(k); });
    Array.prototype.forEach.call(a.classList, function (k) { if (!b.classList.contains(k)) d.remove.push(k); });
    Array.prototype.forEach.call(b.attributes, function (x) { if (x.name !== 'class' && a.getAttribute(x.name) !== x.value) d.attrs[x.name] = x.value; });
    Array.prototype.forEach.call(a.attributes, function (x) { if (x.name !== 'class' && !b.hasAttribute(x.name)) d.drop.push(x.name); });
    return d;
  }
  function sameInside(a, b) { return a.innerHTML === b.innerHTML; }
  function renderFor(c, state) { return drawFor(c, state).markup; }
  // The same, with whether the component itself drew this mix (one case, or a pair of options its build drew together) or
  // it was put together from each option's own drawing (added), so the page can say which it shows.
  // slot: the one slot a person fills, when it is the only one: at rest, the component is drawn as it draws itself with
  // something there (a dialog given a footer), its own mark standing where the content goes.
  // words: that content is the page's sample words, which its build drew too when it takes words its own way (filled).
  function drawFor(c, state, slot, words) {
    var filled = slot && words && c.slotWords && c.slotWords[slot] ? { markup: c.slotWords[slot], filled: true } : slot && c.slotAlone && c.slotAlone[slot] ? { markup: c.slotAlone[slot] } : null;
    if (!c.renders || !c.renders.length || !state) return filled && state && (c.controls || []).every(function (k) { return String(state[k.label]) === String(k.type === 'BOOLEAN' ? !!k.default : (k.default == null ? '' : k.default)); }) ? filled : { markup: null };
    // A text drawn only in a case of its own (it opens empty): any words are that case, written over its sample after.
    state = Object.assign({}, state);
    (c.controls || []).forEach(function (k) { if (k.sample && state[k.label]) state[k.label] = k.sample; });
    var base = c.renders[0], baseRoot = rootOf(base.markup);
    // Every control where it opens: what its build drew with this put in it, whatever word a text opens on.
    if (filled && (c.controls || []).every(function (k) { return String(state[k.label]) === String(k.type === 'BOOLEAN' ? !!k.default : (k.default == null ? '' : k.default)); })) return filled;
    if (!baseRoot) return { markup: base.markup };
    // A value is the same value however it is capitalised: Figma's Loud is the code's loud, and a case its build drew
    // with one spelling is the case the other names.
    var eq = function (x, y) { return String(x).toLowerCase() === String(y).toLowerCase(); };
    var at = function (r, k) { return k.label in r.props ? String(r.props[k.label]) : String(k.type === 'BOOLEAN' ? !!k.default : (k.default == null ? '' : k.default)); };
    // The case its build drew for one prop set to this value, everything else as in the default case.
    var caseFor = function (k) {
      return ownCase(c, k, state[k.label]) || c.renders.filter(function (r) {
        if (!eq(at(r, k), state[k.label])) return false;
        return Object.keys(base.props).concat(Object.keys(r.props)).every(function (x) { return x === k.label || squashKey(x) === squashKey(k.label) || eq(r.props[x], base.props[x]); });
      })[0] || null;
    };
    var away = (c.controls || []).filter(function (k) { return !eq(at(base, k), state[k.label]); });
    if (!away.length && filled) return filled;
    // One choice alone, which its build drew: that very case, before any that only happens to share it.
    var alone = away.length === 1 ? caseFor(away[0]) : null;
    // One that moved another control as well (read-only, shown with its note) gives way to the mix drawn exactly as set.
    var exact = function (r) { return (c.controls || []).every(function (k) { return eq(at(r, k), state[k.label]); }); };
    if (alone && !exact(alone)) alone = (c.pairs || []).filter(exact)[0] || alone;
    if (!alone && away.length === 2) alone = ownMix(c, away[0], away[1], state);
    if (alone) return { markup: alone.markup };
    // The case its build drew with the most of the chosen values together (alignment centred with full width on), and
    // nothing else changed: drawn as it is, the props it does not cover added one by one as below.
    var best = null, covered = [];
    c.renders.concat(c.pairs || []).forEach(function (r) {
      if (!(c.controls || []).every(function (k) { var v = at(r, k); return eq(v, state[k.label]) || eq(v, at(base, k)); })) return;
      var n = away.filter(function (k) { return eq(at(r, k), state[k.label]); });
      if (n.length > covered.length) { best = r; covered = n; }
    });
    if (best && covered.length === away.length) return { markup: best.markup };
    var from = best && covered.length > 1 ? rootOf(best.markup) : null;
    if (from) away = away.filter(function (k) { return covered.indexOf(k) < 0; });
    var cases = away.map(function (k) { return { k: k, r: caseFor(k) }; }).filter(function (x) { return x.r; });
    // The one prop that changes more than the root gives the drawing; the rest add their root changes to it.
    var inner = from ? [] : cases.filter(function (x) { var r = rootOf(x.r.markup); return r && !sameInside(baseRoot, r); });
    var start = from || (inner.length ? rootOf(inner[inner.length - 1].r.markup) : baseRoot.cloneNode(true));
    cases.forEach(function (x) {
      if (inner.length && x === inner[inner.length - 1]) return;
      var r = rootOf(x.r.markup); if (!r) return;
      var d = rootChange(baseRoot, r);
      d.remove.forEach(function (k) { start.classList.remove(k); }); d.add.forEach(function (k) { start.classList.add(k); });
      d.drop.forEach(function (a) { start.removeAttribute(a); }); Object.keys(d.attrs).forEach(function (a) { start.setAttribute(a, d.attrs[a]); });
    });
    // One option alone, or one that its build drew nothing for, is no mix.
    return { markup: start.outerHTML, added: (from ? 1 : 0) + cases.length > 1 };
  }
  // Why what the page shows of a component is not the component itself, or '' when it is: its own code could not be
  // drawn, or the code has no markup for it. Nothing about it is measured then, and the page says why.
  function standInWhy(c, el) {
    if (!el || !el.matches || !el.matches('[data-cc-standin]')) return '';
    return c.notDrawn ? 'Its own code could not be drawn here (' + c.notDrawn + '), so its accessibility is not tested: what the Playground shows is only read from its source.'
      : 'The code has no markup for it, so there is nothing to test: what the Playground shows only stands for it.';
  }
  function squashKey(k) { return String(k).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  // Whether its own build drew it with this value of the prop (a Vue component's every case): then the preview shows it.
  function renderedWith(c, p, v) { return (c.renders || []).some(function (r) { return p.label in r.props && String(r.props[p.label]).toLowerCase() === String(v).toLowerCase(); }); }
  function baseElement(c, markup) {
    var built = !!markup || !!c.built;   // drawn by its own build: its root is the component's own, whatever it carries
    markup = markup || c.markup;
    if (markup) {
      var t = document.createElement('template'); t.innerHTML = markup.trim(); var first = t.content.firstElementChild;
      // The instance as the component is at rest: a state, a hidden flag or a layout the product gave this one copy is
      // dropped, so the props decide (a Disabled option puts disabled back).
      if (first) {
        if (!built) ['disabled', 'aria-disabled', 'hidden', 'style'].forEach(function (a) { first.removeAttribute(a); });
        uniqueIds(first);
        // Read from its source because its own code could not be drawn: what it shows is not the component as it runs.
        if (!built && c.notDrawn) first.setAttribute('data-cc-standin', c.notDrawn);
        // Its text props' own default words, as the playground draws it at rest: a probe written to measure a text style
        // holds one letter (checkBoxGroup's "L"), and a card or the token editor would show that letter for its label.
        // Its own build was given them and says each where it does: one it does not say is never written on another's part.
        (c.controls || []).forEach(function (k) {
          if (k.type !== 'TEXT' || !k.part || k.fromCode || k.default == null || k.default === '') return;
          try { if (built) return; var leaf = textLeaf(first, k.part); if (leaf && leaf !== first && leaf.tagName !== 'INPUT' && !leaf.children.length && leaf.textContent !== String(k.default)) leaf.textContent = String(k.default); } catch (x) { /* a part it cannot find keeps its words */ }
        });
        return first;
      }
    }
    var e;
    switch (c.role) {
      case 'button': e = document.createElement('button'); e.type = 'button'; break;
      case 'togglebutton': e = document.createElement('button'); e.type = 'button'; e.setAttribute('aria-pressed', 'false'); break;
      case 'textbox': case 'textinput': e = document.createElement('input'); e.type = 'text'; e.setAttribute('aria-label', c.name); break;
      case 'checkbox': case 'radio': e = document.createElement('input'); e.type = c.role; e.setAttribute('aria-label', c.name); break;
      case 'switch': e = document.createElement('button'); e.type = 'button'; e.setAttribute('role', 'switch'); e.setAttribute('aria-checked', 'false'); break;
      case 'link': e = document.createElement('a'); e.href = '#'; break;
      default: e = document.createElement('span');
    }
    // A stand-in, not the code's markup: the accessibility check says it is not checked instead of reading it.
    e.setAttribute('data-cc-standin', c.notDrawn || '');
    clsTokens(clsName(c)).forEach(function (k) { e.classList.add(k); });
    // Its name as the words only when no text prop fills it.
    if (e.tagName !== 'INPUT' && !(c.controls || []).some(function (k) { return k.type === 'TEXT'; })) e.textContent = c.name.charAt(0).toUpperCase() + c.name.slice(1);
    return e;
  }
  // ── What goes in a component: its icon, its slots ────────────────────────────────────────────────────────────────
  // An icon of the system's, as its own pages draw one: its sheet's symbol, at its icon size.
  function iconNode(id, cls) {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
    var size = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--cc-icon'), 10) || 16;
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('aria-hidden', 'true');
    (cls || []).forEach(function (k) { svg.classList.add(k); });
    use.setAttribute('href', '#' + id); svg.appendChild(use);
    return svg;
  }
  // What a page puts in an element: never its shadow root's template, there in a drawing and gone once the preview has it.
  function inLight(e) { return Array.prototype.filter.call(e.childNodes, function (k) { return !(k.nodeName === 'TEMPLATE' && k.hasAttribute('shadowrootmode')); }); }
  // Where a slot sits, from the drawing its build made with a mark in each one: the steps from the root to the element
  // that holds it, and the nodes before and after the slots in it. A slot drawn nowhere has no place.
  function slotPlace(c, name) {
    var root = rootOf(c.slotsDrawn), mark = root && root.querySelector('[data-dse-slot="' + name + '"]');
    if (!mark) return null;
    var box = mark.parentElement, kids = inLight(box), steps = [];
    var isMark = function (k) { return k.nodeType === 1 && k.hasAttribute('data-dse-slot'); };
    // Each step by what the element is, and which one of those: another slot marked beside it can add an element of its own.
    for (var n = box; n && n !== root; n = n.parentElement) { var like = sameAs(n.parentElement, n); steps.unshift({ at: Array.prototype.indexOf.call(n.parentElement.children, n), is: builtAs(n), nth: like.indexOf(n) }); }
    var marks = kids.filter(isMark), first = kids.indexOf(marks[0]), last = kids.indexOf(marks[marks.length - 1]), own = kids.filter(function (k) { return !isMark(k); });
    // alone: how many of the component's own nodes come before this mark, of how many, for a box that opens with those alone.
    return { steps: steps, before: first, after: kids.length - 1 - last, names: marks.map(function (k) { return k.getAttribute('data-dse-slot'); }), own: own.length, split: last - first >= marks.length, alone: own.filter(function (k) { return kids.indexOf(k) < kids.indexOf(mark); }).length };
  }
  function builtAs(n) { return n.tagName + ' ' + (n.getAttribute('class') || ''); }
  function sameAs(box, n) { return Array.prototype.filter.call(box.children, function (k) { return builtAs(k) === builtAs(n); }); }
  // What the slots of one element hold now, each its own nodes: an icon's slot has the icons, the rest is the default's.
  function slotNodes(e, place) {
    var box = place.steps.reduce(function (n, s) {
      if (!n) return n;
      var k = n.children[s.at]; if (k && builtAs(k) === s.is) return k;
      return Array.prototype.filter.call(n.children, function (x) { return builtAs(x) === s.is; })[s.nth] || k;
    }, e);
    if (!box) return null;
    var kids = inLight(box);
    // The component's own nodes stand between its slots, and it opens with those alone: nothing is in a slot to replace.
    var own = kids.filter(function (k) { return !k._inSlot; });
    if (place.split && own.length === place.own) { var put = {}; place.names.forEach(function (n) { put[n] = kids.filter(function (k) { return k._inSlot === n; }); }); return { box: box, held: put, end: own[place.alone] || null, split: true }; }
    var mid = kids.slice(place.before, Math.max(place.before, kids.length - place.after)), held = {};
    var main = place.names.indexOf('default') >= 0 ? 'default' : place.names[0], pic = place.names.filter(function (n) { return /icon|glyph|symbol/i.test(n); })[0];
    place.names.forEach(function (n) { held[n] = []; });
    mid.forEach(function (k) { var own = k.nodeType === 1 && k.getAttribute('slot'); if (own && !held[own] && main !== 'default') return;   // put in a place this drawing marks nowhere: stays
      held[own && held[own] ? own : place.names.length > 1 && pic && k.nodeType === 1 && /^(svg|img)$/i.test(k.tagName) ? pic : main].push(k); });
    return { box: box, held: held, end: kids[Math.max(place.before, kids.length - place.after)] || null };
  }
  // Content put in a slot of a component its build drew, where the component itself puts it.
  function fillSlot(c, e, name, nodes) {
    // Drawn with its own mark there: the content takes the mark's place, named for its slot as the mark was.
    var marks = Array.prototype.slice.call(e.querySelectorAll('[data-dse-slot="' + name + '"]'));
    if (marks.length) {
      marks.forEach(function (m, i) {
        var own = m.getAttribute('slot');
        nodes.map(function (k) { return i ? k.cloneNode(true) : k; }).forEach(function (k) {
          if (own) { if (k.nodeType !== 1) { var s = document.createElement('span'); s.textContent = k.textContent; k = s; } k.setAttribute('slot', own); }
          m.parentNode.insertBefore(k, m);
        });
        m.remove();
      });
      return true;
    }
    var place = slotPlace(c, name), at = place && slotNodes(e, place);
    if (!at) return false;
    // A custom element takes each piece by the slot it is marked for.
    var host = at.box === e && e.querySelector(':scope > template[shadowrootmode]') || e.shadowRoot && at.box === e;
    if (host && name !== 'default') nodes = nodes.map(function (k) { if (k.nodeType !== 1) { var s = document.createElement('span'); s.textContent = k.textContent; k = s; } k.setAttribute('slot', name); return k; });
    at.held[name].forEach(function (k) { k.remove(); });
    nodes.forEach(function (k) { k._inSlot = name; });
    var later = at.split ? at.end : place.names.slice(place.names.indexOf(name) + 1).map(function (n) { return at.held[n][0]; }).filter(Boolean)[0] || at.end;
    nodes.forEach(function (k) { at.box.insertBefore(k, later && later.parentNode === at.box ? later : null); });
    return true;
  }
  // The component one of the choices of a slot names, as its Playground opens.
  function specimenOf(name) {
    var o = COMPONENTS.filter(function (x) { return x.name === name; })[0]; if (!o) return null;
    var st = {}; (o.controls || []).forEach(function (p) { st[p.label] = p.type === 'BOOLEAN' ? !!p.default : (p.default == null ? '' : String(p.default)); });
    return baseElement(o, renderFor(o, st));
  }
  // A component the system defines by id: its rules copied for the class that stands for it in a preview.
  (function idAliasRules() {
    var ids = COMPONENTS.filter(function (c) { return /^#[\w-]+$/.test(c.cls || ''); }).map(function (c) { return c.cls.slice(1); });
    if (!ids.length) return;
    var re = new RegExp('#(' + ids.join('|') + ')(?![\\w-])', 'g'), out = [];
    var walk = function (rules, wrap) { Array.prototype.forEach.call(rules || [], function (r) {
      if (r.selectorText) { if (re.test(r.selectorText)) { re.lastIndex = 0; out.push(wrap(r.selectorText.replace(re, '.cc-id-$1') + '{' + r.style.cssText + '}')); } re.lastIndex = 0; return; }
      if (r.cssRules) walk(r.cssRules, r.conditionText ? function (x) { return wrap('@media ' + r.conditionText + '{' + x + '}'); } : wrap);
    }); };
    Array.prototype.forEach.call(document.styleSheets, function (sh) { try { walk(sh.cssRules, function (x) { return x; }); } catch (e) { /* another origin's sheet */ } });
    if (out.length) { var st = document.createElement('style'); st.textContent = out.join('\n'); document.head.appendChild(st); }
  })();
  // A component hidden at rest until a class shows it (a tooltip's visible class): the class whose own rule makes it
  // seen (opacity 1, visibility visible or a display), so the preview shows it.
  function showClass(c) {
    var base = '.' + clsName(c), found = null;
    var walk = function (rules) { Array.prototype.forEach.call(rules || [], function (r) {
      if (found) return;
      if (r.cssRules && !r.selectorText) { walk(r.cssRules); return; }
      (r.selectorText || '').split(',').forEach(function (sel) {
        var m = sel.trim().split(base + '.'); if (found || m.length !== 2 || m[0] !== '' || !/^[\w-]+$/.test(m[1])) return;
        if (r.style.opacity === '1' || r.style.visibility === 'visible' || (r.style.display && r.style.display !== 'none')) found = m[1];
      });
    }); };
    Array.prototype.forEach.call(document.styleSheets, function (sh) { try { walk(sh.cssRules); } catch (e) { /* another origin's sheet */ } });
    return found;
  }
  (function liveStateRules() {
    var out = [], map = [[':hover', '.cc-is-hover'], [':focus-visible', '.cc-is-focus-visible'], [':focus-within', '.cc-is-focus-within'], [':focus', '.cc-is-focus'], [':active', '.cc-is-active']];
    var walk = function (rules) { Array.prototype.forEach.call(rules || [], function (r) {
      if (r.cssRules && !r.selectorText) { walk(r.cssRules); return; }
      if (!r.selectorText || !/:(hover|focus|active)/.test(r.selectorText)) return;
      // A state inside :not() says "while not hovered": copied onto a class it would hold while hovered too (the owner's,
      // 8 December 2026: a tab's state hidden even under the pointer), so it is left as written.
      if (/:not\([^)]*:(hover|focus|active)/.test(r.selectorText)) return;
      var sel = r.selectorText; map.forEach(function (m) { sel = sel.split(m[0]).join(m[1]); });
      out.push(sel + '{' + r.style.cssText + '}');
    }); };
    Array.prototype.forEach.call(document.styleSheets, function (sh) { try { walk(sh.cssRules); } catch (x) {} });
    var st = document.createElement('style'); st.id = 'cc-live-states'; st.textContent = out.join('\n'); document.head.appendChild(st);
  })();
  // A state the code writes on the component itself as a class of its own (.toast.toast-error): named as the option's
  // place while no instance on a page has it, so it is put on the component, not looked for inside it.
  var ROOT_STATE = {};
  function rootState(e, sel) {
    if (!/^\.[\w-]+$/.test(sel || '') || !e.classList.length) return null;
    var key = e.classList[0] + sel;
    if (!(key in ROOT_STATE)) {
      var name = '\\' + sel, both = Array.prototype.map.call(e.classList, function (k) { return '\\.' + k + name + '(?![\\w-])|' + name + '\\.' + k + '(?![\\w-])'; }).join('|'), re = new RegExp(both), found = false;
      var walk = function (rules) { Array.prototype.forEach.call(rules || [], function (r) { if (found) return; if (r.selectorText && re.test(r.selectorText)) found = true; else if (r.cssRules) walk(r.cssRules); }); };
      Array.prototype.forEach.call(document.styleSheets, function (sh) { try { walk(sh.cssRules); } catch (x) { /* a sheet the page cannot read */ } });
      ROOT_STATE[key] = found;
    }
    return ROOT_STATE[key] ? sel.slice(1) : null;
  }
  function applyEffect(e, effect, on, built) {
    if (!effect) return;
    // A state the page cannot hold by itself (hover, focus, pressed): the system's own rules for it, copied onto a class.
    if (effect.state) e.classList.toggle('cc-is-' + effect.state, on);
    // The part the state is set on (a checkbox's input), else the component itself.
    var own = effect.target && !e.querySelector(effect.target) ? rootState(e, effect.target) : null;
    if (own) e.classList.toggle(own, on);
    var t = own ? e : effect.target ? (e.matches(effect.target) ? e : e.querySelector(effect.target)) : e;
    if (!t) return;
    // A class that names one of the component's own parts is that part, not a state to add to the whole.
    (effect.add || []).forEach(function (k) { if (!effect.target && e.querySelector(clsSel(k))) return; t.classList.toggle(k, on); });
    Object.keys(effect.attrs || {}).forEach(function (a) {
      // A plain box is never disabled: a card its build drew says it by its class alone.
      if (on && built && a === 'disabled' && !(a in t) && t.tagName.indexOf('-') < 0) return;
      if (on) t.setAttribute(a, effect.attrs[a]); else t.removeAttribute(a);
      if (a === 'checked' || a === 'disabled' || a === 'indeterminate') t[a] = on;   // the live state, not only the attribute
    });
    // The state a part is heard in, set with the look (heardOn: the field disabled inside its wrapper).
    (effect.also || []).forEach(function (x) { applyEffect(e, x, on, built); });
  }
  // Whether an option's look is what the component shows now: true or false, or null when the page cannot read it
  // (a live state such as hover, or an option that sets nothing).
  function effectHolds(e, effect) {
    if (!effect || effect.state) return null;
    var t = effect.target ? (e.matches(effect.target) ? e : e.querySelector(effect.target)) : e;
    if (!t) return null;
    var cls = (effect.add || []).filter(function (k) { return effect.target || !e.querySelector(clsSel(k)); }), attrs = Object.keys(effect.attrs || {});
    if (!cls.length && !attrs.length) return null;
    return cls.every(function (k) { return t.classList.contains(k); }) && attrs.every(function (a) {
      return (a === 'checked' || a === 'disabled' || a === 'indeterminate') ? !!t[a] : t.getAttribute(a) === String(effect.attrs[a]);
    });
  }
  function partsOf(e, sel) { try { return sel ? Array.prototype.slice.call(e.querySelectorAll(sel)).filter(function (k) { return !inOther(e, k, sel); }) : []; } catch (x) { return []; } }
  // A part found inside another of the system's components drawn in this one (a group's radios, each a radioButton) is
  // that component's, never this one's, unless its selector names that component: a label guessed for a group's own
  // label once took every radio's label and mark with it.
  var COMP_CLASSES = {}; COMPONENTS.forEach(function (c) { if (c.cls && !/^#/.test(c.cls)) String(c.cls).trim().split(/\s+/).forEach(function (k) { COMP_CLASSES[k] = true; }); });
  function inOther(e, k, sel) {
    for (var a = k.parentElement; a && a !== e; a = a.parentElement) {
      for (var i = 0; i < a.classList.length; i++) { var x = a.classList[i]; if (COMP_CLASSES[x] && !e.classList.contains(x) && sel.indexOf('.' + x) < 0) return true; }
    }
    return false;
  }
  // A selector list searched one selector at a time, in its own order (the first is the best match), not in page order.
  function partsInOrder(e, sel) { return String(sel || '').split(',').reduce(function (acc, one) { return acc.concat(partsOf(e, one.trim()).filter(function (k) { return acc.indexOf(k) < 0; })); }, []); }
  function textLeaf(e, sel, used) {
    if (e.tagName === 'INPUT') return e;
    // The part the prop names, even an empty one (a label the product fills at run time), never the component itself.
    var parts = partsInOrder(e, sel).filter(function (k) { return k !== e && !k.closest('svg') && !(used && used.indexOf(k) >= 0); });
    // The part whose own words they are (a label beside an icon), before a wrapper that only holds it.
    var own = function (k) { return Array.prototype.some.call(k.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); }); };
    var named = parts.find(function (k) { return k.tagName !== 'INPUT' && own(k); }) || parts.find(function (k) { return k.tagName !== 'INPUT' && k.textContent.trim() && !k.children.length; }) ||
      parts.find(function (k) { return k.tagName === 'INPUT' || !k.children.length; }) || parts.find(function (k) { return k.tagName !== 'INPUT' && k.textContent.trim(); });
    if (named) return named;
    var leaf = e;
    while (leaf.firstElementChild) { var next = Array.prototype.find.call(leaf.children, function (k) { return k.tagName.toLowerCase() !== 'svg' && k.textContent.trim() && !(used && used.some(function (u) { return u === k || k.contains(u); })); }); if (!next) break; leaf = next; }
    return leaf;
  }
  // Writes a text prop without wiping what else the element holds (an icon beside the words).
  // Writes a text prop without wiping what else the element holds (an icon beside the words), and never adds loose
  // text to an element that has none: its part, when a show prop draws it, carries the text.
  // The innermost element whose own words are these (the label its build drew), or null.
  // Every element under a root, those in the shadow roots its components draw into too, attached yet or still a template.
  function deepAll(root) {
    var out = [];
    (function walk(n) { Array.prototype.forEach.call(n.children || [], function (k) { out.push(k); if (k.shadowRoot) walk(k.shadowRoot); if (k.tagName === 'TEMPLATE' && k.hasAttribute('shadowrootmode')) walk(k.content); walk(k); }); })({ children: [root] });
    return out;
  }
  // A copy of a drawing with everything it draws: cloneNode leaves each shadow root behind, and with it all that a
  // component drawing in one shows. Each root is copied too, its own stylesheets with it.
  function deepCopy(el) {
    var copy = el.cloneNode(true);
    (function pair(a, b) {
      if (a.shadowRoot && !b.shadowRoot) try {
        var sr = b.attachShadow({ mode: 'open' });
        Array.prototype.forEach.call(a.shadowRoot.childNodes, function (n) { sr.appendChild(n.cloneNode(true)); });
        if (a.shadowRoot.adoptedStyleSheets && a.shadowRoot.adoptedStyleSheets.length) sr.adoptedStyleSheets = a.shadowRoot.adoptedStyleSheets;
        Array.prototype.forEach.call(a.shadowRoot.children, function (n, i) { pair(n, sr.children[i]); });
      } catch (e) { /* the element takes no shadow root */ }
      Array.prototype.forEach.call(a.children, function (n, i) { if (b.children[i]) pair(n, b.children[i]); });
    })(el, copy);
    return copy;
  }
  // The elements drawn inside one, as the screen has them: a shadow root's in place of the tag's own, and each slot
  // giving way to what is put in it. drawnUp is the way back, and drawnHolds asks whether one is drawn inside another.
  function drawnKids(n) {
    var out = [];
    Array.prototype.forEach.call((n.shadowRoot || n).children, function add(k) {
      if (/^(STYLE|SCRIPT|TEMPLATE|LINK)$/.test(k.tagName)) return;
      if (k.tagName !== 'SLOT') { out.push(k); return; }
      var put = k.assignedElements ? k.assignedElements() : []; Array.prototype.forEach.call(put.length ? put : k.children, add);
    });
    return out;
  }
  function drawnUp(n) { var p = n.assignedSlot || n.parentNode; while (p && (p.tagName === 'SLOT' || p.nodeType === 11)) p = p.nodeType === 11 ? p.host : p.assignedSlot || p.parentNode; return p || null; }
  function drawnHolds(a, b) { while (b && b !== a) b = drawnUp(b); return !!b; }
  // Those with a box of their own: one laid out as its contents (display: contents) gives way to them.
  function drawnParts(n) { return drawnKids(n).reduce(function (l, k) { return l.concat(getComputedStyle(k).display === 'contents' ? drawnParts(k) : [k]); }, []); }
  // Where a drawing is: its box, or round all it draws when it has none of its own.
  function drawnBox(n) {
    var r = n.getBoundingClientRect(); if (r.width || r.height || getComputedStyle(n).display !== 'contents') return r;
    var bs = drawnParts(n).map(drawnBox).filter(function (b) { return b.width || b.height; }); if (!bs.length) return r;
    var at = function (f, k) { return Math[f].apply(null, bs.map(function (b) { return b[k]; })); }, l = at('min', 'left'), t = at('min', 'top');
    return new DOMRect(l, t, at('max', 'right') - l, at('max', 'bottom') - t);
  }
  // The words one shows, those in its shadow root and its slots too.
  function shownWords(n) {
    if (n.nodeType === 3) return n.nodeValue; if (n.nodeType === 1 && /^(STYLE|SCRIPT|TEMPLATE)$/.test(n.tagName)) return '';
    var put = n.tagName === 'SLOT' && n.assignedNodes ? n.assignedNodes() : []; return Array.prototype.map.call(put.length ? put : (n.shadowRoot || n).childNodes, shownWords).join('');
  }
  function deepHolds(root, k) { while (k && k !== root) k = k.parentNode || k.host; return !!k; }
  // Words that are a name or a hint and never text on the screen (aria-label, placeholder): the attributes that hold them.
  var SAID_ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
  function saidAt(root, words) {
    var out = [];
    if (words) deepAll(root).forEach(function (k) { SAID_ATTRS.forEach(function (a) { if (k.getAttribute(a) === words) out.push([k, a]); }); });
    return out;
  }
  function wordsAt(root, words) {
    var hit = null;
    deepAll(root).filter(function (k) { return !/^(STYLE|SCRIPT|TEMPLATE)$/.test(k.tagName); }).forEach(function (k) { if (!hit || hit.contains(k)) { if ((k.textContent || '').trim() === words.trim() && words.trim()) hit = k; } });
    return hit;
  }
  // Where a component its own build drew shows a text prop's default words: the element they are in, or the field whose
  // placeholder or value they are. null: a guess by the prop's name may be tried; false: the code has the prop and its
  // drawing shows none of it (a value while the field is empty), so nothing of it is written on another part's words.
  function drawnText(c, e, p) {
    if (!c.built || !p.prop || p.default == null || p.default === '') return null;
    var words = String(p.default), field = deepAll(e).filter(function (k) { return /^(INPUT|TEXTAREA)$/.test(k.tagName); }).find(function (k) { return k.getAttribute('placeholder') === words || k.getAttribute('value') === words; });
    return (/placeholder|value/i.test(p.prop) && field) || wordsAt(e, words) || field || (p.prop === p.label ? null : false);
  }
  function setText(el, v) {
    if (!el.children.length) { el.textContent = v; return; }
    var node = Array.prototype.find.call(el.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
    if (node) node.textContent = v;
  }
  // Whether the team's Storybook can draw here: a page opened straight from its file has a browser that runs none of a
  // Storybook kept beside it (its scripts are modules, which no file may load), so the page's own drawing shows instead.
  function storyCanRun(base, page) {
    if (!base) return false;
    try { return new URL(base, page).protocol !== 'file:'; } catch (e) { return true; }
  }
  function hasPart(c, sel) { var e = baseElement(c); return partsOf(e, sel).some(function (k) { return k !== e; }); }
  // A button or link on the page is the system's own text button (DATA.ui.button, read from its markup), its label in the
  // button's own label part. With none in the system, a plain link or button the browser draws: never one of the page's.
  // The system's own scripts lay out what they place (a sliding pill) on a resize: told after the page changes a control.
  var nudgeQueued = false;
  function nudge() { if (nudgeQueued) return; nudgeQueued = true; requestAnimationFrame(function () { nudgeQueued = false; try { window.dispatchEvent(new Event('resize')); } catch (e) {} }); }
  // icon: one of the system's icons after the words (a link that opens elsewhere).
  // lead: a mark of the page's own before the words (Figma, Code).
  function sysButton(tag, label, attrs, plainClass, icon, lead) {
    var b = DATA.ui && DATA.ui.button, ic = icon ? '<svg class="cc-link-icon" aria-hidden="true"><use href="#' + esc(icon) + '"/></svg>' : '';
    if (lead) label = { lead: lead, text: label };
    // With none, the page's default button (cc-btn): every such action looks the same, as a button.
    var words = label && label.lead ? label.lead + esc(label.text) : esc(label);
    if (!b) return '<' + tag + ' class="' + (plainClass ? plainClass + ' ' : '') + 'cc-btn"' + (tag === 'button' ? ' type="button"' : '') + (attrs || '') + '>' + words + ic + '</' + tag + '>';
    var text = b.label ? '<' + b.label.tag + (b.label.cls ? ' class="' + esc(b.label.cls) + '"' : '') + '>' + words + '</' + b.label.tag + '>' : words;
    return '<' + tag + ' class="' + esc(b.cls) + '"' + (tag === 'button' ? ' type="button"' : '') + (attrs || '') + '>' + text + ic + '</' + tag + '>';
  }
  // The mark a control that opens a list wears (the page's selects, a menu button): one drawing, wherever it is.
  function listMark() { return DD_MARK; }   // the one arrow (00-start.js), never a list of its own
  // A button that opens a menu of actions (New theme's starts, the Tokens page's downloads): the page's button, a list
  // of the page's options under it, each with its icon, and the keys a menu takes (arrows, Home, End, Enter, Escape).
  // o: { id, label, aria, lead (a mark before the words), cls (the wrapper's), btnCls, menuCls, itemCls,
  //      head: [what it is about, its name] over the options, so each menu says what it acts on,
  //      items: [{ key, tone (danger: what removes, under a line of its own), label, sub (a quieter line under it, as a table's status cell has), off (why it cannot be chosen now, in the place of sub), icon, title, fold (the group it is in: { name, icon, now, in: the group that one is in }): one row that slides the menu to a panel of the group's own, in place of the list, with its way back at the top }],
  //      or a function that gives them, read each time it opens, current() → key, onChoose(key, button) } → the wrapper
  function menuButton(o) {
    var wrap = document.createElement('div'); wrap.className = 'cc-dd cc-menu-dd' + (o.cls ? ' ' + o.cls : '');
    var aria = o.aria || o.label || '';
    wrap.innerHTML = sysButton('button', o.label || '', ' data-menu-open aria-label="' + esc(aria) + '" title="' + esc(aria) + '" aria-haspopup="menu" aria-expanded="false" aria-controls="' + esc(o.id) + '"', o.btnCls || null, null, o.lead || null) +
      '<div class="cc-select-list cc-menu' + (o.menuCls ? ' ' + o.menuCls : '') + '" id="' + esc(o.id) + '" role="menu" aria-label="' + esc(aria) + '" tabindex="-1" hidden>' +
      '</div>';
    var its0 = function () { return typeof o.items === 'function' ? o.items() : o.items; };
    var head0 = o.head ? '<div class="cc-menu-head" role="presentation"><small>' + esc(o.head[0]) + '</small>' + (o.head[1] ? '<b>' + esc(o.head[1]) + '</b>' : '') + '</div>' : '';
    // Each group's own place: its name after those it is in, '' the menu's first list.
    var pathOf = function (f) { return f ? (f.in ? pathOf(f.in) + ' / ' : '') + f.name : ''; };
    var rows = function () {
      var made = {}, n = 0, backs = '';
      var inOf = function (at) { return at ? ' data-in="' + esc(at) + '" hidden' : ''; };
      var group = function (f) {
        var k = pathOf(f), up = pathOf(f.in), out = ''; if (made[k]) return ''; made[k] = true; if (f.in) out = group(f.in);
        backs += '<div class="cc-menu-head cc-menu-back" role="menuitem" tabindex="-1" id="' + esc(o.id) + '-b' + n + '" data-back="' + esc(up) + '" data-in="' + esc(k) + '" aria-label="' + esc('Back from ' + f.name) + '" title="Back" hidden>' + BACK_MARK + '<span><small>' + esc(f.in ? f.in.name : o.head ? o.head[1] || o.head[0] : aria) + '</small><b>' + esc(f.name) + '</b></span></div>';
        return out + '<div class="cc-dd-option cc-menu-item cc-menu-fold" role="menuitem" tabindex="-1" id="' + esc(o.id) + '-f' + (n++) + '" aria-haspopup="menu" data-fold="' + esc(k) + '"' + inOf(up) + '>' + (f.icon || '') + '<span>' + esc(f.name) + '</span>' + (f.now ? '<span class="cc-menu-now">' + esc(f.now) + '</span>' : '') + DD_MARK + '</div>';
      };
      // What removes stands apart from what is over it in the same panel, a line from edge to edge between them.
      var its = its0(), apart = function (x, i) {
        var p = pathOf(x.fold), over = its.slice(0, i).filter(function (y) { var q = pathOf(y.fold); return q === p || !p || q.indexOf(p + ' / ') === 0; }), last = over[over.length - 1];
        return x.tone === 'danger' && last && !(last.tone === 'danger' && pathOf(last.fold) === p) ? '<div class="cc-menu-line" role="separator"' + inOf(p) + '></div>' : '';
      };
      var list = its.map(function (x, i) { return (x.fold ? group(x.fold) : '') + apart(x, i) + '<div class="cc-dd-option cc-menu-item' + (o.itemCls ? ' ' + o.itemCls : '') + (x.tone ? ' is-' + x.tone : '') + '" role="menuitem"' + (x.off ? ' aria-disabled="true"' : '') + ' tabindex="-1" id="' + esc(o.id) + '-' + i + '" data-key="' + esc(x.key) + '"' + inOf(pathOf(x.fold)) + (x.title ? ' title="' + esc(x.title) + '"' : '') + '>' + (x.icon || '') + (x.off ? '<span class="cc-menu-text"><span class="pg-par-status">' + esc(x.label) + '</span><span class="cc-menu-off">' + esc(x.off) + '</span></span>' : x.sub ? '<span class="cc-menu-text"><span class="pg-par-status">' + esc(x.label) + '</span><span class="pg-par-val">' + esc(x.sub) + '</span></span>' : '<span>' + esc(x.label) + '</span>') + '</div>'; }).join('');
      return head0 + backs + list;
    };
    var btn = wrap.querySelector('[data-menu-open]'), menu = wrap.querySelector('[role="menu"]'), at = 0;
    menu.innerHTML = rows();
    if (!o.label && !o.btnCls) btn.classList.add('cc-icon-only');   // no words: the shared square button, its icon alone, its name said on pointing (Export: the owner's, 9 December 2026)
    var items = function () { return Array.prototype.slice.call(menu.querySelectorAll('[role="menuitem"]:not([hidden])')); };
    // A group's row pressed: the menu slides to the group's own panel, and back the other way. It keeps its width and the
    // side of its button it opened on, and only its height follows what it holds.
    var panel = '', side = null, settle = null;
    var goTo = function (k, back) {
      var h0 = menu.offsetHeight, from = panel; panel = k;
      Array.prototype.forEach.call(menu.children, function (x) { x.hidden = (x.getAttribute('data-in') || '') !== k; });
      menu.setAttribute('aria-label', k ? k.split(' / ').pop() : aria); menu.scrollTop = 0; menu.focus({ preventScroll: true });   // the row pressed held the focus and is put away with its list, so the keys would go to the page
      clearTimeout(settle); menu.style.height = ''; if (o.over) place();
      var h1 = menu.offsetHeight; menu.classList.remove('is-in', 'is-back'); menu.style.height = h0 + 'px'; void menu.offsetHeight;
      menu.classList.add(back ? 'is-back' : 'is-in'); menu.style.height = h1 + 'px';
      settle = setTimeout(function () { menu.classList.remove('is-in', 'is-back'); menu.style.height = ''; }, 420);
      var its = items(); if (byKeys()) mark(back ? Math.max(0, its.map(function (x) { return x.getAttribute('data-fold'); }).indexOf(from)) : 1); else none(back ? -1 : 0);   // with the keys, in: its first choice, the way back over it. Back: the row it came from
    };
    var goBack = function () { var b = menu.querySelector('[data-back]:not([hidden])'); if (b) goTo(b.getAttribute('data-back'), true); return !!b; };
    // None marked, as a menu opened with the pointer starts: the keys go on from the one after i, so from the first.
    var none = function (i) { at = i; Array.prototype.forEach.call(menu.querySelectorAll('.is-active'), function (x) { x.classList.remove('is-active'); }); menu.removeAttribute('aria-activedescendant'); };
    var mark = function (i, pointed) { var its = items(); at = (i + its.length) % its.length; Array.prototype.forEach.call(menu.querySelectorAll('.is-active'), function (x) { x.classList.remove('is-active'); }); its[at].classList.add('is-active'); menu.setAttribute('aria-activedescendant', its[at].id); if (!pointed) keepInView(menu, its[at]); };
    var outside = function (e) { if (!wrap.contains(e.target)) shut(false); };
    // over: shown over everything (the top layer) and placed by its button, for a menu in a tile or a table that cuts what
    // comes out of it. It closes when the page scrolls under it, which is its button leaving its
    // place: another part of the page scrolling, or a scroll from before it was opened, leaves it open.
    var stood = '', stands = function () { var r = btn.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top); };
    var moved = function (e) { if (!menu.contains(e.target) && stands() !== stood) shut(false); };
    var place = function () {
      if (!menu.popover && menu.showPopover) menu.popover = 'manual'; if (menu.showPopover && !menu.matches(':popover-open')) menu.showPopover();
      menu.style.maxHeight = ''; stood = stands(); var r = btn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight, gap = 4, under = innerHeight - r.bottom - 2 * gap, over = r.top - 2 * gap, below = side = side == null ? h <= under || under >= over : side;
      menu.style.left = Math.max(gap, Math.min(r.right - w, innerWidth - w - gap)) + 'px';
      menu.style.top = below ? r.bottom + gap + 'px' : 'auto'; menu.style.bottom = below ? 'auto' : innerHeight - r.top + gap + 'px';
      menu.style.maxHeight = (below ? under : over) + 'px';   // a group's panel taller than the list grows into the room there is, the menu staying where it is
    };
    if (o.over) menu.classList.add('cc-menu--over');
    var shut = function (back) { if (o.over && !menu.hidden) { if (menu.popover) menu.hidePopover(); removeEventListener('scroll', moved, true); removeEventListener('resize', place); } menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); if (back) btn.focus(); };
    var show = function () {
      menu.innerHTML = rows(); panel = ''; side = null; clearTimeout(settle); menu.style.minWidth = menu.style.height = ''; menu.classList.remove('is-in', 'is-back'); menu.setAttribute('aria-label', aria);   // each time from its first list
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
      // As wide as its widest panel from the start, so its width never changes as it slides.
      if (menu.querySelector('[data-fold]')) { var off = Array.prototype.filter.call(menu.children, function (x) { return x.hidden; }); if (o.over && menu.showPopover) place(); off.forEach(function (x) { x.hidden = false; }); var wide = menu.getBoundingClientRect().width; off.forEach(function (x) { x.hidden = true; }); menu.style.minWidth = Math.ceil(wide) + 'px'; side = null; }
      if (o.over) { place(); addEventListener('scroll', moved, true); addEventListener('resize', place); }
      var now = o.current ? o.current() : null, cur = o.current ? items().map(function (x) { return x.getAttribute('data-key'); }).indexOf(now) : 0;
      Array.prototype.forEach.call(menu.querySelectorAll('[data-key]'), function (x) { if (o.current && x.getAttribute('data-key') === now) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });   // the chosen one checked (04-modes css)
      if ((o.current && cur >= 0) || byKeys()) mark(Math.max(0, cur)); else none(-1); menu.focus({ preventScroll: true }); document.addEventListener('mousedown', outside, true);
    };
    var choose = function (i) { var x = items()[i]; if (!x || x.getAttribute('aria-disabled') === 'true') return; var k = x.getAttribute('data-key'); if (x.hasAttribute('data-fold')) { goTo(x.getAttribute('data-fold')); return; } if (x.hasAttribute('data-back')) { goBack(); return; } shut(false); o.onChoose(k, btn); };
    btn.addEventListener('click', function () { if (menu.hidden) show(); else shut(true); });
    menu.addEventListener('click', function (e) { var x = e.target.closest('[role="menuitem"]'); if (x) choose(items().indexOf(x)); });
    menu.addEventListener('mousemove', function (e) { var x = e.target.closest('[role="menuitem"]'); if (x) mark(items().indexOf(x), true); });
    menu.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(at + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark(at < 0 ? -1 : at - 1); }
      else if (e.key === 'Home') { e.preventDefault(); mark(0); }
      else if (e.key === 'End') { e.preventDefault(); mark(items().length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(at); }
      else if (e.key === 'ArrowRight' && items()[at] && items()[at].hasAttribute('data-fold')) { e.preventDefault(); choose(at); }
      else if (e.key === 'ArrowLeft') { if (goBack()) e.preventDefault(); }
      else if (e.key === 'Escape') { e.preventDefault(); if (!goBack()) shut(true); }   // one step at a time: out of the group, then out of the menu
      else if (e.key === 'Tab') shut(false);
    });
    return wrap;
  }
  // The system's icon for a link that opens elsewhere: one named for it, else an arrow.
  var LINK_ICON = (DATA.icons || []).find(function (i) { return /external|open|launch|link/i.test(i); }) || (DATA.icons || []).find(function (i) { return /arrow-?(up-)?right|arrow/i.test(i); }) || null;
  // Where the component is used: each product by its full name, linked when the config gives its page.
  function usageBadges(c) {
    var u = (c.usage || []).map(function (k) { return typeof k === 'string' ? { key: k, name: k } : k; });
    if (!u.length) return '';
    return '<span class="pg-usage-label">Used in</span>' + u.map(function (k) {
      return k.href ? sysButton('a', k.name, ' href="' + esc(k.href) + '" target="_blank" rel="noopener"', 'pg-usage-name') : '<span class="pg-usage-name">' + esc(k.name) + '</span>';
    }).join('');
  }
  // The tokens behind what is drawn, each as the Tokens page shows a token it points at (the owner's, 1 December 2026):
  // its chip, a colour's swatch in it, its exported name, and the value beside it; the chip opens the token's panel.
  function tokChip(v, rest) {
    var hex = (rest.match(/#[0-9a-f]{3,8}\b/i) || [])[0], name = window.CC_TK ? window.CC_TK.name(v) : v;
    return '<button type="button" class="cc-btn cc-btn--s cc-tk-alias" data-tk-var="' + esc(v) + '" title="' + esc(v) + '">' + (hex ? '<span class="cc-token-swatch" style="background:' + esc(hex) + '"></span>' : '') + '<span class="cc-link-words">' + esc(name) + '</span>' + (window.CC_TK && window.CC_TK.go ? window.CC_TK.go() : '') + '</button>';   // the Tokens page's arrow: it opens
  }
  // A value as the Tokens page writes it: every token in it a pill that opens its panel, its own value after it in grey,
  // any other words (a style's name, its sizes) as they are (the owner's, 1 December 2026: a text style's several
  // tokens were left as plain links).
  function tokValueHTML(text) {
    var parts = String(text || '').trim().split(/\s*\u00b7\s*/), out = [], isVar = function (x) { return /^--[\w-]+$/.test(x); };
    if (!parts.some(isVar)) return linkVars(text);
    for (var k = 0; k < parts.length; k++) {
      if (isVar(parts[k])) { var val = parts[k + 1] && !isVar(parts[k + 1]) && /^(#[0-9a-f]{3,8}|-?[\d.]+(px|rem|em|ms|s|%)?|rgba?\(.*\))$/i.test(parts[k + 1]) ? parts[++k] : ''; out.push('<span class="cc-pg-tok">' + tokChip(parts[k - (val ? 1 : 0)], val) + (val ? '<span class="cc-pg-tok-val">' + esc(val) + '</span>' : '') + '</span>'); }
      else out.push('<span class="cc-pg-tok-txt">' + esc(parts[k]) + '</span>');
    }
    return '<span class="cc-pg-toks">' + out.join('') + '</span>';
  }
  function rowsHTML(rows) { return rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + tokValueHTML(r[1]) + '</td></tr>'; }).join(''); }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-tk-var]'); if (!b || !window.CC_TK) return; if (window.CC_TK.open(b.getAttribute('data-tk-var'), b)) e.preventDefault(); });


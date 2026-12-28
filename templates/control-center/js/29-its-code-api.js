  // ── Its code API: the props (a * on each one the code says must be given), the events it sends, its slots and the CSS
  // properties a page may set on it, each with what the code says it is for ─────────
  // What the code says of one of them: its first sentence, the rest behind More. Its marks are drawn, never printed: words
  // between backticks as code, bold ones bold, and a list (- **small** …) as a list.
  function apiSays(text) {
    var t = String(text || '').trim(); if (!t) return '';
    var parts = t.split(/\s+[-*]\s+(?=\*\*|`)/), lead = parts[0], items = parts.slice(1), cut = lead.length;
    if (lead.length > 180) {
      var ends = /[.!?](?=\s)/g, m;
      // Never cut inside a mark, nor after an abbreviation's few letters.
      while ((m = ends.exec(lead))) { var at = m.index + 1, before = lead.slice(0, at); if (at >= 40 && (before.match(/`/g) || []).length % 2 === 0 && (before.match(/\*\*/g) || []).length % 2 === 0 && !/\b(?:e\.g|i\.e|etc|vs)\.$/.test(before)) { cut = at; break; } }
    }
    var rest = lead.slice(cut), more = rest.trim() || items.length;
    return '<div class="pg-par-val pg-api-says">' + apiMarked(lead.slice(0, cut)) + (rest.trim() ? '<span hidden>' + apiMarked(rest) + '</span>' : '') +
      (items.length ? '<ul hidden>' + items.map(function (x) { return '<li>' + apiMarked(x) + '</li>'; }).join('') + '</ul>' : '') +
      (more ? ' <button type="button" class="cc-btn cc-btn--s cc-btn--table" data-pills-more>More</button>' : '') + '</div>';
  }
  function apiMarked(x) { return esc(x).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s.,;:)]|$)/g, '$1<em>$2</em>'); }
  function apiHTML(c) {
    var api = c.api; if (!api) return '';
    var req = (api.props || []).some(function (p) { return p.required; });
    var props = (api.props || []).map(function (p) {
      var what = p.values ? namePills(p.values) : esc(p.type || '');
      var def = p.default != null ? esc('default ' + p.default) : '';
      // How a page writes it where that is not its own name, or that only a script can set it.
      var written = p.attr === false ? 'Set in a script, not in HTML' : p.attr && p.attr !== p.name.toLowerCase() ? 'In HTML: ' + p.attr : '';
      return '<tr><td>' + esc(p.name) + (p.required ? '<span class="pg-req" aria-hidden="true"> *</span><span class="cc-hidden-text"> (required)</span>' : '') + '</td><td>' + ([what, def].filter(Boolean).join(esc('  ·  ')) || '-') + (written ? '<span class="pg-par-val pg-api-says">' + esc(written) + '</span>' : '') + apiSays(p.description) + '</td></tr>';
    }).join('');
    var box = function (head, body, legend, wide) { return '<div class="pg-inspect' + (wide ? ' pg-api-wide' : '') + '"><div class="pg-inspect-head">' + head + '</div><table>' + body + '</table>' + (legend || '') + '</div>'; };
    var says = api.says || {};
    var list = function (xs, words) { return xs.map(function (x) { var t = (words || {})[x]; return '<tr><td>' + esc(x) + '</td>' + (t ? '<td>' + apiSays(t) + '</td>' : words && Object.keys(words).length ? '<td>-</td>' : '') + '</tr>'; }).join(''); };
    var css = (api.cssProps || []).map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td>' + ([x.default ? esc('default ' + x.default) : '', apiSays(x.description)].filter(Boolean).join('') || '-') + '</td></tr>'; }).join('');
    return '<div class="pg-doc"><h3>API</h3><div class="pg-inspect-grid">' +
      (props ? box('Props', props, req ? '<div class="pg-legend"><span aria-hidden="true">* </span>Must be given</div>' : '', true) : '') +
      ((api.events || []).length ? box('Events', list(api.events, says.events)) : '') +
      ((api.slots || []).length ? box('Slots', list(api.slots, says.slots)) : '') +
      (css ? box('CSS properties', css, '', true) : '') +
      '</div><p class="pg-selector">Read from <code>' + esc(api.file) + '</code></p></div>';
  }
  // ── What the team wrote in its Storybook: the component's description, each story as a worked example with the args it
  // is drawn with, and each place Storybook and the code or Figma disagree, each side's value named. Read from the
  // story file, as the team wrote it (its contract's Storybook part).
  // Each place a component's Storybook and its code or Figma disagree, one list item each, each side's value named. On its
  // Code area and in its Documentation, where the disagreement is a task.
  function storybookDiffers(sb) {
    var val = function (v) { return '<code class="cc-name">' + esc(String(v)) + '</code>'; };
    return ((sb && sb.differs) || []).map(function (d) {
      var other = [d.code != null ? 'the code says ' + val(d.code) : '', d.figma != null ? 'Figma says ' + val(d.figma) : ''].filter(Boolean).join(' and ');
      return '<li>' + val(d.prop) + ', ' + esc(d.what) + '. Storybook says ' + val(d.storybook) + (other ? ', and ' + other : '') + '.</li>';
    }).join('');
  }
  function storybookHTML(c) {
    var sb = c.storybookDocs; if (!sb) return '';
    var val = function (v) { return '<code class="cc-name">' + esc(String(v)) + '</code>'; };
    var rows = (sb.examples || []).map(function (e) {
      var args = Object.keys(e.args || {}).map(function (k) { return esc(k) + ' ' + val(e.args[k]); }).join(esc('  ·  '));
      return '<tr><td>' + esc(e.name) + '</td><td>' + (args || esc('its defaults')) + '</td></tr>';
    }).join('');
    var differs = storybookDiffers(sb);
    return '<div class="pg-doc pg-storybook"><h3>Storybook</h3>' + (sb.description ? '<p>' + apiMarked(sb.description) + '</p>' : '') +
      (rows ? '<div class="pg-inspect"><div class="pg-inspect-head">Its stories</div><table>' + rows + '</table></div>' : '') +
      (differs ? '<p>Where Storybook and the code or Figma disagree:</p><ul class="pg-storybook-differs">' + differs + '</ul>' : '') +
      (sb.from ? '<p class="pg-selector">Read from <code>' + esc(sb.from) + '</code></p>' : '') + '</div>';
  }

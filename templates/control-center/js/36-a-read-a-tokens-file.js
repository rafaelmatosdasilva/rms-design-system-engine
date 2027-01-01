// A tokens file a person chose, read in the page: CC.fileTokens, for New theme (36-theme-editor.js). The files stay on the
// person's computer. What a file says is read by the engine's own code (lib/theme-from-file.mjs), which the page loads with
// what writes its exports (token-maker.mjs), so a file is read by the rules it was written by.
//   CC.fileTokens.texts(files)         → a promise of { files: [{ path, text }], refused: [name] }, a .zip as the files in it
//   CC.fileTokens.sent                 → a promise of { name, text }: what the engine read from Figma and opened this page
//                                        with (lib/theme-open.mjs), in the address; absent when it was opened as usual
//   CC.fileTokens.reader()             → a promise of readTheme, null when the page cannot load it
// Absent when the page has no tokens of its own to match.
(function () {
  var CC = window.CC; if (!CC || !CC.tokenReader || typeof Promise === 'undefined' || typeof TextDecoder === 'undefined') return;
  var TOKENS = /\.(json|css|scss)$/i, MOST = 20 * 1024 * 1024, FILES = 200;
  var bytesOf = function (stream) { return new Response(stream).arrayBuffer().then(function (b) { return new Uint8Array(b); }); };
  // The files of a .zip, by its own list at its end: each as it is, or deflated, which the browser opens itself.
  var unzip = function (b) {
    var v = new DataView(b.buffer, b.byteOffset, b.byteLength), end = -1, out = [], td = new TextDecoder(), total = 0;
    for (var i = b.length - 22; i >= 0 && i > b.length - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) return Promise.reject(new Error('not a zip'));
    for (var n = v.getUint16(end + 10, true), at = v.getUint32(end + 16, true); n-- && out.length < FILES;) {
      if (v.getUint32(at, true) !== 0x02014b50) break;
      var how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), real = v.getUint32(at + 24, true), nl = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true), name = td.decode(b.subarray(at + 46, at + 46 + nl));
      at += 46 + nl + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
      if (!TOKENS.test(name) || /(^|\/)(__MACOSX\/|\.)/.test(name) || (how !== 0 && how !== 8) || (total += real) > MOST) continue;
      var s = from + 30 + v.getUint16(from + 26, true) + v.getUint16(from + 28, true); out.push({ name: name, how: how, data: b.subarray(s, s + size) });
    }
    return Promise.all(out.map(function (f) { return (f.how ? bytesOf(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))) : Promise.resolve(f.data)).then(function (d) { return { path: f.name, text: td.decode(d) }; }); }));
  };
  // Held to what a file is held to, and taken out of the address, so a page loaded again opens as usual.
  var sent = (window.__ccThemeRead || (/[?&]theme-read=([\w-]+)/.exec(location.hash) || [])[1]), sentText = sent && function () {
    var raw = atob(sent.replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
    return bytesOf(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).then(function (d) { if (d.length > MOST) throw new Error('too much'); var x = JSON.parse(new TextDecoder().decode(d)); return { name: String(x.name || 'Figma').slice(0, 60), text: JSON.stringify(x.tokens) }; });
  };
  if (sent) { try { history.replaceState(null, '', '#themes'); } catch (e) { /* kept in the address */ } }
  CC.fileTokens = {
    sent: sent ? Promise.resolve().then(sentText) : null,
    texts: function (list) {
      var refused = [];
      return Promise.all(Array.prototype.map.call(list, function (f) {
        var no = function () { refused.push(f.name); return []; };
        if (f.size > MOST || !(TOKENS.test(f.name) || /\.zip$/i.test(f.name))) return no();
        return f.arrayBuffer().then(function (buf) { var b = new Uint8Array(buf); return /\.zip$/i.test(f.name) ? unzip(b).then(function (x) { return x.length ? x : no(); }) : [{ path: f.name, text: new TextDecoder().decode(b) }]; }).catch(no);
      })).then(function (all) { return { files: [].concat.apply([], all), refused: refused }; });
    },
    reader: function () { return new Promise(function (ok) { CC.tokenReader(ok); }); }
  };
})();

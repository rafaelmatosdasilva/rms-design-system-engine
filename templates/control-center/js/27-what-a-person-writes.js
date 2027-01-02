  // ── What a person writes here, kept as files in a folder they picked ──
  // The page has no server. What a person makes or writes on it is saved as one small file each, in a folder of their
  // computer they pick once: the browser remembers the folder (never its path, which a page is not told) and asks them
  // again when it has to. One implementation, for the theme editor's themes (36-theme-editor.js) and for what goes into
  // the project, which the engine reads on its next run (written.mjs). Nothing is written before the person picks a
  // folder, and nothing outside it. Where the browser cannot write to a folder, the same file is downloaded.
  var FOLDER_MARK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12.5v-9h4l1.5 2H14v7z"/></svg>';
  // The name a person has on their own computer, said only where the page is opened there, never on a published one.
  function localAuthor(me) { return me && (location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) ? me : null; }
  // place: { key (what the browser remembers the folder under), pick (the picker's own id), title, html (what is asked),
  // named (the one name the folder may have, none for any) }
  // → { can(), open(asks) → the folder or null, save(file, text, from) → { how: 'saved' | 'downloaded' | 'cancelled', folder }, write, remove }
  function savedFolder(place) {
    var can = function () { return typeof window.showDirectoryPicker === 'function'; };
    // The store the theme editor always kept its folders in, so a folder picked before is still the one in use.
    var kept = function (put) {
      return new Promise(function (ok, no) {
        if (!window.indexedDB) return no();
        var r = indexedDB.open('cc-ts-folder', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('h'); };
        r.onerror = no;
        r.onsuccess = function () { var st = r.result.transaction('h', put ? 'readwrite' : 'readonly').objectStore('h'), q = put ? st.put(put, place.key) : st.get(place.key); q.onsuccess = function () { ok(q.result); r.result.close(); }; q.onerror = no; };
      });
    };
    // why: what went wrong with the folder before, said as the question's title.
    var ask = function (why, from) {
      return new Promise(function (ok) {
        askDialog({
          title: why || place.title, html: place.html, yes: 'Choose folder', icon: FOLDER_MARK,
          no: 'Download instead', refused: function () { ok('download'); }, left: function () { ok(null); },
          then: function () {
            new Promise(function (go) { go(window.showDirectoryPicker({ id: place.pick, mode: 'readwrite' })); }).then(function (h) {
              if (place.named && h.name !== place.named) return ask('You chose ' + h.name, from).then(ok);
              kept(h).catch(function () { /* asked again next time */ }); ok(h);
            }).catch(function (e) { if (e && e.name === 'AbortError') ok(null); else ask('This browser did not open the folder', from).then(ok); });
          }
        }, from);
      });
    };
    // The folder picked before, while the browser still lets the page write there. asks: the person can be asked now.
    var open = function (asks, from) {
      if (!can()) return Promise.resolve(asks ? 'download' : null);
      return kept().catch(function () { return null; }).then(function (h) {
        if (!h) return asks ? ask('', from) : null;
        return h.queryPermission({ mode: 'readwrite' }).then(function (p) { return p === 'granted' || !asks ? p : h.requestPermission({ mode: 'readwrite' }); })
          .then(function (p) { return p === 'granted' ? h : asks ? ask('The page was not allowed to write in the folder', from) : null; }, function () { return asks ? ask('The folder could not be opened', from) : null; });
      });
    };
    // Written whole or not at all: the browser puts the file in place only once it is closed.
    var write = function (h, file, text) {
      return h.getFileHandle(file, { create: true }).then(function (fh) { return fh.createWritable(); }).then(function (w) {
        return w.write(text).then(function () { return w.close(); }).catch(function (e) { return Promise.resolve(w.abort && w.abort()).catch(function () {}).then(function () { throw e; }); });
      });
    };
    var save = function (file, text, from) {
      var into = function (h) {
        if (h === 'download') { saveFile(file, 'application/json', text); return { how: 'downloaded' }; }
        if (!h) return { how: 'cancelled' };
        return write(h, file, text).then(function () { return { how: 'saved', folder: h }; }, function () { return ask('The file could not be saved in ' + h.name, from).then(into); });
      };
      return open(true, from).then(into);
    };
    return { can: can, open: open, save: save, write: write, remove: function (h, file) { return h.removeEntry(file); } };
  }

  // What goes into the project: each thing one file, of a kind written.mjs knows, in the one folder it reads.
  var WRITTEN = DATA.written || null, PROJECT_FOLDER = WRITTEN && savedFolder({
    key: 'written:' + WRITTEN.system, pick: 'cc-written', named: WRITTEN.folder, title: 'Where does it go?',
    html: 'Choose the <b>' + esc(WRITTEN.folder) + '</b> folder in your project (make it first if it is not there). What you save goes there as a small file, and the page writes nowhere else. The engine reads it on its next run.'
  });
  // What was written and not saved yet stays in this browser until it is, so a save that fails loses nothing.
  function writtenDraft(kind, says) {
    var key = 'cc-written:' + (WRITTEN ? WRITTEN.system : '') + ':' + kind;
    try { if (says === undefined) return JSON.parse(localStorage.getItem(key) || 'null'); if (says) localStorage.setItem(key, JSON.stringify(says)); else localStorage.removeItem(key); } catch (e) { /* it stays in its fields */ }
    return null;
  }
  // kind: one of written.mjs. id: what it is about, so the same thing saved again is the same file. says: its texts.
  // → { how, say }: say is what happened, in words, for the line under its button.
  function saveWritten(kind, id, says, from) {
    var most = WRITTEN && WRITTEN.kinds[kind], long = most && Object.keys(says).filter(function (k) { return most[k] && says[k].length > most[k].max; })[0];
    if (!most) return Promise.resolve({ how: 'failed', say: 'This page cannot save it. Send it to your agent instead. What you wrote is still here.' });
    if (long) return Promise.resolve({ how: 'failed', say: 'Not saved. The ' + most[long].says + ' is longer than ' + most[long].max + ' characters.' });
    writtenDraft(kind, says);
    var ed = {}; try { ed = JSON.parse(document.getElementById('cc-theme-editor-data').textContent); } catch (e) { /* a page with no theme editor says no author */ }
    var me = localAuthor(ed.me), plain = id.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    // Two names that read alike once plain (a/b-c and a-b/c) are still two files.
    var file = [kind, plain, ('0000000' + crc32(new TextEncoder().encode(id)).toString(16)).slice(-8)].filter(Boolean).join('-') + '.json';
    var it = Object.assign({ kind: kind, version: 1, system: WRITTEN.system, at: new Date().toISOString() }, me ? { by: me } : {}, { says: says });
    return PROJECT_FOLDER.save(file, JSON.stringify(it, null, 2) + '\n', from).then(function (r) {
      if (r.how === 'cancelled') return { how: r.how, say: 'Not saved. What you wrote is still here.' };
      writtenDraft(kind, null);
      return { how: r.how, say: r.how === 'saved' ? 'Saved in ' + WRITTEN.folder + '. The engine reads it on its next run and asks before it does anything.' : 'Downloaded. Put the file in the ' + WRITTEN.folder + ' folder of your project, and the engine reads it on its next run.' };
    }).catch(function () { return { how: 'failed', say: 'Not saved. Send it to your agent instead. What you wrote is still here.' }; });
  }

/* Хранилище. Данные сразу ложатся в память телефона, а потом уходят в базу приложения, откуда их читает Клод.
   Один документ на объект, комнату и раздел, чтобы правки с разных устройств не затирали друг друга. */
(function (root) {
  'use strict';
  var RM = root.RM = root.RM || {};
  var D = RM.Data, num = RM.Geom.num;
  var KEY = 'remont.v1';

  var S = {
    docs: {}, del: {}, meta: { loaded: {}, demoGone: false }, nav: null,
    db: null, dbState: 'wait', kind: null, seen: {}, net: 'idle', assets: null, downloads: null, cur: null,
    onChange: null, onStatus: null, lastError: ''
  };
  var saveT = null, syncT = null, syncing = false, again = false, retry = 0, memOnly = false;

  function uid() { var s = ''; while (s.length < 8) s += Math.random().toString(36).slice(2); return s.slice(0, 8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isLocal(p) { return /^objects\/demo(\/|$)/.test(p); }
  function col(p) { return p.split('/').slice(0, -1).join('/'); }
  function status() { if (S.onStatus) S.onStatus(); }

  S.uid = uid; S.clone = clone; S.isLocal = isLocal;
  S.get = function (p) { return S.docs[p] || null; };
  S.data = function (p) { return S.docs[p] ? S.docs[p].d : null; };
  S.children = function (c) { return Object.keys(S.docs).filter(function (p) { return col(p) === c; }); };
  S.put = function (p, d) {
    d.cid = d.cid || uid();
    S.docs[p] = { d: d, ts: Date.now(), dirty: !isLocal(p), synced: false };
    saveSoon(); syncSoon(); status();
    return S.docs[p];
  };
  /* Заготовка раздела: не уходит на сервер, пока в неё ничего не вписали. */
  S.ensure = function (p, d) {
    if (!S.docs[p]) S.docs[p] = { d: d, ts: 0, dirty: false, synced: false };
    return S.docs[p];
  };
  S.touch = function (p) {
    var w = S.docs[p];
    if (!w) return;
    w.ts = Date.now();
    if (!isLocal(p)) { w.dirty = true; if (!w.d.cid) w.d.cid = uid(); }
    saveSoon(); syncSoon(); status();
  };
  S.remove = function (p) {
    if (!S.docs[p]) return;
    delete S.docs[p];
    if (!isLocal(p)) S.del[p] = Date.now();
    saveSoon(); syncSoon(); status();
  };
  S.removeTree = function (prefix) {
    Object.keys(S.docs).forEach(function (p) { if (p === prefix || p.indexOf(prefix + '/') === 0) S.remove(p); });
  };
  S.pending = function () {
    var n = Object.keys(S.del).length;
    Object.keys(S.docs).forEach(function (p) { if (S.docs[p].dirty && !isLocal(p)) n++; });
    return n;
  };
  /* Можно ли править объект: он создан здесь или уже целиком загружен с сервера. */
  S.canEdit = function (id) {
    var p = 'objects/' + id, w = S.docs[p];
    if (!w) return false;
    if (isLocal(p) || S.dbState === 'none') return true;
    return !!S.meta.loaded['o:' + id] || !w.synced;
  };
  S.canEditBase = function () { return S.dbState === 'none' || !!S.meta.loaded.settings; };
  S.markLoaded = function (k) { S.meta.loaded[k] = true; saveSoon(); };

  /* ---------- память устройства ---------- */
  S.dump = function () { return { docs: S.docs, del: S.del, meta: S.meta, nav: S.nav }; };
  function saveLocal() {
    saveT = null;
    if (memOnly) return;
    try { root.localStorage.setItem(KEY, JSON.stringify(S.dump())); } catch (e) { memOnly = true; }
  }
  function saveSoon() { if (saveT) return; saveT = setTimeout(saveLocal, 400); }
  S.flush = function () { if (saveT) { clearTimeout(saveT); } saveLocal(); };
  S.saveNav = function (nav) { S.nav = nav; saveSoon(); };
  function mergeDump(x) {
    if (!x || typeof x !== 'object') return;
    Object.keys(x.docs || {}).forEach(function (p) {
      var w = x.docs[p];
      if (!w || typeof w !== 'object' || !w.d) return;
      if (!S.docs[p] || num(w.ts) > num(S.docs[p].ts)) S.docs[p] = w;
    });
    Object.keys(x.del || {}).forEach(function (p) { S.del[p] = x.del[p]; delete S.docs[p]; });
    if (x.meta) { S.meta.demoGone = S.meta.demoGone || !!x.meta.demoGone; Object.keys(x.meta.loaded || {}).forEach(function (k) { S.meta.loaded[k] = true; }); if (x.meta.demoLang && !S.meta.demoLang) S.meta.demoLang = x.meta.demoLang; }
    if (x.nav && !S.nav) S.nav = x.nav;
  }
  S.init = function (hot) {
    try { var raw = root.localStorage.getItem(KEY); if (raw) mergeDump(JSON.parse(raw)); } catch (e) { memOnly = true; }
    if (hot && hot.local) mergeDump(hot.local);
    S.reDemo();
  };
  /* Пример пишется на языке приложения и пересобирается при смене языка, пока его никто не правил. */
  S.reDemo = function () {
    if (S.meta.demoGone) return;
    var lang = RM.lang ? RM.lang() : 'ru', keys = Object.keys(S.docs).filter(function (p) { return isLocal(p); });
    var clean = keys.every(function (p) { return num(S.docs[p].ts) <= 1; });
    if (S.docs['objects/demo'] && (!clean || S.meta.demoLang === lang)) return;
    keys.forEach(function (p) { delete S.docs[p]; });
    var dm = D.demo();
    Object.keys(dm).forEach(function (p) { S.docs[p] = { d: dm[p], ts: 1, dirty: false, synced: false }; });
    S.meta.demoLang = lang;
    saveSoon();
  };
  /* При выходе из команды с устройства убирается всё, что было загружено. */
  S.wipe = function () {
    S.docs = {}; S.del = {}; S.seen = {}; S.cur = null;
    S.meta = { loaded: {}, demoGone: S.meta.demoGone };
    S.reDemo();
    S.flush();
    status();
  };
  /* При выходе из команды с устройства убирается всё, что было загружено. */
  S.wipe = function () {
    S.docs = {}; S.del = {}; S.seen = {}; S.cur = null;
    S.meta = { loaded: {}, demoGone: S.meta.demoGone };
    S.reDemo();
    S.flush();
    status();
  };
  S.dropDemo = function () {
    Object.keys(S.docs).forEach(function (p) { if (isLocal(p)) delete S.docs[p]; });
    S.meta.demoGone = true; saveSoon();
  };

  /* ---------- база приложения ---------- */
  function withTimeout(p, ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej({ code: 'timeout' }); }, ms);
      Promise.resolve(p).then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }
  function classify(e) {
    var c = e && e.code;
    if (c === 'quota_exceeded') return 'full';
    if (c === 'invalid_argument' || c === 'transform_error') return 'bad';
    if (c === 'revoked' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed') return 'dead';
    return 'off';
  }
  function setNet(v) { if (S.net !== v) { S.net = v; status(); } }
  function syncSoon(ms) {
    if (S.dbState !== 'on') return;
    clearTimeout(syncT);
    syncT = setTimeout(sync, ms == null ? 1500 : ms);
  }
  S.syncSoon = syncSoon;
  S.setCurrent = function (id) {
    if (S.cur === id) return;
    S.cur = id;
    if (S.dbState === 'on' && id && !isLocal('objects/' + id)) syncSoon(0);
  };

  function wantedCols() {
    var set = {}, out = [];
    function add(c) { if (c && !set[c] && !isLocal(c + '/x')) { set[c] = 1; out.push(c); } }
    add('settings'); add('objects');
    if (S.cur && S.docs['objects/' + S.cur]) { add('objects/' + S.cur + '/rooms'); add('objects/' + S.cur + '/parts'); }
    Object.keys(S.docs).forEach(function (p) { if (S.docs[p].dirty) add(col(p)); });
    Object.keys(S.del).forEach(function (p) { add(col(p)); });
    return out;
  }
  function reconcile(c, snap) {
    var conf = !(snap.metadata && snap.metadata.fromCache), seen = {}, changed = false;
    (snap.docs || []).forEach(function (d) {
      var path = c + '/' + d.id;
      seen[path] = 1;
      if (isLocal(path) || S.del[path]) return;
      var r = clone(d.data() || {}), rts = num(r.ts), L = S.docs[path];
      function take() { S.docs[path] = { d: r, ts: rts, dirty: false, synced: true, by: d.by || null, at: d.at || null }; changed = true; }
      if (!L) take();
      else if (!L.synced) {
        if (L.d.cid && L.d.cid === r.cid) { L.synced = true; if (!L.dirty || rts > L.ts) take(); }
        else take();
      }
      else if (L.dirty) { if (rts > L.ts) take(); }
      else if (rts !== L.ts) take();
    });
    if (conf) S.children(c).forEach(function (path) {
      if (seen[path] || isLocal(path)) return;
      var L = S.docs[path];
      if (L.synced && !L.dirty) {
        delete S.docs[path];
        Object.keys(S.docs).forEach(function (p) { if (p.indexOf(path + '/') === 0 && !S.docs[p].dirty) delete S.docs[p]; });
        changed = true;
      } else if (L.synced) L.synced = false;
    });
    return changed;
  }
  async function sync() {
    if (S.dbState !== 'on') return;
    if (syncing) { again = true; return; }
    syncing = true; again = false;
    clearTimeout(syncT);
    setNet('sync');
    var changed = false, ok = true, state = 'ok', good = {}, wrote = 0, refused = 0;
    try {
      var cols = wantedCols(), i, p;
      /* свой сервер отдаёт все разделы одним запросом */
      var pre = typeof S.db.getMany === 'function' ? withTimeout(S.db.getMany(cols), 15000) : null;
      if (pre) pre.catch(function () {});
      /* свой сервер отдаёт все разделы одним запросом */
      var pre = typeof S.db.getMany === 'function' ? withTimeout(S.db.getMany(cols), 15000) : null;
      if (pre) pre.catch(function () {});
      for (i = 0; i < cols.length; i++) {
        try {
          var snap = pre ? (await pre)[cols[i]] : await withTimeout(S.db.collection(cols[i]).get(), 10000);
          if (reconcile(cols[i], snap)) changed = true;
          good[cols[i]] = snap.metadata && snap.metadata.fromCache ? 'cache' : 'ok';
          if (good[cols[i]] === 'ok') S.seen[cols[i]] = true;
          if (cols[i] === 'settings') S.meta.loaded.settings = true;
          if (cols[i] === 'objects') S.meta.loaded.objects = true;
        } catch (e) {
          ok = false;
          var k = classify(e);
          if (k === 'dead') { state = 'dead'; break; }
        }
      }
      if (state !== 'dead' && S.cur && good['objects/' + S.cur + '/rooms'] && good['objects/' + S.cur + '/parts']) {
        if (!S.meta.loaded['o:' + S.cur]) { S.meta.loaded['o:' + S.cur] = true; changed = true; }
      }
      var paths = state === 'dead' ? [] : Object.keys(S.docs).filter(function (x) { return S.docs[x].dirty && !isLocal(x); });
      for (i = 0; i < paths.length; i++) {
        p = paths[i];
        var w = S.docs[p], c = col(p);
        if (!w || !w.dirty || !good[c] || (good[c] === 'cache' && !w.synced) || num(w.bad) >= 3) continue;
        var ts0 = w.ts, body = clone(w.d);
        body.ts = w.ts;
        try {
          await withTimeout(S.db.doc(p).set(body), 15000);
          wrote++;
          w.synced = true; w.bad = 0;
          if (S.docs[p] === w && w.ts === ts0) w.dirty = false;
        } catch (e2) {
          ok = false;
          var k2 = classify(e2);
          S.lastError = (e2 && (e2.message || e2.code)) || '';
          if (k2 === 'bad') { w.bad = num(w.bad) + 1; refused++; continue; }
          if (k2 === 'full') { state = 'full'; break; }
          if (k2 === 'dead') { state = 'dead'; break; }
          break;
        }
      }
      var dels = state === 'ok' ? Object.keys(S.del) : [];
      for (i = 0; i < dels.length; i++) {
        p = dels[i];
        if (!good[col(p)]) continue;
        try { await withTimeout(S.db.doc(p).delete(), 15000); delete S.del[p]; }
        catch (e3) { ok = false; if (classify(e3) === 'bad') delete S.del[p]; else break; }
      }
    } finally { syncing = false; }
    S.flush();
    if (state === 'dead') { S.dbState = 'none'; S.db = null; setNet('idle'); status(); }
    else if (state === 'full') setNet('full');
    else if (refused && !wrote) setNet('ro');
    else setNet(ok ? 'ok' : 'off');
    if (changed && S.onChange) S.onChange();
    status();
    if (S.dbState !== 'on') return;
    if (again) { retry = 0; syncSoon(300); }
    else if (!ok) { retry = Math.min(retry + 1, 5); syncSoon(Math.min(60000, 4000 * Math.pow(2, retry))); }
    else retry = 0;
  }
  S.sync = sync;

  /* Адрес фото: в Клоде это файл приложения, на своём сервере адрес даёт сам сервер. */
  S.photoUrl = function (id) {
    if (S.kind === 'remote' && RM.Backend && RM.Backend.photoUrl) return RM.Backend.photoUrl(id);
    return '/_blob/' + String(id == null ? '' : id).replace(/[^A-Za-z0-9_-]/g, '');
  };

  var tries = 0, wired = false;
  function wire() {
    if (wired || !root.addEventListener) return;
    wired = true;
    root.addEventListener('online', function () { syncSoon(200); });
    root.addEventListener('pagehide', S.flush);
    document.addEventListener('visibilitychange', function () { if (document.hidden) S.flush(); else syncSoon(300); });
    setInterval(function () { if (!document.hidden && S.dbState === 'on' && !syncing) sync(); }, 45000);
  }
  function noDb() { S.dbState = 'none'; S.kind = null; S.db = null; status(); if (S.onChange) S.onChange(); }
  S.connect = function () {
    var cl = root.claude, env = RM.env || {};
    if (!cl || typeof cl.use !== 'function') {
      if (!env.framed) {
        /* обычный сайт: свой сервер, если он настроен (js/backend.js), иначе данные живут только в этом браузере */
        var B = RM.Backend;
        wire();
        if (B && B.ready && B.ready()) {
          Promise.resolve().then(function () { return B.open(); }).then(function (x) {
            if (x && x.db) { S.db = x.db; S.assets = x.assets || null; S.kind = 'remote'; S.dbState = 'on'; status(); sync(); }
            else noDb();
          }, noDb);
        } else noDb();
        return;
      }
      /* среда приложения может подключиться чуть позже страницы: ждём до десяти секунд */
      if (tries++ < 25) { setTimeout(S.connect, 400); return; }
      noDb(); return;
    }
    Promise.resolve(cl.use('db')).then(function (db) {
      if (db) { S.db = db; S.kind = 'claude'; S.dbState = 'on'; status(); sync(); }
      else noDb();
    }, function () { S.dbState = 'none'; status(); });
    Promise.resolve(cl.use('assets')).then(function (a) { S.assets = a || null; status(); }, function () {});
    Promise.resolve(cl.use('downloads')).then(function (d) { S.downloads = d || null; status(); }, function () {});
    wire();
  };

  RM.Store = S;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);

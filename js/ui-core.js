/* Каркас экрана: состояние, перерисовка, привязка полей к данным, действия, окна, фото. */
(function (root) {
  'use strict';
  var RM = root.RM, G = RM.Geom, D = RM.Data, C = RM.Calc, St = RM.Store, esc = RM.Plan.esc, num = G.num, T = RM.T;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var TOP = { komnata: 'obmer', etap: 'etapy' };
  var OBJ_VIEWS = /^(obmer|komnata|smeta|etapy|etap|dengi|otchet)$/;

  var UI = RM.UI = {
    nav: { view: 'obmer', obj: 'demo', room: null, stage: null },
    open: {}, views: {}, acts: {}, hooks: {}, focus: null, pendingRender: false, uploading: 0, _ctx: null, $: $, $$: $$
  };

  /* ---------- данные текущего объекта ---------- */
  UI.objectIds = function () {
    var ids = St.children('objects').map(function (p) { return p.split('/')[1]; });
    ids.sort(function (a, b) {
      if (a === 'demo') return 1; if (b === 'demo') return -1;
      return num(St.data('objects/' + b).created) - num(St.data('objects/' + a).created);
    });
    return ids;
  };
  UI.base = function () {
    if (St.canEditBase()) return St.ensure('settings/base', { costs: {}, mprices: {}, rules: {} }).d;
    return St.data('settings/base') || {};
  };
  UI.ctx = function () {
    if (UI._ctx) return UI._ctx;
    var id = UI.nav.obj, path = 'objects/' + id, w = id ? St.get(path) : null;
    if (!w) return (UI._ctx = { none: true });
    var can = St.canEdit(id);
    function part(name, def) {
      if (can) return St.ensure(path + '/parts/' + name, def).d;
      return St.data(path + '/parts/' + name) || def;
    }
    var rooms = St.children(path + '/rooms').map(function (p) { return St.data(p); })
      .sort(function (a, b) { return (num(a.n) - num(b.n)) || (a.id < b.id ? -1 : 1); });
    var geoms = {};
    rooms.forEach(function (r) { geoms[r.id] = G.roomGeom(r); });
    var est = part('est', { lines: {}, custom: [], mats: {}, params: {} });
    var stages = part('stages', { st: {} });
    var money = part('money', { extra: [], pay: [] });
    var base = UI.base(), q = C.objQty(rooms, geoms);
    var E = C.estimate({ base: base, est: est, q: q, money: money });
    return (UI._ctx = {
      id: id, path: path, obj: w.d, rooms: rooms, geoms: geoms, est: est, stages: stages, money: money, base: base, q: q, E: E,
      S: C.stages(stages, base.rules), M: C.money(money, E), can: can, demo: St.isLocal(path)
    });
  };
  /* Короткая сводка объекта для списка: пишется только после правок. */
  UI.syncSum = function () {
    UI._ctx = null;
    var c = UI.ctx();
    if (c.none || !c.can) return;
    var s = { area: Math.round(c.q.floor * 10) / 10, total: c.E.total, paid: c.M.in, done: c.S.done, all: c.S.all, cur: c.S.current ? c.S.current.n : 0, rooms: c.rooms.length };
    var touch = false, stt = c.obj.status || 'lead';
    /* стадия объекта сама идёт только вперёд */
    var want = c.S.all && c.S.done === c.S.all ? 'done' : (c.S.done || c.S.list.some(function (x) { return x.status === 'work' || x.status === 'check'; })) ? 'work' : c.rooms.length ? 'measure' : 'lead';
    var rank = { lead: 0, measure: 1, project: 2, work: 3, done: 4 };
    if (rank[want] > (rank[stt] || 0) && !(want === 'measure' && stt === 'project')) { c.obj.status = want; touch = true; }
    if (JSON.stringify(c.obj.sum || {}) !== JSON.stringify(s)) { c.obj.sum = s; touch = true; }
    if (touch) St.touch(c.path);
  };

  /* ---------- кирпичики разметки ---------- */
  function fid(doc, path) { return 'f_' + (doc + '_' + path).replace(/[^a-zA-Z0-9]+/g, '_'); }
  function inp(doc, path, val, o) {
    o = o || {};
    var t = o.t || 'text', mode = t === 'int' || t === 'money' ? 'numeric' : t === 'num' ? 'decimal' : 'text';
    return '<input class="in' + (t !== 'text' && t !== 'date' ? ' in-n' : '') + (o.cls ? ' ' + o.cls : '') + '" id="' + fid(doc, path) + '" data-doc="' + esc(doc) + '" data-bind="' + esc(path) +
      '" data-t="' + t + '" type="' + (t === 'date' ? 'date' : 'text') + '" inputmode="' + mode + '" value="' + esc(val == null ? '' : val) + '"' +
      (o.ph != null ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.dis ? ' disabled' : '') + (o.re ? ' data-re="1"' : '') + (o.hook ? ' data-hook="' + o.hook + '"' : '') + (o.wall != null ? ' data-wall="' + o.wall + '"' : '') +
      (o.label ? ' aria-label="' + esc(o.label) + '"' : '') + ' autocomplete="off" enterkeyhint="next">';
  }
  function sel(doc, path, val, opts, o) {
    o = o || {};
    var h = '<select class="in' + (o.cls ? ' ' + o.cls : '') + '" id="' + fid(doc, path) + '" data-doc="' + esc(doc) + '" data-bind="' + esc(path) + '" data-t="' + (o.t || 'text') + '"' +
      (o.re ? ' data-re="1"' : '') + (o.dis ? ' disabled' : '') + (o.label ? ' aria-label="' + esc(o.label) + '"' : '') + '>';
    opts.forEach(function (op) {
      h += '<option value="' + esc(op[0]) + '"' + (String(val == null ? '' : val) === String(op[0]) ? ' selected' : '') + '>' + esc(op[1]) + '</option>';
    });
    return h + '</select>';
  }
  function ta(doc, path, val, o) {
    o = o || {};
    return '<textarea class="in ta" id="' + fid(doc, path) + '" data-doc="' + esc(doc) + '" data-bind="' + esc(path) + '" rows="' + (o.rows || 2) + '"' +
      (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.dis ? ' disabled' : '') + '>' + esc(val == null ? '' : val) + '</textarea>';
  }
  function chk(doc, path, val, label, o) {
    o = o || {};
    return '<label class="ck"><input type="checkbox" id="' + fid(doc, path) + '" data-doc="' + esc(doc) + '" data-bind="' + esc(path) + '" data-t="' + (o.not ? 'not' : 'bool') + '"' +
      ((o.not ? !val : !!val) ? ' checked' : '') + (o.re ? ' data-re="1"' : '') + (o.dis ? ' disabled' : '') + '><span>' + label + '</span></label>';
  }
  function fld(label, control, o) {
    o = o || {};
    return '<label class="fld' + (o.cls ? ' ' + o.cls : '') + '"><span class="fl">' + esc(label) + (o.unit ? ' <i>' + esc(o.unit) + '</i>' : '') + '</span>' + control + '</label>';
  }
  function sec(key, title, body, o) {
    o = o || {};
    var open = UI.open[key] == null ? !!o.open : UI.open[key];
    return '<details class="sec' + (o.cls ? ' ' + o.cls : '') + '" data-key="' + esc(key) + '"' + (open ? ' open' : '') + '><summary><span class="sec-t">' + title + '</span>' +
      (o.side != null ? '<span class="sec-s">' + o.side + '</span>' : '') + '</summary><div class="sec-b">' + body + '</div></details>';
  }
  function chip(text, cls) { return '<span class="chip' + (cls ? ' ' + cls : '') + '">' + esc(text) + '</span>'; }
  function issues(list, max) {
    if (!list.length) return '';
    var h = '<ul class="iss">';
    list.slice(0, max || 99).forEach(function (it) {
      h += '<li class="i-' + it.lv + '"' + (it.room ? ' data-act="open-room" data-id="' + esc(it.room) + '"' : '') + '>' + esc(it.text) + '</li>';
    });
    if (max && list.length > max) h += '<li class="i-more">' + T('и ещё {n}', { n: list.length - max }) + '</li>';
    return h + '</ul>';
  }
  function opt(list, f) { return list.map(f); }
  UI.h = { inp: inp, sel: sel, ta: ta, chk: chk, fld: fld, sec: sec, chip: chip, issues: issues, opt: opt, fid: fid, esc: esc };

  function getPath(o, path) {
    var ps = path.split('.');
    for (var i = 0; i < ps.length; i++) { if (o == null) return undefined; o = o[ps[i]]; }
    return o;
  }
  function setPath(o, path, v) {
    var ps = path.split('.');
    for (var i = 0; i < ps.length - 1; i++) {
      if (o[ps[i]] == null || typeof o[ps[i]] !== 'object') o[ps[i]] = /^\d+$/.test(ps[i + 1]) ? [] : {};
      o = o[ps[i]];
    }
    o[ps[ps.length - 1]] = v;
  }
  UI.getPath = getPath; UI.setPath = setPath;

  /* ---------- перерисовка ---------- */
  function patch(map) {
    $$('[data-out]', $('#main')).forEach(function (el) {
      var h = map[el.dataset.out];
      if (h == null) h = '';
      if (el.__h !== h) { el.innerHTML = h; el.__h = h; }
    });
  }
  function shell() {
    var v = UI.nav.view, objView = OBJ_VIEWS.test(v), c = objView ? UI.ctx() : null;
    $('#h-kicker').textContent = objView ? T('Объект') : T('Система ремонта');
    $('#h-name').textContent = objView ? (c.none ? T('Нет объекта') : (c.obj.name || T('Без названия'))) : ({ obekty: T('Все объекты'), ceny: T('База цен'), sistema: T('Как это работает') }[v] || (UI.views[v] && UI.views[v].title ? UI.views[v].title() : ''));
    var tape = $('#tape');
    if (objView && !c.none) {
      var h = '';
      c.S.list.forEach(function (x) {
        var cls = x.skip ? 'skip' : x.status;
        h += '<button class="tp tp-' + cls + (x.late ? ' tp-late' : '') + '" data-act="stage-open" data-id="' + x.id + '" title="' + esc(x.n + '. ' + x.name) + '" aria-label="' + esc(T('Этап {n}: {name}', { n: x.n, name: x.name })) + '">' + x.n + '</button>';
      });
      if (tape.__h !== h) { tape.innerHTML = h; tape.__h = h; }
      tape.hidden = false;
    } else tape.hidden = true;
    var top = TOP[v] || v;
    $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.view === top); });
    syncBadge();
  }
  function syncBadge() {
    var el = $('#sync'), t = $('#sync-t'), cls, text;
    if (!el) return;
    if (UI.uploading > 0) { cls = 'sync'; text = T('отправляю фото'); }
    else if (St.dbState === 'wait') { cls = 'wait'; text = T('подключаюсь'); }
    else if (St.dbState === 'none') { cls = 'local'; text = T('только на этом устройстве'); }
    else if (St.net === 'sync') { cls = 'sync'; text = T('сохраняю'); }
    else if (St.net === 'off') { cls = 'off'; text = T('нет связи, сохраню позже'); }
    else if (St.net === 'ro') { cls = 'off'; text = T('сервер не принимает запись'); }
    else if (St.net === 'full') { cls = 'off'; text = T('хранилище заполнено'); }
    else if (St.pending()) { cls = 'sync'; text = T('сохраняю'); }
    else { cls = 'ok'; text = T('сохранено'); }
    el.className = 'sync s-' + cls;
    el.title = text;
    t.textContent = text;
  }
  UI.render = function (keep) {
    UI._ctx = null;
    var main = $('#main'), v = UI.views[UI.nav.view] || UI.views.obmer, top = main.scrollTop;
    main.innerHTML = v.render();
    if (v.outs) patch(v.outs());
    main.scrollTop = keep ? top : 0;
    shell();
    if (v.after) v.after();
    UI.pendingRender = false;
    if (UI.focus) {
      var el = $(UI.focus);
      UI.focus = null;
      if (el) { try { el.focus({ preventScroll: false }); if (el.select && el.type !== 'date') el.select(); } catch (e) {} }
    }
  };
  UI.refresh = function () {
    UI._ctx = null;
    var v = UI.views[UI.nav.view];
    if (v && v.outs) patch(v.outs());
    shell();
    if (v && v.after) v.after();
  };
  /* Данные пришли с сервера: не выдёргиваем поле из-под пальца. */
  UI.soft = function () {
    var a = document.activeElement;
    if (a && $('#main').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) UI.pendingRender = true;
    else UI.render(true);
  };
  UI.changed = function (doc, full) {
    if (doc) St.touch(doc);
    if (OBJ_VIEWS.test(UI.nav.view)) UI.syncSum();
    if (full) UI.render(true); else UI.refresh();
  };
  /* Адрес экрана: #o-<объект> открывает обмер объекта, #o-<объект>-smeta его смету. По такой ссылке объект открывают другие. */
  function hashFor(nav) {
    var v = TOP[nav.view] || nav.view;
    if (OBJ_VIEWS.test(v) && nav.obj) return '#o-' + nav.obj + (v === 'obmer' ? '' : '-' + v);
    return '#' + v;
  }
  function parseHash(h) {
    h = String(h || '').replace(/^#/, '');
    var m = /^o-([a-z0-9]+)(?:-([a-z]+))?$/.exec(h);
    if (m) return { obj: m[1], view: m[2] && UI.views[m[2]] && OBJ_VIEWS.test(m[2]) ? m[2] : 'obmer' };
    return UI.views[h] ? { view: h } : null;
  }
  function sameTop(view) { return (TOP[UI.nav.view] || UI.nav.view) === view; }
  /* Объект из ссылки может приехать с сервера чуть позже страницы. */
  function seekObj() {
    var w = UI.wantObj;
    if (!w) return false;
    if (St.get('objects/' + w.obj)) { UI.wantObj = null; UI.fresh = false; UI.go(w.view, { obj: w.obj, room: null, stage: null }); return true; }
    if (St.dbState === 'none' || St.seen.objects) { UI.wantObj = null; UI.toast(T('Объект по ссылке не найден. Проверь, есть ли у тебя доступ')); }
    return false;
  }
  UI.linkFor = function (id) {
    var base = RM.env.inClaude() ? RM.CFG.claudeUrl : location.origin + location.pathname;
    return base + '#o-' + id;
  };
  UI.acts['copy-link'] = function () {
    var c = UI.ctx();
    if (c.none) return;
    if (c.demo) { UI.toast(T('У примера ссылки нет. Создай свой объект')); return; }
    var url = UI.linkFor(c.id), local = St.dbState !== 'on';
    if (!RM.env.inClaude() && !local && navigator.share) { navigator.share({ title: c.obj.name || T('Объект'), url: url }).catch(function () {}); return; }
    UI.copy(url, local ? T('Ссылка скопирована. Данные пока только на этом устройстве, на другом объект не откроется') :
      T('Ссылка скопирована. Объект откроется у тех, у кого есть доступ к приложению'));
  };

  /* Подписи, которые лежат в самой странице, а не рисуются экраном. */
  function chrome() {
    var hy = RM.lang() === 'hy';
    document.documentElement.lang = RM.lang();
    $$('[data-t]').forEach(function (el) { el.textContent = T(el.dataset.t); });
    $$('[data-ta]').forEach(function (el) { el.setAttribute('aria-label', T(el.dataset.ta)); });
    var lb = $('#h-lang');
    if (lb) { lb.textContent = hy ? 'РУС' : 'ՀԱՅ'; lb.lang = hy ? 'ru' : 'hy'; lb.setAttribute('aria-label', hy ? 'Переключить на русский язык' : 'Փոխել հայերենի'); }
    try { document.title = T('Система ремонта квартир'); } catch (e) {}
  }
  UI.acts.lang = function () {
    RM.setLang(RM.lang() === 'hy' ? 'ru' : 'hy');
    St.reDemo();
    chrome();
    UI.render(true);
    UI.toast(T('Язык: русский'));
  };

  UI.go = function (view, o) {
    o = o || {};
    if (o.obj !== undefined) UI.nav.obj = o.obj;
    if (o.room !== undefined) UI.nav.room = o.room;
    if (o.stage !== undefined) UI.nav.stage = o.stage;
    UI.nav.view = view;
    St.setCurrent(UI.nav.obj);
    St.saveNav(UI.nav);
    var h = hashFor(UI.nav);
    if (location.hash !== h) { UI._hash = h; try { location.hash = h; } catch (e) {} }
    UI.render(false);
  };

  /* ---------- окна и подсказки ---------- */
  UI.toast = function (text) {
    var t = $('#toast');
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(UI._tt);
    UI._tt = setTimeout(function () { t.classList.remove('on'); }, 3200);
  };
  function overlay(html) { var o = $('#overlay'); o.innerHTML = html; o.hidden = false; return o; }
  UI.showOverlay = overlay;
  UI.closeOverlay = function () {
    if (UI._map && UI._map.map) { try { UI._map.map.remove(); } catch (e) {} }
    UI._map = null;
    var o = $('#overlay'); o.hidden = true; o.innerHTML = ''; UI._dlg = null;
  };
  UI.confirm = function (text, yes, fn) {
    var o = overlay('<div class="dlg" role="dialog" aria-modal="true"><p>' + esc(text) + '</p><div class="dlg-b"><button class="btn ghost" data-act="dlg-no">' + T('Отмена') + '</button>' +
      '<button class="btn danger" data-act="dlg-yes">' + esc(yes) + '</button></div></div>');
    UI._dlg = fn;
    $('.btn.ghost', o).focus();
  };
  UI.acts['dlg-no'] = function () { UI.closeOverlay(); };
  UI.acts['dlg-yes'] = function () { var fn = UI._dlg; UI.closeOverlay(); if (fn) fn(); };
  UI.copy = function (text, msg) {
    function manual() {
      var o = overlay('<div class="dlg" role="dialog" aria-modal="true"><p>' + T('Выдели текст и скопируй его.') + '</p><textarea class="in ta" id="copy-ta" rows="10" readonly></textarea>' +
        '<div class="dlg-b"><button class="btn ghost" data-act="dlg-no">' + T('Закрыть') + '</button></div></div>');
      var a = $('#copy-ta', o);
      a.value = text; a.focus(); a.select();
    }
    try { navigator.clipboard.writeText(text).then(function () { UI.toast(msg || T('Скопировано')); }, manual); } catch (e) { manual(); }
  };

  /* ---------- фото ---------- */
  UI.photoGrid = function (doc, listPath, list, canAdd, why) {
    list = list || [];
    var h = '<div class="ph-grid">';
    list.forEach(function (p, i) {
      h += '<button class="ph" data-act="photo-view" data-doc="' + esc(doc) + '" data-list="' + esc(listPath) + '" data-i="' + i + '" aria-label="' + T('Фото') + ' ' + (i + 1) + '">' +
        '<img src="' + esc(St.photoUrl(p.id)) + '" alt="" loading="lazy"></button>';
    });
    if (canAdd) h += '<button class="ph ph-add" data-act="photo-add" data-doc="' + esc(doc) + '" data-list="' + esc(listPath) + '">' + T('+ фото') + '</button>';
    h += '</div>';
    if (!canAdd && why) h += '<p class="hint">' + esc(why) + '</p>';
    return h;
  };
  UI.photoWhy = function (c) {
    if (c.demo) return T('В примере фото не добавляются. Создай свой объект.');
    if (!c.can) return '';
    if (St.dbState === 'wait') return T('Подключаюсь к хранилищу фото.');
    if (!St.assets) return RM.env.inClaude() ? T('Здесь фото добавить нельзя. Пришли их Клоду в чат вместе с названием объекта.') : T('Фото на сайте пока не сохраняются. Снимай их на телефон, хранилище фото подключается отдельно.');
    return '';
  };
  UI.canPhoto = function (c) { return !c.demo && c.can && !!St.assets; };
  function shrink(file) {
    function draw(src, w, h) {
      var m = 1600, k = Math.min(1, m / Math.max(w, h)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
      return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error(T('не удалось сжать фото'))); }, 'image/jpeg', 0.82); });
    }
    if (root.createImageBitmap) {
      return root.createImageBitmap(file).then(function (bm) { return draw(bm, bm.width, bm.height); });
    }
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { draw(im, im.naturalWidth, im.naturalHeight).then(res, rej); URL.revokeObjectURL(url); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error(T('файл не похож на фото'))); };
      im.src = url;
    });
  }
  function photoError(e) {
    var c = e && e.code;
    if (c === 'too_large') return T('Фото слишком большое.');
    if (c === 'quota_or_state') return T('Хранилище фото заполнено. Удали лишние фото.');
    if (c === 'unsupported_type') return (e && e.message) || T('Такой файл не принимается.');
    if (c === 'rate_limited') return T('Слишком часто. Подожди минуту и добавь фото ещё раз.');
    if (c === 'not_granted' || c === 'capability_disabled') return T('Здесь фото добавить нельзя.');
    return T('Фото не отправилось. Проверь связь и добавь его ещё раз.');
  }
  async function addPhotos(target, files) {
    for (var i = 0; i < files.length; i++) {
      if (!St.assets) { UI.toast(T('Здесь фото добавить нельзя.')); return; }
      UI.uploading++; syncBadge();
      try {
        var blob = await shrink(files[i]);
        var r = await St.assets.upload(blob, { type: 'image/jpeg' });
        var w = St.get(target.doc);
        if (w) {
          var arr = getPath(w.d, target.list);
          if (!Array.isArray(arr)) { arr = []; setPath(w.d, target.list, arr); }
          arr.push({ id: r.id, ts: Date.now() });
          St.touch(target.doc);
        }
      } catch (e) { UI.toast(photoError(e)); }
      UI.uploading--;
      UI.soft();
    }
  }
  UI.acts['photo-add'] = function (el) {
    UI._photo = { doc: el.dataset.doc, list: el.dataset.list };
    var f = $('#photo-input');
    f.value = '';
    f.click();
  };
  UI.acts['photo-view'] = function (el) {
    var w = St.get(el.dataset.doc), arr = w && getPath(w.d, el.dataset.list), p = arr && arr[+el.dataset.i];
    if (!p) return;
    UI._pv = { doc: el.dataset.doc, list: el.dataset.list, id: p.id };
    overlay('<div class="dlg pv" role="dialog" aria-modal="true"><img src="' + esc(St.photoUrl(p.id)) + '" alt="' + T('Фото') + '"><div class="dlg-b">' +
      '<button class="btn ghost" data-act="photo-del">' + T('Удалить фото') + '</button><button class="btn" data-act="dlg-no">' + T('Закрыть') + '</button></div></div>');
  };
  UI.acts['photo-del'] = function () {
    var pv = UI._pv, w = pv && St.get(pv.doc), arr = w && getPath(w.d, pv.list);
    UI.closeOverlay();
    if (!arr) return;
    var i = arr.findIndex(function (x) { return x.id === pv.id; });
    if (i < 0) return;
    arr.splice(i, 1);
    St.touch(pv.doc);
    if (St.assets) Promise.resolve(St.assets.delete(pv.id)).catch(function () {});
    UI.render(true);
  };

  /* ---------- общие действия ---------- */
  UI.acts.go = function (el) { UI.go(el.dataset.view); };
  UI.acts['sync-now'] = function () {
    if (St.dbState === 'on') St.sync();
    var t = $('#sync-t').textContent;
    UI.toast(St.dbState === 'none' ? T('Данные лежат только на этом устройстве') : T('Состояние: {t}', { t: t }));
  };
  UI.acts['stage-open'] = function (el) { UI.go('etap', { stage: el.dataset.id }); };
  UI.acts['open-room'] = function (el) { UI.go('komnata', { room: el.dataset.id }); };

  /* ---------- запуск ---------- */
  function onInput(e) {
    var el = e.target;
    if (!el || !el.dataset || !el.dataset.bind) return;
    var slow = el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date';
    if ((e.type === 'input') === slow) return;
    var w = St.get(el.dataset.doc), t = el.dataset.t, v, s;
    if (!w) return;
    if (el.type === 'checkbox') v = t === 'not' ? !el.checked : el.checked;
    else if (t === 'int' || t === 'money') { s = el.value.replace(/[^\d]/g, ''); v = s === '' ? null : parseInt(s, 10); }
    else if (t === 'num') { s = el.value.replace(/\s/g, '').replace(',', '.'); v = s === '' || isNaN(parseFloat(s)) ? null : parseFloat(s); }
    else v = el.value;
    setPath(w.d, el.dataset.bind, v);
    if (el.dataset.hook && UI.hooks[el.dataset.hook]) UI.hooks[el.dataset.hook](w.d, v);
    UI.changed(el.dataset.doc, !!el.dataset.re);
  }
  function hiWall() {
    $$('.p-wall.on, .p-dim.on').forEach(function (x) { x.classList.remove('on'); });
    var a = document.activeElement;
    if (a && a.dataset && a.dataset.wall != null) {
      var l = $('#pw' + a.dataset.wall), d = $('#pd' + a.dataset.wall);
      if (l) l.classList.add('on');
      if (d) d.classList.add('on');
    }
  }
  UI.hiWall = hiWall;

  function start(hot) {
    hot = hot || {};
    if (hot.lang) RM.setLang(hot.lang);
    St.init(hot);
    var saved = hot.nav || St.nav;
    if (saved) { ['view', 'obj', 'room', 'stage'].forEach(function (k) { if (saved[k] !== undefined) UI.nav[k] = saved[k]; }); }
    if (hot.open) UI.open = hot.open;
    UI.fresh = !saved;
    if (!St.get('objects/' + UI.nav.obj)) {
      var ids = UI.objectIds();
      UI.nav.obj = ids[0] || null;
      UI.nav.view = ids.length ? 'obmer' : 'obekty';
    }
    var hp = parseHash(location.hash);
    if (hp && hp.obj) {
      if (St.get('objects/' + hp.obj)) {
        if (UI.nav.obj !== hp.obj || !sameTop(hp.view)) { UI.nav.obj = hp.obj; UI.nav.view = hp.view; UI.nav.room = null; UI.nav.stage = null; }
        UI.fresh = false;
      } else { UI.wantObj = hp; UI.nav.view = 'obekty'; }
    } else if (hp && !sameTop(hp.view)) UI.nav.view = hp.view;
    if (!UI.views[UI.nav.view]) UI.nav.view = 'obmer';
    chrome();

    var main = $('#main');
    document.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!el || el.disabled) return;
      var fn = UI.acts[el.dataset.act];
      if (fn) fn(el, e);
    });
    main.addEventListener('input', onInput);
    main.addEventListener('change', onInput);
    main.addEventListener('toggle', function (e) { var d = e.target; if (d && d.dataset && d.dataset.key) UI.open[d.dataset.key] = d.open; }, true);
    main.addEventListener('focusin', hiWall);
    main.addEventListener('focusout', function () {
      setTimeout(function () {
        hiWall();
        if (UI.pendingRender) UI.soft();
      }, 120);
    });
    main.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return;
      var list = $$('input.in:not([disabled]), select.in:not([disabled])', main).filter(function (x) { return x.offsetParent !== null; });
      var i = list.indexOf(e.target);
      if (i >= 0 && list[i + 1]) { e.preventDefault(); list[i + 1].focus(); if (list[i + 1].select) list[i + 1].select(); }
    });
    $('#overlay').addEventListener('click', function (e) { if (e.target.id === 'overlay') UI.closeOverlay(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#overlay').hidden) UI.closeOverlay(); });
    $('#photo-input').addEventListener('change', function () {
      var files = Array.prototype.slice.call(this.files || []);
      if (UI._photo && files.length) addPhotos(UI._photo, files);
    });
    root.addEventListener('hashchange', function () {
      var x = location.hash;
      if (UI._hash === x) { UI._hash = null; return; }
      var hp = parseHash(x);
      if (!hp) return;
      if (hp.obj) {
        if (!St.get('objects/' + hp.obj)) { UI.wantObj = hp; seekObj(); }
        else if (UI.nav.obj !== hp.obj || !sameTop(hp.view)) { UI.fresh = false; UI.go(hp.view, { obj: hp.obj, room: null, stage: null }); }
      } else if (!sameTop(hp.view)) UI.go(hp.view);
    });
    var rz = null;
    root.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (!UI.pendingRender) UI.refresh(); }, 200); });

    St.onStatus = function () { syncBadge(); if (UI.wantObj) seekObj(); };
    St.onChange = function () {
      if (seekObj()) return;
      if (UI.fresh && UI.nav.obj === 'demo') {
        var real = UI.objectIds().filter(function (x) { return x !== 'demo'; });
        if (real.length) { UI.fresh = false; UI.go('obekty'); return; }
      }
      if (UI.nav.obj && !St.get('objects/' + UI.nav.obj)) { UI.go('obekty', { obj: UI.objectIds()[0] || null }); return; }
      UI.soft();
    };
    St.setCurrent(UI.nav.obj);
    UI.render(false);
    /* адрес экрана ставится сразу, чтобы «Скопировать ссылку» вело на этот же объект; ссылку на ещё не загруженный объект не трогаем */
    var h0 = hashFor(UI.nav);
    if (!UI.wantObj && location.hash !== h0) { UI._hash = h0; try { location.replace(h0); } catch (e) { UI._hash = null; } }
    /* на сайте с сервером команды сначала вход, данные откроются после него */
    if (RM.Gate && RM.Backend && RM.Backend.ready()) RM.Gate.start();
    St.connect();
  }
  UI.start = start;
})(typeof window !== 'undefined' ? window : globalThis);

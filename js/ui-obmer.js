/* Экраны: список объектов, обмер объекта, комната. */
(function (root) {
  'use strict';
  var RM = root.RM, G = RM.Geom, D = RM.Data, C = RM.Calc, St = RM.Store, Plan = RM.Plan, UI = RM.UI, H = UI.h;
  var esc = H.esc, inp = H.inp, sel = H.sel, ta = H.ta, fld = H.fld, sec = H.sec, chip = H.chip, num = G.num, $ = UI.$, T = RM.T;

  function planW() { return Math.max(240, Math.min($('#main').clientWidth || 360, 760) - 34); }
  function planH() { return Math.max(240, Math.min(400, Math.round((root.innerHeight || 700) * 0.46))); }
  function statusName(id) { var s = D.STATUSES.filter(function (x) { return x[0] === id; })[0]; return s ? s[1] : T('Заявка'); }
  function blocked(c) {
    if (c.can) return '';
    return '<div class="note n-warn">' + (St.net === 'off' ? T('Нет связи. Этот объект ещё не загружен на устройство, править его пока нельзя.') : T('Загружаю объект с сервера. Править можно будет через несколько секунд.')) + '</div>';
  }
  UI.blocked = blocked;

  /* ============ Объекты ============ */
  function sumOf(id) {
    var o = St.data('objects/' + id);
    if (St.isLocal('objects/' + id) || St.meta.loaded['o:' + id] || !St.get('objects/' + id).synced) {
      var keep = UI.nav.obj, kc = UI._ctx;
      UI.nav.obj = id; UI._ctx = null;
      var c = UI.ctx();
      UI.nav.obj = keep; UI._ctx = kc;
      return { area: c.q.floor, total: c.E.total, paid: c.M.in, done: c.S.done, all: c.S.all, list: c.S.list, rooms: c.rooms.length };
    }
    return o.sum || {};
  }
  UI.views.obekty = {
    render: function () {
      var ids = UI.objectIds(), h = ('<div class="pg"><h1 class="h1">' + T('Объекты') + '</h1>');
      if (!ids.length) h += ('<p class="lead">' + T('Объектов пока нет. Создай первый и начни с обмера.') + '</p>');
      h += '<div class="olist">';
      ids.forEach(function (id) {
        var o = St.data('objects/' + id), s = sumOf(id), demo = id === 'demo';
        h += '<button class="ocard' + (id === UI.nav.obj ? ' cur' : '') + '" data-act="obj-open" data-id="' + esc(id) + '">' +
          '<span class="oc-top"><span class="oc-name">' + esc(o.name || T('Без названия')) + '</span>' + chip(demo ? T('пример') : statusName(o.status), demo ? 'c-demo' : 'c-' + (o.status || 'lead')) + '</span>' +
          (o.address ? '<span class="oc-addr">' + esc(o.address) + '</span>' : '') +
          '<span class="oc-nums"><span><b>' + C.fq(s.area || 0) + '</b> ' + T('м²') + '</span><span>' + T('договор') + ' <b>' + C.fmt(s.total || 0) + '</b></span><span>' + T('оплачено') + ' <b>' + C.fmt(s.paid || 0) + '</b></span></span>';
        if (s.list) {
          h += '<span class="mini">';
          s.list.forEach(function (x) { h += '<i class="tp-' + (x.skip ? 'skip' : x.status) + '"></i>'; });
          h += '</span>';
        } else if (s.all) h += '<span class="oc-addr">' + T('принято этапов: {a} из {b}', { a: s.done || 0, b: s.all }) + '</span>';
        h += '</button>';
      });
      h += '</div><button class="btn primary xl" data-act="obj-new">' + T('Новый объект') + '</button>' +
        '<div class="links"><button class="btn ghost" data-act="go" data-view="ceny">' + T('База цен') + '</button><button class="btn ghost" data-act="go" data-view="sistema">' + T('Как это работает') + '</button></div>' + (UI.siteBar ? UI.siteBar() : '') + '</div>';
      return h;
    }
  };
  UI.acts['obj-open'] = function (el) { UI.fresh = false; UI.go('obmer', { obj: el.dataset.id, room: null, stage: null }); };
  UI.acts['obj-new'] = function () {
    var id = St.uid();
    St.put('objects/' + id, { id: id, name: '', status: 'lead', created: Date.now(), date: C.today(), brief: {} });
    St.markLoaded('o:' + id);
    UI.fresh = false;
    UI.open['o-data'] = true;
    UI.focus = '#' + H.fid('objects/' + id, 'name');
    UI.go('obmer', { obj: id, room: null, stage: null });
  };
  UI.acts['obj-del'] = function () {
    var c = UI.ctx();
    if (c.none) return;
    UI.confirm(c.demo ? T('Убрать пример из списка?') : T('Удалить объект «{name}» со всеми комнатами, сметой и платежами? Вернуть его будет нельзя.', { name: c.obj.name || T('без названия') }), T('Удалить'), function () {
      if (c.demo) St.dropDemo(); else St.removeTree(c.path);
      UI.go('obekty', { obj: UI.objectIds()[0] || null, room: null, stage: null });
    });
  };

  /* ============ Обмер объекта ============ */
  UI.views.obmer = {
    render: function () {
      var c = UI.ctx();
      if (c.none) return ('<div class="pg"><p class="lead">' + T('Объект не выбран.') + '</p><button class="btn primary" data-act="go" data-view="obekty">' + T('К списку объектов') + '</button></div>');
      var o = c.obj, dis = !c.can, h = '<div class="pg">' + blocked(c);
      if (c.demo) h += ('<div class="note n-demo">' + T('Это пример с условными цифрами. Посмотри, как устроен объект, и создай свой.') + '<div class="row top8"><button class="btn sm primary" data-act="obj-new">' + T('Создать свой объект') + '</button></div></div>');
      h += '<section class="card sum"><div class="sum-top"><div class="big"><b data-out="area"></b><span>' + T('м² по полу') + '</span></div>' +
        '<div class="ready"><span class="rl">' + T('Обмер готов на') + ' <b data-out="pct"></b></span><span class="bar"><i data-out-w="pct" id="pctbar"></i></span></div></div>' +
        '<div data-out="ochecks"></div></section>';
      h += '<div class="addr" data-out="addrline"></div>';
      h += ('<section><h2 class="h2">' + T('Общий план') + '</h2><div class="plan-box" data-out="flat"></div><p class="hint" data-out="flatnote"></p></section>');
      h += ('<section><h2 class="h2">' + T('Комнаты') + '</h2><div class="rlist" data-out="rlist"></div>');
      if (!dis) {
        h += ('<p class="hint">' + T('Добавить комнату:') + '</p><div class="chips">');
        D.ROOM_TYPES.forEach(function (t) { h += '<button class="chip-b" data-act="room-add" data-type="' + t.id + '">' + esc(t.name) + '</button>'; });
        h += '</div>';
      }
      h += '</section>';
      var p = c.path, f = '';
      f += fld(T('Название объекта'), inp(p, 'name', o.name, { ph: T('Например: Комитаса 12, кв. 45'), dis: dis }), { cls: 'wide' });
      f += fld(T('Адрес'), inp(p, 'address', o.address, { dis: dis }), { cls: 'wide' });
      f += '<div class="fld wide geo"><span class="fl">' + T('Точка на карте') + '</span><div class="geo-b" data-out="geo"></div>' +
        inp(p, 'maplink', o.maplink, { ph: T('Ссылка из карт или координаты'), dis: dis, hook: 'geo', label: T('Ссылка из карт или координаты') }) +
        '<p class="hint">' + (RM.env.inClaude() ? T('Открой место в картах на телефоне, нажми «Поделиться», скопируй ссылку и вставь сюда. Можно вписать и координаты: 40.1772, 44.5035.') :
          T('Нажми «Поставить на карте» или вставь сюда ссылку из карт либо координаты.')) + '</p></div>';
      f += fld(T('Клиент'), inp(p, 'client', o.client, { dis: dis }));
      f += fld(T('Телефон'), inp(p, 'phone', o.phone, { dis: dis }));
      f += fld(T('Стадия'), sel(p, 'status', o.status || 'lead', D.STATUSES, { dis: dis }));
      f += fld(T('Дата обмера'), inp(p, 'date', o.date, { t: 'date', dis: dis }));
      f += fld(T('Этаж'), inp(p, 'floor', o.floor, { ph: T('5 из 12'), dis: dis }));
      f += fld(T('Дом'), sel(p, 'house', o.house || '', [['', T('не указано')]].concat(D.HOUSES.map(function (x) { return [x, T(x)]; })), { dis: dis }));
      f += fld(T('Состояние'), sel(p, 'cond', o.cond || '', [['', T('не указано')]].concat(D.CONDS.map(function (x) { return [x, T(x)]; })), { dis: dis }), { cls: 'wide' });
      f += fld(T('Куда выходят окна'), inp(p, 'sun', o.sun, { ph: T('Гостиная на юг, спальня на восток'), dis: dis }), { cls: 'wide' });
      f += fld(T('Кто мерил и чем'), inp(p, 'measurer', o.measurer, { ph: T('Имя, лазерная рулетка'), dis: dis }), { cls: 'wide' });
      f += fld(T('Заметки по объекту'), ta(p, 'notes', o.notes, { rows: 3, dis: dis }), { cls: 'wide' });
      h += sec('o-data', T('Данные объекта'), '<div class="grid2">' + f + '</div>' +
        '<div class="row">' + (UI.histBtn ? UI.histBtn(c) : '') +
        (dis || (!c.demo && UI.noDelete && UI.noDelete()) ? '' : '<button class="btn ghost sm danger-t" data-act="obj-del">' + (c.demo ? T('Убрать пример') : T('Удалить объект')) + '</button>') + '</div>', { open: !o.address });
      var b = '';
      D.BRIEF.forEach(function (q) { b += fld(q.q, ta(p, 'brief.' + q.id, (o.brief || {})[q.id], { ph: q.ph, dis: dis }), { cls: 'wide' }); });
      h += sec('o-brief', T('Пожелания клиента'), '<div class="grid2">' + b + '</div>', { side: '<span data-out="briefn"></span>' });
      h += '<section class="card claude"><h2 class="h2">' + T('Проект от Клода') + '</h2><p data-out="handoff"></p>' +
        '<div class="row"><button class="btn" data-act="copy-ask">' + T('Скопировать просьбу') + '</button><button class="btn ghost" data-act="go" data-view="sistema">' + T('Как мерить') + '</button></div></section>';
      return h + '</div>';
    },
    outs: function () {
      var c = UI.ctx(), o = {};
      if (c.none) return o;
      var oc = C.objChecks(c.obj, c.rooms, c.geoms);
      o.area = C.fm2(c.q.floor);
      o.pct = oc.pct + '%';
      var gl = RM.Geo.links(c.obj), ad = String(c.obj.address || '').trim();
      o.addrline = (ad ? '<span class="ad-t">' + esc(ad) + '</span>' : '') +
        (gl.open ? '<a class="lnk" href="' + esc(gl.open) + '" target="_blank" rel="noopener">' + T('на карте') + '</a>' : '') +
        (c.demo ? '' : '<button class="lnk" data-act="copy-link">' + T('ссылка на объект') + '</button>');
      o.geo = geoBlock(c, gl);
      o.ochecks = oc.items.length ? H.issues(oc.items, 5) : ('<p class="okline">' + T('Обмер заполнен полностью. Можно просить проект.') + '</p>');
      var fl = c.rooms.length ? Plan.flat(c.rooms, c.geoms, { w: planW(), h: planH() }) : { svg: '' };
      o.flat = fl.svg || ('<div class="plan-empty">' + T('Общий план появится, когда будут измерены комнаты и записаны двери между ними') + '</div>');
      o.flatnote = fl.svg ? (fl.loose ? T('Комнаты внизу пунктиром ещё не привязаны: запиши их двери с двух сторон.') : T('Нажми на комнату, чтобы открыть её. Сетка 1 метр.')) : '';
      var rl = '';
      c.rooms.forEach(function (r) {
        var g = c.geoms[r.id], ck = oc.rooms[r.id], bad = ck.items.some(function (i) { return i.lv === 'bad'; }), warn = ck.items.some(function (i) { return i.lv === 'warn'; });
        rl += '<button class="rrow" data-act="open-room" data-id="' + esc(r.id) + '"><span class="rr-n">' + esc(r.name || T('Комната')) + '</span>' +
          '<span class="rr-m">' + (g.closed ? C.fm2(g.area) + ' ' + T('м²') : T('нет плана')) + (num(r.h) ? ' · ' + (num(r.h) / 1000).toFixed(2).replace('.', ',') + ' ' + T('м') : '') + '</span>' +
          chip(bad ? T('ошибка') : ck.ready ? (warn ? T('проверь') : T('готово')) : T('{a} из {b}', { a: ck.done, b: ck.total }), bad ? 'c-bad' : ck.ready ? (warn ? 'c-warn' : 'c-ok') : 'c-todo') + '</button>';
      });
      o.rlist = rl || ('<p class="hint">' + T('Комнат пока нет. Начни с прихожей и иди по квартире по кругу.') + '</p>');
      var filled = D.BRIEF.filter(function (q) { return C.has((c.obj.brief || {})[q.id]); }).length;
      o.briefn = T('{a} из {b}', { a: filled, b: D.BRIEF.length });
      o.handoff = c.demo ? T('У своего объекта здесь будет подсказка, как попросить проект.') :
        St.dbState === 'on' && St.kind === 'claude' ? T('Обмер и пожелания сохраняются сами, Клод читает их напрямую. Когда обмер готов, скажи в чате: «Сделай проект по объекту {name}».', { name: esc(c.obj.name || '…') }) :
        St.dbState === 'on' ? T('Данные лежат на сервере. Чтобы Клод сделал проект, скопируй данные объекта кнопкой на вкладке «Отчёт» и вставь в чат.') :
        T('Сейчас данные лежат только на этом устройстве. Скопируй их кнопкой на вкладке «Отчёт» и вставь в чат.');
      return o;
    },
    after: function () {
      var c = UI.ctx(), bar = $('#pctbar');
      if (bar && !c.none) bar.style.width = C.objChecks(c.obj, c.rooms, c.geoms).pct + '%';
    }
  };
  /* Точка на карте: состояние и кнопки. Сами карты открываются снаружи приложения. */
  function geoBlock(c, gl) {
    var g = RM.Geo.point(c.obj), b = '';
    function a(cls, url, text) { return '<a class="btn sm' + cls + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + text + '</a>'; }
    var h = '<p class="geo-s' + (gl.kind === 'point' ? ' on' : '') + '">' + (gl.kind === 'point' ? T('Точка стоит: {ll}', { ll: RM.Geo.fmt(g) }) :
      gl.kind === 'link' ? T('Сохранена ссылка на карту. Координат в ней нет, карта откроется по самой ссылке.') :
      gl.kind === 'address' ? T('Точки пока нет. Карта откроется по адресу.') : T('Точки пока нет. Впиши адрес или поставь точку.')) + '</p>';
    if (gl.open) b += a(' primary', gl.open, gl.kind === 'address' ? T('Найти на карте') : T('Открыть на карте'));
    if (c.can && !RM.env.inClaude()) b += '<button class="btn sm" data-act="map-pick">' + (g ? T('Передвинуть точку') : T('Поставить на карте')) + '</button>';
    if (gl.yandex) b += a(' ghost', gl.yandex, T('Яндекс Карты'));
    if (gl.route) b += a(' ghost', gl.route, T('Маршрут'));
    if (gl.open) b += '<button class="btn sm ghost" data-act="copy-addr">' + T('Скопировать адрес и карту') + '</button>';
    return h + (b ? '<div class="row">' + b + '</div>' : '');
  }
  UI.hooks.geo = function (d, v) {
    var g = RM.Geo.parse(v);
    if (g) d.geo = g; else delete d.geo;
  };
  UI.acts['copy-addr'] = function () {
    var c = UI.ctx();
    if (c.none) return;
    var gl = RM.Geo.links(c.obj), L = [];
    if (c.obj.name) L.push(c.obj.name);
    if (c.obj.address) L.push(c.obj.address);
    if (gl.open) L.push(gl.open);
    UI.copy(L.join('\n'), T('Адрес и ссылка на карту скопированы'));
  };

  /* Настоящая карта с булавкой работает только на обычном сайте: внутри Клода картинки карт и геопозиция закрыты. */
  var LEAF = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/', leafP = null;
  function leaflet() {
    if (root.L && root.L.map) return Promise.resolve();
    if (leafP) return leafP;
    leafP = new Promise(function (res, rej) {
      var n = 0, fail = function () { leafP = null; rej(new Error('map')); }, ok = function () { if (++n === 2) res(); };
      var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = LEAF + 'leaflet.min.css'; c.onload = ok; c.onerror = fail; document.head.appendChild(c);
      var s = document.createElement('script'); s.src = LEAF + 'leaflet.min.js'; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
    });
    return leafP;
  }
  UI.acts['map-pick'] = function () {
    var c = UI.ctx();
    if (c.none || !c.can) return;
    var g = RM.Geo.point(c.obj), st = g || { lat: 40.1792, lng: 44.4991 };
    UI.showOverlay('<div class="dlg mapd" role="dialog" aria-modal="true"><p>' + T('Нажми на карту там, где объект. Булавку можно двигать.') + '</p>' +
      '<div id="map" class="map"><p class="hint map-w">' + T('Загружаю карту…') + '</p></div>' +
      '<div class="dlg-b"><button class="btn ghost" data-act="map-me">' + T('Я на объекте') + '</button><button class="btn ghost" data-act="dlg-no">' + T('Отмена') + '</button>' +
      '<button class="btn primary" data-act="map-save">' + T('Сохранить точку') + '</button></div></div>');
    var M = UI._map = { path: c.path, cur: g ? { lat: g.lat, lng: g.lng } : null, map: null };
    leaflet().then(function () {
      var el = $('#map'), L = root.L;
      if (!el || UI._map !== M) return;
      el.innerHTML = '';
      var map = L.map(el).setView([st.lat, st.lng], g ? 17 : 12), mk = null;
      if (map.attributionControl) map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
      var icon = L.divIcon({ className: 'pin', iconSize: [30, 40], iconAnchor: [15, 38] });
      M.put = function (ll) {
        M.cur = { lat: ll.lat, lng: ll.lng };
        if (mk) { mk.setLatLng(ll); return; }
        mk = L.marker(ll, { icon: icon, draggable: true }).addTo(map);
        mk.on('dragend', function () { var q = mk.getLatLng(); M.cur = { lat: q.lat, lng: q.lng }; });
      };
      if (g) M.put(L.latLng(g.lat, g.lng));
      map.on('click', function (e) { M.put(e.latlng); });
      M.map = map;
      setTimeout(function () { if (UI._map === M) map.invalidateSize(); }, 60);
    }, function () {
      var el = $('#map');
      if (el) el.innerHTML = '<p class="hint map-w">' + T('Карта не загрузилась. Проверь связь или вставь ссылку из карт в поле «Точка на карте».') + '</p>';
    });
  };
  UI.acts['map-me'] = function () {
    var M = UI._map;
    if (!M || !M.map) return;
    if (!navigator.geolocation) { UI.toast(T('Браузер не даёт узнать место')); return; }
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (UI._map !== M || !M.map) return;
      var ll = root.L.latLng(pos.coords.latitude, pos.coords.longitude);
      M.map.setView(ll, 18);
      M.put(ll);
    }, function () { UI.toast(T('Не удалось узнать место. Разреши браузеру доступ к геопозиции')); }, { enableHighAccuracy: true, timeout: 12000 });
  };
  UI.acts['map-save'] = function () {
    var M = UI._map, w = M && St.get(M.path);
    if (!M || !w) return;
    if (!M.cur) { UI.toast(T('Сначала нажми на карту')); return; }
    var g = { lat: Math.round(M.cur.lat * 1e6) / 1e6, lng: Math.round(M.cur.lng * 1e6) / 1e6 }, path = M.path;
    w.d.geo = g;
    w.d.maplink = RM.Geo.fmt(g);
    UI.closeOverlay();
    UI.changed(path, true);
    UI.toast(T('Точка сохранена'));
  };

  UI.acts['copy-ask'] = function () {
    var c = UI.ctx();
    if (c.none) return;
    UI.copy(T('Сделай проект по объекту «{name}»: возьми обмер и пожелания из приложения «Система ремонта квартир».', { name: c.obj.name || '' }), T('Просьба скопирована. Вставь её в чат'));
  };
  UI.acts['room-add'] = function (el) {
    var c = UI.ctx();
    if (c.none || !c.can) return;
    var t = D.roomType(el.dataset.type), id = St.uid(), n = 0, same = 0;
    c.rooms.forEach(function (r) { n = Math.max(n, num(r.n)); if (r.type === t.id) same++; });
    St.put(c.path + '/rooms/' + id, { id: id, n: n + 1, name: t.name + (same ? ' ' + (same + 1) : ''), type: t.id, walls: [], diags: [], openings: [], points: [], h: null });
    UI.syncSum();
    UI.open['r-walls'] = true;
    UI.go('komnata', { room: id });
  };

  /* ============ Комната ============ */
  function curRoom(c) { return c.none ? null : c.rooms.filter(function (r) { return r.id === UI.nav.room; })[0] || null; }
  function wallOpts(r) {
    var n = r.walls.length;
    return [['', T('выбери стену')]].concat(r.walls.map(function (w, i) {
      return [i, T('Стена {n}', { n: i + 1 }) + ' (' + G.corner(i) + '–' + G.corner((i + 1) % n) + ')' + (num(w.len) ? ', ' + C.fmt(w.len) : '')];
    }));
  }
  var PF = {
    riserw: ['off', 'dist', 'dia'], risers: ['off', 'dist', 'dia'], riserh: ['off', 'dist', 'dia'], gas: ['off', 'dist', 'h'],
    rad: ['off', 'w', 'hh', 'h'], vent: ['off', 'h', 'w', 'hh'], panel: ['off', 'h', 'w', 'hh'], water: ['off', 'h'], socket: ['off', 'h'],
    ac: ['off', 'h', 'w'], beam: ['dist', 'w', 'h'], column: ['off', 'dist', 'w', 'd'], other: ['off', 'dist', 'h', 'w']
  };
  function PL(k) { return { off: T('От левого угла'), dist: T('Отступ от стены'), dia: T('Диаметр'), h: T('Низ от пола'), w: T('Ширина'), hh: T('Высота'), d: T('Глубина') }[k]; }

  UI.views.komnata = {
    render: function () {
      var c = UI.ctx(), r = curRoom(c);
      if (!r) return ('<div class="pg"><p class="lead">' + T('Комната не найдена.') + '</p><button class="btn" data-act="go" data-view="obmer">' + T('К списку комнат') + '</button></div>');
      var doc = c.path + '/rooms/' + r.id, g = c.geoms[r.id], dis = !c.can, n = r.walls.length, i, h = '<div class="pg">' + blocked(c);
      var idx = c.rooms.indexOf(r), next = c.rooms[idx + 1];
      h += '<div class="sub"><button class="back" data-act="go" data-view="obmer">' + T('‹ Комнаты') + '</button>' +
        (next ? '<button class="back" data-act="open-room" data-id="' + esc(next.id) + '">' + esc(next.name || T('Следующая')) + ' ›</button>' : '') + '</div>';
      h += '<div class="rtitle">' + inp(doc, 'name', r.name, { cls: 'in-title', ph: T('Название комнаты'), dis: dis, label: T('Название комнаты') }) +
        sel(doc, 'type', r.type, D.ROOM_TYPES.map(function (t) { return [t.id, t.name]; }), { re: 1, dis: dis, label: T('Тип комнаты') }) + '</div>';
      h += '<div class="plan-box" data-out="plan"></div><div class="stats" data-out="rstats"></div><p class="hint" data-out="legend"></p><div data-out="rchecks"></div>';

      /* 1. стены */
      var w = ('<p class="hint">' + T('Встань лицом к стене с дверью, через которую вошёл. Это стена 1. Дальше слева направо, по часовой стрелке.') + '</p>');
      for (i = 0; i < n; i++) {
        var wl = r.walls[i], a = wl.ang == null || wl.ang === '' ? 90 : num(wl.ang), mode = a === 90 ? 'in' : a === 270 ? 'out' : 'own', nc = G.corner((i + 1) % n);
        w += '<div class="wrow"><span class="wn">' + (i + 1) + '</span><span class="wab">' + G.corner(i) + '–' + nc + '</span>' +
          inp(doc, 'walls.' + i + '.len', wl.len, { t: 'int', ph: T('длина'), wall: i, cls: 'in-len', dis: dis, label: T('Длина стены {n} в миллиметрах', { n: i + 1 }) }) + '<span class="u">' + T('мм') + '</span>' +
          '<button class="ang ang-' + mode + '" data-act="wall-ang" data-i="' + i + '"' + (dis ? ' disabled' : '') + ' aria-label="' + T('Угол {x}: сменить вид', { x: nc }) + '">' +
          '<b>' + nc + '</b> ' + (mode === 'in' ? '90°' : mode === 'out' ? T('выступ') : T('свой')) + '</button>' +
          '<button class="x" data-act="wall-del" data-i="' + i + '"' + (dis ? ' disabled' : '') + ' aria-label="' + T('Удалить стену {n}', { n: i + 1 }) + '">×</button>';
        if (mode === 'own') w += '<label class="wown">' + T('Угол {x} внутри комнаты', { x: nc }) + ' ' + inp(doc, 'walls.' + i + '.ang', wl.ang, { t: 'num', cls: 'in-sm', dis: dis }) + ' °</label>';
        w += '</div>';
      }
      if (!dis) {
        w += '<div class="row">';
        if (!n) w += ('<button class="btn primary" data-act="preset" data-k="rect">' + T('Прямоугольная, 4 стены') + '</button><button class="btn" data-act="preset" data-k="l">' + T('Г-образная, 6 стен') + '</button>');
        w += '<button class="btn' + (n ? '' : ' ghost') + '" data-act="wall-add">' + T('Добавить стену') + '</button></div>';
        if (n) w += ('<p class="hint">' + T('Кнопка с буквой задаёт угол в конце стены: обычный 90°, выступ или свой.') + '</p>');
      }
      h += sec('r-walls', T('1. Стены'), w, { open: true, side: '<span data-out="nwalls"></span>' });

      /* 2. диагонали и высота */
      var cs = r.walls.map(function (x, j) { return [j, G.corner(j)]; }), d = '';
      d += ('<p class="hint">' + T('Диагональ показывает, прямые ли углы. В комнате из четырёх стен сними обе.') + '</p>');
      (r.diags || []).forEach(function (dg, j) {
        d += '<div class="drow">' + sel(doc, 'diags.' + j + '.a', dg.a, cs, { t: 'int', cls: 'in-c', dis: dis, label: T('От угла') }) + '<span class="u">–</span>' +
          sel(doc, 'diags.' + j + '.b', dg.b, cs, { t: 'int', cls: 'in-c', dis: dis, label: T('До угла') }) +
          inp(doc, 'diags.' + j + '.len', dg.len, { t: 'int', ph: T('длина'), cls: 'in-len', dis: dis, label: T('Длина диагонали в миллиметрах') }) + '<span class="u">' + T('мм') + '</span>' +
          '<button class="x" data-act="diag-del" data-i="' + j + '"' + (dis ? ' disabled' : '') + ' aria-label="' + T('Удалить диагональ') + '">×</button><span class="dres" data-out="dg' + j + '"></span></div>';
      });
      if (!dis && n >= 4) d += ('<div class="row"><button class="btn" data-act="diag-add">' + T('Добавить диагональ') + '</button></div>');
      var hc = '';
      for (i = 0; i < n; i++) hc += fld(T('Угол {x}', { x: G.corner(i) }), inp(doc, 'hc.' + i, (r.hc || [])[i], { t: 'int', dis: dis }), { unit: T('мм') });
      d += '<div class="grid2">' + fld(T('Высота потолка в центре'), inp(doc, 'h', r.h, { t: 'int', dis: dis }), { unit: T('мм') }) +
        fld(T('Перепад пола'), inp(doc, 'fd', r.fd, { t: 'int', dis: dis }), { unit: T('мм') }) + '</div>' +
        (n ? sec('r-hc', T('Высота по углам'), '<div class="grid3">' + hc + '</div>', { cls: 'inner' }) : '');
      h += sec('r-diag', T('2. Диагонали и высота'), d, { side: '<span data-out="ndiag"></span>' });

      /* 3. проёмы */
      var wo = wallOpts(r), to = [['', T('не указано')], ['out', T('Наружу: входная дверь')]].concat(c.rooms.filter(function (x) { return x.id !== r.id; }).map(function (x) { return [x.id, x.name || T('Комната')]; }));
      var op = ('<p class="hint">' + T('Расстояние меряй от левого угла стены, когда стоишь к ней лицом. Каждую дверь запиши в обеих комнатах.') + '</p>');
      (r.openings || []).forEach(function (o, j) {
        var p = 'openings.' + j, pass = G.isPass(o.kind);
        var b = '<div class="grid2">' +
          fld(T('Что это'), sel(doc, p + '.kind', o.kind, D.OPEN_KINDS.map(function (x) { return [x.id, x.name]; }), { re: 1, dis: dis })) +
          fld(T('На какой стене'), sel(doc, p + '.wall', o.wall, wo, { t: 'int', dis: dis })) +
          fld(T('От левого угла'), inp(doc, p + '.off', o.off, { t: 'int', dis: dis }), { unit: T('мм') }) +
          fld(T('Ширина'), inp(doc, p + '.w', o.w, { t: 'int', dis: dis }), { unit: T('мм') }) +
          fld(T('Высота'), inp(doc, p + '.h', o.h, { t: 'int', dis: dis }), { unit: T('мм') }) +
          (o.kind === 'window' || o.kind === 'niche' ? fld(o.kind === 'window' ? T('Подоконник от пола') : T('Низ от пола'), inp(doc, p + '.sill', o.sill, { t: 'int', dis: dis }), { unit: T('мм') }) : '') +
          fld(o.kind === 'window' ? T('Глубина откоса') : o.kind === 'niche' ? T('Глубина ниши') : T('Толщина стены'), inp(doc, p + '.depth', o.depth, { t: 'int', dis: dis }), { unit: T('мм') }) +
          (pass ? fld(T('Куда ведёт'), sel(doc, p + '.to', o.to || '', to, { dis: dis })) : '') +
          fld(T('Заметка'), inp(doc, p + '.note', o.note, { ph: T('Куда открывается, что оставить'), dis: dis }), { cls: 'wide' }) + '</div>' +
          (dis ? '' : '<button class="btn ghost sm danger-t" data-act="op-del" data-i="' + j + '">' + T('Удалить проём') + '</button>');
        op += sec('op-' + r.id + '-' + o.id, '<span data-out="op' + j + '"></span>', b, { cls: 'inner' });
      });
      if (!dis && n) {
        op += ('<p class="hint">' + T('Добавить:') + '</p><div class="chips">');
        D.OPEN_KINDS.forEach(function (k) { op += '<button class="chip-b" data-act="op-add" data-kind="' + k.id + '">' + esc(k.name) + '</button>'; });
        op += '</div>';
      } else if (!n) op += ('<p class="hint">' + T('Сначала впиши стены.') + '</p>');
      h += sec('r-open', T('3. Двери и окна'), op, { side: '<span data-out="nop"></span>' });

      /* 4. инженерка */
      var pt = ('<p class="hint">' + T('Всё, что нельзя двигать или что мешает мебели: стояки, радиаторы, вентиляция, щит, газ, балки, колонны.') + '</p>');
      (r.points || []).forEach(function (x, j) {
        var p = 'points.' + j, fs = PF[x.kind] || PF.other;
        var b = '<div class="grid2">' +
          fld(T('Что это'), sel(doc, p + '.kind', x.kind, D.POINT_KINDS.map(function (k) { return [k.id, k.name]; }), { re: 1, dis: dis })) +
          fld(x.kind === 'beam' ? T('Вдоль какой стены') : T('У какой стены'), sel(doc, p + '.wall', x.wall, wo, { t: 'int', dis: dis }));
        fs.forEach(function (k) {
          var lb = x.kind === 'beam' ? { dist: T('От стены до балки'), w: T('Ширина балки'), h: T('Низ балки от пола') }[k] : PL(k);
          b += fld(lb, inp(doc, p + '.' + k, x[k], { t: 'int', dis: dis }), { unit: T('мм') });
        });
        b += fld(T('Заметка'), inp(doc, p + '.note', x.note, { dis: dis }), { cls: 'wide' }) + '</div>' +
          (dis ? '' : '<button class="btn ghost sm danger-t" data-act="pt-del" data-i="' + j + '">' + T('Удалить') + '</button>');
        pt += sec('pt-' + r.id + '-' + x.id, '<span data-out="pt' + j + '"></span>', b, { cls: 'inner' });
      });
      if (!dis && n) {
        pt += ('<p class="hint">' + T('Добавить:') + '</p><div class="chips">');
        D.POINT_KINDS.forEach(function (k) { pt += '<button class="chip-b" data-act="pt-add" data-kind="' + k.id + '">' + esc(k.name) + '</button>'; });
        pt += '</div>';
      } else if (!n) pt += ('<p class="hint">' + T('Сначала впиши стены.') + '</p>');
      h += sec('r-pts', T('4. Стояки, радиаторы, щит'), pt, { side: '<span data-out="npt"></span>' });

      /* 5. отделка */
      h += sec('r-fin', T('5. Отделка и заметки'), '<div class="grid2">' +
        fld(T('Пол'), sel(doc, 'fl', C.floorFin(r), D.FLOORS, { dis: dis })) + fld(T('Стены'), sel(doc, 'wl', C.wallFin(r), D.WALLS, { dis: dis })) +
        fld(T('Заметки по комнате'), ta(doc, 'note', r.note, { rows: 3, ph: T('Состояние стен, что оставить, что снести'), dis: dis }), { cls: 'wide' }) + '</div>' +
        '<p class="hint">' + T('Отделка нужна смете: по ней считаются плитка, ламинат, покраска и обои.') + '</p>');

      /* 6. фото */
      h += sec('r-photo', T('6. Фото'), UI.photoGrid(doc, 'photos', r.photos, UI.canPhoto(c), UI.photoWhy(c)) +
        '<p class="hint">' + T('Сними каждую стену целиком, потолок, пол, стояки и щит крупно, окна.') + '</p>', { side: '<span data-out="nph"></span>' });

      if (!dis) h += ('<div class="row end"><button class="btn ghost sm danger-t" data-act="room-del">' + T('Удалить комнату') + '</button></div>');
      return h + '</div>';
    },
    outs: function () {
      var c = UI.ctx(), r = curRoom(c), o = {};
      if (!r) return o;
      var g = c.geoms[r.id], ck = C.roomChecks(r, g, c.rooms), n = r.walls.length;
      o.plan = Plan.room(r, g, { w: planW(), h: planH() });
      var st = [];
      if (g.closed) st.push('<span><b>' + C.fm2(g.area) + '</b> ' + T('м²') + '</span>');
      if (g.perim) st.push('<span>' + T('периметр') + ' <b>' + (g.perim / 1000).toFixed(2).replace('.', ',') + '</b> ' + T('м') + '</span>');
      if (num(r.h)) st.push('<span>' + T('высота') + ' <b>' + (num(r.h) / 1000).toFixed(2).replace('.', ',') + '</b> ' + T('м') + '</span>');
      if (g.closed) st.push('<span class="mut">' + (g.mode === 'tri' ? T('углы посчитаны по диагонали') : T('углы приняты как записаны')) + '</span>');
      o.rstats = st.join('');
      o.rchecks = ck.items.length ? H.issues(ck.items) : (n ? ('<p class="okline">' + T('Замечаний нет.') + '</p>') : '');
      var lg = [], seen = {};
      (r.openings || []).forEach(function (x) { var kk = D.openKind(x.kind); if (!seen['o' + kk.id]) { seen['o' + kk.id] = 1; lg.push(kk.code + ' ' + kk.name.toLowerCase()); } });
      (r.points || []).forEach(function (x) { var kk = D.pointKind(x.kind); if (!seen['p' + kk.id]) { seen['p' + kk.id] = 1; lg.push(x.kind === 'rad' ? T('рыжая полоса радиатор') : kk.code + ' ' + kk.name.toLowerCase()); } });
      o.legend = g.pts.length > 1 ? T('Цифры в кружках показывают номера стен, буквы обозначают углы.') + (lg.length ? ' ' + T('На плане: {list}.', { list: esc(lg.join(', ')) }) : '') : '';
      (r.diags || []).forEach(function (d, j) {
        var x = g.diags[j];
        if (!x) { o['dg' + j] = ''; return; }
        var ad = Math.abs(x.diff);
        o['dg' + j] = x.used ? ('<span class="t-info">' + T('по ней построен план') + '</span>') :
          '<span class="' + (ad > 25 ? 't-bad' : ad > 10 ? 't-warn' : 't-ok') + '">' + T('по расчёту {a}, разница {b} мм', { a: C.fmt(x.calc), b: (x.diff > 0 ? '+' : '−') + C.fmt(ad) }) + '</span>';
      });
      (r.openings || []).forEach(function (op, j) {
        var k = D.openKind(op.kind), wi = parseInt(op.wall, 10), t = '';
        if (G.isPass(op.kind) && op.to) { var tr = c.rooms.filter(function (x) { return x.id === op.to; })[0]; t = ' → ' + (op.to === 'out' ? T('наружу') : tr ? esc(tr.name || '') : ''); }
        o['op' + j] = '<b>' + esc(k.name) + '</b> <span class="mut">' + (wi >= 0 ? T('стена {n}', { n: wi + 1 }) : T('стена не выбрана')) +
          (num(op.w) ? ' · ' + C.fmt(op.w) + (num(op.h) ? '×' + C.fmt(op.h) : '') : '') + t + '</span>';
      });
      (r.points || []).forEach(function (p, j) {
        var wi = parseInt(p.wall, 10);
        o['pt' + j] = '<b>' + esc(D.pointKind(p.kind).name) + '</b> <span class="mut">' + (wi >= 0 ? T('стена {n}', { n: wi + 1 }) : T('стена не выбрана')) + (C.has(p.off) ? ' · ' + T('{n} от угла', { n: C.fmt(p.off) }) : '') + '</span>';
      });
      o.nwalls = n ? String(n) : '';
      o.ndiag = (r.diags || []).filter(function (d) { return G.validDiag(d, n); }).length || '';
      o.nop = (r.openings || []).length || '';
      o.npt = (r.points || []).length || '';
      o.nph = (r.photos || []).length || '';
      return o;
    },
    after: function () { UI.hiWall(); }
  };

  function withRoom(fn) {
    return function (el) {
      var c = UI.ctx(), r = curRoom(c);
      if (!r || !c.can) return;
      fn(r, c.path + '/rooms/' + r.id, el, c);
    };
  }
  UI.acts['wall-add'] = withRoom(function (r, doc) {
    r.walls.push({ len: null, ang: 90 });
    UI.focus = '#' + H.fid(doc, 'walls.' + (r.walls.length - 1) + '.len');
    UI.changed(doc, true);
  });
  UI.acts['wall-del'] = withRoom(function (r, doc, el) {
    var i = +el.dataset.i;
    r.walls.splice(i, 1);
    if (r.hc) r.hc.splice(i, 1);
    (r.openings || []).concat(r.points || []).forEach(function (x) {
      var w = parseInt(x.wall, 10);
      if (w === i) x.wall = null; else if (w > i) x.wall = w - 1;
    });
    r.diags = (r.diags || []).filter(function (d) { return +d.a !== i && +d.b !== i; });
    r.diags.forEach(function (d) { if (+d.a > i) d.a = +d.a - 1; if (+d.b > i) d.b = +d.b - 1; });
    UI.changed(doc, true);
  });
  UI.acts['wall-ang'] = withRoom(function (r, doc, el) {
    var w = r.walls[+el.dataset.i], a = w.ang == null || w.ang === '' ? 90 : num(w.ang);
    w.ang = a === 90 ? 270 : a === 270 ? 135 : 90;
    UI.changed(doc, true);
  });
  UI.acts.preset = withRoom(function (r, doc, el) {
    if (el.dataset.k === 'l') {
      r.walls = [90, 90, 270, 90, 90, 90].map(function (a) { return { len: null, ang: a }; });
      r.diags = [{ a: 0, b: 2, len: null }, { a: 1, b: 5, len: null }];
    } else {
      r.walls = [90, 90, 90, 90].map(function (a) { return { len: null, ang: a }; });
      r.diags = [{ a: 0, b: 2, len: null }, { a: 1, b: 3, len: null }];
    }
    UI.open['r-diag'] = true;
    UI.focus = '#' + H.fid(doc, 'walls.0.len');
    UI.changed(doc, true);
  });
  UI.acts['diag-add'] = withRoom(function (r, doc) {
    r.diags = r.diags || [];
    r.diags.push({ a: 0, b: Math.min(2, r.walls.length - 1), len: null });
    UI.focus = '#' + H.fid(doc, 'diags.' + (r.diags.length - 1) + '.len');
    UI.changed(doc, true);
  });
  UI.acts['diag-del'] = withRoom(function (r, doc, el) { r.diags.splice(+el.dataset.i, 1); UI.changed(doc, true); });
  UI.acts['op-add'] = withRoom(function (r, doc, el) {
    var o = { id: St.uid().slice(0, 5), kind: el.dataset.kind, wall: r.walls.length === 1 ? 0 : null, off: null, w: null, h: null, depth: null };
    if (G.isPass(o.kind)) o.to = '';
    r.openings = r.openings || [];
    r.openings.push(o);
    UI.open['op-' + r.id + '-' + o.id] = true;
    UI.focus = '#' + H.fid(doc, 'openings.' + (r.openings.length - 1) + '.wall');
    UI.changed(doc, true);
  });
  UI.acts['op-del'] = withRoom(function (r, doc, el) { r.openings.splice(+el.dataset.i, 1); UI.changed(doc, true); });
  UI.acts['pt-add'] = withRoom(function (r, doc, el) {
    var p = { id: St.uid().slice(0, 5), kind: el.dataset.kind, wall: null, off: null };
    r.points = r.points || [];
    r.points.push(p);
    UI.open['pt-' + r.id + '-' + p.id] = true;
    UI.focus = '#' + H.fid(doc, 'points.' + (r.points.length - 1) + '.wall');
    UI.changed(doc, true);
  });
  UI.acts['pt-del'] = withRoom(function (r, doc, el) { r.points.splice(+el.dataset.i, 1); UI.changed(doc, true); });
  UI.acts['room-del'] = withRoom(function (r, doc, el, c) {
    UI.confirm(T('Удалить комнату «{name}» со всеми размерами?', { name: r.name || '' }), T('Удалить'), function () {
      c.rooms.forEach(function (x) {
        var hit = false;
        (x.openings || []).forEach(function (o) { if (o.to === r.id) { o.to = ''; hit = true; } });
        if (hit && x.id !== r.id) St.touch(c.path + '/rooms/' + x.id);
      });
      St.remove(doc);
      UI.syncSum();
      UI.go('obmer', { room: null });
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);

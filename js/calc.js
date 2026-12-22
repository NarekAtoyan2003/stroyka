/* Расчёты: объёмы из обмера, проверки, смета, материалы, сроки, деньги, отчёты. Без работы с экраном. */
(function (root) {
  'use strict';
  var RM = root.RM = root.RM || {};
  var G = RM.Geom, D = RM.Data, T = RM.T;
  var num = G.num;

  function has(v) { return v != null && v !== ''; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function fmt(n) { return Math.round(num(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function fq(n) { n = r1(num(n)); return (n % 1 === 0 ? String(n) : n.toFixed(1)).replace('.', ','); }
  function fm2(n) { return num(n).toFixed(2).replace('.', ','); }
  function fdate(s) { if (!s) return ''; var p = String(s).split('-'); return p.length === 3 ? p[2] + '.' + p[1] : s; }
  function today() { return D.iso(new Date()); }
  function addDays(s, n) { var d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return D.iso(d); }
  function dayDiff(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }

  function wallFin(r) { return r.wl || D.roomType(r.type).wl; }
  function floorFin(r) { return r.fl || D.roomType(r.type).fl; }

  /* Объёмы одной комнаты. Площади в м², длины в метрах. */
  function roomQty(room, g) {
    var H = num(room.h) / 1000;
    var perim = g.perim / 1000, area = g.closed ? g.area : 0;
    var openA = 0, doorW = 0, slopes = 0, doors = 0, windows = 0;
    (room.openings || []).forEach(function (o) {
      var w = num(o.w) / 1000, h = num(o.h) / 1000;
      if (o.kind === 'window') { openA += w * h; windows++; slopes += 2 * h + w; }
      else if (G.isPass(o.kind)) { openA += w * h; doorW += w; doors++; }
    });
    return { area: area, perim: perim, H: H, walls: Math.max(0, perim * H - openA), doorW: doorW, slopes: slopes, doors: doors, windows: windows };
  }

  function objQty(rooms, geoms) {
    var q = { floor: 0, floorScreed: 0, wallsAll: 0, wallsPaint: 0, wallsPaper: 0, wallsTile: 0, floorLam: 0, floorTile: 0, wetFloor: 0,
      plinth: 0, slopes: 0, doorsInner: 0, windows: 0, ceil: 0, rooms: 0, wet: 0, radiators: 0, one: 1 };
    var seen = {}, kitchens = 0, baths = 0, wcs = 0;
    rooms.forEach(function (r) {
      var rq = roomQty(r, geoms[r.id]), t = r.type, wl = wallFin(r), fl = floorFin(r);
      q.rooms++;
      q.floor += rq.area;
      if (t !== 'balcony') { q.floorScreed += rq.area; q.ceil += rq.area; }
      q.wallsAll += rq.walls;
      if (wl === 'paint') q.wallsPaint += rq.walls; else if (wl === 'paper') q.wallsPaper += rq.walls; else if (wl === 'tile') q.wallsTile += rq.walls;
      if (fl === 'lam') { q.floorLam += rq.area; q.plinth += Math.max(0, rq.perim - rq.doorW); } else if (fl === 'tile') q.floorTile += rq.area;
      if (D.roomType(t).wet) { q.wetFloor += rq.area; q.wet++; }
      if (t === 'kitchen' || t === 'kitliv') kitchens++;
      if (t === 'bath') baths++;
      if (t === 'wc') wcs++;
      q.slopes += rq.slopes; q.windows += rq.windows;
      (r.points || []).forEach(function (p) { if (p.kind === 'rad') q.radiators++; });
      (r.openings || []).forEach(function (o) {
        if (o.kind === 'door' && o.to && o.to !== 'out') { var key = [r.id, o.to].sort().join('|'); seen[key] = (seen[key] || 0) + 1; }
      });
    });
    Object.keys(seen).forEach(function (k) { q.doorsInner += Math.ceil(seen[k] / 2); });
    q.elPoints = Math.ceil(q.floor * 1.0);
    q.plPoints = kitchens * 3 + baths * 6 + wcs * 3;
    q.fixtures = kitchens + baths * 3 + wcs * 2;
    Object.keys(q).forEach(function (k) { q[k] = Math.round(q[k] * 100) / 100; });
    return q;
  }

  /* Проверки комнаты. lv: bad — исправить, warn — присмотреться, todo — не заполнено, tip — совет. */
  function roomChecks(room, g, rooms) {
    var out = [], crit = [], n = g.n, C = G.corner;
    function add(lv, text) { out.push({ lv: lv, text: text }); }
    var wallsOk = n >= 3 && g.k === n;
    if (n < 3) add('todo', T('Добавь стены: нужно минимум три'));
    else if (!wallsOk) add('todo', T('Впиши длину стены {n}', { n: g.k + 1 }));
    crit.push(wallsOk);

    var closeOk = false;
    if (wallsOk) {
      if (g.mode === 'tri') {
        closeOk = true;
        var dev = 0, txt = [];
        g.angles.forEach(function (a, i) { dev = Math.max(dev, Math.abs(a - 90)); txt.push(C(i) + ' ' + a.toFixed(1).replace('.', ',') + '°'); });
        if (dev > 0.5) add('warn', T('Углы не прямые: {list}. Учти это для кухни и шкафов', { list: txt.join(', ') }));
      } else {
        if (Math.abs(g.angSum - g.angNeed) > 0.5) add('bad', T('Сумма углов {a}°, а должна быть {b}°. Проверь, где обычный угол, а где выступ', { a: r1(g.angSum), b: g.angNeed }));
        else if (!g.closed) add('bad', T('Контур не замыкается, расхождение {n} мм. Проверь длины стен', { n: fmt(g.miss) }));
        else if (g.miss > 40) add('bad', T('Стены не сходятся на {n} мм. Перемерь стены', { n: fmt(g.miss) }));
        else {
          closeOk = true;
          if (g.miss > 15) add('warn', T('Стены не сходятся на {n} мм. Сними диагонали: углы, похоже, не прямые', { n: fmt(g.miss) }));
        }
        if (g.closed && !g.cw) { closeOk = false; add('bad', T('Контур вывернут. Проверь порядок стен и углы')); }
      }
      if (g.cross) { closeOk = false; add('bad', T('Стены пересекаются. Проверь длины и углы')); }
      if (g.diagBad) add('bad', T('Диагональ не сходится с длинами стен. Перемерь диагональ'));
    }
    crit.push(closeOk);

    var diagN = 0, diagOk = true;
    (room.diags || []).forEach(function (d, j) {
      var r = g.diags[j];
      if (!r) return;
      diagN++;
      if (r.used) return;
      var ad = Math.abs(r.diff), nm = C(+d.a) + '–' + C(+d.b);
      if (ad > 25) { diagOk = false; add('bad', T('Диагональ {d} расходится на {n} мм. Перемерь её и стены', { d: nm, n: fmt(ad) })); }
      else if (ad > 10) add('warn', T('Диагональ {d} расходится на {n} мм', { d: nm, n: fmt(ad) }));
    });
    if (wallsOk && n >= 4 && diagN === 0) add('todo', n === 4 ? T('Сними диагональ: без неё не видно, прямые ли углы') : T('Сними две диагонали через комнату для контроля'));
    crit.push(n < 4 ? wallsOk : (diagN > 0 && diagOk));

    var hOk = num(room.h) > 0;
    if (!hOk) add('todo', T('Впиши высоту потолка'));
    var hs = [num(room.h)].concat((room.hc || []).map(num)).filter(function (v) { return v > 0; });
    if (hs.length > 1) { var sp = Math.max.apply(null, hs) - Math.min.apply(null, hs); if (sp > 20) add('warn', T('Высота потолка гуляет на {n} мм', { n: fmt(sp) })); }
    crit.push(hOk);

    var ops = room.openings || [], pass = 0, opOk = true, byWall = {};
    ops.forEach(function (o, j) {
      var k = D.openKind(o.kind), nm = k.name + ' ' + (j + 1), wi = parseInt(o.wall, 10), X = { x: nm };
      if (G.isPass(o.kind)) pass++;
      if (!(wi >= 0 && wi < n)) { opOk = false; add('todo', T('{x}: выбери стену', X)); return; }
      if (!(num(o.w) > 0)) { opOk = false; add('todo', T('{x}: впиши ширину', X)); return; }
      if (!(num(o.h) > 0)) { opOk = false; add('todo', T('{x}: впиши высоту', X)); }
      if (!has(o.off)) { opOk = false; add('todo', T('{x}: впиши расстояние от левого угла', X)); }
      if (g.lens[wi] > 0 && num(o.off) + num(o.w) > g.lens[wi] + 5) {
        opOk = false;
        add('bad', T('{x} не помещается на стене {n}: {a} мм при длине {b}', { x: nm, n: wi + 1, a: fmt(num(o.off) + num(o.w)), b: fmt(g.lens[wi]) }));
      }
      if (o.kind === 'window' && !has(o.sill)) { opOk = false; add('todo', T('{x}: впиши высоту подоконника', X)); }
      if (num(room.h) > 0 && num(o.sill) + num(o.h) > num(room.h)) { opOk = false; add('bad', T('{x} выше потолка', X)); }
      if (G.isPass(o.kind) && !o.to) { opOk = false; add('todo', T('{x}: укажи, куда ведёт', X)); }
      if (G.isPass(o.kind) && !has(o.depth)) add('tip', T('{x}: впиши толщину стены, она нужна для общего плана', X));
      (byWall[wi] = byWall[wi] || []).push({ a: num(o.off), b: num(o.off) + num(o.w), nm: nm, niche: o.kind === 'niche' });
    });
    Object.keys(byWall).forEach(function (wi) {
      var arr = byWall[wi];
      for (var i = 0; i < arr.length; i++) for (var j = i + 1; j < arr.length; j++) {
        if (arr[i].a < arr[j].b - 1 && arr[j].a < arr[i].b - 1) { opOk = false; add('bad', T('{a} и {b} накладываются на стене {n}', { a: arr[i].nm, b: arr[j].nm, n: +wi + 1 })); }
      }
    });
    if (wallsOk && pass === 0) { opOk = false; add('todo', T('Отметь дверь или проход')); }
    crit.push(opOk);

    (room.points || []).forEach(function (p, j) {
      var wi = parseInt(p.wall, 10), nm = D.pointKind(p.kind).name;
      if (!(wi >= 0 && wi < n)) add('todo', T('{x}: выбери стену', { x: nm }));
      else if (g.lens[wi] > 0 && num(p.off) > g.lens[wi] + 5) add('bad', T('{x} стоит за концом стены {n}', { x: nm, n: wi + 1 }));
    });
    var t = D.roomType(room.type);
    if (t.wet || room.type === 'kitchen' || room.type === 'kitliv') {
      var eng = (room.points || []).some(function (p) { return /^(riser|water|vent)/.test(p.kind); });
      if (!eng) add('todo', T('Отметь стояки, выводы воды и вентиляцию'));
      crit.push(eng);
    }
    if (rooms) {
      var byId = {};
      rooms.forEach(function (r) { byId[r.id] = r; });
      ops.forEach(function (o, j) {
        if (!G.isPass(o.kind) || !o.to || o.to === 'out') return;
        var B = byId[o.to];
        if (!B) return;
        var back = (B.openings || []).filter(function (x) { return G.isPass(x.kind) && x.to === room.id; });
        if (!back.length) add('tip', T('Запиши эту же дверь в комнате «{name}», тогда соберётся общий план', { name: B.name || '' }));
      });
    }
    if (wallsOk && !(room.photos || []).length) add('tip', T('Сними фото каждой стены, потолка и пола'));
    var done = crit.filter(Boolean).length;
    return { items: out, done: done, total: crit.length, ready: done === crit.length };
  }

  /* Готовность обмера по объекту. */
  function objChecks(obj, rooms, geoms) {
    var items = [], done = 0, total = 0, perRoom = {};
    function crit(ok, text) { total++; if (ok) done++; else items.push({ lv: 'todo', text: text }); }
    crit(has(obj.address), T('Впиши адрес объекта'));
    crit(rooms.length > 0, T('Добавь комнаты'));
    var entrance = false, panel = false;
    rooms.forEach(function (r) {
      var c = roomChecks(r, geoms[r.id], rooms), rn = r.name || T('Комната');
      perRoom[r.id] = c;
      done += c.done; total += c.total;
      c.items.forEach(function (it) { if (it.lv === 'bad') items.push({ lv: 'bad', text: rn + T(': ') + it.text, room: r.id }); });
      if (!c.ready && !c.items.some(function (it) { return it.lv === 'bad'; })) items.push({ lv: 'todo', text: T('{room}: заполнено {a} из {b}', { room: rn, a: c.done, b: c.total }), room: r.id });
      (r.openings || []).forEach(function (o) { if (o.to === 'out') entrance = true; });
      (r.points || []).forEach(function (p) { if (p.kind === 'panel') panel = true; });
    });
    if (rooms.length) {
      crit(entrance, T('Отметь входную дверь: у неё в поле «куда ведёт» стоит «наружу»'));
      crit(panel, T('Отметь электрощит'));
      var A = G.assemble(rooms, geoms);
      crit(A.single.length === 0 && A.unplaced.length === 0, T('Запиши двери с двух сторон, чтобы собрался общий план'));
    }
    var b = obj.brief || {}, filled = D.BRIEF.filter(function (f) { return has(b[f.id]); }).length;
    crit(filled >= 5, T('Заполни пожелания клиента: сейчас {a} из {b}', { a: filled, b: D.BRIEF.length }));
    var order = { bad: 0, todo: 1 };
    items.sort(function (x, y) { return order[x.lv] - order[y.lv]; });
    return { items: items, done: done, total: total, pct: total ? Math.round(done / total * 100) : 0, rooms: perRoom };
  }

  /* Смета. o: {base, est, q, money}. */
  function estimate(o) {
    var base = o.base || {}, est = o.est || {}, q = o.q || {};
    var markup = has(est.markup) ? num(est.markup) : (has(base.markup) ? num(base.markup) : D.MARKUP);
    var k = 1 + markup / 100;
    var lines = [], by = {}, works = { cost: 0, price: 0 }, noCost = 0, guess = 0;
    D.STAGES.forEach(function (s) { by[s.id] = { cost: 0, price: 0, mat: 0, lines: [], mats: [] }; });
    var all = D.WORKS.map(function (w) { return { w: w }; }).concat((est.custom || []).map(function (c) { return { c: c }; }));
    all.forEach(function (it) {
      var w = it.w, c = it.c, L;
      if (c) {
        var cc = num(c.cost), cq = num(c.qty);
        L = { id: c.id, st: c.st, name: c.name || T('Своя работа'), unit: c.unit || T('шт'), qty: cq, auto: cq, manual: true, guess: false,
          cost: cc > 0 ? cc : null, off: !!c.off, custom: true };
      } else {
        var ov = (est.lines || {})[w.id] || {};
        var auto = w.q ? num(q[w.q]) : 0;
        var bc = has((base.costs || {})[w.id]) ? num(base.costs[w.id]) : w.cost;
        var cost = has(ov.cost) ? num(ov.cost) : bc;
        L = { id: w.id, st: w.st, name: w.name, unit: w.unit, qty: has(ov.qty) ? num(ov.qty) : auto, auto: auto, manual: has(ov.qty), key: w.q,
          guess: !!D.GUESS[w.q] && !has(ov.qty), cost: cost > 0 ? cost : null, baseCost: bc > 0 ? bc : null, ownCost: has(ov.cost), off: !!ov.off, custom: false };
      }
      L.active = !L.off && L.qty > 0;
      L.price = L.cost ? Math.round(L.cost * k / 10) * 10 : 0;
      L.sumCost = L.active && L.cost ? Math.round(L.qty * L.cost) : 0;
      L.sumPrice = L.active && L.cost ? Math.round(L.qty * L.price) : 0;
      L.noCost = L.active && !L.cost;
      if (L.noCost) noCost++;
      if (L.guess && L.active) guess++;
      lines.push(L);
      var b = by[L.st] || (by[L.st] = { cost: 0, price: 0, mat: 0, lines: [], mats: [] });
      b.lines.push(L); b.cost += L.sumCost; b.price += L.sumPrice;
      works.cost += L.sumCost; works.price += L.sumPrice;
    });

    var p = est.params || {}, par = { pl: num(p.plaster) || 15, sc: num(p.screed) || 50 };
    var inRough = est.matRough !== false, inFinish = est.matFinish === true;
    var mats = [], matTotal = { rough: 0, finish: 0, inContract: 0, noPrice: 0 };
    D.MATS.forEach(function (m) {
      var ov = (est.mats || {})[m.id] || {};
      var auto = m.f(q, par);
      var qty = has(ov.qty) ? num(ov.qty) : auto;
      var price = has(ov.price) ? num(ov.price) : (has((base.mprices || {})[m.id]) ? num(base.mprices[m.id]) : 0);
      var inC = m.grp === 'rough' ? inRough : inFinish;
      var M = { id: m.id, st: m.st, grp: m.grp, name: m.name, unit: m.unit, norm: m.norm, auto: auto, qty: qty, manual: has(ov.qty),
        price: price > 0 ? price : null, ownPrice: has(ov.price), off: !!ov.off, inC: inC };
      M.active = !M.off && qty > 0;
      M.sum = M.active && M.price ? Math.round(qty * M.price) : 0;
      if (M.active && !M.price) matTotal.noPrice++;
      matTotal[m.grp] += M.sum;
      if (inC) { matTotal.inContract += M.sum; if (by[m.st]) by[m.st].mat += M.sum; }
      if (by[m.st]) by[m.st].mats.push(M);
      mats.push(M);
    });

    var extra = 0, extraWait = 0;
    ((o.money || {}).extra || []).forEach(function (x) { if (x.ok) extra += num(x.sum); else extraWait += num(x.sum); });
    var total = works.price + matTotal.inContract + extra;
    return { markup: markup, lines: lines, by: by, works: works, mats: mats, matTotal: matTotal, par: par, inRough: inRough, inFinish: inFinish,
      extra: extra, extraWait: extraWait, total: total, noCost: noCost, guess: guess, perM2: q.floor > 0 ? total / q.floor : 0,
      margin: works.price - works.cost };
  }

  /* Этапы: состояние, сроки, готовность к приёмке. */
  function stageChecks(s, st, rules) {
    var list = s.checks.map(function (t, i) { return { id: 'c' + i, text: t }; });
    ((rules || {})[s.id] || []).forEach(function (r) { list.push({ id: 'r' + r.id, text: r.text, own: true, rid: r.id }); });
    var ch = (st && st.checks) || {}, done = 0;
    list.forEach(function (c) { c.v = ch[c.id] || 0; if (c.v) done++; });
    return { list: list, done: done, total: list.length };
  }
  function stages(doc, rules) {
    doc = doc || {};
    var cur = doc.start || null, t = today(), out = [], doneN = 0, allN = 0, current = null, late = 0, finish = null;
    D.STAGES.forEach(function (s, i) {
      var st = (doc.st || {})[s.id] || {};
      var days = num(st.days) || s.days;
      var ck = stageChecks(s, st, rules);
      var x = { id: s.id, n: i + 1, name: s.name, s: s, st: st, status: st.status || 'new', skip: !!st.skip, days: days, checks: ck,
        photos: (st.photos || []).length, from: null, to: null, late: 0 };
      if (!x.skip) {
        allN++;
        if (cur) { x.from = cur; x.to = addDays(cur, days - 1); cur = addDays(cur, days); finish = x.to; }
        if (x.status === 'done') doneN++;
        else {
          if (!current) current = x;
          if (x.to && x.to < t && x.status !== 'new') x.late = dayDiff(x.to, t);
          else if (x.to && x.to < t && current === x) x.late = dayDiff(x.to, t);
          if (x.late > late) late = x.late;
        }
        x.canAccept = ck.done === ck.total && (!s.req || x.photos > 0);
      }
      out.push(x);
    });
    return { list: out, done: doneN, all: allN, current: current, late: late, finish: finish, start: doc.start || null };
  }

  function money(m, E) {
    var s = { in: 0, crew: 0, mat: 0, other: 0, by: {} };
    ((m || {}).pay || []).forEach(function (p) {
      var v = num(p.sum);
      if (s[p.kind] == null) return;
      s[p.kind] += v;
      if (p.st) { var b = s.by[p.st] = s.by[p.st] || { in: 0, crew: 0, mat: 0, other: 0 }; b[p.kind] += v; }
    });
    s.spent = s.crew + s.mat + s.other;
    s.hand = s.in - s.spent;
    s.contract = E ? E.total : 0;
    s.left = s.contract - s.in;
    return s;
  }

  function reportText(c) {
    var o = c.obj, S = c.S, M = c.M, E = c.E, L = [];
    L.push(T('Объект: {name}', { name: o.name || T('без названия') }) + (o.address ? ', ' + o.address : ''));
    L.push(T('Отчёт на {date}.', { date: fdate(today()) }));
    L.push('');
    var done = S.list.filter(function (x) { return !x.skip && x.status === 'done'; });
    if (done.length) {
      L.push(T('Сделано и принято:'));
      done.forEach(function (x) { L.push('• ' + x.n + '. ' + x.name + (x.st.done ? ', ' + T('принят {date}', { date: fdate(x.st.done) }) : '')); });
    } else L.push(T('Работы ещё не начаты.'));
    var cur = S.current;
    if (cur) {
      L.push('');
      L.push((cur.status === 'new' ? T('Следующий этап:') : cur.status === 'check' ? T('На приёмке:') : T('Сейчас в работе:')) + ' ' + cur.n + '. ' + cur.name +
        (cur.to ? ', ' + T('по плану до {date}', { date: fdate(cur.to) }) : '') + T('.'));
      var nx = S.list.filter(function (x) { return !x.skip && x.status !== 'done' && x !== cur; })[0];
      if (nx && cur.status !== 'new') L.push(T('Дальше:') + ' ' + nx.n + '. ' + nx.name + T('.'));
    } else if (S.all) { L.push(''); L.push(T('Все этапы приняты.')); }
    if (S.finish) L.push(T('Сдача по плану: {date}.', { date: fdate(S.finish) }));
    L.push('');
    L.push(T('Деньги: по договору {a} драм, оплачено {b}, остаток {c}.', { a: fmt(M.contract), b: fmt(M.in), c: fmt(Math.max(0, M.left)) }));
    if (cur && E.by[cur.id]) { var due = E.by[cur.id].price + E.by[cur.id].mat; if (due > 0) L.push(T('Платёж за этап «{name}»: {sum} драм после приёмки.', { name: cur.name, sum: fmt(due) })); }
    var ex = (c.money.extra || []);
    if (ex.length) {
      L.push(''); L.push(T('Допработы:'));
      ex.forEach(function (x) { L.push('• ' + (x.text || T('без описания')) + T(': ') + T('{sum} драм', { sum: fmt(x.sum) }) + ', ' + (x.ok ? T('согласовано') : T('ждёт согласования'))); });
    }
    return L.join('\n');
  }

  function estimateText(c) {
    var E = c.E, L = [];
    L.push(T('Смета: {name}', { name: c.obj.name || T('объект') }) + (c.obj.address ? ', ' + c.obj.address : ''));
    L.push(T('Площадь по полу {n} м².', { n: fm2(c.q.floor) }));
    D.STAGES.forEach(function (s, i) {
      var b = E.by[s.id], rows = b.lines.filter(function (l) { return l.active && l.cost; });
      var ms = b.mats.filter(function (m) { return m.active && m.price && m.inC; });
      if (!rows.length && !ms.length) return;
      L.push('');
      L.push((i + 1) + '. ' + s.name + T(': ') + T('{sum} драм', { sum: fmt(b.price + b.mat) }));
      rows.forEach(function (l) { L.push('   ' + l.name + T(': ') + fq(l.qty) + ' ' + l.unit + ' × ' + fmt(l.price) + ' = ' + fmt(l.sumPrice)); });
      ms.forEach(function (m) { L.push('   ' + m.name + T(': ') + fq(m.qty) + ' ' + m.unit + ' × ' + fmt(m.price) + ' = ' + fmt(m.sum)); });
    });
    L.push('');
    L.push(T('Работы: {sum} драм', { sum: fmt(E.works.price) }));
    if (E.matTotal.inContract) L.push(T('Материалы: {sum} драм', { sum: fmt(E.matTotal.inContract) }));
    if (E.extra) L.push(T('Допработы: {sum} драм', { sum: fmt(E.extra) }));
    L.push(T('Итого: {sum} драм', { sum: fmt(E.total) }));
    return L.join('\n');
  }

  /* Пакет данных для проекта: всё, что нужно, чтобы начертить и посчитать. */
  function exportPack(c) {
    var rooms = c.rooms.map(function (r) {
      var g = c.geoms[r.id], x = JSON.parse(JSON.stringify(r));
      x.calc = { area: Math.round(g.area * 100) / 100, perim: Math.round(g.perim), closed: g.closed, mode: g.mode, miss: Math.round(g.miss),
        pts: g.pts.map(function (p) { return [Math.round(p.x), Math.round(p.y)]; }), angles: g.angles.map(function (a) { return Math.round(a * 10) / 10; }) };
      return x;
    });
    return { kind: 'remont-object', v: 1, made: today(), object: c.obj, rooms: rooms, qty: c.q, estimate: { total: c.E.total, works: c.E.works, markup: c.E.markup } };
  }

  RM.Calc = { has: has, fmt: fmt, fq: fq, fm2: fm2, fdate: fdate, today: today, addDays: addDays, dayDiff: dayDiff, wallFin: wallFin, floorFin: floorFin,
    roomQty: roomQty, objQty: objQty, roomChecks: roomChecks, objChecks: objChecks, estimate: estimate, stageChecks: stageChecks, stages: stages,
    money: money, reportText: reportText, estimateText: estimateText, exportPack: exportPack };
  if (typeof module !== 'undefined' && module.exports) module.exports = RM.Calc;
})(typeof window !== 'undefined' ? window : globalThis);

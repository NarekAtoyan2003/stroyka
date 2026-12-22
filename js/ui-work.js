/* Экраны: смета, этапы, деньги, отчёт, база цен, инструкции. */
(function (root) {
  'use strict';
  var RM = root.RM, G = RM.Geom, D = RM.Data, C = RM.Calc, St = RM.Store, UI = RM.UI, H = UI.h;
  var esc = H.esc, inp = H.inp, sel = H.sel, ta = H.ta, chk = H.chk, fld = H.fld, sec = H.sec, chip = H.chip, num = G.num, $ = UI.$, T = RM.T;
  var fmt = C.fmt, fq = C.fq;
  function NONE() { return ('<div class="pg"><p class="lead">' + T('Объект не выбран.') + '</p><button class="btn primary" data-act="go" data-view="obekty">' + T('К списку объектов') + '</button></div>'); }
  function stName(k) { return { new: T('не начат'), work: T('в работе'), check: T('на приёмке'), done: T('принят'), skip: T('не нужен') }[k]; }
  function kv(rows) {
    return '<dl class="kv">' + rows.map(function (r) { return '<div' + (r[2] ? ' class="' + r[2] + '"' : '') + '><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>';
  }
  function dr(a, b) { return a && b ? C.fdate(a) + ' – ' + C.fdate(b) : T('срок появится после даты старта'); }

  /* ============ Смета ============ */
  UI.views.smeta = {
    render: function () {
      var c = UI.ctx();
      if (c.none) return NONE();
      var E = c.E, doc = c.path + '/parts/est', mdoc = c.path + '/parts/money', dis = !c.can, est = c.est;
      var h = '<div class="pg">' + UI.blocked(c) + '<section class="card sum"><div data-out="esum"></div><div data-out="ewarn"></div></section>';
      h += '<div class="grid2">' + fld(T('Наценка на работы'), inp(doc, 'markup', est.markup, { t: 'num', ph: String(C.has(c.base.markup) ? c.base.markup : D.MARKUP), dis: dis }), { unit: '%' }) +
        '<div class="fld"><span class="fl">' + T('Цены мастеров') + '</span><button class="btn" data-act="go" data-view="ceny">' + T('Открыть базу цен') + '</button></div></div>';
      D.STAGES.forEach(function (s, i) {
        var body = '';
        E.by[s.id].lines.forEach(function (L) {
          if (L.custom) {
            var j = (est.custom || []).findIndex(function (x) { return x.id === L.id; }), cu = est.custom[j], p = 'custom.' + j;
            body += '<div class="el el-own"><div class="el-top">' + inp(doc, p + '.name', cu.name, { ph: T('Название работы'), dis: dis, label: T('Название работы') }) + '<b class="el-sum" data-out="els-' + L.id + '"></b></div>' +
              '<div class="el-bot"><span class="el-q">' + inp(doc, p + '.qty', cu.qty, { t: 'num', ph: T('кол-во'), cls: 'in-sm', dis: dis, label: T('Количество') }) +
              inp(doc, p + '.unit', cu.unit, { cls: 'in-u', ph: T('ед.'), dis: dis, label: T('Единица') }) + '</span><span class="el-c"><i>' + T('мастеру') + '</i>' +
              inp(doc, p + '.cost', cu.cost, { t: 'money', ph: T('цена'), cls: 'in-sm', dis: dis, label: T('Цена мастера') }) + '</span>' +
              (dis ? '' : '<button class="x" data-act="est-del" data-id="' + esc(L.id) + '" aria-label="' + T('Удалить работу') + '">×</button>') + '</div><div class="el-n" data-out="elp-' + L.id + '"></div></div>';
          } else {
            var ov = (est.lines || {})[L.id] || {}, p2 = 'lines.' + L.id;
            body += '<div class="el"><div class="el-top">' + chk(doc, p2 + '.off', ov.off, esc(L.name), { not: true, dis: dis }) + '<b class="el-sum" data-out="els-' + L.id + '"></b></div>' +
              '<div class="el-bot"><span class="el-q">' + inp(doc, p2 + '.qty', ov.qty, { t: 'num', ph: fq(L.auto), cls: 'in-sm', dis: dis, label: T('Количество: {name}', { name: L.name }) }) + '<i>' + esc(L.unit) + '</i></span>' +
              '<span class="el-x" data-out="elp-' + L.id + '"></span><span class="el-c"><i>' + T('мастеру') + '</i>' +
              inp(doc, p2 + '.cost', ov.cost, { t: 'money', ph: L.baseCost ? fmt(L.baseCost) : T('цена'), cls: 'in-sm', dis: dis, label: T('Цена мастера: {name}', { name: L.name }) }) + '</span></div>' +
              '<div class="el-n" data-out="eln-' + L.id + '"></div></div>';
          }
        });
        if (!dis) body += '<button class="btn ghost sm" data-act="est-add" data-st="' + s.id + '">' + T('Добавить свою работу') + '</button>';
        h += sec('e-' + s.id, '<span class="sn">' + (i + 1) + '</span>' + esc(s.name), body, { side: '<b data-out="est-' + s.id + '"></b>', cls: 'st' });
      });

      var p3 = est.params || {}, mb = '<div class="grid2">' + fld(T('Слой штукатурки'), inp(doc, 'params.plaster', p3.plaster, { t: 'int', ph: '15', dis: dis }), { unit: T('мм') }) +
        fld(T('Толщина стяжки'), inp(doc, 'params.screed', p3.screed, { t: 'int', ph: '50', dis: dis }), { unit: T('мм') }) + '</div>' +
        '<div class="cks">' + chk(doc, 'matRough', est.matRough !== false, T('Черновые материалы входят в договор'), { dis: dis }) +
        chk(doc, 'matFinish', est.matFinish === true, T('Чистовые материалы входят в договор'), { dis: dis }) + '</div>';
      ['rough', 'finish'].forEach(function (grp) {
        mb += '<h3 class="h3">' + (grp === 'rough' ? T('Черновые') : T('Чистовые')) + '</h3>';
        E.mats.filter(function (m) { return m.grp === grp; }).forEach(function (M) {
          var ov = (est.mats || {})[M.id] || {}, p = 'mats.' + M.id, bp = (c.base.mprices || {})[M.id];
          mb += '<div class="el"><div class="el-top">' + chk(doc, p + '.off', ov.off, esc(M.name), { not: true, dis: dis }) + '<b class="el-sum" data-out="ems-' + M.id + '"></b></div>' +
            '<div class="el-bot"><span class="el-q">' + inp(doc, p + '.qty', ov.qty, { t: 'num', ph: fq(M.auto), cls: 'in-sm', dis: dis, label: T('Количество: {name}', { name: M.name }) }) + '<i>' + esc(M.unit) + '</i></span>' +
            '<span class="el-c"><i>' + T('цена') + '</i>' + inp(doc, p + '.price', ov.price, { t: 'money', ph: C.has(bp) ? fmt(bp) : T('цена'), cls: 'in-sm', dis: dis, label: T('Цена: {name}', { name: M.name }) }) + '</span></div>' +
            '<div class="el-n">' + T('Норма: {x}', { x: esc(M.norm) }) + '</div></div>';
        });
      });
      mb += ('<p class="hint">' + T('Кабель, трубы и приборы считаются после проекта: до него их количество неизвестно.') + '</p>');
      h += sec('e-mats', T('Материалы'), mb, { side: '<b data-out="emat"></b>' });

      var xb = ('<p class="hint">' + T('Всё, чего нет в смете. Согласуй с клиентом до выполнения, тогда сумма войдёт в договор.') + '</p>');
      (c.money.extra || []).forEach(function (x, j) {
        xb += '<div class="el"><div class="el-top">' + inp(mdoc, 'extra.' + j + '.text', x.text, { ph: T('Что добавили'), dis: dis, label: T('Описание допработы') }) + '</div>' +
          '<div class="el-bot"><span class="el-c"><i>' + T('сумма') + '</i>' + inp(mdoc, 'extra.' + j + '.sum', x.sum, { t: 'money', cls: 'in-sm', dis: dis, label: T('Сумма допработы') }) + '</span>' +
          chk(mdoc, 'extra.' + j + '.ok', x.ok, T('согласовано'), { dis: dis }) +
          (dis ? '' : '<button class="x" data-act="extra-del" data-i="' + j + '" aria-label="' + T('Удалить допработу') + '">×</button>') + '</div></div>';
      });
      if (!dis) xb += ('<button class="btn ghost sm" data-act="extra-add">' + T('Добавить допработу') + '</button>');
      h += sec('e-extra', T('Допработы'), xb, { side: '<b data-out="eextra"></b>' });
      h += ('<div class="row"><button class="btn primary" data-act="copy-est">' + T('Скопировать смету для клиента') + '</button></div></div>');
      return h;
    },
    outs: function () {
      var c = UI.ctx(), o = {};
      if (c.none) return o;
      var E = c.E;
      o.esum = '<div class="big"><b>' + fmt(E.total) + '</b><span>' + T('драм по договору') + '</span></div><p class="subn">' + T('за квадратный метр') + ' <b>' + fmt(E.perM2) + '</b></p>' +
        kv([[T('Работы'), fmt(E.works.price)], [T('Материалы в договоре'), fmt(E.matTotal.inContract)], [T('Допработы'), fmt(E.extra)],
          [T('Мастерам за работы'), fmt(E.works.cost)], [T('Маржа по плану'), fmt(E.margin), 'k-acc']]);
      var w = [];
      if (!(c.q.floor > 0)) w.push({ lv: 'todo', text: T('Обмера ещё нет, поэтому объёмы нулевые') });
      if (E.noCost) w.push({ lv: 'bad', text: T('Без цены: {n} работ. В итог они не вошли. Впиши цены мастеров', { n: E.noCost }) });
      if (E.guess) w.push({ lv: 'warn', text: T('Количество прикинуто в {n} строках: электрика и сантехника. Уточни по проекту', { n: E.guess }) });
      if (E.matTotal.noPrice) w.push({ lv: 'todo', text: T('Материалы без цены: {n}', { n: E.matTotal.noPrice }) });
      if (E.extraWait) w.push({ lv: 'warn', text: T('Допработы ждут согласования на {sum}', { sum: fmt(E.extraWait) }) });
      o.ewarn = H.issues(w);
      D.STAGES.forEach(function (s) { var b = E.by[s.id]; o['est-' + s.id] = b.price + b.mat ? fmt(b.price + b.mat) : '—'; });
      E.lines.forEach(function (L) {
        o['els-' + L.id] = L.active ? (L.cost ? fmt(L.sumPrice) : ('<span class="t-bad">' + T('нет цены') + '</span>')) : '<span class="mut">—</span>';
        if (L.custom) { o['elp-' + L.id] = L.cost ? T('клиенту {sum} за {unit}', { sum: fmt(L.price), unit: esc(L.unit) }) : ''; return; }
        o['elp-' + L.id] = L.cost ? '× ' + fmt(L.price) : '';
        var n = [];
        if (L.guess && !L.off) n.push(T('Прикидка: {x}. Уточни по проекту.', { x: D.GUESS[L.key] }));
        else if (L.manual && L.key && L.key !== 'one') n.push(T('По обмеру было бы {n} {unit}.', { n: fq(L.auto), unit: esc(L.unit) }));
        else if (!L.key && !L.manual) n.push(T('Количество впиши сам.'));
        if (L.noCost) n.push(T('Впиши цену мастера здесь или в базе цен.'));
        o['eln-' + L.id] = n.join(' ');
      });
      E.mats.forEach(function (M) { o['ems-' + M.id] = M.active ? (M.price ? fmt(M.sum) : '<span class="mut">' + fq(M.qty) + ' ' + esc(M.unit) + '</span>') : '<span class="mut">—</span>'; });
      o.emat = E.matTotal.rough + E.matTotal.finish ? fmt(E.matTotal.rough + E.matTotal.finish) : '—';
      o.eextra = E.extra + E.extraWait ? fmt(E.extra + E.extraWait) : '—';
      return o;
    }
  };
  function can(fn) { return function (el) { var c = UI.ctx(); if (c.none || !c.can) return; fn(c, el); }; }
  UI.acts['est-add'] = can(function (c, el) {
    c.est.custom = c.est.custom || [];
    c.est.custom.push({ id: 'u' + St.uid().slice(0, 5), st: el.dataset.st, name: '', unit: T('шт'), qty: null, cost: null });
    UI.focus = '#' + H.fid(c.path + '/parts/est', 'custom.' + (c.est.custom.length - 1) + '.name');
    UI.changed(c.path + '/parts/est', true);
  });
  UI.acts['est-del'] = can(function (c, el) {
    c.est.custom = (c.est.custom || []).filter(function (x) { return x.id !== el.dataset.id; });
    UI.changed(c.path + '/parts/est', true);
  });
  UI.acts['extra-add'] = can(function (c) {
    c.money.extra = c.money.extra || [];
    c.money.extra.push({ id: 'x' + St.uid().slice(0, 5), text: '', sum: null, ok: false, date: C.today() });
    UI.focus = '#' + H.fid(c.path + '/parts/money', 'extra.' + (c.money.extra.length - 1) + '.text');
    UI.changed(c.path + '/parts/money', true);
  });
  UI.acts['extra-del'] = can(function (c, el) { c.money.extra.splice(+el.dataset.i, 1); UI.changed(c.path + '/parts/money', true); });
  UI.acts['copy-est'] = function () { var c = UI.ctx(); if (!c.none) UI.copy(C.estimateText(c), T('Смета скопирована')); };

  /* ============ Этапы ============ */
  UI.views.etapy = {
    render: function () {
      var c = UI.ctx();
      if (c.none) return NONE();
      var sdoc = c.path + '/parts/stages', dis = !c.can;
      return '<div class="pg">' + UI.blocked(c) + '<section class="card"><div class="grid2">' + fld(T('Старт работ'), inp(sdoc, 'start', c.stages.start, { t: 'date', dis: dis })) +
        '<div class="fld"><span class="fl">' + T('Сдача по плану') + '</span><b class="bigv" data-out="sfin"></b></div></div><div data-out="ssum"></div></section>' +
        '<div class="slist" data-out="slist"></div><p class="hint">' + T('Срок каждого этапа меняется внутри этапа. Сроки по умолчанию примерные.') + '</p></div>';
    },
    outs: function () {
      var c = UI.ctx(), o = {};
      if (c.none) return o;
      var S = c.S, E = c.E;
      o.sfin = S.finish ? C.fdate(S.finish) : T('нет даты старта');
      var w = [{ lv: S.done === S.all && S.all ? 'ok' : 'info', text: T('Принято этапов: {a} из {b}', { a: S.done, b: S.all }) }];
      if (S.late) w.push({ lv: 'bad', text: T('Отставание от плана: {n} дн.', { n: S.late }) });
      o.ssum = H.issues(w);
      var h = '';
      S.list.forEach(function (x) {
        var b = E.by[x.id], cls = x.skip ? 'skip' : x.status;
        h += '<button class="srow s-' + cls + '" data-act="stage-open" data-id="' + x.id + '"><span class="sn">' + x.n + '</span><span class="sr-m"><span class="sr-n">' + esc(x.name) + '</span>' +
          '<span class="sr-d">' + (x.skip ? T('этап пропущен') : dr(x.from, x.to) + ' · ' + T('чек-лист {a} из {b}', { a: x.checks.done, b: x.checks.total })) + '</span></span>' +
          '<span class="sr-r">' + chip(x.late ? T('опоздание {n} дн.', { n: x.late }) : stName(cls), x.late ? 'c-bad' : 'c-' + cls) + (b.price + b.mat ? '<span class="sr-s">' + fmt(b.price + b.mat) + '</span>' : '') + '</span></button>';
      });
      o.slist = h;
      return o;
    }
  };

  function curStage(c) { return c.none ? null : c.S.list.filter(function (x) { return x.id === UI.nav.stage; })[0] || null; }
  UI.views.etap = {
    render: function () {
      var c = UI.ctx(), x = curStage(c);
      if (!x) return ('<div class="pg"><p class="lead">' + T('Этап не найден.') + '</p><button class="btn" data-act="go" data-view="etapy">' + T('К этапам') + '</button></div>');
      var s = x.s, sdoc = c.path + '/parts/stages', p = 'st.' + s.id, dis = !c.can, st = x.st, b = c.E.by[s.id];
      var nx = c.S.list[x.n], h = '<div class="pg">' + UI.blocked(c);
      h += '<div class="sub"><button class="back" data-act="go" data-view="etapy">' + T('‹ Этапы') + '</button>' + (nx ? '<button class="back" data-act="stage-open" data-id="' + nx.id + '">' + nx.n + '. ' + esc(nx.name) + ' ›</button>' : '') + '</div>';
      h += '<h1 class="h1"><span class="sn lg">' + x.n + '</span>' + esc(s.name) + '</h1><p class="lead">' + esc(s.goal) + '</p>';
      if (x.status === 'done' && !x.skip) {
        h += '<div class="note n-ok">' + (st.done ? T('Этап принят {date}.', { date: C.fdate(st.done) }) : T('Этап принят.')) + (dis ? '' : (' <button class="lnk" data-act="st-status" data-v="work">' + T('Вернуть в работу') + '</button>')) + '</div>';
      } else if (!x.skip) {
        h += ('<div class="seg" role="group" aria-label="' + T('Состояние этапа') + '">');
        [['new', T('Не начат')], ['work', T('В работе')], ['check', T('На приёмке')]].forEach(function (o) {
          h += '<button data-act="st-status" data-v="' + o[0] + '"' + (x.status === o[0] ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + (dis ? ' disabled' : '') + '>' + o[1] + '</button>';
        });
        h += '</div>';
      }
      h += '<div class="cks">' + chk(sdoc, p + '.skip', st.skip, T('Этот этап на объекте не нужен'), { re: 1, dis: dis }) + '</div>';
      if (x.skip) return h + '</div>';
      h += '<div class="grid2">' + fld(T('Срок этапа'), inp(sdoc, p + '.days', st.days, { t: 'int', ph: String(s.days), dis: dis }), { unit: T('дней') }) +
        '<div class="fld"><span class="fl">' + T('По плану') + '</span><b class="bigv" data-out="sdates"></b></div></div>';
      h += '<h2 class="h2">' + T('До начала должно быть готово') + '</h2><ul class="plain">' + s.pre.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
      var wk = b.lines.filter(function (l) { return l.active; }).map(function (l) { return '<li>' + esc(l.name) + ' <span class="mut">' + fq(l.qty) + ' ' + esc(l.unit) + '</span></li>'; })
        .concat(b.mats.filter(function (m) { return m.active; }).map(function (m) { return '<li class="mut">' + esc(m.name) + ': ' + fq(m.qty) + ' ' + esc(m.unit) + '</li>'; }));
      h += '<h2 class="h2">' + T('Работы и материалы этапа') + '</h2>' + (wk.length ? '<ul class="plain">' + wk.join('') + '</ul>' : ('<p class="hint">' + T('В смете на этот этап пока ничего нет.') + '</p>'));
      h += ('<h2 class="h2">' + T('Чек-лист приёмки') + ' <span class="h2-s" data-out="ckn"></span></h2><div class="ckl">');
      x.checks.list.forEach(function (k) {
        h += '<div class="ck-row v' + k.v + '"><button class="tick" data-act="check" data-id="' + esc(k.id) + '" data-v="1" aria-pressed="' + (k.v === 1) + '" aria-label="' + T('Выполнено') + '"' + (dis ? ' disabled' : '') + '>✓</button>' +
          '<span class="ck-t">' + esc(k.text) + (k.own ? (' <i class="own">' + T('своё правило') + '</i>') : '') + '</span>' +
          '<button class="na" data-act="check" data-id="' + esc(k.id) + '" data-v="2" aria-pressed="' + (k.v === 2) + '"' + (dis ? ' disabled' : '') + '>' + T('не нужно') + '</button>' +
          (k.own && St.canEditBase() ? '<button class="x" data-act="rule-del" data-rid="' + esc(k.rid) + '" aria-label="' + T('Удалить своё правило') + '">×</button>' : '') + '</div>';
      });
      h += '</div>';
      if (St.canEditBase()) {
        h += '<div class="addrule"><input class="in" id="rule-new" placeholder="' + T('Нашёл новую ошибку? Запиши правило') + '" aria-label="' + T('Новое правило для этого этапа') + '" autocomplete="off">' +
          '<button class="btn" data-act="rule-add">' + T('Добавить') + '</button></div><p class="hint">' + T('Своё правило появится в этом этапе на всех объектах.') + '</p>';
      }
      h += '<h2 class="h2">' + T('Фото') + ' <span class="h2-s">' + (s.req ? T('без них этап не принять') : T('по желанию')) + '</span></h2><ul class="plain">' + s.photos.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
        UI.photoGrid(sdoc, p + '.photos', st.photos, UI.canPhoto(c), UI.photoWhy(c));
      if (s.req && !UI.canPhoto(c) && !c.demo && c.can) {
        h += '<div class="cks">' + chk(sdoc, p + '.photoElse', st.photoElse, T('Фото сняты и лежат в телефоне или отправлены Клоду'), { re: 1 }) + '</div>';
      }
      h += fld(T('Заметки по этапу'), ta(sdoc, p + '.note', st.note, { rows: 3, ph: T('Что пошло не так, о чём договорились'), dis: dis }), { cls: 'wide' });
      h += '<h2 class="h2">' + T('Деньги этапа') + '</h2><div data-out="smoney"></div>' + (dis ? '' : '<div class="row"><button class="btn" data-act="pay-for" data-st="' + s.id + '">' + T('Записать платёж по этапу') + '</button></div>');
      h += '<div class="accept" data-out="sacc"></div></div>';
      return h;
    },
    outs: function () {
      var c = UI.ctx(), x = curStage(c), o = {};
      if (!x || x.skip) return o;
      var b = c.E.by[x.id], m = c.M.by[x.id] || { in: 0, crew: 0, mat: 0, other: 0 };
      o.sdates = dr(x.from, x.to);
      o.ckn = T('{a} из {b}', { a: x.checks.done, b: x.checks.total });
      o.smoney = kv([[T('По смете клиенту'), fmt(b.price + b.mat)], [T('Получено по этапу'), fmt(m.in)], [T('Мастерам по смете'), fmt(b.cost)], [T('Выплачено мастерам'), fmt(m.crew)], [T('Куплено материалов'), fmt(m.mat)]]);
      if (x.status === 'done') { o.sacc = ''; return o; }
      var photoOk = !x.s.req || x.photos > 0 || !!x.st.photoElse, left = x.checks.total - x.checks.done, ok = left === 0 && photoOk;
      var why = [];
      if (left) why.push(T('пунктов чек-листа: {n}', { n: left }));
      if (!photoOk) why.push(T('нужно фото скрытых работ'));
      o.sacc = '<button class="btn primary xl" data-act="st-accept"' + (ok && c.can ? '' : ' disabled') + '>' + T('Принять этап') + '</button>' +
        (ok ? ('<p class="hint">' + T('После приёмки запроси платёж у клиента и рассчитайся с мастером.') + '</p>') : '<p class="hint">' + T('Осталось: {list}.', { list: why.join(', ') }) + '</p>');
      return o;
    }
  };
  function stObj(c, id) { c.stages.st = c.stages.st || {}; return (c.stages.st[id] = c.stages.st[id] || {}); }
  UI.acts['st-status'] = can(function (c, el) {
    var x = curStage(c);
    if (!x) return;
    var st = stObj(c, x.id);
    st.status = el.dataset.v;
    delete st.done;
    UI.changed(c.path + '/parts/stages', true);
  });
  UI.acts['st-accept'] = can(function (c) {
    var x = curStage(c);
    if (!x) return;
    var st = stObj(c, x.id);
    st.status = 'done';
    st.done = C.today();
    UI.toast(T('Этап принят. Запроси платёж и рассчитайся с мастером'));
    UI.changed(c.path + '/parts/stages', true);
  });
  UI.acts.check = can(function (c, el) {
    var x = curStage(c);
    if (!x) return;
    var st = stObj(c, x.id), v = +el.dataset.v;
    st.checks = st.checks || {};
    if (st.checks[el.dataset.id] === v) delete st.checks[el.dataset.id]; else st.checks[el.dataset.id] = v;
    UI.changed(c.path + '/parts/stages', true);
  });
  UI.acts['rule-add'] = function () {
    var c = UI.ctx(), x = curStage(c), el = $('#rule-new'), t = el ? el.value.trim() : '';
    if (!x || !St.canEditBase()) return;
    if (!t) { UI.toast(T('Сначала впиши правило')); if (el) el.focus(); return; }
    var base = UI.base();
    base.rules = base.rules || {};
    (base.rules[x.id] = base.rules[x.id] || []).push({ id: St.uid().slice(0, 6), text: t });
    St.touch('settings/base');
    UI.toast(T('Правило добавлено для всех объектов'));
    UI.render(true);
  };
  UI.acts['rule-del'] = function (el) {
    var c = UI.ctx(), x = curStage(c);
    if (!x || !St.canEditBase()) return;
    UI.confirm(T('Удалить своё правило? Оно пропадёт из этого этапа на всех объектах.'), T('Удалить'), function () {
      var base = UI.base();
      base.rules[x.id] = (base.rules[x.id] || []).filter(function (r) { return r.id !== el.dataset.rid; });
      St.touch('settings/base');
      UI.render(true);
    });
  };
  UI.acts['pay-for'] = function (el) { UI.pay = { kind: 'in', st: el.dataset.st, sum: '', note: '', date: C.today() }; UI.go('dengi'); };

  /* ============ Деньги ============ */
  function payDraft() { return UI.pay || (UI.pay = { kind: 'in', st: '', sum: '', note: '', date: C.today() }); }
  function readPay() {
    var d = payDraft(), a = $('#pay-sum'), b = $('#pay-date'), s = $('#pay-st'), n = $('#pay-note');
    if (a) d.sum = a.value;
    if (b) d.date = b.value;
    if (s) d.st = s.value;
    if (n) d.note = n.value;
    return d;
  }
  UI.views.dengi = {
    render: function () {
      var c = UI.ctx();
      if (c.none) return NONE();
      var d = payDraft(), dis = !c.can, h = '<div class="pg">' + UI.blocked(c) + '<section class="card sum"><div data-out="msum"></div></section>';
      if (!dis) {
        h += ('<section class="card"><h2 class="h2">' + T('Записать платёж') + '</h2><div class="seg" role="group" aria-label="' + T('Вид платежа') + '">');
        D.PAY_KINDS.forEach(function (k) { h += '<button data-act="pay-kind" data-v="' + k[0] + '"' + (d.kind === k[0] ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + (k[2] || k[1]) + '</button>'; });
        h += '</div><div class="grid2"><label class="fld"><span class="fl">' + T('Сумма <i>драм</i>') + '</span><input class="in in-n" id="pay-sum" inputmode="numeric" autocomplete="off" value="' + esc(d.sum) + '"></label>' +
          '<label class="fld"><span class="fl">' + T('Дата') + '</span><input class="in" id="pay-date" type="date" value="' + esc(d.date) + '"></label>' +
          '<label class="fld"><span class="fl">' + T('Этап') + '</span><select class="in" id="pay-st"><option value="">' + T('без этапа') + '</option>' +
          D.STAGES.map(function (s, i) { return '<option value="' + s.id + '"' + (d.st === s.id ? ' selected' : '') + '>' + (i + 1) + '. ' + esc(s.name) + '</option>'; }).join('') + '</select></label>' +
          '<label class="fld"><span class="fl">' + T('За что') + '</span><input class="in" id="pay-note" autocomplete="off" value="' + esc(d.note) + '"></label></div>' +
          '<div class="row"><button class="btn primary" data-act="pay-add">' + T('Записать') + '</button></div></section>';
      }
      h += ('<h2 class="h2">' + T('Все платежи') + '</h2><div data-out="mlist"></div><h2 class="h2">' + T('По этапам') + '</h2><div class="tblw" data-out="mstages"></div></div>');
      return h;
    },
    outs: function () {
      var c = UI.ctx(), o = {};
      if (c.none) return o;
      var M = c.M, E = c.E;
      o.msum = '<div class="sum-top"><div class="big"><b>' + fmt(M.hand) + '</b><span>' + T('драм на руках') + '</span></div><div class="ready"><span class="rl">' + T('получено <b>{a}</b> из <b>{b}</b>', { a: fmt(M.in), b: fmt(M.contract) }) + '</span>' +
        '<span class="bar"><i style="width:' + (M.contract > 0 ? Math.min(100, Math.round(M.in / M.contract * 100)) : 0) + '%"></i></span></div></div>' +
        kv([[T('Договор'), fmt(M.contract)], [T('Осталось получить'), fmt(Math.max(0, M.left))], [T('Выплачено мастерам'), fmt(M.crew)], [T('Потрачено на материалы'), fmt(M.mat)],
          [T('Прочие расходы'), fmt(M.other)], [T('Маржа по плану'), fmt(E.margin), 'k-acc']]);
      var pays = (c.money.pay || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }), h = '';
      pays.forEach(function (p) {
        var kn = D.PAY_KINDS.filter(function (k) { return k[0] === p.kind; })[0], s = p.st ? D.stage(p.st) : null;
        h += '<div class="prow"><span class="pr-d">' + C.fdate(p.date) + '</span><span class="pr-m"><b>' + esc(kn ? kn[1] : '') + '</b>' +
          '<span class="mut">' + esc([s ? T('этап {n}', { n: D.STAGES.indexOf(s) + 1 }) : '', p.note || ''].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="pr-s ' + (p.kind === 'in' ? 't-ok' : '') + '">' + (p.kind === 'in' ? '+' : '−') + fmt(p.sum) + '</span>' +
          (c.can ? '<button class="x" data-act="pay-del" data-id="' + esc(p.id) + '" aria-label="' + T('Удалить платёж') + '">×</button>' : '') + '</div>';
      });
      o.mlist = h || ('<p class="hint">' + T('Платежей пока нет.') + '</p>');
      var t = ('<table class="tbl"><thead><tr><th>' + T('Этап') + '</th><th>' + T('По смете') + '</th><th>' + T('Получено') + '</th><th>' + T('Мастерам') + '</th></tr></thead><tbody>');
      c.S.list.forEach(function (x) {
        if (x.skip) return;
        var b = E.by[x.id], m = M.by[x.id] || { in: 0, crew: 0 };
        t += '<tr><td>' + x.n + '. ' + esc(x.name) + '</td><td>' + fmt(b.price + b.mat) + '</td><td>' + fmt(m.in) + '</td><td>' + fmt(m.crew) + '</td></tr>';
      });
      o.mstages = t + '</tbody></table>';
      return o;
    }
  };
  UI.acts['pay-kind'] = function (el) { readPay().kind = el.dataset.v; UI.render(true); };
  UI.acts['pay-add'] = can(function (c) {
    var d = readPay(), sum = parseInt(String(d.sum).replace(/[^\d]/g, ''), 10);
    if (!(sum > 0)) { UI.toast(T('Впиши сумму платежа')); var a = $('#pay-sum'); if (a) a.focus(); return; }
    c.money.pay = c.money.pay || [];
    c.money.pay.push({ id: 'y' + St.uid().slice(0, 6), date: d.date || C.today(), kind: d.kind, sum: sum, st: d.st || '', note: (d.note || '').trim() });
    UI.pay = { kind: d.kind, st: '', sum: '', note: '', date: C.today() };
    UI.toast(T('Платёж записан'));
    UI.changed(c.path + '/parts/money', true);
  });
  UI.acts['pay-del'] = can(function (c, el) {
    UI.confirm(T('Удалить запись о платеже?'), T('Удалить'), function () {
      c.money.pay = (c.money.pay || []).filter(function (p) { return p.id !== el.dataset.id; });
      UI.changed(c.path + '/parts/money', true);
    });
  });

  /* ============ Отчёт ============ */
  UI.views.otchet = {
    render: function () {
      var c = UI.ctx();
      if (c.none) return NONE();
      return '<div class="pg"><h2 class="h2">' + T('Отчёт клиенту') + '</h2><pre class="report" data-out="rep"></pre>' +
        '<div class="row"><button class="btn primary" data-act="copy-rep">' + T('Скопировать отчёт') + '</button></div>' +
        '<h2 class="h2">' + T('Объект в цифрах') + '</h2><div data-out="onums"></div>' +
        '<section class="card claude"><h2 class="h2">' + T('Данные для Клода') + '</h2><p data-out="handoff"></p><div class="row"><button class="btn" data-act="copy-pack">' + T('Скопировать данные объекта') + '</button>' +
        (St.downloads ? ('<button class="btn ghost" data-act="save-pack">' + T('Сохранить файлом') + '</button>') : '') + '</div></section></div>';
    },
    outs: function () {
      var c = UI.ctx(), o = {};
      if (c.none) return o;
      o.rep = esc(C.reportText(c));
      var q = c.q;
      o.onums = kv([[T('Площадь по полу'), C.fm2(q.floor) + ' ' + T('м²')], [T('Стены под отделку'), fq(q.wallsAll) + ' ' + T('м²')], [T('Потолки'), fq(q.ceil) + ' ' + T('м²')], [T('Плитка: стены и пол'), fq(q.wallsTile + q.floorTile) + ' ' + T('м²')],
        [T('Ламинат'), fq(q.floorLam) + ' ' + T('м²')], [T('Плинтус'), fq(q.plinth) + ' ' + T('м')], [T('Комнат'), String(q.rooms)], [T('Окон'), String(q.windows)], [T('Межкомнатных дверей'), String(q.doorsInner)]]);
      o.handoff = St.dbState === 'on' && St.kind === 'claude' && !c.demo ? T('Клод читает этот объект сам. Кнопка ниже нужна только как запас: если попросят переслать данные.') :
        T('Скопируй данные и вставь их в чат с Клодом: по ним он сделает план и проект.');
      return o;
    }
  };
  function pack(c) { return 'ДАННЫЕ ОБЪЕКТА для проекта ремонта\n' + JSON.stringify(C.exportPack(c)); } /*=*/
  UI.acts['copy-rep'] = function () { var c = UI.ctx(); if (!c.none) UI.copy(C.reportText(c), T('Отчёт скопирован')); };
  UI.acts['copy-pack'] = function () { var c = UI.ctx(); if (!c.none) UI.copy(pack(c), T('Данные скопированы. Вставь их в чат')); };
  UI.acts['save-pack'] = function () {
    var c = UI.ctx();
    if (c.none || !St.downloads) return;
    var name = 'obmer-' + (c.obj.name || 'obekt').toLowerCase().replace(/[^a-zа-яё\u0531-\u0587\d]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) + '.json';
    Promise.resolve(St.downloads.save({ filename: name, data: JSON.stringify(C.exportPack(c), null, 1) })).then(function () { UI.toast(T('Файл сохранён')); }, function (e) {
      UI.toast(e && e.code === 'declined' ? T('Сохранение отменено') : T('Сохранить файл не получилось. Скопируй данные кнопкой'));
    });
  };

  /* ============ База цен ============ */
  UI.views.ceny = {
    render: function () {
      var base = UI.base(), doc = 'settings/base', dis = !St.canEditBase();
      var h = ('<div class="pg"><h1 class="h1">' + T('База цен') + '</h1><p class="lead">' + T('Сколько берут твои мастера за единицу работы. Цена для клиента считается сама: цена мастера плюс наценка.') + '</p>');
      if (dis) h += ('<div class="note n-warn">' + T('Загружаю базу цен с сервера. Править можно будет через несколько секунд.') + '</div>');
      h += ('<div class="note">' + T('Серые цифры в полях взяты из открытых объявлений Еревана за 2026 год. Это ориентир, а не цены твоих мастеров. Спроси у трёх-пяти бригад и впиши свои. Все суммы в драмах.') + '</div>');
      h += '<div class="grid2">' + fld(T('Наценка по умолчанию'), inp(doc, 'markup', base.markup, { t: 'num', ph: String(D.MARKUP), dis: dis }), { unit: '%' }) + '</div>';
      D.STAGES.forEach(function (s, i) {
        var body = '';
        D.WORKS.filter(function (w) { return w.st === s.id; }).forEach(function (w) {
          body += '<div class="brow"><label class="br-n" for="' + H.fid(doc, 'costs.' + w.id) + '">' + esc(w.name) + ' <i>' + T('за {unit}', { unit: esc(w.unit) }) + '</i></label>' +
            inp(doc, 'costs.' + w.id, (base.costs || {})[w.id], { t: 'money', ph: w.cost ? fmt(w.cost) : T('нет цены'), cls: 'in-sm', dis: dis }) + '<span class="br-p" data-out="bp-' + w.id + '"></span></div>';
        });
        h += sec('b-' + s.id, '<span class="sn">' + (i + 1) + '</span>' + esc(s.name), body, { side: '<span data-out="bn-' + s.id + '"></span>', cls: 'st', open: i === 0 });
      });
      var mb = '';
      D.MATS.forEach(function (m) {
        mb += '<div class="brow"><label class="br-n" for="' + H.fid(doc, 'mprices.' + m.id) + '">' + esc(m.name) + ' <i>' + T('за {unit}', { unit: esc(m.unit) }) + '</i></label>' +
          inp(doc, 'mprices.' + m.id, (base.mprices || {})[m.id], { t: 'money', ph: T('цена'), cls: 'in-sm', dis: dis }) + '<span class="br-p"></span></div>';
      });
      h += sec('b-mats', T('Материалы'), mb, { side: '<span data-out="bn-mats"></span>' });
      return h + '</div>';
    },
    outs: function () {
      var base = UI.base(), o = {}, k = 1 + (C.has(base.markup) ? num(base.markup) : D.MARKUP) / 100;
      D.STAGES.forEach(function (s) {
        var all = D.WORKS.filter(function (w) { return w.st === s.id; }), n = 0;
        all.forEach(function (w) {
          var own = C.has((base.costs || {})[w.id]), cost = own ? num(base.costs[w.id]) : w.cost;
          if (cost > 0) n++;
          o['bp-' + w.id] = cost > 0 ? (own ? '' : ('<span class="tag">' + T('ориентир') + '</span> ')) + T('клиенту {sum}', { sum: fmt(Math.round(cost * k / 10) * 10) }) : ('<span class="t-bad">' + T('впиши цену') + '</span>');
        });
        o['bn-' + s.id] = T('{a} из {b}', { a: n, b: all.length });
      });
      o['bn-mats'] = T('{a} из {b}', { a: D.MATS.filter(function (m) { return C.has((base.mprices || {})[m.id]); }).length, b: D.MATS.length });
      return o;
    }
  };

  /* ============ Как это работает ============ */
  UI.views.sistema = {
    render: function () {
      var h = ('<div class="pg guide"><h1 class="h1">' + T('Как это работает') + '</h1><p class="lead">' + T('Система ведёт объект от заявки до сдачи. Ниже правила и инструкции по каждому шагу.') + '</p>');
      D.GUIDE.forEach(function (g, i) { h += sec(g.id, esc(g.title), g.html, { open: i === 0 }); });
      var st = '<ol class="g-ol">';
      D.STAGES.forEach(function (s) { st += '<li><b>' + esc(s.name) + '.</b> ' + esc(s.goal) + '</li>'; });
      h += sec('g-stages', T('Тринадцать этапов работ'), st + '</ol><p>' + T('Порядок рассчитан на отделку после черновой коробки. Чек-лист, фото и срок каждого этапа открываются на вкладке «Этапы».') + '</p>');
      return h + '<div class="row"><button class="btn primary" data-act="go" data-view="obekty">' + T('К объектам') + '</button></div></div>';
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

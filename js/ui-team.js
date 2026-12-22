/* Экраны сайта с сервером команды: вход, команда, журнал изменений. Внутри Клода и без сервера они не показываются. */
(function (root) {
  'use strict';
  var RM = root.RM, UI = RM.UI, St = RM.Store, B = RM.Backend, C = RM.Calc, D = RM.Data, T = RM.T, H = UI.h, esc = H.esc, $ = UI.$;
  var Gate = RM.Gate = { mode: 'new', busy: false, err: '', v: { name: '', login: '', pass: '' } };

  function errText(code) {
    var m = {
      bad_login: T('Логин должен быть от трёх знаков и без пробелов'),
      bad_name: T('Впиши имя и фамилию'),
      bad_pass: T('Пароль должен быть не короче шести знаков'),
      need_invite: T('Нужна ссылка-приглашение от руководителя. Если ссылка была, она могла устареть'),
      login_taken: T('Такой логин уже занят. Если это ты, нажми «У меня есть логин»'),
      bad_auth: T('Логин или пароль не подошли'),
      too_many: T('Слишком много попыток. Подожди пятнадцать минут'),
      forbidden: T('Это может делать только руководитель'),
      unavailable: T('Нет связи с сервером. Проверь интернет и попробуй ещё раз')
    };
    return m[code] || T('Сервер ответил ошибкой. Попробуй позже');
  }
  function fail(e) { return errText(e && e.code === 'unavailable' ? 'unavailable' : 'server'); }
  function stamp(ms) {
    if (!ms) return '';
    var d = new Date(+ms);
    return { day: C.fdate(D.iso(d)), time: ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2), iso: D.iso(d) };
  }
  function roleName(r) { return { owner: T('руководитель'), member: T('в команде'), pending: T('ждёт допуска'), blocked: T('доступ закрыт') }[r] || r; }

  /* ---------- вход ---------- */
  function gateEl() {
    var g = $('#gate');
    if (!g) {
      g = document.createElement('div'); g.id = 'gate'; g.hidden = true;
      document.body.appendChild(g);
      g.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
        e.preventDefault();
        var b = $('[data-act=gate-join], [data-act=gate-login]', g);
        if (b && !b.disabled) b.click();
      });
    }
    return g;
  }
  function readGate() {
    ['name', 'login', 'pass'].forEach(function (k) { var el = $('#g-' + k); if (el) Gate.v[k] = el.value; });
  }
  function gfld(id, label, type, ac, extra) {
    return '<label class="fld"><span class="fl">' + label + '</span><input class="in" id="g-' + id + '" type="' + type + '" autocomplete="' + ac + '" value="' + esc(Gate.v[id] || '') + '"' + (extra || '') + '></label>';
  }
  Gate.render = function () {
    var g = gateEl(), s = B.state, h;
    if (s === 'in' || s === 'off') { g.hidden = true; g.innerHTML = ''; return; }
    readGate();
    var hy = RM.lang() === 'hy';
    h = '<div class="gate-box"><div class="gate-top"><span class="gate-k">' + T('Система ремонта') + '</span>' +
      '<button class="btn sm ghost" data-act="lang" lang="' + (hy ? 'ru' : 'hy') + '">' + (hy ? 'РУС' : 'ՀԱՅ') + '</button></div>';
    if (s === 'boot') h += '<p class="lead">' + T('Подключаюсь к серверу…') + '</p>';
    else if (s === 'pending') {
      h += '<h1 class="h1">' + T('Заявка отправлена') + '</h1><p class="lead">' + T('Как только руководитель тебя допустит, приложение откроется.') + '</p>' +
        '<div class="row"><button class="btn primary" data-act="gate-check">' + T('Проверить сейчас') + '</button><button class="btn ghost" data-act="gate-out">' + T('Выйти') + '</button></div>';
    } else if (s === 'blocked') {
      h += '<h1 class="h1">' + T('Доступ закрыт') + '</h1><p class="lead">' + T('Руководитель закрыл тебе доступ к приложению.') + '</p>' +
        '<div class="row"><button class="btn primary" data-act="gate-check">' + T('Проверить сейчас') + '</button><button class="btn ghost" data-act="gate-out">' + T('Выйти') + '</button></div>';
    } else {
      var first = !!(B.info && B.info.owner === false), inv = B.invite(), isNew = Gate.mode === 'new';
      h += '<h1 class="h1">' + T('Вход') + '</h1><div class="seg" role="group">' +
        '<button data-act="gate-mode" data-v="new"' + (isNew ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + T('Я здесь впервые') + '</button>' +
        '<button data-act="gate-mode" data-v="old"' + (!isNew ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + T('У меня есть логин') + '</button></div>';
      if (isNew) {
        if (first) h += '<div class="note n-ok">' + T('Ты первый. Станешь руководителем: будешь видеть команду и журнал изменений.') + '</div>';
        else if (!inv && B.info) h += '<div class="note n-warn">' + T('Чтобы войти впервые, открой ссылку-приглашение от руководителя.') + '</div>';
        h += gfld('name', T('Имя и фамилия'), 'text', 'name') + gfld('login', T('Логин'), 'text', 'username', ' autocapitalize="none" spellcheck="false"') +
          gfld('pass', T('Пароль'), 'password', 'new-password') +
          '<p class="hint">' + T('Логином может быть номер телефона. Пароль не короче шести знаков. Устройство запомнит тебя, вводить их каждый раз не придётся.') + '</p>' +
          '<button class="btn primary xl" data-act="gate-join"' + (Gate.busy ? ' disabled' : '') + '>' + T('Войти в команду') + '</button>';
      } else {
        h += gfld('login', T('Логин'), 'text', 'username', ' autocapitalize="none" spellcheck="false"') + gfld('pass', T('Пароль'), 'password', 'current-password') +
          '<p class="hint">' + T('Забыл пароль? Попроси руководителя поставить новый.') + '</p>' +
          '<button class="btn primary xl" data-act="gate-login"' + (Gate.busy ? ' disabled' : '') + '>' + T('Войти') + '</button>';
      }
      if (B.offline && !Gate.err) h += '<div class="note n-warn">' + errText('unavailable') + '</div>';
    }
    if (Gate.err) h += '<div class="note n-warn" role="alert">' + esc(Gate.err) + '</div>';
    g.innerHTML = h + '</div>';
    g.hidden = false;
  };
  function submit(kind) {
    if (Gate.busy) return;
    readGate();
    var v = Gate.v, name = String(v.name || '').trim(), login = String(v.login || '').trim(), pass = String(v.pass || '');
    if (kind === 'join' && name.length < 2) { Gate.err = errText('bad_name'); return Gate.render(); }
    if (login.length < 3 || /\s/.test(login)) { Gate.err = errText('bad_login'); return Gate.render(); }
    if (pass.length < 6) { Gate.err = kind === 'join' ? errText('bad_pass') : errText('bad_auth'); return Gate.render(); }
    Gate.busy = true; Gate.err = ''; Gate.render();
    (kind === 'join' ? B.join(name, login, pass) : B.login(login, pass)).then(function (r) {
      Gate.busy = false;
      if (r.error) { Gate.err = errText(r.error); Gate.render(); return; }
      Gate.v.pass = ''; Gate.err = '';
      Gate.render();
    }, function (e) { Gate.busy = false; Gate.err = fail(e); Gate.render(); });
  }
  UI.acts['gate-mode'] = function (el) { readGate(); Gate.mode = el.dataset.v; Gate.err = ''; Gate.render(); };
  UI.acts['gate-join'] = function () { submit('join'); };
  UI.acts['gate-login'] = function () { submit('login'); };
  UI.acts['gate-check'] = function () { B.recheck().then(function () { if (B.state !== 'in') UI.toast(T('Пока без изменений')); }); };
  UI.acts['gate-out'] = function () { leave(); };
  function leave() {
    St.wipe();
    team.data = null; hist.items = null;
    B.logout();
    UI.go('obekty', { obj: UI.objectIds()[0] || null, room: null, stage: null });
  }
  UI.acts['team-out'] = function () {
    if (St.pending()) UI.confirm(T('На этом устройстве есть правки, которые ещё не ушли на сервер. При выходе они пропадут. Выйти?'), T('Выйти'), leave);
    else UI.confirm(T('Выйти из приложения на этом устройстве?'), T('Выйти'), leave);
  };
  var langAct = UI.acts.lang;
  UI.acts.lang = function () { langAct(); Gate.render(); };
  Gate.start = function () {
    var was = B.state;
    B.onState = function () {
      Gate.render();
      if (B.state === 'in' && was !== 'in') { if (St.dbState === 'on') St.syncSoon(0); UI.render(true); }
      /* сервер перестал узнавать устройство или доступ закрыли: с телефона убирается всё загруженное */
      if (was === 'in' && (B.state === 'out' || B.state === 'blocked')) { St.wipe(); team.data = null; hist.items = null; UI.go('obekty', { obj: UI.objectIds()[0] || null, room: null, stage: null }); }
      was = B.state;
    };
    B.start();
  };

  /* ---------- полоса под списком объектов ---------- */
  UI.siteBar = function () {
    if (RM.env.inClaude()) return '';
    var h = '';
    if (St.kind === 'remote' && B.user) {
      h += '<div class="tbar"><p class="tb-me">' + T('Ты вошёл как {name}', { name: '<b>' + esc(B.user.name) + '</b>' }) + '</p><div class="links">' +
        '<button class="btn ghost" data-act="team-open">' + T('Команда') + '</button><button class="btn ghost" data-act="hist-open">' + T('Журнал') + '</button></div></div>';
    }
    else if (!B.ready()) {
      h += '<div class="note">' + T('Сейчас данные живут только в этом телефоне.') + ' <a class="lnk" href="setup.html">' + T('Подключить общую базу для команды') + '</a></div>';
    }
    return h + '<p class="ver">' + T('Версия {v}', { v: esc((RM.CFG && RM.CFG.version) || '') }) + '</p>';
  };
  /* объект целиком удаляет только руководитель */
  UI.noDelete = function () { return St.kind === 'remote' && !B.isOwner(); };
  UI.histBtn = function (c) {
    if (St.kind !== 'remote' || c.demo) return '';
    return '<button class="btn ghost sm" data-act="hist-open" data-obj="' + esc(c.id) + '">' + T('Кто и что менял') + '</button>';
  };

  /* ---------- команда ---------- */
  var team = { data: null, loading: false, err: '' };
  function loadTeam() {
    team.loading = true; team.err = '';
    B.team().then(function (r) { team.loading = false; if (r.error) team.err = errText(r.error); else team.data = r; if (UI.nav.view === 'komanda') UI.render(true); },
      function (e) { team.loading = false; team.err = fail(e); if (UI.nav.view === 'komanda') UI.render(true); });
  }
  UI.acts['team-open'] = function () { team.data = null; team.err = ''; UI.go('komanda'); };
  UI.views.komanda = {
    title: function () { return T('Команда'); },
    render: function () {
      var h = '<div class="pg"><div class="sub"><button class="back" data-act="go" data-view="obekty">‹ ' + T('Объекты') + '</button></div><h1 class="h1">' + T('Команда') + '</h1>';
      if (St.kind !== 'remote' || !B.user) return h + '<p class="lead">' + T('Команда появится, когда приложение подключено к серверу.') + '</p></div>';
      h += '<section class="card"><p class="tb-me">' + T('Ты вошёл как {name}', { name: '<b>' + esc(B.user.name) + '</b>' }) + ' · ' + roleName(B.user.role) + '</p>' +
        '<div class="row"><button class="btn sm" data-act="team-mypass">' + T('Сменить мой пароль') + '</button><button class="btn sm ghost" data-act="team-out">' + T('Выйти') + '</button></div></section>';
      if (team.err) return h + '<div class="note n-warn">' + esc(team.err) + '</div><div class="row"><button class="btn" data-act="team-open">' + T('Обновить') + '</button></div></div>';
      if (!team.data) return h + '<p class="hint">' + T('Загружаю…') + '</p></div>';
      var d = team.data, own = B.isOwner();
      if (own) {
        h += '<section class="card"><h2 class="h2">' + T('Ссылка-приглашение') + '</h2><p>' + T('Отправь её человеку. Он откроет ссылку, впишет имя, логин и пароль и попадёт в команду.') + '</p>' +
          '<div class="row"><button class="btn primary" data-act="team-invite">' + T('Скопировать ссылку') + '</button><button class="btn ghost" data-act="team-newinvite">' + T('Сменить ссылку') + '</button></div>' +
          '<label class="ck"><input type="checkbox" id="team-approve"' + (d.approve ? ' checked' : '') + '><span>' + T('Новых впускать только после моего подтверждения') + '</span></label></section>';
      }
      h += '<h2 class="h2">' + T('Люди') + '</h2><div class="tlist">';
      d.users.forEach(function (u) {
        var seen = stamp(u.seen), me = u.id === B.user.id, a = '';
        if (own && !me && u.role !== 'owner') {
          if (u.role === 'pending') a += '<button class="btn sm primary" data-act="team-role" data-id="' + esc(u.id) + '" data-v="member">' + T('Допустить') + '</button><button class="btn sm ghost" data-act="team-role" data-id="' + esc(u.id) + '" data-v="blocked">' + T('Отклонить') + '</button>';
          else if (u.role === 'member') a += '<button class="btn sm ghost" data-act="team-pass" data-id="' + esc(u.id) + '">' + T('Новый пароль') + '</button><button class="btn sm ghost danger-t" data-act="team-role" data-id="' + esc(u.id) + '" data-v="blocked">' + T('Закрыть доступ') + '</button>';
          else a += '<button class="btn sm" data-act="team-role" data-id="' + esc(u.id) + '" data-v="member">' + T('Вернуть доступ') + '</button>';
        }
        h += '<div class="trow"><div class="tr-top"><b class="tr-n">' + esc(u.name) + (me ? ' <i>' + T('это ты') + '</i>' : '') + '</b>' + H.chip(roleName(u.role), 'c-' + (u.role === 'pending' ? 'warn' : u.role === 'blocked' ? 'bad' : u.role === 'owner' ? 'work' : 'ok')) + '</div>' +
          (own ? '<div class="tr-s">' + (u.login ? T('логин {x}', { x: '<span class="mono">' + esc(u.login) + '</span>' }) + ' · ' : '') + (seen ? T('в сети {d} в {t}', { d: seen.day, t: seen.time }) : T('ещё не заходил')) + '</div>' : '') +
          (a ? '<div class="row">' + a + '</div>' : '') + '</div>';
      });
      return h + '</div><div class="row"><button class="btn ghost" data-act="team-open">' + T('Обновить') + '</button></div></div>';
    },
    after: function () {
      if (St.kind === 'remote' && B.user && !team.data && !team.loading && !team.err) loadTeam();
      var c = $('#team-approve');
      if (c && !c._w) { c._w = 1; c.addEventListener('change', function () { B.teamCfg({ approve: c.checked }).then(function (r) { if (!r.error && team.data) { team.data.approve = r.approve; UI.toast(r.approve ? T('Новые будут ждать твоего подтверждения') : T('Новые входят по ссылке сразу')); } }, function (e) { c.checked = !c.checked; UI.toast(fail(e)); }); }); }
    }
  };
  UI.acts['team-invite'] = function () {
    if (!team.data || !team.data.invite) return;
    var url = B.inviteLink(team.data.invite);
    if (navigator.share) { navigator.share({ title: T('Система ремонта'), url: url }).catch(function () {}); return; }
    UI.copy(url, T('Ссылка-приглашение скопирована'));
  };
  UI.acts['team-newinvite'] = function () {
    UI.confirm(T('Сменить ссылку-приглашение? Старая перестанет пускать новых людей. Те, кто уже в команде, останутся.'), T('Сменить'), function () {
      B.teamCfg({ newInvite: true }).then(function (r) { if (r.error) return UI.toast(errText(r.error)); if (team.data) team.data.invite = r.invite; UI.toast(T('Ссылка сменена. Скопируй новую')); }, function (e) { UI.toast(fail(e)); });
    });
  };
  UI.acts['team-role'] = function (el) {
    var id = el.dataset.id, v = el.dataset.v, u = team.data && team.data.users.filter(function (x) { return x.id === id; })[0];
    function go() { B.setRole(id, v).then(function (r) { if (r.error) UI.toast(errText(r.error)); loadTeam(); }, function (e) { UI.toast(fail(e)); }); }
    if (v === 'blocked' && u) UI.confirm(T('Закрыть доступ для {name}? Приложение у него перестанет открываться.', { name: u.name }), T('Закрыть доступ'), go); else go();
  };
  function passDialog(title, withOld, fn) {
    UI.showOverlay('<div class="dlg" role="dialog" aria-modal="true"><p><b>' + esc(title) + '</b></p>' +
      (withOld ? '<label class="fld"><span class="fl">' + T('Старый пароль') + '</span><input class="in" id="pw-old" type="password" autocomplete="current-password"></label>' : '') +
      '<label class="fld"><span class="fl">' + T('Новый пароль') + '</span><input class="in" id="pw-new" type="text" autocomplete="off" autocapitalize="none"></label>' +
      '<p class="hint">' + T('Не короче шести знаков.') + '</p><div class="dlg-b"><button class="btn ghost" data-act="dlg-no">' + T('Отмена') + '</button><button class="btn primary" data-act="pw-ok">' + T('Сохранить') + '</button></div></div>');
    UI._pw = fn;
    var f = $(withOld ? '#pw-old' : '#pw-new'); if (f) f.focus();
  }
  UI.acts['pw-ok'] = function () {
    var a = $('#pw-old'), b = $('#pw-new'), fn = UI._pw;
    if (!b || !fn) return;
    if (b.value.length < 6) { UI.toast(errText('bad_pass')); b.focus(); return; }
    var old = a ? a.value : null, neu = b.value;
    UI.closeOverlay(); UI._pw = null;
    fn(old, neu);
  };
  UI.acts['team-pass'] = function (el) {
    var id = el.dataset.id, u = team.data && team.data.users.filter(function (x) { return x.id === id; })[0];
    if (!u) return;
    passDialog(T('Новый пароль для {name}', { name: u.name }), false, function (old, neu) {
      B.resetPass(id, neu).then(function (r) { UI.toast(r.error ? errText(r.error) : T('Пароль сменён. Передай его человеку: старые устройства попросят войти заново')); }, function (e) { UI.toast(fail(e)); });
    });
  };
  UI.acts['team-mypass'] = function () {
    passDialog(T('Сменить мой пароль'), true, function (old, neu) {
      B.changePass(old, neu).then(function (r) { UI.toast(r.error ? errText(r.error === 'bad_auth' ? 'bad_auth' : r.error) : T('Пароль сменён')); }, function (e) { UI.toast(fail(e)); });
    });
  };

  /* ---------- журнал ---------- */
  var hist = { items: null, loading: false, err: '', obj: null, end: false };
  function loadHist(more) {
    hist.loading = true; hist.err = '';
    var before = more && hist.items && hist.items.length ? hist.items[hist.items.length - 1].id : null;
    B.history({ limit: 60, before: before, obj: hist.obj }).then(function (r) {
      hist.loading = false;
      if (r.error) hist.err = errText(r.error);
      else { hist.items = (more && hist.items ? hist.items : []).concat(r.items); hist.end = r.items.length < 60; }
      if (UI.nav.view === 'zhurnal') UI.render(!!more);
    }, function (e) { hist.loading = false; hist.err = fail(e); if (UI.nav.view === 'zhurnal') UI.render(true); });
  }
  function fields(it) {
    var p = it.path.split('/'), kind = p[0] === 'settings' ? 'base' : p[2] === 'rooms' ? 'room' : p[3] || 'obj', seen = {}, out = [];
    (it.changed || []).forEach(function (k) {
      var a = k.split('.'), top = a[0], t = null, s;
      if (kind === 'obj') t = { name: T('название'), address: T('адрес'), geo: T('точка на карте'), maplink: T('точка на карте'), client: T('клиент'), phone: T('телефон'), status: T('стадия'), date: T('дата обмера'), floor: T('этаж'), house: T('дом'), cond: T('состояние'), sun: T('окна'), measurer: T('кто мерил'), notes: T('заметки'), brief: T('пожелания клиента') }[top];
      else if (kind === 'room') t = { name: T('название'), type: T('тип комнаты'), walls: T('стены'), diags: T('диагонали'), h: T('высота'), hc: T('высота'), fd: T('перепад пола'), openings: T('двери и окна'), points: T('стояки и приборы'), fl: T('отделка'), wl: T('отделка'), note: T('заметки'), photos: T('фото') }[top];
      else if (kind === 'est') t = { markup: T('наценка'), lines: T('работы'), custom: T('свои работы'), mats: T('материалы'), params: T('слой и стяжка'), matRough: T('материалы в договоре'), matFinish: T('материалы в договоре') }[top];
      else if (kind === 'stages') { if (top === 'start') t = T('старт работ'); else if (top === 'st') { s = a[1] && D.stage(a[1]); t = s ? T('этап {n}', { n: D.STAGES.indexOf(s) + 1 }) : T('этапы'); } }
      else if (kind === 'money') t = { pay: T('платежи'), extra: T('допработы') }[top];
      else if (kind === 'base') t = { costs: T('цены работ'), mprices: T('цены материалов'), markup: T('наценка'), rules: T('правила чек-листов') }[top];
      t = t || top;
      if (!seen[t]) { seen[t] = 1; out.push(t); }
    });
    return out;
  }
  function where(it) {
    var p = it.path.split('/');
    if (p[0] === 'settings') return T('База цен');
    if (p[0] === 'team') return T('Команда');
    var o = it.oname || T('объект');
    if (p[2] === 'rooms') return o + ' › ' + (it.name || T('Комната'));
    if (p[3] === 'est') return o + ' › ' + T('Смета');
    if (p[3] === 'stages') return o + ' › ' + T('Этапы');
    if (p[3] === 'money') return o + ' › ' + T('Деньги');
    return o;
  }
  function what(it) {
    if (it.path.indexOf('team/') === 0) {
      var r = (it.changed || [])[0], nm = { name: it.name || '' };
      if (it.op === 'join') return r === 'owner' ? T('создана команда') : r === 'pending' ? T('заявка в команду: {name}', nm) : T('новый человек в команде: {name}', nm);
      if (it.op === 'role') return r === 'blocked' ? T('доступ закрыт: {name}', nm) : T('доступ открыт: {name}', nm);
      return T('поставлен новый пароль: {name}', nm);
    }
    if (it.op === 'add') return T('добавлено');
    if (it.op === 'del') return T('удалено');
    var f = fields(it);
    return f.length ? T('изменено: {list}', { list: f.join(', ') }) : T('изменено');
  }
  UI.acts['hist-open'] = function (el) { hist.items = null; hist.err = ''; hist.end = false; hist.obj = (el && el.dataset.obj) || null; UI.go('zhurnal'); };
  UI.acts['hist-more'] = function () { if (!hist.loading) loadHist(true); };
  UI.acts['hist-all'] = function () { hist.items = null; hist.obj = null; hist.end = false; UI.render(false); };
  UI.acts['hist-go'] = function (el) { var id = el.dataset.obj; if (id && St.get('objects/' + id)) UI.go('obmer', { obj: id, room: null, stage: null }); };
  UI.views.zhurnal = {
    title: function () { return T('Журнал'); },
    render: function () {
      var h = '<div class="pg"><div class="sub"><button class="back" data-act="go" data-view="obekty">‹ ' + T('Объекты') + '</button></div><h1 class="h1">' + T('Журнал') + '</h1>';
      if (St.kind !== 'remote' || !B.user) return h + '<p class="lead">' + T('Журнал появится, когда приложение подключено к серверу.') + '</p></div>';
      h += '<p class="lead">' + T('Кто, когда и что менял. Правки одного человека в одном месте, сделанные подряд, идут одной строкой.') + '</p>';
      if (hist.obj) {
        var o = St.data('objects/' + hist.obj);
        h += '<div class="note">' + T('Только объект «{name}».', { name: esc((o && o.name) || '') }) + ' <button class="lnk" data-act="hist-all">' + T('Показать все') + '</button></div>';
      }
      if (hist.err) return h + '<div class="note n-warn">' + esc(hist.err) + '</div><div class="row"><button class="btn" data-act="hist-more">' + T('Обновить') + '</button></div></div>';
      if (!hist.items) return h + '<p class="hint">' + T('Загружаю…') + '</p></div>';
      if (!hist.items.length) return h + '<p class="hint">' + T('Записей пока нет.') + '</p></div>';
      var day = '';
      h += '<div class="jlist">';
      hist.items.forEach(function (it) {
        var s = stamp(it.at), live = it.obj && St.get('objects/' + it.obj);
        if (s.iso !== day) { day = s.iso; h += '<h3 class="h3">' + (s.iso === C.today() ? T('Сегодня') : s.day) + '</h3>'; }
        h += '<' + (live ? 'button data-act="hist-go" data-obj="' + esc(it.obj) + '"' : 'div') + ' class="jrow"><span class="j-t">' + s.time + '</span><span class="j-m"><b>' + esc(it.who || '') + '</b>' +
          '<span class="j-w">' + esc(where(it)) + '</span><span class="j-x">' + esc(what(it)) + (it.n > 1 ? ' <i>×' + it.n + '</i>' : '') + '</span></span></' + (live ? 'button' : 'div') + '>';
      });
      h += '</div>';
      if (!hist.end) h += '<div class="row"><button class="btn ghost" data-act="hist-more"' + (hist.loading ? ' disabled' : '') + '>' + T('Показать ещё') + '</button></div>';
      return h + '</div>';
    },
    after: function () { if (St.kind === 'remote' && B.user && !hist.items && !hist.loading && !hist.err) loadHist(false); }
  };
})(typeof window !== 'undefined' ? window : globalThis);

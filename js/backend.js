/* Связь с сервером команды на обычном сайте: вход по логину и паролю, общие данные, журнал, команда.
   Устройство запоминает человека по ключу, который выдаёт сервер, поэтому второй раз вводить ничего не нужно. */
(function (root) {
  'use strict';
  var RM = root.RM = root.RM || {};
  var KEY = 'remont.session', JOIN = 'remont.join';
  /* state: off — сервер не настроен, boot — проверяю, out — нужен вход, pending — ждёт допуска, blocked — доступ закрыт, in — в команде */
  var B = { state: 'off', user: null, token: null, info: null, onState: null, offline: false };
  var waiters = [], mem = {};

  function cfg() { return (RM.CFG && RM.CFG.api) || {}; }
  function ls(k, v) {
    try {
      if (v === undefined) return root.localStorage.getItem(k);
      if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v);
    } catch (e) { if (v === undefined) return mem[k] == null ? null : mem[k]; if (v === null) delete mem[k]; else mem[k] = v; }
    return null;
  }
  B.ready = function () { var c = cfg(); return !!(c.url && c.key) && !(RM.env && RM.env.inClaude()); };

  function call(fn, args) {
    var c = cfg(), ctl = root.AbortController ? new root.AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    var h = { 'Content-Type': 'application/json', apikey: c.key };
    if (/^eyJ/.test(c.key)) h.Authorization = 'Bearer ' + c.key;   /* старый вид ключа; новый передаётся только в apikey */
    return root.fetch(String(c.url).replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args || {}), signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        clearTimeout(t);
        return r.json().then(function (j) {
          if (!r.ok) throw { code: 'server', status: r.status, message: (j && j.message) || '' };
          return j == null ? {} : j;
        }, function (e) { if (e && e.code) throw e; throw { code: 'server', status: r.status, message: '' }; });
      }, function (e) { clearTimeout(t); throw { code: 'unavailable', message: String((e && e.message) || e) }; });
  }
  function set(state) {
    if (B.state === state) { if (B.onState) B.onState(); return; }
    B.state = state;
    if (state === 'in') { var w = waiters; waiters = []; w.forEach(function (f) { f(); }); }
    if (B.onState) B.onState();
  }
  function keep(tok, user) {
    B.token = tok; B.user = user;
    ls(KEY, tok ? JSON.stringify({ t: tok, u: user }) : null);
  }
  function byRole() { var r = B.user && B.user.role; set(r === 'owner' || r === 'member' ? 'in' : r === 'blocked' ? 'blocked' : 'pending'); }
  function drop() { keep(null, null); set('out'); }
  /* Вызов от имени вошедшего. Если сервер больше не узнаёт устройство или роль сменилась, состояние меняется само. */
  function api(fn, args) {
    if (!B.token) return Promise.reject({ code: 'unavailable', message: 'no session' });
    var a = { p_token: B.token };
    Object.keys(args || {}).forEach(function (k) { a[k] = args[k]; });
    return call(fn, a).then(function (r) {
      B.offline = false;
      if (r.error === 'auth') { drop(); throw { code: 'unavailable', message: 'auth' }; }
      if (r.error === 'role') { if (B.user) { B.user.role = r.role; keep(B.token, B.user); } byRole(); throw { code: 'unavailable', message: 'role' }; }
      return r;
    }, function (e) { if (e && e.code === 'unavailable') B.offline = true; throw e; });
  }
  B.invite = function () { return ls(JOIN) || ''; };
  B.isOwner = function () { return !!(B.user && B.user.role === 'owner'); };
  function device() { var ua = String((root.navigator && root.navigator.userAgent) || ''); return (/Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'другое') + ' · ' + ua.slice(0, 120); }

  B.start = function () {
    if (!B.ready()) { set('off'); return; }
    /* код приглашения из ссылки запоминается и убирается из адреса */
    try {
      var q = new root.URL(root.location.href), code = q.searchParams.get('join');
      if (code) { ls(JOIN, code.slice(0, 64)); q.searchParams.delete('join'); root.history.replaceState(null, '', q.pathname + (q.search || '') + q.hash); }
    } catch (e) {}
    var saved = null;
    try { saved = JSON.parse(ls(KEY) || 'null'); } catch (e) {}
    set('boot');
    if (saved && saved.t) {
      B.token = saved.t; B.user = saved.u || null;
      call('rm_me', { p_token: saved.t }).then(function (r) {
        if (r.error) { drop(); return B.refreshInfo(); }
        keep(saved.t, r.user); byRole();
      }, function () {
        /* нет связи: человек уже входил на этом устройстве, пускаем работать с тем, что сохранено */
        B.offline = true;
        if (B.user) byRole(); else set('out');
      });
    } else B.refreshInfo().then(function () { set('out'); });
  };
  B.refreshInfo = function () {
    return call('rm_info', {}).then(function (r) { B.info = r; B.offline = false; return r; }, function () { B.info = null; B.offline = true; return null; })
      .then(function (r) { if (B.state === 'boot' || B.state === 'out') set('out'); return r; });
  };
  function enter(p) {
    return p.then(function (r) {
      if (r.error) return r;
      keep(r.token, r.user);
      if (r.user.role !== 'pending') ls(JOIN, null);
      byRole();
      return r;
    });
  }
  B.join = function (name, login, pass) { return enter(call('rm_join', { p_login: login, p_name: name, p_pass: pass, p_invite: B.invite() || null, p_device: device() })); };
  B.login = function (login, pass) { return enter(call('rm_login', { p_login: login, p_pass: pass, p_device: device() })); };
  B.recheck = function () {
    if (!B.token) return Promise.resolve();
    return call('rm_me', { p_token: B.token }).then(function (r) { if (r.error) drop(); else { keep(B.token, r.user); byRole(); } }, function () {});
  };
  B.logout = function () {
    var t = B.token;
    drop();
    if (t) call('rm_logout', { p_token: t }).catch(function () {});
    return B.refreshInfo();
  };
  B.team = function () { return api('rm_team', {}); };
  B.setRole = function (id, role) { return api('rm_set_role', { p_user: id, p_role: role }); };
  B.resetPass = function (id, pass) { return api('rm_reset_pass', { p_user: id, p_new: pass }); };
  B.changePass = function (old, neu) { return api('rm_pass', { p_old: old, p_new: neu }); };
  B.teamCfg = function (o) { return api('rm_team_cfg', { p_approve: o.approve == null ? null : !!o.approve, p_new_invite: !!o.newInvite }); };
  B.history = function (o) { o = o || {}; return api('rm_history', { p_limit: o.limit || 60, p_before: o.before || null, p_obj: o.obj || null }); };
  B.inviteLink = function (code) { return root.location.origin + root.location.pathname + '?join=' + encodeURIComponent(code); };

  /* То же обращение к данным, что у базы внутри Клода: collection(c).get(), doc(p).set(d), doc(p).delete(). */
  function snap(rows) {
    return { metadata: { fromCache: false }, docs: (rows || []).map(function (x) { return { id: x.id, exists: true, by: x.by || null, at: x.at || null, data: function () { return x.d; } }; }) };
  }
  var db = {
    getMany: function (cols) {
      return api('rm_pull', { p_cols: cols }).then(function (r) {
        if (r.error) throw { code: 'unavailable', message: r.error };
        var out = {};
        cols.forEach(function (c) { out[c] = snap(r.cols[c]); });
        return out;
      });
    },
    collection: function (c) { return { get: function () { return db.getMany([c]).then(function (m) { return m[c]; }); } }; },
    doc: function (p) {
      return {
        set: function (body) {
          return api('rm_push', { p_docs: [{ path: p, d: body }] }).then(function (r) {
            if (r.error) throw { code: 'unavailable', message: r.error };
            var s = r.res && r.res[p];
            if (s === 'bad' || s === 'forbidden') throw { code: 'invalid_argument', message: s };
          });
        },
        delete: function () {
          return api('rm_delete', { p_paths: [p] }).then(function (r) {
            if (r.error) throw { code: 'unavailable', message: r.error };
            if (r.res && r.res[p] === 'forbidden') throw { code: 'invalid_argument', message: 'forbidden' };
          });
        }
      };
    }
  };
  B.open = function () {
    return new Promise(function (res) {
      var go = function () { res({ db: db, assets: null }); };
      if (B.state === 'in') go(); else waiters.push(go);
    });
  };

  RM.Backend = B;
  if (typeof module !== 'undefined' && module.exports) module.exports = B;
})(typeof window !== 'undefined' ? window : globalThis);

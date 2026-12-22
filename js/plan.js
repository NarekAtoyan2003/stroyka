/* Чертежи: план комнаты с размерами и общий план квартиры. Возвращают строку SVG. */
(function (root) {
  'use strict';
  var RM = root.RM = root.RM || {};
  var G = RM.Geom, D = RM.Data, C = RM.Calc, T = RM.T;
  var num = G.num;
  var uid = 0;

  function f(n) { return (Math.round(n * 10) / 10).toString(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function P(p) { return f(p.x) + ' ' + f(p.y); }
  function line(a, b, cls, extra) { return '<line x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(b.x) + '" y2="' + f(b.y) + '" class="' + cls + '"' + (extra || '') + '/>'; }
  function txt(p, s, cls, fs, extra) { return '<text x="' + f(p.x) + '" y="' + f(p.y) + '" class="' + cls + '" font-size="' + f(fs) + '"' + (extra || '') + '>' + esc(s) + '</text>'; }
  function grid(id, k) {
    return '<defs><pattern id="' + id + '" width="1000" height="1000" patternUnits="userSpaceOnUse">' +
      '<path d="M1000 0H0V1000" class="p-grid" fill="none"/></pattern></defs>';
  }
  function frame(vb, sc, id, body, label) {
    return '<svg xmlns="http://www.w3.org/2000/svg" class="plan" role="img" aria-label="' + esc(label) + '" width="' + Math.round(vb[2] * sc) + '" height="' + Math.round(vb[3] * sc) +
      '" viewBox="' + vb.map(f).join(' ') + '">' + grid(id) +
      '<rect x="' + f(vb[0]) + '" y="' + f(vb[1]) + '" width="' + f(vb[2]) + '" height="' + f(vb[3]) + '" fill="url(#' + id + ')"/>' + body + '</svg>';
  }

  /* Проём на стене: стирает кусок стены и рисует условный знак. */
  function opening(g, o, k, fill, simple) {
    var wi = parseInt(o.wall, 10), fr = G.wallFrame(g, wi);
    if (!fr || !(num(o.w) > 0)) return '';
    var w = num(o.w), a = G.wallPoint(g, wi, num(o.off), 0), b = G.wallPoint(g, wi, num(o.off) + w, 0);
    var n = { x: fr.nx, y: fr.ny }, s = '';
    s += line(a, b, fill ? 'p-gap p-gap-f' : 'p-gap');
    function sh(p, d) { return { x: p.x + n.x * d, y: p.y + n.y * d }; }
    if (o.kind === 'door' || o.kind === 'bdoor') {
      if (simple) return s;
      var e = sh(a, w);
      s += '<path d="M' + P(a) + 'L' + P(e) + 'M' + P(b) + 'A' + f(w) + ' ' + f(w) + ' 0 0 1 ' + P(e) + '" class="p-door' + (o.to === 'out' ? ' p-entr' : '') + '"/>';
    } else if (o.kind === 'window') {
      var t = 2.6 * k;
      s += '<path d="M' + P(sh(a, -t)) + 'L' + P(sh(b, -t)) + 'L' + P(sh(b, t)) + 'L' + P(sh(a, t)) + 'Z M' + P(a) + 'L' + P(b) + '" class="p-win"/>';
    } else if (o.kind === 'arch') {
      s += line(a, b, 'p-arch');
    } else if (o.kind === 'niche') {
      var d = num(o.depth) || 150;
      s += '<path d="M' + P(a) + 'L' + P(sh(a, -d)) + 'L' + P(sh(b, -d)) + 'L' + P(b) + '" class="p-niche"/>';
    }
    return s;
  }

  function roomSvg(room, g, opt) {
    opt = opt || {};
    var W = opt.w || 340, Hm = opt.h || 360, k, i, s = '', C0 = G.corner;
    if (g.pts.length < 2) {
      return ('<div class="plan-empty">' + T('Впиши длины стен, и здесь появится план комнаты') + '</div>');
    }
    var b = G.bounds(g.pts), padPx = 40;
    var sc = Math.min((W - 2 * padPx) / Math.max(b.w, 200), (Hm - 2 * padPx) / Math.max(b.h, 200));
    k = 1 / sc;
    var pad = padPx * k, vb = [b.x0 - pad, b.y0 - pad, b.w + 2 * pad, b.h + 2 * pad];
    var nW = g.closed ? g.n : g.pts.length - 1;
    var poly = g.pts.map(P).join('L');

    if (g.closed) s += '<path d="M' + poly + 'Z" class="p-room"/>';
    else {
      s += '<path d="M' + poly + '" class="p-open"/>';
      if (g.k === g.n && g.n >= 3) s += line(g.pts[g.pts.length - 1], g.pts[0], 'p-miss');
    }
    /* диагонали */
    (room.diags || []).forEach(function (d, j) {
      var r = g.diags[j];
      if (!r) return;
      var ad = Math.abs(r.diff), cls = r.used ? 'p-dg-u' : ad > 25 ? 'p-dg-b' : ad > 10 ? 'p-dg-w' : 'p-dg-o';
      s += line(g.pts[+d.a], g.pts[+d.b], 'p-dg ' + cls);
    });
    /* стены */
    for (i = 0; i < nW; i++) {
      var fr = G.wallFrame(g, i);
      s += line(fr.a, fr.b, 'p-wall', ' id="pw' + i + '"');
    }
    /* проёмы */
    (room.openings || []).forEach(function (o) { s += opening(g, o, k, false); });
    /* стояки, радиаторы и прочее */
    (room.points || []).forEach(function (p) {
      var wi = parseInt(p.wall, 10), fr = G.wallFrame(g, wi);
      if (!fr) return;
      var off = num(p.off), dst = num(p.dist), pk = D.pointKind(p.kind), c;
      if (p.kind === 'rad') {
        var w = num(p.w) || 800, a = G.wallPoint(g, wi, off, 4 * k), e = G.wallPoint(g, wi, off + w, 4 * k);
        s += line(a, e, 'p-rad');
        c = null;
      } else if (p.kind === 'beam') {
        var bw = num(p.w) || 300;
        s += line(G.wallPoint(g, wi, 0, dst), G.wallPoint(g, wi, fr.len, dst), 'p-beam') + line(G.wallPoint(g, wi, 0, dst + bw), G.wallPoint(g, wi, fr.len, dst + bw), 'p-beam');
        c = G.wallPoint(g, wi, fr.len / 2, dst + bw / 2);
      } else if (p.kind === 'column' || p.kind === 'panel' || p.kind === 'vent') {
        var cw = num(p.w) || 300, cd = p.kind === 'column' ? (num(p.d) || cw) : 5 * k;
        var q0 = G.wallPoint(g, wi, off, dst), q1 = G.wallPoint(g, wi, off + cw, dst), q2 = G.wallPoint(g, wi, off + cw, dst + cd), q3 = G.wallPoint(g, wi, off, dst + cd);
        s += '<path d="M' + P(q0) + 'L' + P(q1) + 'L' + P(q2) + 'L' + P(q3) + 'Z" class="p-box p-' + p.kind + '"/>';
        c = G.wallPoint(g, wi, off + cw / 2, dst + cd + 9 * k);
      } else {
        var m = G.wallPoint(g, wi, off, Math.max(dst, 4 * k));
        s += '<circle cx="' + f(m.x) + '" cy="' + f(m.y) + '" r="' + f(3.6 * k) + '" class="p-pt p-' + p.kind + '"/>';
        c = G.wallPoint(g, wi, off, Math.max(dst, 4 * k) + 10 * k);
      }
      if (c) s += txt(c, pk.code, 'p-code', 9.5 * k);
    });
    /* подписи проёмов */
    (room.openings || []).forEach(function (o) {
      var wi = parseInt(o.wall, 10);
      if (!G.wallFrame(g, wi) || !(num(o.w) > 0)) return;
      var c = G.wallPoint(g, wi, num(o.off) + num(o.w) / 2, (o.kind === 'door' || o.kind === 'bdoor' ? 22 : 15) * k);
      s += txt(c, D.openKind(o.kind).code + '\u00a0' + C.fmt(o.w), 'p-olbl', 9.5 * k);
    });
    /* размеры стен: номер в кружке и длина, вдоль стены снаружи */
    for (i = 0; i < nW; i++) {
      var w2 = G.wallFrame(g, i), px = w2.len * sc;
      if (px < 15) continue;
      var str = C.fmt(g.lens[i]), tw = str.length * 6.4, full = 14 + 4 + tw, showLen = px >= full + 6;
      var tot = showLen ? full : 14;
      var mid = { x: (w2.a.x + w2.b.x) / 2 - w2.nx * 13 * k, y: (w2.a.y + w2.b.y) / 2 - w2.ny * 13 * k };
      var ang = Math.atan2(w2.dy, w2.dx) * 180 / Math.PI;
      if (ang > 89.5) ang -= 180; else if (ang < -90.5) ang += 180;
      var ar = ang * Math.PI / 180, ux = Math.cos(ar), uy = Math.sin(ar), x0 = -tot / 2 * k;
      var bc = { x: mid.x + ux * (x0 + 7 * k), y: mid.y + uy * (x0 + 7 * k) };
      s += '<g class="p-dim" id="pd' + i + '"><circle cx="' + f(bc.x) + '" cy="' + f(bc.y) + '" r="' + f(7 * k) + '" class="p-badge"/>' + txt(bc, i + 1, 'p-bn', 9.5 * k) +
        (showLen ? '<text transform="translate(' + P(mid) + ') rotate(' + f(ang) + ')" x="' + f(x0 + 18 * k) + '" y="0" class="p-len" font-size="' + f(10.5 * k) + '">' + str + '</text>' : '') + '</g>';
    }
    /* буквы углов */
    for (i = 0; i < nW; i++) {
      var cu = G.wallFrame(g, i), pv = g.closed ? G.wallFrame(g, (i + g.n - 1) % g.n) : (i > 0 ? G.wallFrame(g, i - 1) : null), p0 = g.pts[i];
      var ox = -cu.nx, oy = -cu.ny;
      if (pv) { ox -= pv.nx; oy -= pv.ny; } else { ox -= cu.dx; oy -= cu.dy; }
      var ol = Math.hypot(ox, oy) || 1;
      s += txt({ x: p0.x + ox / ol * 12 * k, y: p0.y + oy / ol * 12 * k }, C0(i), 'p-crn', 10.5 * k);
    }
    return frame(vb, sc, 'pg' + (++uid), s, T('План комнаты {name}', { name: room.name || '' }));
  }

  /* Общий план: комнаты, состыкованные через двери. */
  function flatSvg(rooms, geoms, opt) {
    opt = opt || {};
    var W = opt.w || 340, Hm = opt.h || 380;
    var A = G.assemble(rooms, geoms), items = [], all = [];
    rooms.forEach(function (r) {
      var g = geoms[r.id];
      if (!g.closed || !A.T[r.id]) return;
      var pts = g.pts.map(function (p) { return G.apply(A.T[r.id], p); });
      items.push({ r: r, g: g, t: A.T[r.id], pts: pts });
      pts.forEach(function (p) { all.push(p); });
    });
    if (!items.length) return { svg: '', A: A, loose: A.unplaced.length };
    var b0 = G.bounds(all), cx = b0.x0, cy = b0.y1 + 900;
    A.unplaced.forEach(function (id) {
      var g = geoms[id], bb = G.bounds(g.pts), t = { rot: 0, tx: cx - bb.x0, ty: cy - bb.y0 };
      var pts = g.pts.map(function (p) { return G.apply(t, p); });
      var r = rooms.filter(function (x) { return x.id === id; })[0];
      items.push({ r: r, g: g, t: t, pts: pts, loose: true });
      pts.forEach(function (p) { all.push(p); });
      cx += bb.w + 500;
    });
    var b = G.bounds(all), padPx = 14;
    var sc = Math.min((W - 2 * padPx) / Math.max(b.w, 500), (Hm - 2 * padPx) / Math.max(b.h, 500));
    var k = 1 / sc, pad = padPx * k, vb = [b.x0 - pad, b.y0 - pad, b.w + 2 * pad, b.h + 2 * pad], s = '';
    items.forEach(function (it) {
      var g2 = { pts: it.pts, closed: true, n: it.g.n, lens: it.g.lens };
      var body = '<path d="M' + it.pts.map(P).join('L') + 'Z" class="p-room' + (it.loose ? ' p-loose' : '') + '"/>';
      (it.r.openings || []).forEach(function (o) { if (o.kind !== 'niche') body += opening(g2, o, k, true, true); });
      var bb = G.bounds(it.pts), c = G.centroid(it.pts), wpx = bb.w * sc, hpx = bb.h * sc;
      var name = it.r.name || '', max = Math.floor((wpx - 6) / (RM.lang() === 'hy' ? 6.7 : 6.3));
      if (name.length > max) name = max >= 3 ? name.slice(0, max - 1) + '…' : '';
      if (hpx > 30 && name) {
        body += txt({ x: c.x, y: c.y - 6 * k }, name, 'p-rname', 11 * k) + txt({ x: c.x, y: c.y + 8 * k }, C.fm2(it.g.area), 'p-rarea', 10 * k);
      } else if (wpx > 26 && hpx > 14) body += txt(c, C.fm2(it.g.area), 'p-rarea', 10 * k);
      s += '<g class="p-hit" data-act="open-room" data-id="' + esc(it.r.id) + '"><title>' + esc(it.r.name || '') + '</title>' + body + '</g>';
    });
    return { svg: frame(vb, sc, 'pg' + (++uid), s, T('Общий план квартиры')), A: A, loose: A.unplaced.length };
  }

  RM.Plan = { room: roomSvg, flat: flatSvg, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = RM.Plan;
})(typeof window !== 'undefined' ? window : globalThis);

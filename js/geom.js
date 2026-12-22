/* Геометрия обмера.
   Стены идут по часовой стрелке (стоишь в комнате лицом к стене, меряешь слева направо).
   Длины в миллиметрах. Угол стены — внутренний угол комнаты в КОНЦЕ этой стены, в градусах.
   Экранные координаты: x вправо, y вниз. Внутренняя сторона комнаты всегда справа по ходу. */
(function (root) {
  'use strict';
  var RM = root.RM = root.RM || {};
  var RAD = Math.PI / 180;
  var LETTERS_RU = 'АБВГДЕЖИКЛМНПРСТУФХЦЧШЭЮЯ', LETTERS_HY = 'ԱԲԳԴԵԶԷԸԹԺԻԼԽԾԿՀՁՂՃՄՅՆՇՉՊՋՌՍՎՏ';

  function num(v) {
    if (v == null) return 0;
    if (typeof v === 'string') v = v.replace(/\s+/g, '').replace(',', '.');
    v = parseFloat(v);
    return isFinite(v) ? v : 0;
  }
  /* Буква угла на языке приложения. В данных углы хранятся номерами, буквы только на экране. */
  function corner(i) {
    var LETTERS = RM.lang && RM.lang() === 'hy' ? LETTERS_HY : LETTERS_RU;
    var L = LETTERS.length;
    return i < L ? LETTERS.charAt(i) : LETTERS.charAt(i % L) + (Math.floor(i / L) + 1);
  }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function rot(p, a) {
    var c = Math.cos(a), s = Math.sin(a);
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
  }
  function shoelace(pts) {
    var s = 0;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
  }
  function centroid(pts) {
    var a = 0, cx = 0, cy = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length], f = p.x * q.y - q.x * p.y;
      a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    if (Math.abs(a) < 1e-6) return pts[0] || { x: 0, y: 0 };
    return { x: cx / (3 * a), y: cy / (3 * a) };
  }
  function segCross(p1, p2, p3, p4) {
    function o(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }
    var d1 = o(p3, p4, p1), d2 = o(p3, p4, p2), d3 = o(p1, p2, p3), d4 = o(p1, p2, p4);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }

  /* Четырёхугольник по четырём сторонам и диагонали А–В. Вершины по часовой стрелке, А в нуле, Б на оси x. */
  function quadFromDiag(L, e) {
    var a = L[0], b = L[1], c = L[2], d = L[3];
    if (!(e > 0 && e < a + b && e > Math.abs(a - b) && e < c + d && e > Math.abs(c - d))) return null;
    var beta = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - e * e) / (2 * a * b))));
    var th = Math.PI - beta;
    var C = { x: a + b * Math.cos(th), y: b * Math.sin(th) };
    var phi = Math.atan2(C.y, C.x);
    var al = Math.acos(Math.max(-1, Math.min(1, (d * d + e * e - c * c) / (2 * d * e))));
    return [{ x: 0, y: 0 }, { x: a, y: 0 }, C, { x: d * Math.cos(phi + al), y: d * Math.sin(phi + al) }];
  }

  function interiorAngles(pts) {
    var n = pts.length, out = [];
    for (var i = 0; i < n; i++) {
      var p = pts[(i + n - 1) % n], q = pts[i], r = pts[(i + 1) % n];
      var tin = Math.atan2(q.y - p.y, q.x - p.x), tout = Math.atan2(r.y - q.y, r.x - q.x);
      var t = (tout - tin) / RAD;
      while (t > 180) t -= 360;
      while (t <= -180) t += 360;
      out.push(180 - t);
    }
    return out;
  }

  function validDiag(d, n) {
    if (!d) return false;
    var a = parseInt(d.a, 10), b = parseInt(d.b, 10);
    return a >= 0 && b >= 0 && a < n && b < n && a !== b && num(d.len) > 0;
  }

  /* Главный расчёт комнаты. */
  function roomGeom(room) {
    var walls = (room && room.walls) || [];
    var n = walls.length, i;
    var g = {
      n: n, k: 0, pts: [], raw: [], lens: [], angs: [], closed: false, mode: 'open',
      miss: 0, perim: 0, area: 0, angles: [], angSum: 0, angNeed: (n - 2) * 180,
      diags: [], used: -1, cw: true, cross: false, diagBad: false
    };
    for (i = 0; i < n; i++) {
      g.lens.push(num(walls[i].len));
      g.angs.push(walls[i].ang == null || walls[i].ang === '' ? 90 : num(walls[i].ang));
      g.perim += g.lens[i];
      g.angSum += g.angs[i];
    }
    var k = 0;
    while (k < n && g.lens[k] > 0) k++;
    g.k = k;

    var x = 0, y = 0, th = 0;
    g.raw.push({ x: 0, y: 0 });
    for (i = 0; i < k; i++) {
      x += g.lens[i] * Math.cos(th);
      y += g.lens[i] * Math.sin(th);
      g.raw.push({ x: x, y: y });
      th += (180 - g.angs[i]) * RAD;
    }
    var dg = (room && room.diags) || [];
    if (n < 3 || k < n) {
      g.pts = g.raw.slice();
      g.diags = dg.map(function () { return null; });
      return g;
    }

    var pts = null;
    if (n === 4) {
      var i02 = -1, i13 = -1;
      dg.forEach(function (d, j) {
        if (!validDiag(d, n)) return;
        var a = Math.min(+d.a, +d.b), b = Math.max(+d.a, +d.b);
        if (a === 0 && b === 2 && i02 < 0) i02 = j;
        if (a === 1 && b === 3 && i13 < 0) i13 = j;
      });
      if (i02 >= 0) {
        pts = quadFromDiag(g.lens, num(dg[i02].len));
        if (pts) g.used = i02; else g.diagBad = true;
      }
      if (!pts && i13 >= 0) {
        var q = quadFromDiag([g.lens[1], g.lens[2], g.lens[3], g.lens[0]], num(dg[i13].len));
        if (q) {
          var P = [q[3], q[0], q[1], q[2]];
          var an = Math.atan2(P[1].y - P[0].y, P[1].x - P[0].x);
          pts = P.map(function (p) { return rot({ x: p.x - P[0].x, y: p.y - P[0].y }, -an); });
          g.used = i13;
        } else g.diagBad = true;
      }
    }

    if (pts) {
      g.mode = 'tri'; g.closed = true; g.miss = 0;
    } else {
      g.mode = 'trav';
      var mx = g.raw[n].x - g.raw[0].x, my = g.raw[n].y - g.raw[0].y;
      g.miss = Math.hypot(mx, my);
      if (g.miss <= Math.max(300, 0.05 * g.perim)) {
        g.closed = true;
        var cum = 0;
        pts = [];
        for (i = 0; i < n; i++) {
          pts.push({ x: g.raw[i].x - mx * cum / g.perim, y: g.raw[i].y - my * cum / g.perim });
          cum += g.lens[i];
        }
      } else {
        pts = g.raw.slice();
      }
    }
    g.pts = pts;

    if (g.closed) {
      var s = shoelace(pts);
      g.cw = s > 0;
      g.area = Math.abs(s) / 1e6;
      g.angles = interiorAngles(pts);
      for (i = 0; i < n && !g.cross; i++) {
        for (var j = i + 2; j < n; j++) {
          if (i === 0 && j === n - 1) continue;
          if (segCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) { g.cross = true; break; }
        }
      }
    }
    g.diags = dg.map(function (d, j) {
      if (!validDiag(d, n) || !g.closed) return null;
      var calc = dist(pts[+d.a], pts[+d.b]);
      return { calc: calc, diff: num(d.len) - calc, used: j === g.used };
    });
    return g;
  }

  /* Стена i: начало, конец, единичный вектор вдоль и нормаль внутрь комнаты. */
  function wallFrame(g, i) {
    var a = g.pts[i], b = g.closed ? g.pts[(i + 1) % g.n] : g.pts[i + 1];
    if (!a || !b) return null;
    var len = dist(a, b) || 1;
    var dx = (b.x - a.x) / len, dy = (b.y - a.y) / len;
    return { a: a, b: b, len: len, dx: dx, dy: dy, nx: -dy, ny: dx };
  }
  /* Точка на стене: off — от левого угла вдоль стены, dst — отступ от стены внутрь комнаты. */
  function wallPoint(g, i, off, dst) {
    var f = wallFrame(g, i);
    if (!f) return null;
    off = num(off); dst = num(dst);
    return { x: f.a.x + f.dx * off + f.nx * dst, y: f.a.y + f.dy * off + f.ny * dst };
  }
  function bounds(pts) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    pts.forEach(function (p) {
      if (p.x < b.x0) b.x0 = p.x; if (p.y < b.y0) b.y0 = p.y;
      if (p.x > b.x1) b.x1 = p.x; if (p.y > b.y1) b.y1 = p.y;
    });
    if (!isFinite(b.x0)) b = { x0: 0, y0: 0, x1: 1000, y1: 1000 };
    b.w = b.x1 - b.x0; b.h = b.y1 - b.y0;
    return b;
  }

  function isPass(kind) { return kind === 'door' || kind === 'bdoor' || kind === 'arch'; }

  /* Сборка общего плана: комнаты стыкуются через двери, записанные с двух сторон. */
  function assemble(rooms, geoms) {
    var byId = {}, links = [], single = [], used = {};
    rooms.forEach(function (r) { byId[r.id] = r; });
    rooms.forEach(function (A) {
      (A.openings || []).forEach(function (oa) {
        if (!isPass(oa.kind) || !oa.to || oa.to === 'out') return;
        var ka = A.id + '/' + oa.id;
        if (used[ka]) return;
        var B = byId[oa.to];
        if (!B) return;
        var ob = null;
        (B.openings || []).forEach(function (o) {
          if (!ob && isPass(o.kind) && o.to === A.id && !used[B.id + '/' + o.id]) ob = o;
        });
        if (ob) {
          used[ka] = 1; used[B.id + '/' + ob.id] = 1;
          links.push({ a: A.id, oa: oa, b: B.id, ob: ob });
        } else {
          single.push({ room: A.id, o: oa, to: B.id });
        }
      });
    });
    function okRoom(id) { return geoms[id] && geoms[id].closed; }
    var T = {}, root0 = null;
    rooms.forEach(function (r) {
      if (root0 || !okRoom(r.id)) return;
      if ((r.openings || []).some(function (o) { return o.to === 'out'; })) root0 = r.id;
    });
    if (!root0) rooms.forEach(function (r) { if (!root0 && okRoom(r.id)) root0 = r.id; });
    if (root0) {
      T[root0] = { rot: 0, tx: 0, ty: 0 };
      var queue = [root0];
      while (queue.length) {
        var cur = queue.shift();
        links.forEach(function (ln) {
          var from, to, of, ot;
          if (ln.a === cur && !T[ln.b]) { from = ln.a; to = ln.b; of = ln.oa; ot = ln.ob; }
          else if (ln.b === cur && !T[ln.a]) { from = ln.b; to = ln.a; of = ln.ob; ot = ln.oa; }
          else return;
          if (!okRoom(from) || !okRoom(to)) return;
          var gf = geoms[from], gt = geoms[to];
          var ff = wallFrame(gf, +of.wall), ft = wallFrame(gt, +ot.wall);
          if (!ff || !ft) return;
          var tf = T[from];
          var cF = wallPoint(gf, +of.wall, num(of.off) + num(of.w) / 2, 0);
          var cT = wallPoint(gt, +ot.wall, num(ot.off) + num(ot.w) / 2, 0);
          var cW = rot(cF, tf.rot); cW.x += tf.tx; cW.y += tf.ty;
          var nW = rot({ x: -ff.nx, y: -ff.ny }, tf.rot);
          var r2 = Math.atan2(nW.y, nW.x) - Math.atan2(ft.ny, ft.nx);
          var thick = num(of.depth) || num(ot.depth) || 120;
          var cR = rot(cT, r2);
          T[to] = { rot: r2, tx: cW.x + nW.x * thick - cR.x, ty: cW.y + nW.y * thick - cR.y };
          queue.push(to);
        });
      }
    }
    var unplaced = [];
    rooms.forEach(function (r) { if (okRoom(r.id) && !T[r.id]) unplaced.push(r.id); });
    return { T: T, links: links, single: single, unplaced: unplaced, root: root0 };
  }
  function apply(t, p) {
    var q = rot(p, t.rot);
    return { x: q.x + t.tx, y: q.y + t.ty };
  }

  RM.Geom = {
    num: num, corner: corner, dist: dist, rot: rot, shoelace: shoelace, centroid: centroid,
    quadFromDiag: quadFromDiag, roomGeom: roomGeom, wallFrame: wallFrame, wallPoint: wallPoint,
    bounds: bounds, assemble: assemble, apply: apply, isPass: isPass, validDiag: validDiag
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RM.Geom;
})(typeof window !== 'undefined' ? window : globalThis);

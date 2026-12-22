/* Точка объекта на карте: разбор ссылки или координат и ссылки для открытия карт. */
(function (root) {
  'use strict';
  var RM = root.RM = root.RM || {};

  function isUrl(s) { return /^https:\/\/[^\s"'<>]+$/i.test(String(s || '').trim()); }
  function point(o) {
    var g = o && o.geo;
    if (!g || typeof g.lat !== 'number' || typeof g.lng !== 'number' || !isFinite(g.lat) || !isFinite(g.lng)) return null;
    if (Math.abs(g.lat) > 90 || Math.abs(g.lng) > 180) return null;
    return { lat: g.lat, lng: g.lng };
  }
  function fmt(g) { return g ? g.lat.toFixed(6) + ', ' + g.lng.toFixed(6) : ''; }

  /* Понимает «40.1772, 44.5035» и длинные ссылки Гугл, Яндекс, 2ГИС и Эппл Карт. В коротких ссылках координат нет. */
  function parse(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s) return null;
    try { s = decodeURIComponent(s); } catch (e) {}
    /* у Яндекса и 2ГИС первой идёт долгота, кроме маршрута */
    var lonFirst = /yandex\.|ya\.ru|2gis\./i.test(s);
    var N = '(-?\\d{1,3}[.,]\\d{3,})', m, route = false;
    m = new RegExp('!3d' + N + '!4d' + N).exec(s) || new RegExp('@' + N + ',' + N).exec(s);
    if (m) lonFirst = false;
    if (!m) { m = new RegExp('rtext=[^&]*~' + N + ',' + N).exec(s); if (m) route = true; }
    if (!m) m = new RegExp('(?:[?&](?:q|query|ll|sll|pt|destination|daddr|center|coordinate|m)=|whatshere\\[point\\]=|/geo/)(?:loc:)?' + N + '\\s*[,;]\\s*' + N).exec(s);
    if (!m) m = new RegExp('(?:^|[^\\d.,])' + N + '\\s*[;,\\s]\\s*' + N + '(?![\\d])').exec(s);
    if (!m) return null;
    var a = parseFloat(m[1].replace(',', '.')), b = parseFloat(m[2].replace(',', '.')), t;
    if (lonFirst && !route) { t = a; a = b; b = t; }
    /* Армения: пара 44.5 и 40.2 — это долгота и широта, как бы их ни записали */
    if (a > 42.5 && a < 47.5 && b > 38 && b < 42) { t = a; a = b; b = t; }
    if (Math.abs(a) > 90 || Math.abs(b) > 180) return null;
    return { lat: Math.round(a * 1e6) / 1e6, lng: Math.round(b * 1e6) / 1e6 };
  }

  /* Куда вести кнопки: по точке, по сохранённой ссылке или по тексту адреса. */
  function links(o) {
    o = o || {};
    var g = point(o), addr = String(o.address || '').trim(), ml = String(o.maplink || '').trim();
    if (g) {
      var ll = g.lat + ',' + g.lng;
      return { kind: 'point', open: 'https://www.google.com/maps/search/?api=1&query=' + ll,
        yandex: 'https://yandex.com/maps/?pt=' + g.lng + ',' + g.lat + '&z=17&l=map',
        route: 'https://www.google.com/maps/dir/?api=1&destination=' + ll };
    }
    if (isUrl(ml)) return { kind: 'link', open: ml };
    if (addr) {
      var q = encodeURIComponent(addr);
      return { kind: 'address', open: 'https://www.google.com/maps/search/?api=1&query=' + q, yandex: 'https://yandex.com/maps/?text=' + q };
    }
    return { kind: null };
  }

  RM.Geo = { parse: parse, point: point, links: links, fmt: fmt, isUrl: isUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = RM.Geo;
})(typeof window !== 'undefined' ? window : globalThis);

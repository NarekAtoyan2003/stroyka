/* Язык приложения: армянский по умолчанию, русский по кнопке.
   Русская строка в коде служит ключом словаря (js/hy.js). Подстановки пишутся в фигурных скобках: T('Стена {n}', {n: 3}). */
(function (root) {
  'use strict';
  var RM = root.RM = root.RM || {};
  var KEY = 'remont.lang', LANGS = ['hy', 'ru'], cur = 'hy';
  try { var s = root.localStorage && root.localStorage.getItem(KEY); if (LANGS.indexOf(s) >= 0) cur = s; } catch (e) {}

  function T(s, v) {
    var d = cur === 'hy' ? RM.HY : null;
    var out = d && Object.prototype.hasOwnProperty.call(d, s) ? d[s] : s;
    if (v) out = out.replace(/\{(\w+)\}/g, function (m, k) { return v[k] == null ? '' : String(v[k]); });
    return out;
  }
  RM.T = T;
  /* Где открыта страница: внутри Клода она всегда в рамке, на обычном сайте — сама по себе. */
  var framed = false;
  try { framed = !!root.self && root.self !== root.top; } catch (e) { framed = true; }
  RM.env = { framed: framed, inClaude: function () { return framed || !!root.claude; } };
  /* Адрес приложения в Клоде: нужен для ссылок на объекты, потому что изнутри рамки он не виден. */
  RM.CFG = { claudeUrl: 'https://claude.ai/artifact/FbVhh9UkFSuqZ6adZiby3z' };
  /* N помечает строку для словаря, но не переводит: такие значения хранятся в данных по-русски. */
  RM.N = function (s) { return s; };
  /* Короткие обозначения на плане: свой вариант для каждого языка. */
  RM.L2 = function (ru, hy) { return cur === 'hy' ? hy : ru; };
  RM.lang = function () { return cur; };
  RM.langs = LANGS;
  RM.setLang = function (l) {
    if (LANGS.indexOf(l) < 0 || l === cur) return false;
    cur = l;
    try { root.localStorage.setItem(KEY, l); } catch (e) {}
    if (RM.Data && RM.Data.rebuild) RM.Data.rebuild();
    return true;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RM;
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
/*
 * grades.js — 年级 the teacher adds beyond 一年级 to 四年级 (decided 2026-12-01).
 *
 * A new 年级 (for example 五年级), made in ➕ 加字, shows in every grade row:
 *   📚 全部生字   a grade button after 四年级, holding the characters first
 *                 taught in it
 *   📅 每周生字   its weeks, and the grade choices in 课文 and 学写字
 * (those lists read GRADES, which this file adds the name to).
 *
 * It has no fixed character list, so its characters are the ones in its
 * weeks, in teaching order. A character the teacher puts into a week here
 * shows in this grade even if 一至四年级 already has it (it then shows in both).
 *
 * Data: OVERLAY.extraGrades = [{key: 'g5', label: '五年级'}, ...]. The page
 * drops fields it does not know when it loads, so this file reads them back
 * from <script id="overlay-data">, as radical-table.js does.
 *
 * It owns: the list of added 年级, their groups in 全部生字, and their names in GRADES.
 * It must not: change the four built-in grades or their character lists, or
 * delete a 年级 (there is no delete yet).
 *
 * Opened in a normal browser, this file does nothing extra.
 */
(function () {
  if (typeof allGroups !== 'function' || !window.OVERLAY || !window.GRADES) return;
  var W = window;
  var FIRST_NUMBER = 5; // g1–g4 are the built-in grades

  function extra() { return W.OVERLAY.extraGrades || (W.OVERLAY.extraGrades = []); }

  (function restore() {
    try {
      var tag = document.getElementById('overlay-data');
      var raw = tag && tag.textContent.trim() ? JSON.parse(tag.textContent) : {};
      if (Array.isArray(raw.extraGrades)) {
        W.OVERLAY.extraGrades = raw.extraGrades.filter(function (g) {
          return g && typeof g.key === 'string' && typeof g.label === 'string' && g.label;
        });
      }
    } catch (e) { console.error('年级读取失败', e); }
  })();

  function syncGrades() {
    extra().forEach(function (g) { if (W.GRADES.indexOf(g.label) < 0) W.GRADES.push(g.label); });
  }
  syncGrades();

  // The characters in this added 年级's weeks, in teaching order, each once.
  function charsOf(g) {
    var out = [];
    (W.OVERLAY.writingUnits || []).forEach(function (u) {
      if (W.writeUnitGrade(u) !== g.label) return;
      (u.chars || []).forEach(function (c) {
        if (W.PlaceHide && W.PlaceHide.isWeekHidden(u, c)) return; // taken out of this week (place-hide.js)
        if (out.indexOf(c) < 0) out.push(c);
      });
    });
    return out;
  }

  // 全部生字: the built-in grades, then the added ones, then the 偏旁 and 标签 groups.
  var pageAllGroups = W.allGroups;
  W.allGroups = function () {
    var list = pageAllGroups();
    var built = W.BASE_GROUPS.length;
    var added = extra().map(function (g) {
      return { key: g.key, label: g.label, chars: charsOf(g), custom: false };
    });
    return list.slice(0, built).concat(added, list.slice(built));
  };

  W.GradeGroups = {
    list: function () { return extra().slice(); },
    isKey: function (k) { return extra().some(function (g) { return g.key === k; }); },
    keyFor: function (label) {
      var g = extra().filter(function (x) { return x.label === label; })[0];
      return g ? g.key : null;
    },
    labelFor: function (key) {
      var g = extra().filter(function (x) { return x.key === key; })[0];
      return g ? g.label : null;
    },
    // Make a new 年级 with this name; returns its group key. The caller checks the name first.
    add: function (label) {
      var key = 'g' + (FIRST_NUMBER + extra().length);
      extra().push({ key: key, label: label });
      syncGrades();
      return key;
    }
  };

  function refresh() {
    if (typeof W.populateGradeSeg === 'function' && document.getElementById('learn-grade-seg')) W.populateGradeSeg();
  }
  refresh();
  document.addEventListener('DOMContentLoaded', refresh);
})();

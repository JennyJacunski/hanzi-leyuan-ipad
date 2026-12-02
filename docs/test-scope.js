'use strict';
/*
 * test-scope.js — the 测试范围 choices, made from the grade list (GRADES).
 *
 * Every 年级 in GRADES gets one choice: 一年级, 二年级（含一年级）, … 四年级, and
 * any the teacher adds (for example 五年级（含一、二、三、四年级）). Choosing a
 * 年级 tests it and every 年级 before it, so the list grows by itself when a new
 * 年级 is added in ➕ 加字.
 *
 * The characters: 一至四年级 use their built-in lists (G1–G4); an added 年级 uses
 * the characters in its weeks (grades.js). Each character is counted once, even
 * if two 年级 have it.
 *
 * It owns: the 测试范围 choices and their counts, and the character pool for the
 * test (currentPoolCards).
 * It must not: change the quiz questions, the built-in lists, or the 教师字表 chips.
 *
 * Loaded only by the desktop app and the iPad build. It runs after the page
 * has set up the test view, so it replaces the four fixed choices.
 */
(function () {
  if (typeof currentPoolCards !== 'function' || !window.GRADES || !window.testConfig) return;
  var W = window;
  var BUILT_IN = 4; // 一至四年级 use G1–G4

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // The characters of the i-th 年级 (0 = 一年级), in teaching order.
  function gradeChars(i) {
    if (i < BUILT_IN) return [G1, G2, G3, G4][i];
    var label = W.GRADES[i];
    var group = W.allGroups().filter(function (g) { return g.label === label; })[0];
    return group ? group.chars : [];
  }

  // Test choice k (1 = 一年级): every character of the first k 年级, each once.
  function poolFor(k) {
    var seen = {};
    var out = [];
    for (var i = 0; i < k; i++) {
      gradeChars(i).forEach(function (ch) {
        if (W.PlaceHide && W.PlaceHide.isGradeHidden(W.GRADES[i], ch)) return; // taken out of this 年级 (place-hide.js)
        if (!seen[ch]) { seen[ch] = true; out.push(ch); }
      });
    }
    return out;
  }

  // The choice's name: 二年级（含一年级）, 三年级（含一、二年级）, …
  function labelFor(k) {
    var name = W.GRADES[k - 1];
    if (k === 1) return name;
    var earlier = W.GRADES.slice(0, k - 1);
    var tail = earlier.length === 1
      ? earlier[0]
      : earlier.map(function (n) { return n.replace('年级', ''); }).join('、') + '年级';
    return name + '（含' + tail + '）';
  }

  function box() { return document.querySelector('.grade-options'); }

  // Draw one choice per 年级, keeping the chosen one if it still exists.
  function renderScopeOptions() {
    var b = box();
    if (!b) return;
    var cfg = W.testConfig;
    if (!(cfg.grade >= 1 && cfg.grade <= W.GRADES.length)) cfg.grade = Math.min(2, W.GRADES.length);
    b.innerHTML = W.GRADES.map(function (name, i) {
      var k = i + 1;
      return '<div class="grade-option' + (k === cfg.grade ? ' selected' : '') + '" data-grade="' + k + '">' +
        '<span class="name">' + esc(labelFor(k)) + '</span>' +
        '<span class="cnt">共 ' + poolFor(k).length + ' 字</span></div>';
    }).join('');
    W.updatePoolCount();
  }

  // The test's cards: the chosen 年级's characters plus any teacher 字表 ticked, each character once.
  W.currentPoolCards = function () {
    var chars = poolFor(W.testConfig.grade);
    Object.keys(W.testConfig.customGroups).forEach(function (key) {
      if (!W.testConfig.customGroups[key]) return;
      var g = findGroup(key);
      if (g) chars = chars.concat(g.chars);
    });
    var seen = {};
    var cards = [];
    chars.forEach(function (ch) {
      if (seen[ch]) return;
      seen[ch] = true;
      getCardsForChar(ch).forEach(function (c) { cards.push(c); });
    });
    return cards;
  };

  // A 年级 added in ➕ 加字 refreshes the 学习 grade row through populateGradeSeg; the test list follows it.
  var pagePopulate = W.populateGradeSeg;
  if (typeof pagePopulate === 'function') {
    W.populateGradeSeg = function () {
      pagePopulate.apply(this, arguments);
      renderScopeOptions();
    };
  }

  document.addEventListener('DOMContentLoaded', function () {
    var b = box();
    if (b) {
      // One listener on the container: the choices are redrawn, so per-choice listeners would be lost.
      b.addEventListener('click', function (e) {
        var el = e.target.closest('.grade-option');
        if (!el || !b.contains(el)) return;
        W.testConfig.grade = parseInt(el.dataset.grade, 10);
        renderScopeOptions();
      });
    }
    renderScopeOptions();
  });
})();

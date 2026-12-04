'use strict';
/*
 * char-count.js — how many different Chinese characters the program has (decided 2026-12-03).
 *
 * A character counts once, however many 年级, weeks or 标签 it is in. It
 * counts while it can still be seen: it is in some grade list, week or 标签
 * that has not taken it out (place-hide.js), and at least one of its cards is
 * not deleted. Characters that are only in the character dictionary (used for
 * 偏旁) do not count.
 *
 * It shows the count on 全部生字, after the grade choices, and updates it when
 * the grade list is drawn again.
 *
 * It owns: the count and where it is shown.
 * It must not: change any list, card or character.
 *
 * Opened in a normal browser (no window.desktopApp), this file does nothing.
 */
(function () {
  if (!window.desktopApp) return;
  var W = window;

  function O() { return W.OVERLAY; }
  function gradeHidden(label, ch) { return W.PlaceHide ? W.PlaceHide.isGradeHidden(label, ch) : false; }
  function weekHidden(u, ch) { return W.PlaceHide ? W.PlaceHide.isWeekHidden(u, ch) : false; }

  function total() {
    var seen = {};
    (W.BASE_GROUPS || []).forEach(function (g) {
      (g.chars || []).forEach(function (ch) { if (!gradeHidden(g.label, ch)) seen[ch] = true; });
    });
    (O().writingUnits || []).forEach(function (u) {
      var label = W.writeUnitGrade(u);
      (u.chars || []).forEach(function (ch) {
        if (!gradeHidden(label, ch) && !weekHidden(u, ch)) seen[ch] = true;
      });
    });
    (O().groups || []).forEach(function (g) {
      (O().groupChars[g.key] || []).forEach(function (ch) { seen[ch] = true; });
    });
    return Object.keys(seen).filter(function (ch) { return W.getCardsForChar(ch).length > 0; }).length;
  }

  var style = document.createElement('style');
  style.textContent =
    '.char-total{font-size:13px;color:var(--jade);font-weight:700;margin-left:6px;}';
  document.head.appendChild(style);

  function show() {
    var bar = document.querySelector('#view-learn .learn-mode');
    if (!bar) return;
    var span = bar.querySelector('.char-total');
    if (!span) {
      span = document.createElement('span');
      span.className = 'char-total';
      var hint = bar.querySelector('.learn-mode-hint');
      if (hint) hint.parentNode.insertBefore(span, hint.nextSibling);
      else bar.appendChild(span);
    }
    span.textContent = '共 ' + total() + ' 个不同的字（重复的只算一次）';
  }

  // draw it again whenever the lists are drawn (after a grade, week or character changes)
  var pageRenderLearnGrid = W.renderLearnGrid;
  W.renderLearnGrid = function () {
    var r = pageRenderLearnGrid.apply(this, arguments);
    show();
    return r;
  };
  var pagePopulateGradeSeg = W.populateGradeSeg;
  if (typeof pagePopulateGradeSeg === 'function') {
    W.populateGradeSeg = function () {
      var r = pagePopulateGradeSeg.apply(this, arguments);
      show();
      return r;
    };
  }
  document.addEventListener('DOMContentLoaded', show);

  W.CharCount = { total: total };
})();

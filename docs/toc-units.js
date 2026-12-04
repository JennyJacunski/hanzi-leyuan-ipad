'use strict';
/*
 * toc-units.js — 单元 lists fold up (decided 2026-12-03).
 *
 * On 每周生字 and 课文, each 单元 is one line at first: its name, and how
 * much is inside (weeks and total characters, or lessons). Click it to open
 * its weeks or lessons; click it again to fold it. The same goes for the two
 * copies in the teacher tools (学写字管理, 课文管理).
 *
 * The open or folded state is remembered while the page is open, so going
 * back from a week or a lesson returns to the same open 单元. Nothing is
 * saved to the data file.
 *
 * It owns: the folding of the .toc-unit blocks in those four lists.
 * It must not: change what a week row or a lesson row does, or the data.
 *
 * Opened in a normal browser (no window.desktopApp), this file does nothing.
 */
(function () {
  if (!window.desktopApp) return;
  var W = window;

  // each list, and the 年级 it is showing
  var LISTS = {
    'write-toc': function () { return W.writeGradeState.grade; },
    'write-manage-toc': function () { return W.writeManageGradeState.grade; },
    'lesson-toc': function () { return W.lessonGradeState.grade; },
    'lesson-manage-toc': function () { return W.lessonManageGradeState.grade; }
  };
  var open = {}; // unit key -> true when open

  var style = document.createElement('style');
  style.textContent =
    '.toc-unit > .toc-unit-title.ac-head{cursor:pointer;display:flex;align-items:center;justify-content:center;' +
      'gap:10px;flex-wrap:wrap;user-select:none;padding:10px 14px;margin:0 0 10px;border-radius:12px;' +
      'background:var(--panel);border:1px solid var(--line);}' +
    '.ac-head .ac-caret{font-size:14px;color:var(--ink-soft);display:inline-block;transition:transform .15s;}' +
    '.toc-unit.ac-closed .ac-caret{transform:rotate(-90deg);}' +
    '.ac-head .ac-meta{font-size:13px;color:var(--ink-soft);font-weight:400;}' +
    '.toc-unit.ac-closed > .ac-body{display:none;}';
  document.head.appendChild(style);

  // Fold every 单元 in the list that has not been set up yet.
  function decorate(box) {
    var grade = LISTS[box.id]();
    var weekly = box.id.indexOf('write') === 0;
    box.querySelectorAll('.toc-unit').forEach(function (u) {
      if (u.dataset.ac) return;
      var h = u.querySelector(':scope > .toc-unit-title');
      if (!h) return;
      var title = h.textContent;
      var key = box.id + '|' + grade + '|' + title;
      var rows = u.querySelectorAll('.lesson-toc-item');
      var meta;
      if (weekly) {
        var chars = 0;
        rows.forEach(function (r) {
          var m = /共\s*(\d+)\s*字/.exec(r.textContent);
          if (m) chars += parseInt(m[1], 10);
        });
        meta = rows.length + ' 周 · 共 ' + chars + ' 字';
      } else {
        meta = rows.length + ' 篇';
      }
      var body = document.createElement('div');
      body.className = 'ac-body';
      while (h.nextSibling) body.appendChild(h.nextSibling);
      u.appendChild(body);

      h.textContent = '';
      h.classList.add('ac-head');
      var caret = document.createElement('span');
      caret.className = 'ac-caret';
      caret.textContent = '▾';
      var name = document.createElement('span');
      name.textContent = title;
      var count = document.createElement('span');
      count.className = 'ac-meta';
      count.textContent = meta;
      h.appendChild(caret);
      h.appendChild(name);
      h.appendChild(count);

      u.dataset.ac = key;
      u.classList.toggle('ac-closed', !open[key]);
    });
  }

  Object.keys(LISTS).forEach(function (id) {
    var box = document.getElementById(id);
    if (!box) return;
    decorate(box);
    // a list is redrawn when its grade changes or a week or lesson is added
    box.addEventListener('click', function (e) {
      var h = e.target.closest && e.target.closest('.ac-head');
      if (!h || !box.contains(h)) return;
      var u = h.parentNode;
      var key = u.dataset.ac;
      open[key] = !open[key];
      u.classList.toggle('ac-closed', !open[key]);
    });
    new MutationObserver(function () { decorate(box); }).observe(box, { childList: true, subtree: true });
  });
})();

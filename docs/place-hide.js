'use strict';
/*
 * place-hide.js — 移出 a card from one place, and 删除整个年级 (decided 2026-12-01).
 *
 * A card is a character. Taking it out of a place hides it THERE only: it
 * stays in every other place, so 小 can leave 五年级 and still be in 一年级.
 * 放回 puts it back. Nothing is deleted from the library.
 *
 *   年级 place  全部生字 for one 年级, and that 年级's weeks in 每周生字.
 *               OVERLAY.placeHidden.grades[年级名] = [characters]
 *   周 place    one week in 每周生字 only.
 *               OVERLAY.placeHidden.weeks[week id] = [characters]
 *
 * 删除整个年级 (teacher, on a 年级's 全部生字):
 *   一至四年级 (built in): every character is hidden at that 年级 (放回 all = undo).
 *   an added 年级 (五年级…): its name is taken off the lists and its weeks go to
 *   🗑 回收站 (each week keeps its place). 恢复 on the 年级 brings the name back.
 * Both are kept in 🗑 回收站 as kind 'grade' (trash.js shows and restores them).
 *
 * Where it shows:
 *   · 全部生字 / 每周生字 cards: the place's characters are left out, for everyone.
 *   · the 测试 (test-scope.js) and the print sheet follow the same lists.
 *   · the card window's 移出这一页 works on a 年级 or a week.
 *   · a panel above the grid lists what is out here, with ↩ 放回, for teachers.
 *
 * It owns: OVERLAY.placeHidden, the 移出 / 放回 panels above 全部生字 and 每周生字,
 * and deleting a 年级 (its trash entry is restored by restoreGrade).
 * It must not: delete characters or cards, change pinyin, words or audio, or
 * change the built-in character lists (BASE_GROUPS).
 *
 * Note: a week hide changes that week and, for an added 年级, that 年级's
 * 全部生字 and test; for 一至四年级 those lists are fixed, so a week hide
 * does not change them.
 *
 * Opened in a normal browser (no window.desktopApp), this file does nothing.
 */
(function () {
  if (!window.desktopApp) return;
  var W = window;
  var BUILT_IN = 4; // 一至四年级 are the first four in GRADES

  function el(id) { return document.getElementById(id); }
  function O() { return W.OVERLAY; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function now() { return new Date().toISOString(); }
  function newId() { return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function extraGrades() { return O().extraGrades || (O().extraGrades = []); }
  function isVisible(id) { var e = el(id); return !!e && e.getClientRects().length > 0; }
  function teacherOn() { return !!W.teacherMode; }

  /* ---- the data ---------------------------------------------------------------- */
  function cleanMap(m) {
    var out = {};
    if (m && typeof m === 'object') {
      Object.keys(m).forEach(function (k) {
        if (Array.isArray(m[k]) && m[k].length) out[k] = m[k].filter(function (c) { return typeof c === 'string'; });
      });
    }
    return out;
  }
  (function restore() {
    var raw = {};
    try {
      var tag = document.getElementById('overlay-data');
      raw = tag && tag.textContent.trim() ? JSON.parse(tag.textContent) : {};
    } catch (e) { console.error('移出读取失败', e); }
    var p = raw.placeHidden || {};
    O().placeHidden = { grades: cleanMap(p.grades), weeks: cleanMap(p.weeks) };
  })();
  function ph() {
    var p = O().placeHidden || (O().placeHidden = { grades: {}, weeks: {} });
    p.grades = p.grades || {};
    p.weeks = p.weeks || {};
    return p;
  }

  function gradeList(label) { return ph().grades[label] || []; }
  function weekList(u) { return (u && u.id && ph().weeks[u.id]) || []; }
  function isGradeHidden(label, ch) { return !!label && gradeList(label).indexOf(ch) >= 0; }
  function isWeekHidden(u, ch) { return weekList(u).indexOf(ch) >= 0; }

  function ensureId(u) {
    if (!u.id) u.id = 'wk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    return u.id;
  }
  function weekIndexById(id) {
    var units = O().writingUnits || [];
    for (var i = 0; i < units.length; i++) if (units[i].id === id) return i;
    return -1;
  }

  // The 年级 a group is: 一至四年级 and the added ones. Anything else is not a 年级.
  function gradeLabelOf(group) {
    if (!group) return null;
    var built = { g1: 0, g2: 1, g3: 2, g4: 3 }[group.key];
    if (built !== undefined) return W.GRADES[built];
    return W.GradeGroups ? W.GradeGroups.labelFor(group.key) : null;
  }
  function builtInChars(label) {
    var g = (W.BASE_GROUPS || []).filter(function (x) { return x.label === label; })[0];
    return g ? g.chars.slice() : [];
  }

  /* ---- the lists the rest of the page reads ----------------------------------- */
  // 全部生字 of a 年级 leaves out its hidden characters.
  var pageCardsForGroup = W.cardsForGroup;
  W.cardsForGroup = function (group) {
    var label = gradeLabelOf(group);
    var hidden = label ? gradeList(label) : [];
    if (!hidden.length) return pageCardsForGroup.apply(this, arguments);
    return pageCardsForGroup.call(this, {
      key: group.key, label: group.label,
      chars: (group.chars || []).filter(function (c) { return hidden.indexOf(c) < 0; })
    });
  };
  // A week leaves out its own hidden characters and its 年级's.
  var pageCardsForWritingUnit = W.cardsForWritingUnit;
  W.cardsForWritingUnit = function (unit) {
    var gh = gradeList(W.writeUnitGrade(unit)), wh = weekList(unit);
    if (!gh.length && !wh.length) return pageCardsForWritingUnit.apply(this, arguments);
    return pageCardsForWritingUnit.call(this, {
      chars: (unit.chars || []).filter(function (c) { return gh.indexOf(c) < 0 && wh.indexOf(c) < 0; })
    });
  };

  /* ---- where the teacher is ----------------------------------------------------- */
  var currentWeekIdx = null;
  var pageOpenWriteUnit = W.openWriteUnit;
  W.openWriteUnit = function (idx) {
    currentWeekIdx = idx;
    var r = pageOpenWriteUnit.apply(this, arguments);
    renderPanels();
    return r;
  };
  var pageRenderWriteView = W.renderWriteView;
  W.renderWriteView = function () {
    currentWeekIdx = null; // back on the 每周生字 contents: no week is open
    return pageRenderWriteView.apply(this, arguments);
  };
  var pageRenderLearnGrid = W.renderLearnGrid;
  W.renderLearnGrid = function () {
    var r = pageRenderLearnGrid.apply(this, arguments);
    renderPanels();
    return r;
  };

  // The 年级 on 全部生字 right now, or null.
  function learnGrade() {
    if (!isVisible('view-learn')) return null;
    var group = W.findGroup(W.learnState.group);
    return gradeLabelOf(group);
  }
  // The week open on 每周生字 right now, or null.
  function openWeek() {
    if (!isVisible('view-write') || !el('write-reader') || el('write-reader').hidden) return null;
    var u = (O().writingUnits || [])[currentWeekIdx];
    return u ? { idx: currentWeekIdx, unit: u } : null;
  }

  /* ---- changing the lists ----------------------------------------------------------- */
  function redrawLists() {
    if (W.populateGradeSeg) W.populateGradeSeg();
    if (W.renderLearnGrid) W.renderLearnGrid();
    // an open week stays open (renderWriteView would close it)
    var week = openWeek();
    if (week && W.openWriteUnit) W.openWriteUnit(week.idx);
    if (W.renderWriteManageToc) W.renderWriteManageToc();
    if (W.AddChars && W.AddChars.refresh) W.AddChars.refresh();
    if (W.updatePoolCount) W.updatePoolCount();
    renderPanels();
    if (W.Trash && W.Trash.refresh) W.Trash.refresh();
    W.queueSave();
  }
  function putBackGrade(label, ch) {
    var p = ph();
    p.grades[label] = (p.grades[label] || []).filter(function (c) { return c !== ch; });
    if (!p.grades[label].length) delete p.grades[label];
  }
  function putBackWeek(id, ch) {
    var p = ph();
    if (!p.weeks[id]) return;
    p.weeks[id] = p.weeks[id].filter(function (c) { return c !== ch; });
    if (!p.weeks[id].length) delete p.weeks[id];
  }

  function removeFromGrade(label, ch) {
    var n = W.getCardsForChar(ch).length;
    var msg = '把“' + ch + '”从“' + label + '”的全部生字和每周生字里移出。字卡本身不删，' +
      '其他年级和其他周里的“' + ch + '”都不受影响。' + (n > 1 ? '（它有 ' + n + ' 个读音，' + n + ' 张卡片一起移出）' : '') +
      '要放回，在这一页上方点“↩ 放回”。';
    W.openConfirmModal('移出这个年级？', msg, '移出', function (ok) {
      if (!ok) return;
      var p = ph();
      p.grades[label] = (p.grades[label] || []).concat([ch]).filter(function (c, i, a) { return a.indexOf(c) === i; });
      redrawLists();
    });
  }
  function removeFromWeek(week, ch) {
    var u = week.unit;
    var msg = '把“' + ch + '”从这一周（' + weekName(u) + '）里移出。字卡本身不删，其他周和其他年级里的“' + ch + '”都不受影响。' +
      '要放回，在这一页上方点“↩ 放回”。';
    W.openConfirmModal('移出这一周？', msg, '移出', function (ok) {
      if (!ok) return;
      var id = ensureId(u);
      var p = ph();
      p.weeks[id] = (p.weeks[id] || []).concat([ch]).filter(function (c, i, a) { return a.indexOf(c) === i; });
      redrawLists();
    });
  }
  function weekName(u) { return [u.indexLabel, u.title].filter(Boolean).join(' ') || '一周'; }

  /* ---- 删除整个年级 ---------------------------------------------------------------- */
  function deleteGrade(label) {
    var extra = extraGrades();
    var added = extra.filter(function (x) { return x.label === label; })[0];
    var units = O().writingUnits || [];
    var weekIdxs = [];
    units.forEach(function (u, i) { if (W.writeUnitGrade(u) === label) weekIdxs.push(i); });
    var msg;
    if (!added) {
      msg = '“' + label + '”的 ' + builtInChars(label).length + ' 个字在全部生字和每周生字里都不再显示。字库和其他年级不受影响。可以在“🗑 回收站”里恢复。';
    } else {
      msg = '“' + label + '”的年级名会去掉，它的 ' + weekIdxs.length + ' 个周会放进“🗑 回收站”（每个周回到原来的位置）。' +
        '字库和其他年级里的字都不受影响。可以在“🗑 回收站”里恢复。';
    }
    W.openConfirmModal('删除这个年级？', msg, '删除', function (ok) {
      if (!ok) return;
      var p = ph();
      var prev = copy(gradeList(label));
      var o = O();
      o.trash = o.trash || [];
      if (!added) {
        o.trash.push({ id: newId(), kind: 'grade', at: now(), label: label, built: true, prev: prev });
        p.grades[label] = builtInChars(label);
        redrawLists();
        return;
      }
      var position = extra.indexOf(added);
      extra.splice(position, 1);
      delete p.grades[label];
      o.trash.push({ id: newId(), kind: 'grade', at: now(), label: label, key: added.key, built: false,
        position: position, prev: prev, weeks: weekIdxs.length });
      if (W.learnState && W.learnState.group === added.key) W.learnState.group = 'g1';
      setGradeNames();
      // each week goes to 回收站 through the page's own delete (trash.js keeps its place)
      for (var i = weekIdxs.length - 1; i >= 0; i--) W.deleteWriteUnitAt(weekIdxs[i]);
      redrawLists();
    });
  }
  // GRADES = the four built-in names, then the added ones in order.
  function setGradeNames() {
    W.GRADES.splice(BUILT_IN);
    extraGrades().forEach(function (x) { W.GRADES.push(x.label); });
  }

  // Called by trash.js when a 年级 entry is restored.
  function restoreGrade(e) {
    var p = ph();
    if (e.built) {
      if (e.prev && e.prev.length) p.grades[e.label] = e.prev.slice();
      else delete p.grades[e.label];
      redrawLists();
      return;
    }
    var extra = extraGrades();
    var key = extra.some(function (x) { return x.key === e.key; }) ? 'g' + (5 + extra.length) : e.key;
    var label = extra.some(function (x) { return x.label === e.label; }) ? e.label + '（恢复）' : e.label;
    extra.splice(Math.min(e.position || 0, extra.length), 0, { key: key, label: label });
    if (e.prev && e.prev.length) p.grades[label] = e.prev.slice();
    setGradeNames();
    redrawLists();
  }

  /* ---- the panels above the grids ---------------------------------------------------- */
  var style = document.createElement('style');
  style.textContent =
    '.ph-panel{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0 10px;padding:8px 10px;' +
      'background:var(--panel);border:1px dashed var(--line);border-radius:10px;font-size:13px;color:var(--ink-soft);}' +
    '.ph-panel[hidden]{display:none;}' +
    '.ph-panel .ph-title{margin-right:4px;}' +
    '.ph-panel .ph-spacer{flex:1;}' +
    '.ph-panel button small{margin-left:4px;color:var(--ink-soft);}';
  document.head.appendChild(style);

  function panelFor(id, anchorId) {
    var box = el(id);
    if (box) return box;
    var anchor = el(anchorId);
    if (!anchor || !anchor.parentNode) return null;
    box = document.createElement('div');
    box.id = id;
    box.className = 'ph-panel';
    box.hidden = true;
    anchor.parentNode.insertBefore(box, anchor);
    return box;
  }
  function backButton(attrs, ch) {
    return '<button class="btn tiny" type="button" ' + attrs + ' title="放回这里">' + esc(ch) + '<small>↩ 放回</small></button>';
  }

  function renderPanels() {
    var learnBox = panelFor('ph-learn', 'char-grid');
    var weekBox = panelFor('ph-week', 'write-char-grid');
    var label = teacherOn() ? learnGrade() : null;
    if (learnBox) {
      if (!label) { learnBox.hidden = true; learnBox.innerHTML = ''; }
      else {
        var out = gradeList(label);
        var inner = '<span class="ph-title">' + (out.length
          ? '移出这一页的字（' + out.length + ' 个）：'
          : '这一页没有移出的字。') + '</span>';
        if (out.length && out.length <= 40) {
          inner += out.map(function (ch) {
            return backButton('data-ph-act="back-grade" data-ph-label="' + esc(label) + '" data-ph-ch="' + esc(ch) + '"', ch);
          }).join('');
        }
        if (out.length) inner += '<button class="btn tiny" type="button" data-ph-act="back-all-grade" data-ph-label="' + esc(label) + '">全部放回</button>';
        inner += '<span class="ph-spacer"></span><button class="btn tiny" type="button" data-ph-act="delete-grade" data-ph-label="' + esc(label) + '">🗑 删除这个年级</button>';
        learnBox.innerHTML = inner;
        learnBox.hidden = false;
      }
    }
    if (weekBox) {
      var week = teacherOn() ? openWeek() : null;
      var list = week ? weekList(week.unit) : [];
      if (!week || !list.length) { weekBox.hidden = true; weekBox.innerHTML = ''; }
      else {
        weekBox.innerHTML = '<span class="ph-title">移出这一周的字（' + list.length + ' 个）：</span>' +
          list.map(function (ch) {
            return backButton('data-ph-act="back-week" data-ph-id="' + esc(week.unit.id) + '" data-ph-ch="' + esc(ch) + '"', ch);
          }).join('');
        weekBox.hidden = false;
      }
    }
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ph-act]');
    if (!b) return;
    var act = b.dataset.phAct;
    if (act === 'back-grade') { putBackGrade(b.dataset.phLabel, b.dataset.phCh); redrawLists(); }
    else if (act === 'back-all-grade') { delete ph().grades[b.dataset.phLabel]; redrawLists(); }
    else if (act === 'back-week') { putBackWeek(b.dataset.phId, b.dataset.phCh); redrawLists(); }
    else if (act === 'delete-grade') deleteGrade(b.dataset.phLabel);
  });

  // The 全部生字 panel follows the teacher switch; the week panel follows the week open.
  document.addEventListener('DOMContentLoaded', function () {
    var role = el('role-toggle');
    if (role) role.addEventListener('change', renderPanels);
    renderPanels();
  });

  /* ---- 移出这一页 in the card window ---------------------------------------------------- */
  // Where the card window's 移出这一页 acts: a week, or a 年级 on 全部生字. null = the page's own (偏旁 / 标签).
  function placeHere() {
    if (!teacherOn()) return null;
    var week = openWeek();
    if (week) return { week: week };
    var label = learnGrade();
    if (label) return { label: label };
    return null;
  }
  function removeFromPlace(where, ch) {
    if (where.week) removeFromWeek(where.week, ch);
    else removeFromGrade(where.label, ch);
  }
  if (W.CardTags) {
    var pagePageKind = W.CardTags.pageKind;
    W.CardTags.pageKind = function () { return placeHere() ? 'place' : pagePageKind.apply(this, arguments); };
    var pageRemove = W.CardTags.removeFromPage;
    W.CardTags.removeFromPage = function (ch) {
      var where = placeHere();
      if (where) { removeFromPlace(where, ch); return; }
      return pageRemove.apply(this, arguments);
    };
  }

  /* ---- what the other files use ------------------------------------------------------------ */
  W.PlaceHide = {
    isGradeHidden: isGradeHidden,
    isWeekHidden: isWeekHidden,
    restoreGrade: restoreGrade,
    deleteGrade: deleteGrade
  };
})();

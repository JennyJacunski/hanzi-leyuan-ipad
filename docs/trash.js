'use strict';
/*
 * trash.js — 🗑 回收站 in the teacher tools (decided 2026-12-01).
 *
 * Deleting no longer loses anything by accident. Three kinds of deletions go
 * into the 回收站, newest first, each with what it was, when, and where it
 * was; “↩ 恢复” puts it back where it was, “永久删除” (after a confirm)
 * really removes it, and “清空回收站” (after a confirm) does that to all.
 * Nothing is ever emptied automatically.
 *
 *   字卡    the card editor's “🗑 删除这张卡片” and 修改/纠错's “删除整个字”.
 *           The page already only hides a deleted card
 *           (OVERLAY.deletedCards[key]) and keeps its pinyin, words, audio,
 *           weeks and 标签, so restoring = removing that mark. This file
 *           writes the time of deletion as the mark's value instead of
 *           `true` (any non-empty value still hides the card, also in the
 *           web version). Cards of one character deleted at the same moment
 *           are one entry. Marks that were `true` before this file existed
 *           show as “以前删的” with no time. 'gone' = permanently deleted:
 *           still hidden, no longer listed, its own pinyin/words/audio
 *           erased (a teacher's extra reading is removed outright).
 *   标签    tag-tools.js hands the tag (name, note, 偏旁, place in the list,
 *           characters) and full copies of the teacher-added characters it
 *           erases (newCharBase, readings, stroke data, words, audio) to
 *           addTag() before deleting. 恢复 brings the tag and those
 *           characters back; a character the teacher has added again since
 *           keeps its new data.
 *   一周    every 🗑 on a week (每周生字) goes through the page's
 *           deleteWriteUnitAt, wrapped here: a copy of the week and its place
 *           are kept; 恢复 puts it back in the same place.
 *
 * Data: OVERLAY.trash = [{id, kind: 'tag'|'week', at, ...}] for tags and
 * weeks (the page drops fields it does not know when it loads, so this file
 * reads it back from <script id="overlay-data">, like radical-table.js);
 * cards live only in OVERLAY.deletedCards as above. Both are saved, exported
 * and imported with the rest of the teacher data.
 *
 * It owns: the 回收站 tab, the “已放进回收站” notice, OVERLAY.trash, and the
 * values in OVERLAY.deletedCards. It must not: ask for more confirms when
 * deleting, or delete anything on its own. Lessons and 成语故事 links are not
 * kept here (yet).
 *
 * Opened in a normal browser (no window.desktopApp), this file does nothing.
 */
(function () {
  if (!window.desktopApp) return;
  var W = window;
  var GONE = 'gone';

  function el(id) { return document.getElementById(id); }
  function O() { return W.OVERLAY; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function copy(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function now() { return new Date().toISOString(); }
  function list() { return O().trash || (O().trash = []); }
  function newId() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---- the data ---------------------------------------------------------------- */
  (function restore() {
    var saved = null;
    try {
      var tag = document.getElementById('overlay-data');
      var raw = tag && tag.textContent.trim() ? JSON.parse(tag.textContent) : {};
      if (Array.isArray(raw.trash)) saved = raw.trash;
    } catch (e) { console.error('回收站读取失败', e); }
    O().trash = (saved || []).filter(function (t) { return t && t.id && (t.kind === 'tag' || t.kind === 'week' || t.kind === 'grade'); });
  })();

  // Card marks that were already `true` when the app started: deleted before
  // deletion times were kept. Any other `true` is a deletion made just now.
  var legacy = {};
  Object.keys(O().deletedCards || {}).forEach(function (k) { if (O().deletedCards[k] === true) legacy[k] = true; });

  /* ---- 字卡 ---------------------------------------------------------------------- */
  // The character of a card key: '和' or '和@huo'.
  function charOf(key) { var i = key.indexOf('@'); return i < 0 ? key : key.slice(0, i); }
  // The reading a deleted card has, or '' if no such card exists any more.
  function pinyinOf(key) {
    var ch = charOf(key), edit = (O().charEdits || {})[key];
    var bases = W.baseReadingsFor(ch);
    var py = '';
    if (key === ch) py = bases.length ? bases[0].pinyin : '';
    else {
      var p = key.slice(ch.length + 1);
      if (bases.some(function (b, i) { return i > 0 && b.pinyin === p; })) py = p;
      if ((O().extraReadings[ch] || []).some(function (r) { return r.pinyin === p; })) py = p;
    }
    return py ? ((edit && edit.pinyin) || py) : '';
  }

  // Give deletions made just now their time, and say where they went.
  function stampNew() {
    var dc = O().deletedCards || {}, n = 0, t = now();
    Object.keys(dc).forEach(function (k) {
      if (dc[k] === true && !legacy[k]) { dc[k] = t; n++; }
    });
    if (n) { notice(); refresh(); }
    return n;
  }

  function cardEntries() {
    var dc = O().deletedCards || {}, groups = {};
    Object.keys(dc).forEach(function (k) {
      var v = dc[k];
      if (!v || v === GONE || !pinyinOf(k)) return;
      var at = typeof v === 'string' ? v : '';
      var id = 'c|' + charOf(k) + '|' + at;
      (groups[id] = groups[id] || { id: id, kind: 'card', at: at, char: charOf(k), keys: [] }).keys.push(k);
    });
    return Object.keys(groups).map(function (id) { return groups[id]; });
  }

  // A character's own keys in the per-card maps (as tag-tools.js).
  function belongsTo(key, ch) { return key === ch || key.indexOf(ch + '@') === 0 || key.indexOf(ch + '::') === 0; }
  function cardOwnKey(k, key) { return k === key || k.indexOf(key + '::') === 0; }

  function restoreCards(e) {
    e.keys.forEach(function (k) { delete O().deletedCards[k]; delete legacy[k]; });
  }
  function purgeCards(e) {
    var o = O();
    e.keys.forEach(function (key) {
      var ch = charOf(key);
      [o.customAudio, o.charEdits, o.extraWords].forEach(function (m) {
        if (m) Object.keys(m).forEach(function (k) { if (cardOwnKey(k, key)) delete m[k]; });
      });
      var p = key === ch ? null : key.slice(ch.length + 1);
      var extra = o.extraReadings[ch] || [];
      if (p && extra.some(function (r) { return r.pinyin === p; })) {
        o.extraReadings[ch] = extra.filter(function (r) { return r.pinyin !== p; });
        if (!o.extraReadings[ch].length) delete o.extraReadings[ch];
        delete o.deletedCards[key];
      } else {
        o.deletedCards[key] = GONE;
      }
      delete legacy[key];
    });
  }

  /* ---- 标签 ---------------------------------------------------------------------- */
  function addTag(tag, plan) {
    var o = O();
    var g = (o.groups || []).filter(function (x) { return x.key === tag.key; })[0] || { key: tag.key, label: tag.label };
    var saved = {};
    (plan && plan.removed || []).forEach(function (ch) {
      var d = { newCharBase: copy(o.newCharBase[ch]), extraReadings: copy(o.extraReadings[ch]),
        customStrokeData: copy(o.customStrokeData[ch]), keys: {} };
      ['customAudio', 'charEdits', 'extraWords', 'deletedCards'].forEach(function (m) {
        var map = o[m] || {}, part = {};
        Object.keys(map).forEach(function (k) { if (belongsTo(k, ch)) part[k] = copy(map[k]); });
        if (Object.keys(part).length) d.keys[m] = part;
      });
      saved[ch] = d;
    });
    list().push({ id: newId(), kind: 'tag', at: now(), group: copy(g),
      position: Math.max(0, (o.groups || []).indexOf(g)), chars: (o.groupChars[tag.key] || []).slice(), saved: saved });
    notice();
    refresh();
  }

  function restoreTag(e) {
    var o = O();
    var g = copy(e.group);
    if ((o.groups || []).some(function (x) { return x.key === g.key; })) g.key = 'custom_' + Date.now();
    if ((o.groups || []).some(function (x) { return x.label === g.label; })) g.label += '（恢复）';
    (o.groups || (o.groups = [])).splice(Math.min(e.position || 0, o.groups.length), 0, g);
    o.groupChars[g.key] = e.chars.slice();
    Object.keys(e.saved || {}).forEach(function (ch) {
      if (o.newCharBase[ch] || W.BASE_CHAR_SET[ch]) return; // added again since: keep what is there now
      var d = e.saved[ch];
      if (d.newCharBase) o.newCharBase[ch] = copy(d.newCharBase);
      if (d.extraReadings) o.extraReadings[ch] = copy(d.extraReadings);
      if (d.customStrokeData) o.customStrokeData[ch] = copy(d.customStrokeData);
      Object.keys(d.keys || {}).forEach(function (m) {
        var map = o[m] || (o[m] = {});
        Object.keys(d.keys[m]).forEach(function (k) { if (!(k in map)) map[k] = copy(d.keys[m][k]); });
      });
    });
  }

  /* ---- 一周 ---------------------------------------------------------------------- */
  var pageDeleteWriteUnitAt = W.deleteWriteUnitAt;
  W.deleteWriteUnitAt = function (idx) {
    var u = (O().writingUnits || [])[idx];
    if (u) list().push({ id: newId(), kind: 'week', at: now(), unit: copy(u), position: idx });
    var r = pageDeleteWriteUnitAt.apply(this, arguments);
    if (u) { notice(); refresh(); }
    return r;
  };
  function weekName(u) { return [u.indexLabel, u.title].filter(Boolean).join(' ') || '一周'; }
  function restoreWeek(e) {
    var units = O().writingUnits || (O().writingUnits = []);
    units.splice(Math.min(e.position || 0, units.length), 0, copy(e.unit));
  }

  /* ---- what is in the 回收站 ------------------------------------------------------- */
  function entries() {
    var all = cardEntries().concat(list());
    // newest first; “以前删的” (no time) last
    return all.sort(function (a, b) { return a.at === b.at ? 0 : !a.at ? 1 : !b.at ? -1 : a.at < b.at ? 1 : -1; });
  }
  function find(id) { return entries().filter(function (e) { return e.id === id; })[0] || null; }

  // Where a character is now: its 年级, weeks and 标签.
  function whereChar(ch) {
    var o = O(), parts = [];
    (W.BASE_GROUPS || []).forEach(function (g) { if ((g.chars || []).indexOf(ch) >= 0) parts.push(g.label); });
    var weeks = (o.writingUnits || []).filter(function (u) { return (u.chars || []).indexOf(ch) >= 0; }).map(weekName);
    // a common character can be in dozens of weeks: name the first few
    if (weeks.length) parts.push(weeks.slice(0, 3).join('；') + (weeks.length > 3 ? ' 等 ' + weeks.length + ' 周' : ''));
    var tags = (o.groups || []).filter(function (g) { return (o.groupChars[g.key] || []).indexOf(ch) >= 0; })
      .map(function (g) { return g.label; });
    if (tags.length) parts.push('标签：' + tags.join('、'));
    return parts.join('；');
  }
  function timeText(at) {
    if (!at) return '以前删的（时间不知道）';
    var d = new Date(at);
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  function describe(e) {
    if (e.kind === 'card') {
      var pys = e.keys.map(pinyinOf);
      return { kind: '字卡', what: e.char + ' ' + pys.join('、') + (e.keys.length > 1 ? '（' + e.keys.length + ' 张卡片）' : ''),
        where: whereChar(e.char) || '不在任何年级、每周生字或标签里' };
    }
    if (e.kind === 'tag') {
      var n = Object.keys(e.saved || {}).length;
      return { kind: '标签', what: e.group.label + '（' + e.chars.length + ' 个字）',
        where: (e.chars.join('') || '没有字') + (n ? '；连同 ' + n + ' 个老师加的新字：' + Object.keys(e.saved).join('、') : '') };
    }
    if (e.kind === 'grade') {
      return { kind: '年级', what: e.label + (e.built ? '（一至四年级，全部字已隐藏）' : ''),
        where: e.built ? '全部生字和每周生字里不再显示；“恢复”后字回到原来的位置'
          : (e.weeks ? '它的 ' + e.weeks + ' 个周也在回收站里，要一起恢复' : '年级名会加回去') };
    }
    return { kind: '一周', what: weekName(e.unit), where: '每周生字：' + ((e.unit.chars || []).join('') || '没有字') };
  }

  function restoreEntry(e) {
    if (e.kind === 'card') restoreCards(e);
    else {
      if (e.kind === 'tag') restoreTag(e);
      else if (e.kind === 'grade') { if (W.PlaceHide) W.PlaceHide.restoreGrade(e); }
      else restoreWeek(e);
      O().trash = list().filter(function (x) { return x.id !== e.id; });
    }
    redrawPage();
  }
  function purgeEntry(e) {
    if (e.kind === 'card') purgeCards(e);
    else O().trash = list().filter(function (x) { return x.id !== e.id; });
  }

  function redrawPage() {
    var calls = ['renderCustomGroupChips', 'updatePoolCount', 'populateGradeSeg', 'renderWriteView', 'renderWriteManageToc', 'renderLearnGrid'];
    calls.forEach(function (f) { if (typeof W[f] === 'function') { try { W[f](); } catch (err) { console.error(f, err); } } });
    if (W.AddChars && W.AddChars.refresh) W.AddChars.refresh();
    W.queueSave();
    refresh();
  }

  /* ---- the 回收站 tab -------------------------------------------------------------- */
  var style = document.createElement('style');
  style.textContent =
    '.tr-list{display:flex;flex-direction:column;gap:8px;margin:10px 0;}' +
    '.tr-item{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);}' +
    '.tr-kind{font-size:12px;font-weight:700;color:var(--ink-soft);border:1px solid var(--line);border-radius:8px;padding:2px 8px;white-space:nowrap;}' +
    '.tr-main{flex:1;min-width:220px;}' +
    '.tr-what{font-size:16px;font-weight:700;}' +
    '.tr-where,.tr-time{font-size:13px;color:var(--ink-soft);margin-top:2px;}' +
    '.tr-acts{display:flex;gap:6px;}' +
    '.tr-empty{color:var(--ink-soft);padding:12px 4px;}' +
    '#tr-notice{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:3000;display:none;gap:10px;align-items:center;' +
      'background:var(--ink);color:var(--paper);padding:10px 16px;border-radius:12px;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.25);}' +
    '#tr-notice.show{display:flex;}' +
    '#tr-notice button{background:transparent;color:inherit;border:1px solid currentColor;border-radius:8px;padding:3px 10px;font-size:13px;cursor:pointer;}';
  document.head.appendChild(style);

  function buildTab() {
    if (el('t-pane-trash')) return;
    var tabs = document.querySelectorAll('.t-tab'), panes = document.querySelectorAll('.t-pane');
    if (!tabs.length || !panes.length) return;
    var tab = document.createElement('button');
    tab.className = 't-tab';
    tab.dataset.ttab = 'trash';
    tab.type = 'button';
    tab.id = 'tr-tab';
    tab.textContent = '🗑 回收站';
    tabs[tabs.length - 1].insertAdjacentElement('afterend', tab);
    var pane = document.createElement('div');
    pane.className = 't-pane';
    pane.id = 't-pane-trash';
    pane.innerHTML = '<p class="t-hint">删掉的字卡、标签和每周生字的一周会先放在这里，不会自动清空。点“↩ 恢复”就放回原来的位置。</p>' +
      '<div class="tr-list" id="tr-list"></div>' +
      '<div class="t-row"><button class="btn danger" type="button" id="tr-empty-all">清空回收站</button><span class="t-status" id="tr-status"></span></div>';
    panes[panes.length - 1].insertAdjacentElement('afterend', pane);
    tab.addEventListener('click', function () { W.switchToTeacherTab('trash'); refresh(); });
    pane.addEventListener('click', onPaneClick);
    el('tr-empty-all').addEventListener('click', emptyAll);
  }

  function refresh() {
    var box = el('tr-list');
    if (!box) return;
    var all = entries();
    el('tr-tab').textContent = '🗑 回收站' + (all.length ? '（' + all.length + '）' : '');
    el('tr-empty-all').disabled = !all.length;
    box.innerHTML = all.length ? all.map(function (e) {
      var d = describe(e);
      return '<div class="tr-item" data-tr="' + esc(e.id) + '"><span class="tr-kind">' + d.kind + '</span>' +
        '<div class="tr-main"><div class="tr-what">' + esc(d.what) + '</div><div class="tr-where">' + esc(d.where) + '</div>' +
        '<div class="tr-time">删除时间：' + esc(timeText(e.at)) + '</div></div>' +
        '<div class="tr-acts"><button class="btn tiny" type="button" data-tr-restore>↩ 恢复</button>' +
        '<button class="btn tiny danger" type="button" data-tr-purge>永久删除</button></div></div>';
    }).join('') : '<div class="tr-empty">回收站是空的。</div>';
  }
  function status(text) { var s = el('tr-status'); if (s) { s.textContent = text; s.className = 't-status'; } }

  function onPaneClick(e) {
    var item = e.target.closest('[data-tr]');
    if (!item || !W.teacherMode) return;
    var entry = find(item.dataset.tr);
    if (!entry) { refresh(); return; }
    var d = describe(entry);
    if (e.target.closest('[data-tr-restore]')) {
      restoreEntry(entry);
      status('已恢复：' + d.what);
    } else if (e.target.closest('[data-tr-purge]')) {
      W.openConfirmModal('永久删除？', '“' + d.what + '”会永久删除，不能再恢复。', '永久删除', function (ok) {
        if (!ok) return;
        purgeEntry(entry);
        W.queueSave();
        refresh();
        status('已永久删除：' + d.what);
      });
    }
  }
  function emptyAll() {
    var all = entries();
    if (!all.length || !W.teacherMode) return;
    W.openConfirmModal('清空回收站？', '回收站里的 ' + all.length + ' 条会全部永久删除，不能再恢复。', '清空', function (ok) {
      if (!ok) return;
      all.forEach(purgeEntry);
      W.queueSave();
      refresh();
      status('回收站已清空');
    });
  }

  /* ---- “已放进回收站” ---------------------------------------------------------------- */
  var noticeTimer = null;
  function notice() {
    var n = el('tr-notice');
    if (!n) {
      n = document.createElement('div');
      n.id = 'tr-notice';
      n.innerHTML = '<span>已放进回收站，可以恢复</span><button type="button" id="tr-notice-open">打开回收站</button>';
      document.body.appendChild(n);
      el('tr-notice-open').addEventListener('click', function () { n.classList.remove('show'); openBin(); });
    }
    n.classList.add('show');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { n.classList.remove('show'); }, 6000);
  }
  function openBin() {
    var cm = el('card-modal-overlay');
    if (cm) cm.classList.remove('active');
    var panel = el('teacher-panel');
    if (panel && panel.classList.contains('folded')) {
      var head = document.querySelector('#teacher-panel .teacher-panel-head h3');
      if (head) head.click();
    }
    W.switchToTeacherTab('trash');
    refresh();
    if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Every card deletion is followed by a save: give it its time there.
  var pageQueueSave = W.queueSave;
  W.queueSave = function () { stampNew(); return pageQueueSave.apply(this, arguments); };

  buildTab();
  document.addEventListener('DOMContentLoaded', function () { buildTab(); refresh(); });
  refresh();

  W.Trash = { entries: entries, describe: describe, addTag: addTag, restore: restoreEntry, purge: purgeEntry, open: openBin, refresh: refresh };
})();

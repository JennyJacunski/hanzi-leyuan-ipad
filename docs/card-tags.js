'use strict';
/*
 * card-tags.js — teacher buttons under every character card on 学习
 * (decided 2026-11-30):
 *
 *   🏷 标签        on every card (全部生字 and 每周生字): a window listing all the teacher's 标签,
 *                  ticked where the character already is. Tick to put it
 *                  in, untick to take it out of that 标签 only, or write a
 *                  new 标签 name to make one and put it in. Applied on 保存.
 *   移出这一页     only on a 标签's page (takes the character out of that
 *                  标签) and on a 偏旁's page (radical-table.js keeps it off
 *                  that page). A confirm says what happens first.
 *   📝 描红        on every card (1.2.12, teachers only): the tracing window
 *                  (tracing-ui.js) with just this character, to save as PDF
 *                  or print.
 *
 * A 标签 holds characters, not single cards: a character with two readings
 * goes in and out with both cards. A teacher-added character taken out of
 * its last 标签 and not in any week goes to “未分类” (add-chars.js); it is
 * never deleted here.
 *
 * It owns: these buttons and the 🏷 window, and putting characters into /
 * taking them out of OVERLAY.groupChars from a card.
 * It must not: delete characters or cards, change a card's pinyin, words or
 * audio, or touch weeks (每周生字).
 *
 * The buttons are always drawn and shown only with body.teacher-active, so
 * turning teacher mode on or off needs no redraw. Their clicks are caught
 * before the page's own card click (which opens the card editor).
 *
 * Opened in a normal browser (no window.desktopApp), this file does nothing.
 */
(function () {
  if (!window.desktopApp || !window.TagTools) return;
  var W = window;
  var UNSORTED = '__unsorted__';

  function el(id) { return document.getElementById(id); }
  function O() { return W.OVERLAY; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function tags() { return O().groups || (O().groups = []); }
  function members(key) { return O().groupChars[key] || (O().groupChars[key] = []); }
  function tagsOf(ch) { return tags().filter(function (g) { return (O().groupChars[g.key] || []).indexOf(ch) >= 0; }).map(function (g) { return g.key; }); }
  function inAnyWeek(ch) { return (O().writingUnits || []).some(function (u) { return (u.chars || []).indexOf(ch) >= 0; }); }
  function isTeacherChar(ch) { return !W.BASE_CHAR_SET[ch] && !!(O().newCharBase || {})[ch]; }

  /* ---- styles --------------------------------------------------------------- */
  var style = document.createElement('style');
  style.textContent =
    '.ct-row{display:none;gap:6px;flex-wrap:wrap;margin-top:8px;padding-top:8px;border-top:1px dashed var(--line);}' +
    'body.teacher-active .ct-row{display:flex;}' +
    '.ct-row .btn{font-size:13px;padding:4px 10px;}' +
    '.ct-modal{max-width:420px;text-align:left;}' +
    '.ct-modal h3{margin-bottom:6px;}' +
    '.ct-list{display:flex;flex-direction:column;gap:2px;max-height:46vh;overflow-y:auto;margin:8px 0 10px;padding:4px 0;' +
      'border-top:1px solid var(--line);border-bottom:1px solid var(--line);}' +
    '.ct-list label{display:flex;align-items:center;gap:10px;padding:6px 4px;border-radius:8px;cursor:pointer;font-size:15px;}' +
    '.ct-list label:hover{background:rgba(46,139,87,0.08);}' +
    '.ct-list .ct-rad{font-family:"Kaiti SC","STKaiti",KaiTi,serif;font-size:20px;color:var(--jade);min-width:22px;text-align:center;}' +
    '.ct-list small{color:var(--ink-soft);margin-left:auto;}' +
    '.ct-new{display:flex;gap:8px;align-items:center;font-size:14px;}' +
    '.ct-new input{flex:1;padding:7px 9px;border-radius:9px;border:1px solid var(--line);font-size:14px;background:var(--panel);color:var(--ink);}' +
    '.ct-modal .modal-actions{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:12px;flex-wrap:wrap;}' +
    '.ct-modal .t-status{margin-right:auto;}';
  document.head.appendChild(style);

  /* ---- where we are ------------------------------------------------------------ */
  // 'tag' (a real 标签's page), 'radical' (a 偏旁's page) or ''
  function pageKind() {
    var g = W.learnState && W.learnState.group;
    if (W.RadicalTable && W.RadicalTable.isPage(g)) return 'radical';
    var t = W.TagTools.current();
    return t && t.real && t.key !== UNSORTED ? 'tag' : '';
  }

  /* ---- the buttons on each card -------------------------------------------- */
  // 全部生字 (char-grid): both buttons where they apply; 每周生字 (write-char-grid): 🏷 only
  function decorate() { decorateGrid(el('char-grid'), pageKind()); decorateGrid(el('write-char-grid'), ''); }
  function decorateGrid(grid, kind) {
    if (!grid) return;
    Array.prototype.forEach.call(grid.querySelectorAll('.char-card'), function (card) {
      if (card.querySelector('.ct-row')) return;
      var row = document.createElement('div');
      row.className = 'ct-row';
      row.innerHTML = '<button class="btn tiny ct-tags" type="button" title="把这个字放进标签，或从标签里取出">🏷 标签</button>' +
        (W.TracingUI ? '<button class="btn tiny ct-trace" type="button" title="只用这一个字生成描红练习，保存 PDF 或打印">📝 描红</button>' : '') +
        (kind ? '<button class="btn tiny ct-remove" type="button" title="只从这一页移走，别的地方不受影响">移出这一页</button>' : '');
      card.appendChild(row);
    });
  }

  var pageRenderLearnGrid = W.renderLearnGrid;
  W.renderLearnGrid = function () {
    var r = pageRenderLearnGrid.apply(this, arguments);
    decorate();
    return r;
  };

  function onGridClick(e) {
    var b = e.target.closest('.ct-row');
    if (!b) return;
    // the page's own click on a card opens the card editor: not for these buttons
    e.stopPropagation();
    if (!W.teacherMode) return;
    var card = e.target.closest('.char-card');
    var ch = card && card.dataset.char;
    if (!ch) return;
    if (e.target.closest('.ct-tags')) openTagWindow(ch);
    else if (e.target.closest('.ct-trace')) W.TracingUI.open({ chars: [ch], heading: ch, note: '', extra: {} });
    else if (e.target.closest('.ct-remove') && e.currentTarget.id === 'char-grid') removeFromPage(ch);
  }

  /* ---- 移出这一页 ------------------------------------------------------------------ */
  function removeFromPage(ch) {
    var kind = pageKind();
    if (kind === 'radical') { W.RadicalTable.removeFromPage(ch); return; }
    if (kind !== 'tag') return;
    var t = W.TagTools.current();
    var n = W.getCardsForChar(ch).length;
    var msg = '把“' + ch + '”从标签“' + t.label + '”里移出' + (n > 1 ? '（“' + ch + '”的 ' + n + ' 张卡片会一起移出）' : '') +
      '。字卡本身不删，每周生字、年级和别的标签里的“' + ch + '”都不受影响。';
    if (isTeacherChar(ch) && tagsOf(ch).length === 1 && !inAnyWeek(ch)) msg += '它不在别的标签和任何一周里，会放到“未分类”。';
    msg += '要放回，可以点这张卡片上的“🏷 标签”再勾上。';
    W.openConfirmModal('移出这个标签？', msg, '移出', function (ok) {
      if (!ok) return;
      setTags(ch, tagsOf(ch).filter(function (k) { return k !== t.key; }), '');
    });
  }

  /* ---- the 🏷 window -------------------------------------------------------------- */
  var current = '';
  function build() {
    if (el('ct-overlay')) return;
    var o = document.createElement('div');
    o.className = 'modal-overlay';
    o.id = 'ct-overlay';
    o.innerHTML = '<div class="modal ct-modal" role="dialog" aria-modal="true">' +
      '<h3 id="ct-title"></h3><p class="t-hint" id="ct-hint" style="margin:0;"></p>' +
      '<div class="ct-list" id="ct-list"></div>' +
      '<label class="ct-new">新标签 <input type="text" id="ct-new-name" placeholder="写一个名字，就新建并放进去"></label>' +
      '<div class="modal-actions"><span class="t-status" id="ct-status"></span>' +
        '<button class="btn" type="button" id="ct-cancel">取消</button>' +
        '<button class="btn primary" type="button" id="ct-save">保存</button></div></div>';
    document.body.appendChild(o);
    el('ct-cancel').addEventListener('click', close);
    el('ct-save').addEventListener('click', save);
    o.addEventListener('click', function (e) { if (e.target === o) close(); });
    el('ct-new-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') save(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && o.classList.contains('active')) close(); });
    ['char-grid', 'write-char-grid'].forEach(function (id) {
      var grid = el(id);
      if (grid) grid.addEventListener('click', onGridClick, true);
    });
    // 每周生字 is drawn by the page (and tracing-sets.js) without renderLearnGrid
    var week = el('write-char-grid');
    if (week && W.MutationObserver) new W.MutationObserver(function () { decorateGrid(week, ''); }).observe(week, { childList: true });
  }

  function openTagWindow(ch) {
    current = ch;
    var have = tagsOf(ch);
    var info = {};
    W.TagTools.sections().forEach(function (s) { info[s.key] = s; });
    el('ct-title').textContent = '“' + ch + '”放在哪些标签里';
    var n = W.getCardsForChar(ch).length;
    el('ct-hint').textContent = '勾上就放进去，去掉勾就从那个标签里取出。字卡本身不变。' +
      (n > 1 ? '“' + ch + '”有 ' + n + ' 个读音，' + n + ' 张卡片会一起放进或取出。' : '');
    el('ct-list').innerHTML = tags().length ? tags().map(function (g) {
      var s = info[g.key] || {};
      var count = (O().groupChars[g.key] || []).length;
      return '<label><input type="checkbox" value="' + esc(g.key) + '"' + (have.indexOf(g.key) >= 0 ? ' checked' : '') + '>' +
        '<span class="ct-rad">' + esc(s.radical || '') + '</span><span>' + esc(g.label) + '</span><small>' + count + ' 个字</small></label>';
    }).join('') : '<p class="t-hint" style="margin:6px 4px;">还没有标签。在下面写一个名字就能新建。</p>';
    el('ct-new-name').value = '';
    status('');
    el('ct-overlay').classList.add('active');
  }
  function close() { el('ct-overlay').classList.remove('active'); current = ''; }
  function status(text, err) { var s = el('ct-status'); s.textContent = text; s.className = 't-status' + (err ? ' err' : ''); }

  function save() {
    if (!current) return;
    var keys = Array.prototype.filter.call(el('ct-list').querySelectorAll('input[type="checkbox"]'), function (i) { return i.checked; })
      .map(function (i) { return i.value; });
    var name = el('ct-new-name').value.trim();
    var ch = current;
    close();
    setTags(ch, keys, name);
  }

  /* Put `ch` in exactly the 标签 `keys` (plus a new or same-named one called `newName`). */
  function setTags(ch, keys, newName) {
    if (newName) {
      var same = tags().filter(function (g) { return g.label === newName; })[0];
      var key = same ? same.key : 'custom_' + Date.now();
      if (!same) { tags().push({ key: key, label: newName }); O().groupChars[key] = []; }
      if (keys.indexOf(key) < 0) keys.push(key);
    }
    var changed = false;
    tags().forEach(function (g) {
      var list = members(g.key), i = list.indexOf(ch), want = keys.indexOf(g.key) >= 0;
      if (want && i < 0) { list.push(ch); changed = true; }
      if (!want && i >= 0) { list.splice(i, 1); changed = true; }
    });
    if (!changed && !newName) return;
    W.queueSave();
    W.populateGradeSeg();
    if (W.AddChars && W.AddChars.refresh) W.AddChars.refresh();
    W.renderLearnGrid();
  }

  build();
  document.addEventListener('DOMContentLoaded', function () { build(); decorate(); });
  decorate();

  W.CardTags = { tagsOf: tagsOf, setTags: setTags, openTagWindow: openTagWindow };
})();

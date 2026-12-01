'use strict';
/*
 * card-view.js — the card window on 学习 (decided 2026-12-01).
 *
 * Clicking anywhere on a card opens it in one window for everyone: the stroke
 * window (index.html #modal-overlay) with the card's character, pinyin and
 * words, and these buttons under it:
 *   ▶ 播放笔顺    ✍ 练习写字    📝 生成描红        students and teachers
 * Teachers also get, under those:
 *   ✏️ 修改       🗑 删除这张卡片   🏷 加入标签        (and 移出这一页 on a 偏旁 or 标签 page)
 * Students never see the teacher buttons.
 *
 * A 🔊 button or a word's 🔊 only speaks; it does not open the card.
 * The grid cards no longer have their own 播放笔顺 / 练习写字 buttons: they are
 * hidden here with CSS, and the page still draws them. Nothing is removed.
 *
 * It owns: the click that opens a card window, the extra rows in that window,
 * and hiding the grid's stroke buttons.
 * It must not: change how the stroke or practice drawing works (index.html's
 * openStrokeModal), or the teacher editor (openCardEditModal). Deleting a
 * card only marks it deleted, as 修改/纠错 always did; 回收站 (trash.js) keeps
 * the mark restorable.
 *
 * Opened in a normal browser, it still works: the buttons only use the page's own functions.
 */
(function () {
  if (typeof openStrokeModal !== 'function' || typeof openCardEditModal !== 'function') return;
  var W = window;
  function el(id) { return document.getElementById(id); }

  var style = document.createElement('style');
  style.textContent =
    '#char-grid .card-actions,#write-char-grid .card-actions{display:none !important;}' +
    '#char-grid .char-card,#write-char-grid .char-card{cursor:pointer;}' +
    '#modal-overlay[data-cv="1"] #modal-replay{display:none !important;}' +
    '#modal-overlay[data-cv="1"] .modal{max-height:94vh;overflow-y:auto;}' +
    '.cv-row{display:none;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px;}' +
    '.cv-row .btn{font-size:14px;padding:7px 12px;}' +
    '.cv-teacher{padding-top:10px;border-top:1px dashed var(--line);}' +
    '.cv-label{width:100%;text-align:center;font-size:12px;color:var(--ink-soft);}';
  document.head.appendChild(style);

  var cur = null; // { ch, py } of the card the window is showing

  function cardFor(ch, py) {
    var cards = W.getCardsForChar(ch);
    return cards.filter(function (c) { return c.pinyin === py; })[0] || cards[0] || null;
  }

  // Leave the window: the page's own close, then forget the card.
  function closeCard() {
    if (typeof W.closeModal === 'function') W.closeModal();
  }

  function build() {
    var modal = document.querySelector('#modal-overlay .modal');
    if (!modal || el('cv-student')) return;
    var anchor = modal.querySelector('.modal-actions');

    var stu = document.createElement('div');
    stu.className = 'cv-row';
    stu.id = 'cv-student';
    stu.innerHTML =
      '<button class="btn" type="button" id="cv-play">▶ 播放笔顺</button>' +
      '<button class="btn" type="button" id="cv-practice">✍ 练习写字</button>' +
      '<button class="btn" type="button" id="cv-trace">📝 生成描红</button>';

    var tea = document.createElement('div');
    tea.className = 'cv-row cv-teacher';
    tea.id = 'cv-teacher';
    tea.innerHTML =
      '<div class="cv-label">老师</div>' +
      '<button class="btn" type="button" id="cv-edit">✏️ 修改</button>' +
      '<button class="btn danger" type="button" id="cv-delete" title="只删除这一张卡片（这一个读音），可以在回收站里恢复">🗑 删除这张卡片</button>' +
      '<button class="btn" type="button" id="cv-tag">🏷 加入标签</button>' +
      '<button class="btn" type="button" id="cv-remove">移出这一页</button>';

    modal.insertBefore(stu, anchor);
    modal.insertBefore(tea, anchor);

    el('cv-play').addEventListener('click', function () { if (cur) openStrokeModal(cur.ch, cur.py, false); });
    el('cv-practice').addEventListener('click', function () { if (cur) openStrokeModal(cur.ch, cur.py, true); });
    el('cv-trace').addEventListener('click', function () {
      if (!cur || !W.TracingUI) return;
      var ch = cur.ch;
      closeCard();
      W.TracingUI.open({ chars: [ch], heading: ch, note: '', extra: {} });
    });

    el('cv-edit').addEventListener('click', function () {
      var c = cur && cardFor(cur.ch, cur.py);
      closeCard();
      if (c) openCardEditModal(c);
    });
    el('cv-delete').addEventListener('click', function () {
      var c = cur && cardFor(cur.ch, cur.py);
      if (!c) return;
      W.OVERLAY.deletedCards[c._key] = true;
      W.queueSave();
      W.renderLearnGrid();
      closeCard();
    });
    el('cv-tag').addEventListener('click', function () {
      var ch = cur && cur.ch;
      closeCard();
      if (ch && W.CardTags) W.CardTags.openTagWindow(ch);
    });
    el('cv-remove').addEventListener('click', function () {
      var ch = cur && cur.ch;
      closeCard();
      if (ch && W.CardTags) W.CardTags.removeFromPage(ch);
    });

    // Closing by any route (✕, the dark background, Escape) hides the extra rows again.
    var overlay = el('modal-overlay');
    new MutationObserver(function () {
      if (overlay.classList.contains('active')) return;
      overlay.removeAttribute('data-cv');
      el('cv-student').style.display = '';
      el('cv-teacher').style.display = '';
      el('cv-remove').style.display = '';
      cur = null;
    }).observe(overlay, { attributes: true, attributeFilter: ['class'] });
  }

  // inWeek: the card is in 每周生字, which has no 移出这一页 (that belongs to a 偏旁 or 标签 page)
  function openCard(ch, py, inWeek) {
    build();
    if (!el('cv-student')) return;
    cur = { ch: ch, py: py };
    var overlay = el('modal-overlay');
    overlay.setAttribute('data-cv', '1');
    openStrokeModal(ch, py, false);
    el('cv-student').style.display = 'flex';
    var teacher = !!W.teacherMode;
    el('cv-teacher').style.display = teacher ? 'flex' : 'none';
    var onPage = teacher && !inWeek && !!W.CardTags && !!W.CardTags.pageKind();
    el('cv-remove').style.display = onPage ? '' : 'none';
  }

  function onGridClick(e) {
    // 🔊 buttons (and a word's 🔊) only speak; the page handles them
    if (e.target.closest('[data-speak]')) return;
    var card = e.target.closest('.char-card');
    if (!card) return;
    // stop here, so the page's own card click (the old teacher pop-up) does not run
    e.stopPropagation();
    openCard(card.dataset.char, card.dataset.pinyin, e.currentTarget.id === 'write-char-grid');
  }
  ['char-grid', 'write-char-grid'].forEach(function (id) {
    var grid = el(id);
    if (grid) grid.addEventListener('click', onGridClick, true);
  });
  build();
  document.addEventListener('DOMContentLoaded', build);

  W.CardView = { open: openCard };
})();

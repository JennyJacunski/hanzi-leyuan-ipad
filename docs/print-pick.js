'use strict';
/*
 * print-pick.js — 🖨 打印本页生字 and 📝 生成描红 on 学习, with a choice of
 * characters (decided 2026-12-01).
 *
 * 🖨 打印本页生字: the print dialog lists this page's cards, each ticked
 * (all of them at first, 全选 / 全不选 to change). Only the ticked cards go
 * on the sheet. The dialog's own choices (生字 / 拼音 / 组词) are unchanged.
 * 📝 生成描红: next to it. Opens the tracing window (tracing-ui.js) with this
 * page's characters, all ticked, to save as PDF or print.
 *
 * It owns: the character list in the print dialog, the new 生成描红 button,
 * and the sheet it prints (it removes the cards that were not ticked from the
 * sheet index.html built).
 * It must not: change how the sheet is built or what a page holds.
 *
 * Opened in a normal browser, it still works.
 */
(function () {
  if (typeof buildPrintSheet !== 'function' || typeof openPrintOptionsModal !== 'function') return;
  var W = window;
  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var style = document.createElement('style');
  style.textContent =
    '.pp-pick{margin:10px 0;}' +
    '.pp-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;font-weight:700;margin-bottom:6px;}' +
    '.pp-btns{display:flex;gap:6px;}' +
    '.pp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:4px;max-height:34vh;overflow-y:auto;border:1px solid var(--line);border-radius:10px;padding:8px;}' +
    '.pp-item{display:flex;align-items:center;gap:6px;font-size:14px;cursor:pointer;padding:3px 2px;}' +
    '.pp-item small{color:var(--ink-soft);font-size:12px;}' +
    '#view-learn.rg-overview-on #btn-trace-learn{display:none !important;}';
  document.head.appendChild(style);

  // The cards on this page, in the order the sheet and the grid show them.
  function pageGroup() { return W.findGroup(W.learnState.group) || W.allGroups()[0]; }
  function pageCards() {
    var group = pageGroup();
    var cards = group ? W.cardsForGroup(group) : [];
    var q = W.learnState.query.trim();
    if (q) {
      cards = cards.filter(function (c) {
        return c.char.indexOf(q) >= 0 || c.pinyin.toLowerCase().indexOf(q.toLowerCase()) >= 0;
      });
    }
    return cards;
  }

  /* ---- the character list in the print dialog ------------------------------------ */
  function buildDialog() {
    var modal = document.querySelector('#print-options-overlay .modal');
    if (!modal || el('pp-list')) return;
    var box = document.createElement('div');
    box.className = 'pp-pick';
    box.innerHTML =
      '<div class="pp-head"><span id="pp-count"></span>' +
        '<span class="pp-btns"><button class="btn tiny" type="button" id="pp-all">全选</button>' +
        '<button class="btn tiny" type="button" id="pp-none">全不选</button></span></div>' +
      '<div class="pp-list" id="pp-list"></div>';
    modal.insertBefore(box, el('print-options-status'));
    el('pp-all').addEventListener('click', function () { setAll(true); });
    el('pp-none').addEventListener('click', function () { setAll(false); });
    el('pp-list').addEventListener('change', updateCount);
  }
  function setAll(on) {
    Array.prototype.forEach.call(el('pp-list').querySelectorAll('input[type="checkbox"]'), function (i) { i.checked = on; });
    updateCount();
  }
  function pickedKeys() {
    return Array.prototype.filter.call(el('pp-list').querySelectorAll('input[type="checkbox"]'), function (i) { return i.checked; })
      .map(function (i) { return i.value; });
  }
  function updateCount() {
    var all = el('pp-list').querySelectorAll('input[type="checkbox"]').length;
    el('pp-count').textContent = '选择要打印的字（已选 ' + pickedKeys().length + ' / ' + all + '）';
  }
  function openDialog() {
    buildDialog();
    var cards = pageCards();
    el('pp-list').innerHTML = cards.map(function (c) {
      return '<label class="pp-item"><input type="checkbox" value="' + esc(c._key) + '" checked>' +
        '<span>' + esc(c.char) + '</span><small>' + esc(c.pinyin) + '</small></label>';
    }).join('');
    W.openPrintOptionsModal();
    updateCount();
  }
  function fail(msg) {
    var s = el('print-options-status');
    s.textContent = msg;
    s.className = 't-status err';
  }
  function onPrint(e) {
    // this replaces the page's own 打印 for the dialog: the page's handler would print every card
    e.stopImmediatePropagation();
    var opts = {
      char: el('print-opt-char').checked,
      pinyin: el('print-opt-pinyin').checked,
      words: el('print-opt-words').checked
    };
    if (!opts.char && !opts.pinyin && !opts.words) { fail('请至少选择一项要打印的内容'); return; }
    var picked = pickedKeys();
    if (!picked.length) { fail('请至少选择一个字'); return; }

    var cards = pageCards();
    W.printOptions = opts;
    W.closePrintOptionsModal();
    W.buildPrintSheet(opts);

    var cells = document.querySelectorAll('#print-sheet .print-cell');
    if (cells.length !== cards.length) {
      W.openConfirmModal('没有开始打印', '页面上的字和要打印的字对不上，请重新打开打印设置再试一次。', '知道了', function () {});
      return;
    }
    var keep = {};
    picked.forEach(function (k) { keep[k] = true; });
    var n = 0;
    cards.forEach(function (c, i) {
      if (keep[c._key]) n++; else cells[i].remove();
    });
    var title = document.querySelector('#print-sheet .p-title');
    if (title) title.textContent = title.textContent.replace(/（共 \d+ 字）/, '（共 ' + n + ' 字）');
    window.print();
  }

  /* ---- 📝 生成描红 next to it --------------------------------------------------- */
  function addTraceButton() {
    var print = el('btn-print-learn');
    if (!print || el('btn-trace-learn')) return;
    var btn = document.createElement('button');
    btn.className = 'btn';
    btn.type = 'button';
    btn.id = 'btn-trace-learn';
    btn.textContent = '📝 生成描红';
    btn.title = '选择要生成描红练习的字，保存 PDF 或打印';
    print.insertAdjacentElement('afterend', btn);
    btn.addEventListener('click', function () {
      if (!W.TracingUI) return;
      var chars = [];
      pageCards().forEach(function (c) { if (chars.indexOf(c.char) < 0) chars.push(c.char); });
      if (!chars.length) return;
      var group = pageGroup();
      W.TracingUI.open({ chars: chars, heading: group ? group.label : '', note: '', extra: {} });
    });
  }

  var print = el('btn-print-learn');
  if (print) print.addEventListener('click', function (e) { e.stopImmediatePropagation(); openDialog(); }, true);
  var go = el('print-options-go');
  if (go) go.addEventListener('click', onPrint, true);
  addTraceButton();
  document.addEventListener('DOMContentLoaded', function () { addTraceButton(); buildDialog(); });
  buildDialog();
})();

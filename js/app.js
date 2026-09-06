/* =====================================================================
   Invoice Generator — app.js
   Form-driven invoice builder with a repeatable line-items table,
   auto-calculated subtotal/tax/total, a print-friendly invoice layout,
   and localStorage draft save/load. Classic script (no modules).
   Depends on window.WUS.
   ===================================================================== */
(function () {
  'use strict';

  var WUS = window.WUS;
  var STORE_KEY = 'invoice.draft';

  /* ----------------------------- DOM refs ---------------------------- */
  var sName = document.getElementById('sName');
  var sEmail = document.getElementById('sEmail');
  var sAddress = document.getElementById('sAddress');
  var sPhone = document.getElementById('sPhone');
  var sTaxId = document.getElementById('sTaxId');

  var bName = document.getElementById('bName');
  var bEmail = document.getElementById('bEmail');
  var bAddress = document.getElementById('bAddress');

  var fNumber = document.getElementById('fNumber');
  var fDate = document.getElementById('fDate');
  var fDue = document.getElementById('fDue');
  var fCurrency = document.getElementById('fCurrency');
  var fNotes = document.getElementById('fNotes');

  var itemsForm = document.getElementById('itemsForm');
  var itemRowTpl = document.getElementById('itemRowTpl');

  var statusBadge = document.getElementById('statusBadge');
  var statusText = document.getElementById('statusText');

  /* Preview refs */
  var pSellerName = document.getElementById('pSellerName');
  var pSellerAddress = document.getElementById('pSellerAddress');
  var pSellerContact = document.getElementById('pSellerContact');
  var pNumber = document.getElementById('pNumber');
  var pDate = document.getElementById('pDate');
  var pDue = document.getElementById('pDue');
  var pBuyerName = document.getElementById('pBuyerName');
  var pBuyerAddress = document.getElementById('pBuyerAddress');
  var pBuyerContact = document.getElementById('pBuyerContact');
  var pItemsBody = document.getElementById('pItemsBody');
  var pSubtotal = document.getElementById('pSubtotal');
  var pTax = document.getElementById('pTax');
  var pTotal = document.getElementById('pTotal');
  var pNotesWrap = document.getElementById('pNotesWrap');
  var pNotes = document.getElementById('pNotes');

  /* =================================================================
     ITEM ROWS
     ================================================================= */
  function addItemRow(data) {
    data = data || { desc: '', qty: 1, price: 0, tax: 0 };
    var frag = itemRowTpl.content.cloneNode(true);
    var row = frag.querySelector('[data-item-row]');
    row.querySelector('[data-field="desc"]').value = data.desc || '';
    row.querySelector('[data-field="qty"]').value = data.qty != null ? data.qty : 1;
    row.querySelector('[data-field="price"]').value = data.price != null ? data.price : 0;
    row.querySelector('[data-field="tax"]').value = data.tax != null ? data.tax : 0;

    row.querySelectorAll('input').forEach(function (inp) {
      inp.addEventListener('input', function () { updateRowAmount(row); renderPreview(); persistDebounced(); });
    });
    row.querySelector('[data-item-remove]').addEventListener('click', function () {
      row.remove();
      renderPreview();
      persist();
      ensureAtLeastOneRow();
    });

    itemsForm.appendChild(row);
    updateRowAmount(row);
    return row;
  }

  function ensureAtLeastOneRow() {
    // Explicit qty:0 (not addItemRow's own qty:1 default) so this placeholder
    // matches renderPreview()'s "no real items yet" check below — otherwise,
    // after deleting every row, editing any other field on the form makes a
    // phantom "Untitled item" line reappear instead of the empty-state message.
    if (itemsForm.children.length === 0) addItemRow({ desc: '', qty: 0, price: 0, tax: 0 });
  }

  function num(v) {
    var n = parseFloat(v);
    return isNaN(n) || !isFinite(n) ? 0 : n;
  }

  function rowValues(row) {
    return {
      desc: row.querySelector('[data-field="desc"]').value,
      qty: num(row.querySelector('[data-field="qty"]').value),
      price: num(row.querySelector('[data-field="price"]').value),
      tax: num(row.querySelector('[data-field="tax"]').value)
    };
  }

  function updateRowAmount(row) {
    var v = rowValues(row);
    var amount = v.qty * v.price;
    row.querySelector('[data-item-amount]').textContent = formatCurrency(amount);
  }

  function getItems() {
    return Array.prototype.slice.call(itemsForm.querySelectorAll('[data-item-row]')).map(rowValues);
  }

  /* =================================================================
     CURRENCY / TOTALS
     ================================================================= */
  function currencySymbol() { return fCurrency.value || '$'; }
  function formatCurrency(n) {
    var v = num(n);
    return currencySymbol() + v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function computeTotals(items) {
    var subtotal = 0, tax = 0;
    items.forEach(function (it) {
      var amt = it.qty * it.price;
      subtotal += amt;
      tax += amt * (it.tax / 100);
    });
    return { subtotal: subtotal, tax: tax, total: subtotal + tax };
  }

  /* =================================================================
     DATE FORMATTING
     ================================================================= */
  function formatDate(isoStr) {
    if (!isoStr) return '—';
    var parts = isoStr.split('-').map(Number);
    if (parts.length !== 3 || !parts[0]) return isoStr;
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    try { return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
    catch (e) { return isoStr; }
  }

  /* =================================================================
     PREVIEW RENDERING
     ================================================================= */
  function renderPreview() {
    pSellerName.textContent = sName.value.trim() || 'Your business name';
    pSellerAddress.textContent = sAddress.value.trim();
    pSellerAddress.style.display = sAddress.value.trim() ? '' : 'none';
    var sellerContact = [sEmail.value.trim(), sPhone.value.trim(), sTaxId.value.trim() ? 'Tax ID: ' + sTaxId.value.trim() : '']
      .filter(Boolean).join('  ·  ');
    pSellerContact.textContent = sellerContact;
    pSellerContact.style.display = sellerContact ? '' : 'none';

    pNumber.textContent = fNumber.value.trim() || '—';
    pDate.textContent = formatDate(fDate.value);
    pDue.textContent = formatDate(fDue.value);

    pBuyerName.textContent = bName.value.trim() || '—';
    pBuyerAddress.textContent = bAddress.value.trim();
    pBuyerAddress.style.display = bAddress.value.trim() ? '' : 'none';
    pBuyerContact.textContent = bEmail.value.trim();
    pBuyerContact.style.display = bEmail.value.trim() ? '' : 'none';

    var items = getItems();
    pItemsBody.innerHTML = '';
    if (items.length === 0 || items.every(function (it) { return !it.desc && it.qty === 0 && it.price === 0; })) {
      var tr = document.createElement('tr');
      tr.className = 'inv-empty-row';
      tr.innerHTML = '<td colspan="5">No line items yet — add one on the left.</td>';
      pItemsBody.appendChild(tr);
    } else {
      items.forEach(function (it) {
        var amount = it.qty * it.price;
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td class="inv-item-desc">' + WUS.escapeHtml(it.desc || 'Untitled item') + '</td>' +
          '<td class="num">' + it.qty.toLocaleString() + '</td>' +
          '<td class="num">' + WUS.escapeHtml(formatCurrency(it.price)) + '</td>' +
          '<td class="num">' + (it.tax ? it.tax.toLocaleString() + '%' : '—') + '</td>' +
          '<td class="num">' + WUS.escapeHtml(formatCurrency(amount)) + '</td>';
        pItemsBody.appendChild(tr);
      });
    }

    var totals = computeTotals(items);
    pSubtotal.textContent = formatCurrency(totals.subtotal);
    pTax.textContent = formatCurrency(totals.tax);
    pTotal.textContent = formatCurrency(totals.total);

    var notes = fNotes.value.trim();
    pNotes.textContent = notes;
    pNotesWrap.classList.toggle('is-empty', !notes);

    statusText.textContent = fNumber.value.trim() ? fNumber.value.trim() : 'Draft';
  }

  /* =================================================================
     SERIALIZATION
     ================================================================= */
  function serialize() {
    return {
      seller: { name: sName.value, email: sEmail.value, address: sAddress.value, phone: sPhone.value, taxId: sTaxId.value },
      buyer: { name: bName.value, email: bEmail.value, address: bAddress.value },
      number: fNumber.value, date: fDate.value, due: fDue.value, currency: fCurrency.value,
      notes: fNotes.value,
      items: getItems()
    };
  }

  function applyState(state) {
    sName.value = state.seller && state.seller.name || '';
    sEmail.value = state.seller && state.seller.email || '';
    sAddress.value = state.seller && state.seller.address || '';
    sPhone.value = state.seller && state.seller.phone || '';
    sTaxId.value = state.seller && state.seller.taxId || '';

    bName.value = state.buyer && state.buyer.name || '';
    bEmail.value = state.buyer && state.buyer.email || '';
    bAddress.value = state.buyer && state.buyer.address || '';

    fNumber.value = state.number || '';
    fDate.value = state.date || '';
    fDue.value = state.due || '';
    fCurrency.value = state.currency || '$';
    fNotes.value = state.notes || '';

    itemsForm.innerHTML = '';
    var items = Array.isArray(state.items) && state.items.length ? state.items : [{ desc: '', qty: 1, price: 0, tax: 0 }];
    items.forEach(function (it) { addItemRow(it); });
    renderPreview();
  }

  /* =================================================================
     PERSISTENCE
     ================================================================= */
  function persist() { WUS.store.set(STORE_KEY, serialize()); }
  var persistDebounced = WUS.debounce(persist, 400);

  function saveDraft() { persist(); WUS.toast('Draft saved'); }
  function loadDraft() {
    var saved = WUS.store.get(STORE_KEY, null);
    if (!saved) { WUS.toast('No saved draft found', 'error'); return; }
    applyState(saved);
    WUS.toast('Draft loaded');
  }

  function todayISO() { return new Date().toISOString().slice(0, 10); }
  function plusDaysISO(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function newInvoice() {
    if (!window.confirm('Start a new invoice? This clears the current form (saved draft is kept until you overwrite it).')) return;
    applyState({
      number: 'INV-' + (1000 + Math.floor(Math.random() * 9000)),
      date: todayISO(),
      due: plusDaysISO(14),
      currency: '$',
      items: [{ desc: '', qty: 1, price: 0, tax: 0 }]
    });
    WUS.toast('New invoice started');
  }

  /* =================================================================
     WIRING
     ================================================================= */
  [sName, sEmail, sAddress, sPhone, sTaxId, bName, bEmail, bAddress, fNumber, fDate, fDue, fCurrency, fNotes]
    .forEach(function (elm) {
      elm.addEventListener('input', function () { renderPreview(); persistDebounced(); });
      elm.addEventListener('change', function () { renderPreview(); persistDebounced(); });
    });

  document.getElementById('btnAddItem').addEventListener('click', function () {
    addItemRow();
    renderPreview();
    persist();
  });
  document.getElementById('btnPrint').addEventListener('click', function () { window.print(); });
  document.getElementById('btnSaveDraft').addEventListener('click', saveDraft);
  document.getElementById('btnLoadDraft').addEventListener('click', loadDraft);
  document.getElementById('btnNewInvoice').addEventListener('click', newInvoice);

  /* =================================================================
     SHORTCUTS HELP MODAL
     ================================================================= */
  var helpBackdrop = document.getElementById('helpBackdrop');
  var helpClose = document.getElementById('helpClose');
  var shortcutRows = document.getElementById('shortcutRows');

  var SHORTCUTS = [
    { keys: ['mod', 'P'], desc: 'Print / Save as PDF' },
    { keys: ['mod', 'S'], desc: 'Save draft' },
    { keys: ['?'], desc: 'Show this help' },
    { keys: ['Esc'], desc: 'Close dialog' }
  ];
  function buildShortcutTable() {
    var html = '';
    SHORTCUTS.forEach(function (s) {
      var kbds = s.keys.map(function (k) { return '<kbd>' + WUS.escapeHtml(k) + '</kbd>'; }).join('');
      html += '<tr><td>' + WUS.escapeHtml(s.desc) + '</td><td>' + kbds + '</td></tr>';
    });
    shortcutRows.innerHTML = html;
  }
  function openHelp() { helpBackdrop.hidden = false; helpClose.focus(); }
  function closeHelp() { helpBackdrop.hidden = true; }
  helpClose.addEventListener('click', closeHelp);
  helpBackdrop.addEventListener('click', function (e) { if (e.target === helpBackdrop) closeHelp(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !helpBackdrop.hidden) closeHelp(); });
  var helpBtns = document.querySelectorAll('[data-shortcut-help]');
  for (var i = 0; i < helpBtns.length; i++) helpBtns[i].addEventListener('click', openHelp);

  WUS.registerShortcut('mod+s', function () { saveDraft(); }, 'Save draft');
  WUS.registerShortcut('?', function () { openHelp(); }, 'Show shortcuts');
  /* Ctrl/Cmd+P is the browser's native print — no need to intercept it. */

  /* =================================================================
     INIT
     ================================================================= */
  buildShortcutTable();
  var saved = WUS.store.get(STORE_KEY, null);
  if (saved) {
    applyState(saved);
  } else {
    applyState({
      number: 'INV-1001',
      date: todayISO(),
      due: plusDaysISO(14),
      currency: '$',
      items: [{ desc: 'Design services', qty: 10, price: 85, tax: 0 }]
    });
  }
})();

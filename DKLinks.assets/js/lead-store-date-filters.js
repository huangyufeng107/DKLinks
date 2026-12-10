/* 意向门店与接收日期：复用现有演示数据，真实门店权限和查询由服务端实现。 */
(function () {
  'use strict';
  var brands = { '1': '理想汽车', '2': '问界', '3': '小鹏', '4': '比亚迪', '5': '东风日产' };
  var candidates = [];
  var lastBrand = null;
  function node(id) { return document.getElementById(id); }
  function masterStores() {
    return typeof storeRecords === 'undefined' ? [] : Object.entries(storeRecords).map(function (entry) {
      var store = entry[1];
      return { id: 'store:' + entry[0], name: store.name, code: store.code, brand: brands[store.brand] || '', inactive: store.status !== '1' };
    });
  }
  function hash(text) {
    var value = 0;
    for (var i = 0; i < text.length; i++) value = (value * 31 + text.charCodeAt(i)) >>> 0;
    return value.toString(16).toUpperCase();
  }
  window.getLeadIntentStore = function (row) {
    var name = row.cells[6]?.textContent.trim() || '';
    var brand = row.cells[2]?.textContent.trim() || '';
    if (!name || ['—', '-', '未记录', '未指定'].includes(name)) return null;
    var master = masterStores().find(function (store) {
      return row.dataset.intentStoreId ? store.id === row.dataset.intentStoreId : store.name === name && store.brand === brand;
    });
    if (master) return master;
    // 历史演示行没有门店关联 ID：仅为其生成样例身份，不伪装成生产主数据 ID。
    var identity = brand + '/' + name;
    return { id: row.dataset.intentStoreId || 'sample:' + encodeURIComponent(identity), name: name,
      code: row.dataset.intentStoreCode || 'DEMO-' + hash(identity), brand: brand, inactive: row.dataset.intentStoreInactive === 'true' };
  };
  function updateSelected() {
    var input = node('leadListStore');
    var selected = candidates.find(function (store) { return store.id === input.value; });
    if (!selected) input.value = '';
    node('leadStoreSelected').textContent = selected ? selected.name + '（' + selected.code + '）' : '全部';
    input.dataset.label = selected ? selected.name + '（' + selected.code + '）' : '';
  }
  window.syncLeadStoreFilter = function () {
    if (!node('leadListStore')) return;
    var brand = node('leadListBrand').value;
    var stores = new Map(masterStores().filter(function (store) { return !store.inactive; }).map(function (store) { return [store.id, store]; }));
    document.querySelectorAll('#clue-tbody tr').forEach(function (row) {
      if (row.cells.length < 11) return;
      var store = getLeadIntentStore(row);
      if (store) stores.set(store.id, store);
    });
    candidates = Array.from(stores.values()).filter(function (store) { return !brand || store.brand === brand; });
    candidates.sort(function (a, b) { return (a.name + a.code).localeCompare(b.name + b.code, 'zh-CN'); });
    if (lastBrand !== brand) { node('leadStoreSearch').value = ''; node('leadStorePicker').open = false; }
    lastBrand = brand;
    updateSelected();
    renderLeadStoreOptions();
  };
  window.renderLeadStoreOptions = function () {
    var target = node('leadStoreOptions');
    if (!target) return;
    var keyword = node('leadStoreSearch').value.trim().toLowerCase();
    target.replaceChildren();
    function option(store) {
      var button = document.createElement('button');
      button.type = 'button'; button.className = 'lead-store-option';
      button.setAttribute('aria-pressed', String(node('leadListStore').value === (store?.id || '')));
      button.textContent = store ? store.name + (store.inactive ? ' · 已停用' : '') : '全部';
      if (store) { var code = document.createElement('small'); code.textContent = store.code; button.appendChild(code); }
      button.onclick = function () {
        node('leadListStore').value = store?.id || '';
        node('leadStoreSearch').value = '';
        node('leadStorePicker').open = false;
        updateSelected(); filterClueList();
        node('leadStorePicker').querySelector('summary').focus();
      };
      target.appendChild(button);
    }
    option(null);
    var matches = candidates.filter(function (store) { return (store.name + ' ' + store.code).toLowerCase().includes(keyword); });
    matches.forEach(option);
    if (!matches.length) { var empty = document.createElement('p'); empty.className = 'form-hint'; empty.textContent = '没有匹配的门店'; target.appendChild(empty); }
  };
  window.getLeadReceivedDay = function (value) {
    var match = String(value || '').match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s|T|$)/);
    if (!match) return '';
    var year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    var date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
    return match[1] + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  };
  window.validateLeadReceivedDate = function (notify) {
    var from = node('leadReceivedFrom'), to = node('leadReceivedTo');
    if (!from || !to) return true;
    var invalid = (from.value && !getLeadReceivedDay(from.value)) || (to.value && !getLeadReceivedDay(to.value));
    var message = invalid ? '请输入有效的接收日期' : from.value && to.value && from.value > to.value ? '开始日期不能晚于结束日期' : '';
    [from, to].forEach(function (input) { input.setCustomValidity(message); input.setAttribute('aria-invalid', String(!!message)); });
    var error = node('leadReceivedDateError'); error.textContent = message; error.hidden = !message;
    if (message && notify) showToast(message, 'error');
    return !message;
  };
  window.matchesLeadStoreDate = function (row, criteria) {
    if (criteria.leadListStore && getLeadIntentStore(row)?.id !== criteria.leadListStore) return false;
    var from = criteria.leadReceivedFrom, to = criteria.leadReceivedTo;
    if (!from && !to) return true;
    var date = getLeadReceivedDay(row.cells[9]?.textContent.trim());
    return !!date && (!from || date >= from) && (!to || date <= to);
  };
})();

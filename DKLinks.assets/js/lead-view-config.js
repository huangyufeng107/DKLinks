/* 线索列表视图配置：原型数据保存在当前浏览器。 */
(function () {
  var baseFilters = [
    { key: 'search', name: '姓名 / 电话 / 线索编号 / 来源 ID', type: '文本', fixed: true },
    { key: 'status', name: '线索状态', type: '单选' },
    { key: 'phone', name: '号码状态', type: '单选' },
    { key: 'level', name: '线索等级', type: '单选' },
    { key: 'apikey', name: 'API Key', type: '单选' },
    { key: 'brand', name: '品牌', type: '单选', fixed: true },
    { key: 'series', name: '意向车系', type: '单选' },
    { key: 'store', name: '意向门店（经销商）', type: '搜索单选', optIn: true },
    { key: 'receivedDate', name: '接收日期', type: '日期范围', optIn: true }
  ];
  var baseColumns = [
    { key: 'code', name: '线索编号', fixed: true }, { key: 'customer', name: '客户信息', fixed: true },
    { key: 'brand', name: '意向品牌' }, { key: 'vehicle', name: '意向车系' },
    { key: 'level', name: '意向等级' }, { key: 'apikey', name: 'API Key' },
    { key: 'store', name: '意向门店' }, { key: 'status', name: '线索状态', fixed: true },
    { key: 'phoneStatus', name: '号码状态' }, { key: 'time', name: '接收时间' },
    { key: 'action', name: '操作', fixed: true }
  ];
  var testDriveColumns = [
    { key: 'testDrive:test_drive_model', name: '意向试驾车型', field: { key: 'test_drive_model' }, testDrive: true },
    { key: 'testDrive:test_drive_store', name: '意向试驾门店', field: { key: 'test_drive_store' }, testDrive: true },
    { key: 'testDrive:test_drive_time', name: '期望试驾时间', field: { key: 'test_drive_time' }, testDrive: true },
    { key: 'testDrive:customer_journey_status', name: '客户旅程状态', field: { key: 'customer_journey_status' }, testDrive: true }
  ];
  var testDriveKeys = testDriveColumns.map(function (column) { return column.key; });
  var testDriveStatuses = new Map([
    ['success', '成功预约试驾'], ['pending', '意向跟进中'], ['failed', '暂败或无意向']
  ]);
  var testDriveSampleCode = 'LD2026102700101';
  var earlierTestDrive = {
    version: 1,
    customer_id: 'CUST-DEMO-001',
    chat_history: [
      { type: 'assistant', content: '您好，有想试驾的车型吗？' },
      { type: 'user', content: '我想先了解一下轩逸的试驾安排。' }
    ],
    callback_info: {
      test_drive_model: '轩逸', test_drive_store: '广州示例 A 店', test_drive_time: '',
      customer_journey_status: 'pending', key_information: '先确认可选时间。',
      other_remarks: '', salutation: '陈先生', chat_summary: '客户有试驾意向，日期待跟进确认。'
    }
  };
  var latestTestDrive = {
    version: 2,
    customer_id: 'CUST-DEMO-001',
    chat_history: [
      { type: 'assistant', content: '您好，您希望在哪家门店试驾？' },
      { type: 'user', content: '想周六下午在番禺试驾天籁。' }
    ],
    callback_info: {
      test_drive_model: '天籁', test_drive_store: '广州示例 B 店', test_drive_time: '2026-12-05 14:00:00',
      customer_journey_status: 'success', key_information: '周六下午试驾，优先番禺。',
      other_remarks: '预计携一位家属到店。', salutation: '陈先生', chat_summary: '客户选择天籁，已确认样例试驾预约。'
    }
  };
  var currentTestDrive = earlierTestDrive;
  var brandCodes = { '理想汽车': 'LIXIANG', '问界': 'WENJIE', '东风日产': 'DONGFENG_NISSAN', '小鹏': 'XIAOPENG', '比亚迪': 'BYD' };
  var draft = null;
  var pendingDrafts = {};
  var currentBrand = '';
  var originalHeader = null;
  var originalDropdown = null;
  var lastListBrand = null;
  window.hasLeadViewConfigPermission = function () {
    if (Array.isArray(window.DKLINKS_PERMISSION_CODES)) return window.DKLINKS_PERMISSION_CODES.includes('clue:list-view-config');
    var role = document.querySelector('.header-role');
    return !!role && role.textContent.includes('超级管理员');
  };
  function syncConfigEntry() {
    var allowed = hasLeadViewConfigPermission();
    ['leadViewConfigMenu', 'leadViewConfigButton'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = allowed ? '' : 'none';
    });
  }
  window.openLeadViewConfig = function () {
    if (!hasLeadViewConfigPermission()) { showToast('无权配置线索列表', 'error'); return; }
    var list = document.getElementById('page-leads');
    if (list && list.classList.contains('active')) document.getElementById('leadViewConfigBrand').value = document.getElementById('leadListBrand').value;
    navigateTo('lead-view-config');
    leadViewSelectConfig();
  };
  function key(brand) { return 'dkLeadView:' + (brand || 'all'); }
  function fields(brand) {
    if (!Array.isArray(window._customFieldData)) return [];
    return window._customFieldData.filter(function (f) {
      return f.status === 1 && (f.scope === 'global' || (brand && f.scope === 'brand' && f.brandCode === brandCodes[brand]));
    }).filter(function (f) { return !['customer_name', 'customer_phone', 'brand_id', 'series_id', 'store_id', 'lead_level', 'api_key'].includes(f.key); })
      .map(function (f) { return { key: 'field:' + f.key, name: f.name, type: f.typeName, field: f }; });
  }
  function available(brand, kind) {
    var extras = fields(brand).filter(function (f) { return kind === 'columns' || [1, 2, 3, 4].includes(f.field.type); });
    var scheduleField = { key: 'policy:schedule', name: '归属排期', type: '单选', field: { key: 'policy_schedule', type: 4, enumValues: Array.from(new Set(['2026年10月全国庆典促销', '未记录'].concat(typeof scheduleData === 'undefined' ? [] : scheduleData.map(function(s) { return s.name; })))) } };
    return (kind === 'columns' ? baseColumns : baseFilters).concat([scheduleField], extras);
  }
  function defaults(brand) {
    var extras = fields(brand).filter(function (f) { return f.field.scope === 'brand'; });
    return {
      filters: baseFilters.filter(function (f) { return !f.optIn; }).map(function (f) { return f.key; }).concat(extras.filter(function (f) { return [1, 2, 3, 4].includes(f.field.type); }).map(function (f) { return f.key; })),
      columns: baseColumns.map(function (f) { return f.key; }).concat(extras.map(function (f) { return f.key; }))
    };
  }
  function published(brand) {
    try { var saved = JSON.parse(localStorage.getItem(key(brand))); if (saved && Array.isArray(saved.filters) && Array.isArray(saved.columns)) return saved; } catch (e) {}
    return defaults(brand);
  }
  function escape(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function renderGroup(kind) {
    var target = document.getElementById(kind === 'filters' ? 'leadViewFilterItems' : 'leadViewColumnItems');
    if (!target) return;
    var list = available(currentBrand, kind);
    var selected = draft[kind];
    var ordered = selected.concat(list.map(function (f) { return f.key; }).filter(function (k) { return !selected.includes(k); }));
    target.innerHTML = ordered.map(function (k) {
      var f = list.find(function (x) { return x.key === k; }); if (!f) return '';
      var checked = selected.includes(k);
      return '<div class="lead-view-item' + (checked ? ' selected' : '') + '"><label><input type="checkbox" ' + (checked ? 'checked ' : '') + (f.fixed ? 'disabled ' : '') + 'onchange="leadViewToggle(\'' + kind + '\',\'' + escape(k) + '\',this.checked)"><span>' + escape(f.name) + '</span></label><small>' + escape(f.type || '固定列') + (f.fixed ? ' · 必选' : '') + '</small></div>';
    }).join('');
  }
  function dirty() { return JSON.stringify(draft) !== JSON.stringify(published(currentBrand)); }
  function renderConfig() {
    renderGroup('filters'); renderGroup('columns');
    var status = document.getElementById('leadViewStatus');
    status.textContent = dirty() ? '未发布修改' : '已发布';
    status.className = 'status-badge ' + (dirty() ? 'status-warning' : 'status-active');
    document.getElementById('leadViewMessage').textContent = currentBrand ? '当前品牌：' + currentBrand : '全部品牌仅使用公共视图';
  }
  window.leadViewSelectConfig = function () {
    var listBrand = document.getElementById('leadListBrand');
    var select = document.getElementById('leadViewConfigBrand');
    if (!select) return;
    if (document.getElementById('page-leads').classList.contains('active') && listBrand) select.value = listBrand.value;
    if (draft && dirty()) pendingDrafts[currentBrand || 'all'] = JSON.parse(JSON.stringify(draft));
    currentBrand = select.value;
    draft = pendingDrafts[currentBrand || 'all'] || JSON.parse(JSON.stringify(published(currentBrand)));
    renderConfig();
  };
  window.leadViewToggle = function (kind, k, enabled) {
    draft[kind] = draft[kind].filter(function (v) { return v !== k; });
    if (enabled) draft[kind].push(k);
    renderConfig();
  };
  window.leadViewDiscard = function () { delete pendingDrafts[currentBrand || 'all']; draft = JSON.parse(JSON.stringify(published(currentBrand))); renderConfig(); showToast('已放弃未发布修改', 'success'); };
  window.leadViewPublish = function () {
    if (!hasLeadViewConfigPermission()) { showToast('无权配置线索列表', 'error'); return; }
    if (!draft.filters.includes('brand') || !draft.filters.includes('search') || !['code', 'customer', 'status', 'action'].every(function (k) { return draft.columns.includes(k); })) { showToast('必选项不可移除', 'error'); return; }
    try { localStorage.setItem(key(currentBrand), JSON.stringify(draft)); } catch (e) { showToast('浏览器存储不可用，无法保存配置', 'error'); return; }
    delete pendingDrafts[currentBrand || 'all'];
    renderConfig(); leadViewApplyList(); showToast('配置已发布，选择该品牌后在线索列表生效', 'success');
  };
  function resetList() {
    var page = document.getElementById('page-leads'), table = document.getElementById('clue-tbody').closest('table');
    if (!originalHeader) {
      originalHeader = table.tHead.rows[0].innerHTML;
      originalDropdown = document.getElementById('columnSettingsDropdown').innerHTML;
    }
    table.tHead.rows[0].innerHTML = originalHeader;
    table.querySelectorAll('.lead-view-extra-col').forEach(function (el) { el.remove(); });
    document.getElementById('columnSettingsDropdown').innerHTML = originalDropdown;
    var style = document.getElementById('lead-view-style'); if (style) style.textContent = '';
    var legacy = document.getElementById('lead-column-style'); if (legacy) legacy.textContent = '';
    page.querySelectorAll('#leadListPrimaryFilters > .filter-item').forEach(function (el) { el.style.display = ''; });
    page.querySelector('.search-input-wrapper').style.display = '';
    page.querySelectorAll('.lead-view-extra-filter').forEach(function (el) { el.remove(); });
  }
  window.getLeadTestDriveResult = function (leadCode) {
    return leadCode === testDriveSampleCode ? currentTestDrive : null;
  };
  window.getLeadTestDriveField = function (result, key) {
    var raw = result?.callback_info?.[key];
    if (typeof raw !== 'string' || !raw.trim()) return '—';
    return key === 'customer_journey_status' ? (testDriveStatuses.get(raw) || raw) : raw;
  };
  function fieldValue(row, f) {
    var code = row.dataset?.leadCode || row.cells[0].querySelector('code')?.textContent.trim() || row.cells[0].textContent.trim();
    if (f.field?.key === 'source_channel') return row.dataset.sourceChannel || '—';
    if (f.testDrive) return window.getLeadTestDriveField(window.getLeadTestDriveResult(code), f.field.key);
    if (f.key === 'policy:schedule') { if (row.dataset?.scheduleName) return row.dataset.scheduleName; var snapshot = window.LeadPolicyEvidence.get(code); return snapshot ? snapshot.scheduleName : '未记录'; }
    var examples = {
      'LD2026051400001': { test_drive_intent: '有意试驾', trade_in_need: '有旧车需置换' },
      'LD2026051400002': { store_visit_intent: '本周可到店' },
      'LD2026051400003': { test_drive_intent: '已试驾' },
      'LD2026051400004': { finance_plan_intent: '低息分期', used_car_appraisal: '需要评估', displacement_pref: '2.0L' }
    };
    return (examples[code] && examples[code][f.field.key]) || '—';
  }
  window.leadViewApplyList = function (preservePage) {
    var brandSelect = document.getElementById('leadListBrand'); if (!brandSelect) return;
    var brand = brandSelect.value, config = published(brand), page = document.getElementById('page-leads');
    var previousExtras = new Map();
    if (lastListBrand === brand) {
      page.querySelectorAll('.lead-view-extra-filter [data-field-key]').forEach(function (input) {
        previousExtras.set(input.dataset.fieldKey, input.value);
      });
    }
    lastListBrand = brand;
    resetList();
    document.getElementById('leadViewAppliedLabel').textContent = '当前视图：' + (brand || '全部品牌（公共视图）');
    document.getElementById('leadViewAppliedHint').textContent = brand ? '已应用该品牌发布的查询条件与默认列' : '选择品牌后显示该品牌的查询条件和列表列';
    page.querySelectorAll('[data-lead-view-filter]').forEach(function (el) {
      var visible = config.filters.includes(el.dataset.leadViewFilter);
      el.style.display = visible ? '' : 'none';
      if (!visible && el.dataset.leadViewFilter !== 'status') {
        el.querySelectorAll('input, select').forEach(function (input) { input.value = ''; });
      }
    });
    if (typeof syncLeadStoreFilter === 'function') syncLeadStoreFilter();
    page.querySelector('.search-input-wrapper').style.display = config.filters.includes('search') ? '' : 'none';
    var bar = document.querySelector('#leadListMoreFilters .lead-list-secondary-filters');
    available(brand, 'filters').filter(function (f) { return f.field && config.filters.includes(f.key); }).forEach(function (f) {
      var wrap = document.createElement('div'); wrap.className = 'filter-item lead-view-extra-filter';
      var label = document.createElement('span'); label.className = 'filter-label'; label.textContent = f.name; wrap.appendChild(label);
      var input;
      if (f.field.type === 4) {
        input = document.createElement('select'); input.className = 'filter-select';
        input.innerHTML = '<option value="">全部</option>' + (f.field.enumValues || []).map(function (v) { var s = v.split('='); return '<option value="' + escape(s[s.length - 1]) + '">' + escape(s[s.length - 1]) + '</option>'; }).join('');
      } else { input = document.createElement('input'); input.className = 'filter-input'; input.placeholder = f.name; input.type = f.field.type === 3 ? 'date' : (f.field.type === 2 ? 'number' : 'text'); }
      input.dataset.fieldKey = f.key;
      input.setAttribute('aria-label', f.name);
      input.value = previousExtras.get(f.key) || '';
      input.oninput = filterClueList;
      wrap.appendChild(input);
      bar.appendChild(wrap);
    });
    var table = document.getElementById('clue-tbody').closest('table'), head = table.tHead.rows[0], body = table.tBodies[0], allColumns = available(brand, 'columns');
    var extraColumns = allColumns.filter(function (f) { return f.field && config.columns.includes(f.key); }).concat(testDriveColumns);
    extraColumns.forEach(function (f) {
      var th = document.createElement('th'); th.className = 'lead-view-extra-col'; th.dataset.columnKey = f.key; th.textContent = f.name; head.insertBefore(th, head.lastElementChild);
      Array.from(body.rows).forEach(function (row) { var td = document.createElement('td'); td.className = 'lead-view-extra-col'; td.dataset.columnKey = f.key; td.textContent = fieldValue(row, f); row.insertBefore(td, row.lastElementChild); });
    });
    var dropdown = document.getElementById('columnSettingsDropdown');
    dropdown.querySelectorAll('input').forEach(function (box, i) { box.dataset.columnKey = baseColumns[i].key; box.checked = config.columns.includes(baseColumns[i].key); box.closest('label').style.display = config.columns.includes(baseColumns[i].key) ? '' : 'none'; box.removeAttribute('onchange'); box.onchange = leadViewPersonalColumns; });
    extraColumns.forEach(function (f) { var label = document.createElement('label'); label.className = 'column-settings-item'; var box = document.createElement('input'); box.type = 'checkbox'; box.dataset.columnKey = f.key; box.checked = true; box.onchange = leadViewPersonalColumns; label.appendChild(box); var span = document.createElement('span'); span.className = 'column-settings-item-label'; span.textContent = f.name; label.appendChild(span); dropdown.appendChild(label); });
    var style = document.getElementById('lead-view-style') || document.createElement('style'); style.id = 'lead-view-style'; document.head.appendChild(style);
    var saved; try { saved = JSON.parse(localStorage.getItem('dkLeadPersonal:' + (brand || 'all'))); } catch (e) {}
    var legacy = saved && Array.isArray(saved.visible) && saved.visible.length === baseColumns.length + extraColumns.length - testDriveColumns.length ? saved.visible : null;
    dropdown.querySelectorAll('input').forEach(function (box, i) {
      if (box.disabled || box.closest('label').style.display === 'none') return;
      var key = box.dataset.columnKey;
      if (typeof saved?.columns?.[key] === 'boolean') box.checked = saved.columns[key];
      else if (legacy && !testDriveKeys.includes(key)) box.checked = !!legacy[i];
    });
    leadViewPersonalColumns();
    filterClueList(preservePage === true);
  };
  window.leadViewPersonalColumns = function () {
    var brand = document.getElementById('leadListBrand').value, boxes = Array.from(document.querySelectorAll('#columnSettingsDropdown input'));
    var visible = boxes.map(function (b) { return b.checked; });
    var style = document.getElementById('lead-view-style'); if (!style) return;
    var extraCount = boxes.length - 11;
    var css = '';
    for (var i = 0; i < 10; i++) if (!visible[i]) css += '#leadListTable th:nth-child(' + (i + 1) + '),#leadListTable td:nth-child(' + (i + 1) + '){display:none}\n';
    for (var j = 0; j < extraCount; j++) if (!visible[11 + j]) css += '#leadListTable th:nth-child(' + (11 + j) + '),#leadListTable td:nth-child(' + (11 + j) + '){display:none}\n';
    style.textContent = css;
    try { localStorage.setItem('dkLeadPersonal:' + (brand || 'all'), JSON.stringify({ columns: Object.fromEntries(boxes.map(function (box) { return [box.dataset.columnKey, box.checked]; })) })); } catch (e) {}
  };
  window.toggleColumnSettings = function () {
    var dropdown = document.getElementById('columnSettingsDropdown');
    if (!dropdown || !dropdown.classList.toggle('show')) return;
    var anchor = dropdown.previousElementSibling.getBoundingClientRect();
    var roomBelow = window.innerHeight - anchor.bottom - 16;
    var fixedHeaderBottom = document.querySelector('#mainApp .header')?.getBoundingClientRect().bottom || 0;
    var roomAbove = anchor.top - fixedHeaderBottom - 16;
    var openAbove = roomBelow < 220 && roomAbove > roomBelow;
    dropdown.style.right = Math.max(8, window.innerWidth - anchor.right) + 'px';
    dropdown.style.top = openAbove ? 'auto' : (anchor.bottom + 8) + 'px';
    dropdown.style.bottom = openAbove ? (window.innerHeight - anchor.top + 8) + 'px' : 'auto';
    dropdown.style.maxHeight = Math.max(0, openAbove ? roomAbove : roomBelow) + 'px';
  };
  document.addEventListener('keydown', function (event) {
    var dropdown = document.getElementById('columnSettingsDropdown');
    if (event.key !== 'Escape' || !dropdown?.classList.contains('show')) return;
    dropdown.classList.remove('show');
    dropdown.previousElementSibling.focus();
  });
  window.getLeadViewFilterPredicate = function () {
    var inputs = Array.from(document.querySelectorAll('#page-leads .lead-view-extra-filter input,#page-leads .lead-view-extra-filter select'));
    var brand = document.getElementById('leadListBrand')?.value || '';
    var fields = new Map(available(brand, 'filters').map(function (field) { return [field.key, field]; }));
    var criteria = inputs.filter(function (input) { return input.value.trim(); }).map(function (input) {
      return { field: fields.get(input.dataset.fieldKey), value: input.value.trim().toLowerCase(), exact: input.tagName === 'SELECT' };
    });
    return function (row) {
      return criteria.every(function (criterion) {
        var value = criterion.field ? fieldValue(row, criterion.field).toLowerCase() : '';
        return value !== '—' && (criterion.exact ? value === criterion.value : value.includes(criterion.value));
      });
    };
  };
  window.leadViewOpenList = function () {
    leadListScheduleScope = null;
    clearClueFilter();
    document.getElementById('leadListBrand').value = currentBrand;
    leadViewApplyList();
    navigateTo('leads');
  };
  window.exportClueData = function () {
    if (typeof validateLeadReceivedDate === 'function' && !validateLeadReceivedDate(true)) return;
    if (typeof XLSX === 'undefined') { showToast('导出组件未加载，请稍后重试', 'error'); return; }
    var table = document.getElementById('clue-tbody').closest('table');
    var rows = typeof getFilteredLeadRows === 'function' ? getFilteredLeadRows() : Array.from(table.tBodies[0].rows).filter(function (row) { return getComputedStyle(row).display !== 'none'; });
    if (!rows.length) { showToast('当前筛选没有可导出的线索', 'info'); return; }
    var headers = Array.from(table.tHead.rows[0].cells);
    var indexes = headers.map(function (th, i) { return { th: th, i: i }; }).filter(function (item, n) {
      return n < headers.length - 1 && getComputedStyle(item.th).display !== 'none';
    });
    var data = [indexes.reduce(function (out, item) {
      if (item.i === 1) out.push('客户姓名', '电话号码');
      else out.push(item.th.textContent.trim());
      return out;
    }, [])];
    rows.forEach(function (row) {
      data.push(indexes.reduce(function (out, item) {
        var cell = row.cells[item.i];
        if (item.i === 1) {
          out.push((cell.querySelector('strong') || cell).textContent.trim());
          var phone = cell.querySelector('div:last-child'); out.push(phone ? phone.textContent.trim() : '');
        } else if (item.th.dataset.columnKey === 'apikey' && row.dataset.receiveMethod === 'batch-import') {
          out.push('');
        } else if (item.th.dataset.columnKey === 'field:source_channel') {
          out.push(row.dataset.sourceChannel || '');
        } else {
          var value = cell ? cell.textContent.trim() : '';
          out.push(testDriveKeys.includes(item.th.dataset.columnKey) && value === '—' ? '' : value);
        }
        return out;
      }, []));
    });
    var book = XLSX.utils.book_new(), sheet = XLSX.utils.aoa_to_sheet(data);
    sheet['!cols'] = data[0].map(function () { return { wch: 18 }; });
    XLSX.utils.book_append_sheet(book, sheet, '线索数据');
    XLSX.writeFile(book, '线索数据_' + new Date().toLocaleDateString('zh-CN').replace(/\//g, '-') + '.xlsx');
    showToast('已导出 ' + (data.length - 1) + ' 条线索', 'success');
  };
  document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('runLeadTestDriveDemo').addEventListener('click', function () {
      [latestTestDrive, latestTestDrive, earlierTestDrive].forEach(function (result) {
        if (result.version > currentTestDrive.version) currentTestDrive = result;
      });
      leadViewApplyList(true);
      document.querySelectorAll('#columnSettingsDropdown input').forEach(function (box) {
        if (testDriveKeys.includes(box.dataset.columnKey)) box.checked = true;
      });
      leadViewPersonalColumns();
      this.closest('details').open = false;
      showToast('已模拟新结果、重复与旧回传。样例 ' + testDriveSampleCode + ' 保留最新有效结果', 'success');
    });
    syncConfigEntry();
    leadViewSelectConfig(); leadViewApplyList();
    document.getElementById('leadListBrand').addEventListener('change', function () { document.getElementById('leadViewConfigBrand').value = this.value; });
  });
})();

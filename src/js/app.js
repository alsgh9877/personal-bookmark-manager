/**
 * Personal AI OS — Bookmark & Interest Manager
 * UI Controller & Local State Manager
 * Zero external dependencies, zero network calls, zero auto-delete.
 */
(function () {
  'use strict';

  const STORAGE_KEY_OVERRIDES = 'paios_bookmark_local_overrides_v1';
  const STORAGE_KEY_TAXONOMY = 'paios_bookmark_taxonomy_v1';
  const STORAGE_KEY_THEME = 'paios_bookmark_theme_v1';

  const { UrlNormalizer, Parsers, Classifier, DigestExporter, SampleData } = window.PAIOS;

  const state = {
    activeTab: 'explore', // explore | duplicates | unread | digest | taxonomy
    rawItems: [],
    enrichedItems: [],
    duplicateGroups: [],
    dupStats: { totalItems: 0, uniqueUrlCount: 0, duplicateGroupCount: 0, duplicateItemCount: 0 },
    taxonomy: loadSavedTaxonomy(),
    localOverrides: loadLocalOverrides(), // { [id]: { readStatus, manualCategory } }
    staleThresholdDays: 90,
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    datasetLabel: '합성 데이터 (HTML+CSV+JSON)',
    filters: {
      query: '',
      category: 'ALL',
      folder: 'ALL',
      tag: 'ALL',
      readStatus: 'ALL',
      duplicateFilter: 'ALL',
      dateRangeDays: 'ALL',
      sortBy: 'newest'
    }
  };

  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeHref(url) {
    const u = String(url || '').trim();
    if (/^https?:\/\//i.test(u)) return u;
    return '#';
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () {
      el.classList.remove('show');
    }, 2600);
  }

  function loadLocalOverrides() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_OVERRIDES);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveLocalOverrides() {
    try {
      localStorage.setItem(STORAGE_KEY_OVERRIDES, JSON.stringify(state.localOverrides));
    } catch (e) {
      // Ignore storage quota / private mode restrictions
    }
  }

  function loadSavedTaxonomy() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TAXONOMY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      // fallback
    }
    return Classifier.getDefaultTaxonomy();
  }

  function saveTaxonomy() {
    try {
      localStorage.setItem(STORAGE_KEY_TAXONOMY, JSON.stringify(state.taxonomy));
    } catch (e) {
      // ignore
    }
  }

  function recompute() {
    // Apply local non-destructive overrides (readStatus, manualCategory)
    const withOverrides = state.rawItems.map(function (item) {
      const ov = state.localOverrides[item.id];
      if (!ov) return item;
      return Object.assign({}, item, {
        readStatus: ov.readStatus || item.readStatus || 'unread',
        manualCategory: ov.manualCategory !== undefined ? ov.manualCategory : item.manualCategory
      });
    });

    const dupResult = UrlNormalizer.detectDuplicates(withOverrides);
    state.duplicateGroups = dupResult.duplicateGroups;
    state.dupStats = dupResult.stats;
    state.enrichedItems = Classifier.enrichItems(dupResult.items, state.taxonomy, {
      staleThresholdDays: state.staleThresholdDays,
      referenceDate: state.referenceDate
    });

    const pill = document.getElementById('dataset-mode-pill');
    if (pill) pill.textContent = state.datasetLabel;
  }

  function loadSampleDataset(kind) {
    let items = [];
    if (kind === 'html') {
      items = Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items;
      state.datasetLabel = '합성 데이터 (HTML)';
    } else if (kind === 'csv') {
      items = Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items;
      state.datasetLabel = '합성 데이터 (CSV)';
    } else if (kind === 'json') {
      items = Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items;
      state.datasetLabel = '합성 데이터 (JSON)';
    } else {
      const h = Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items;
      const c = Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items;
      const j = Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items;
      items = h.concat(c, j);
      state.datasetLabel = '합성 데이터 (HTML+CSV+JSON)';
    }
    state.rawItems = items;
    state.referenceDate = SampleData.DEFAULT_REFERENCE_DATE;
    recompute();
    renderAll();
    showToast(state.datasetLabel + ' ' + items.length + '건을 불러왔습니다.');
  }

  function handleImportedFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const modeRadio = document.querySelector('input[name="import-mode"]:checked');
    const appendMode = modeRadio && modeRadio.value === 'append';

    const logEl = document.getElementById('import-log');
    const promises = files.map(function (file) {
      return new Promise(function (resolve) {
        const reader = new FileReader();
        reader.onload = function () {
          const res = Parsers.parseAuto(reader.result, file.name);
          resolve({ file: file.name, result: res });
        };
        reader.onerror = function () {
          resolve({
            file: file.name,
            result: { format: 'error', items: [], warnings: ['파일을 읽지 못했습니다.'] }
          });
        };
        reader.readAsText(file, 'UTF-8');
      });
    });

    Promise.all(promises).then(function (outcomes) {
      let imported = [];
      const messages = [];

      outcomes.forEach(function (o) {
        imported = imported.concat(o.result.items || []);
        if (o.result.taxonomy && Array.isArray(o.result.taxonomy)) {
          state.taxonomy = o.result.taxonomy;
          saveTaxonomy();
        }
        messages.push(
          '<strong>' + escapeHtml(o.file) + '</strong> (' + escapeHtml(o.result.format) + '): ' +
          (o.result.items ? o.result.items.length : 0) + '건' +
          (o.result.warnings && o.result.warnings.length ? ' — 주의: ' + escapeHtml(o.result.warnings.join(' / ')) : '')
        );
      });

      if (imported.length > 0) {
        state.rawItems = appendMode ? state.rawItems.concat(imported) : imported;
        state.referenceDate = new Date().toISOString();
        state.datasetLabel = '로컬 가져온 파일 (' + files.map(function (f) { return f.name; }).join(', ') + ')';
        recompute();
        renderAll();
        showToast('총 ' + imported.length + '건의 북마크를 가져왔습니다.');
      }

      if (logEl) {
        logEl.innerHTML = messages.map(function (m) { return '<div>• ' + m + '</div>'; }).join('');
      }
    });
  }

  function setItemReadStatus(id, newStatus) {
    state.localOverrides[id] = Object.assign({}, state.localOverrides[id], { readStatus: newStatus });
    saveLocalOverrides();
    recompute();
    renderAll();
    showToast('로컬 열람 상태를 업데이트했습니다. (원본 파일 미변경)');
  }

  function setItemManualCategory(id, categoryName) {
    state.localOverrides[id] = Object.assign({}, state.localOverrides[id], {
      manualCategory: categoryName === '__AUTO__' ? null : categoryName
    });
    saveLocalOverrides();
    recompute();
    renderAll();
    showToast(categoryName === '__AUTO__' ? '자동 분류로 복원했습니다.' : '"' + categoryName + '" 분류로 지정했습니다.');
  }

  function renderNavigation() {
    const staleCount = state.enrichedItems.filter(function (i) { return !i.isDuplicate && i.isStale; }).length;
    const unreadCount = state.enrichedItems.filter(function (i) { return !i.isDuplicate && i.isUnread; }).length;

    const tabs = [
      { id: 'explore', label: '북마크 탐색', badge: state.enrichedItems.length },
      { id: 'duplicates', label: '중복 탐지', badge: state.dupStats.duplicateGroupCount },
      { id: 'unread', label: '미열람·장기미확인', badge: staleCount + '/' + unreadCount },
      { id: 'digest', label: '주간 요약', badge: '7일' },
      { id: 'taxonomy', label: '사용자 분류 규칙', badge: state.taxonomy.length }
    ];

    const html = tabs.map(function (t) {
      return (
        '<button type="button" class="nav-btn ' + (state.activeTab === t.id ? 'active' : '') + '" data-tab="' + t.id + '">' +
        '<span>' + escapeHtml(t.label) + '</span>' +
        '<span class="nav-badge">' + escapeHtml(t.badge) + '</span>' +
        '</button>'
      );
    }).join('');

    const desktopNav = document.getElementById('desktop-nav');
    const mobileNav = document.getElementById('mobile-nav');
    if (desktopNav) desktopNav.innerHTML = html;
    if (mobileNav) mobileNav.innerHTML = html;
  }

  function renderSidebarCategories() {
    const container = document.getElementById('sidebar-categories');
    if (!container) return;

    const counts = {};
    state.enrichedItems.forEach(function (item) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    });

    const rows = [
      '<button type="button" class="cat-chip-btn ' + (state.filters.category === 'ALL' ? 'active' : '') + '" data-cat="ALL">' +
      '<span>전체 관심사</span><span>' + state.enrichedItems.length + '</span></button>'
    ];

    state.taxonomy.forEach(function (rule) {
      const c = counts[rule.name] || 0;
      rows.push(
        '<button type="button" class="cat-chip-btn ' + (state.filters.category === rule.name ? 'active' : '') + '" data-cat="' + escapeHtml(rule.name) + '">' +
        '<span style="display:flex;align-items:center;"><span class="cat-dot" style="background:' + escapeHtml(rule.color) + '"></span>' + escapeHtml(rule.name) + '</span>' +
        '<span>' + c + '</span></button>'
      );
    });

    if (counts['미분류']) {
      rows.push(
        '<button type="button" class="cat-chip-btn ' + (state.filters.category === '미분류' ? 'active' : '') + '" data-cat="미분류">' +
        '<span style="display:flex;align-items:center;"><span class="cat-dot" style="background:#64748b"></span>미분류</span>' +
        '<span>' + counts['미분류'] + '</span></button>'
      );
    }

    container.innerHTML = rows.join('');
  }

  function renderKpis() {
    const uniqueItems = state.enrichedItems.filter(function (i) { return !i.isDuplicate; });
    const unread = uniqueItems.filter(function (i) { return i.isUnread; }).length;
    const stale = uniqueItems.filter(function (i) { return i.isStale; }).length;

    return (
      '<section class="kpi-grid" aria-label="요약 지표">' +
      '<div class="kpi-card"><div class="kpi-label">전체 레코드 / 고유 URL</div><div class="kpi-value">' + state.enrichedItems.length + ' / ' + state.dupStats.uniqueUrlCount + '</div><div class="kpi-sub">원본 보존 · 정규화 기준</div></div>' +
      '<div class="kpi-card"><div class="kpi-label">중복 URL 그룹</div><div class="kpi-value">' + state.dupStats.duplicateGroupCount + '그룹</div><div class="kpi-sub">중복 레코드 ' + state.dupStats.duplicateItemCount + '건 탐지</div></div>' +
      '<div class="kpi-card"><div class="kpi-label">미열람 자료</div><div class="kpi-value">' + unread + '건</div><div class="kpi-sub">고유 URL 대비 ' + (uniqueItems.length ? Math.round((unread / uniqueItems.length) * 100) : 0) + '%</div></div>' +
      '<div class="kpi-card"><div class="kpi-label">장기 미확인 (' + state.staleThresholdDays + '일+)</div><div class="kpi-value" style="color:var(--danger);">' + stale + '건</div><div class="kpi-sub">자동 삭제 없음 · 수동 검토</div></div>' +
      '</section>'
    );
  }

  function renderBookmarkCard(item) {
    const statusLabel = {
      unread: '미열람',
      read: '열람완료',
      review_later: '재검토 예약',
      archived_local: '로컬 보관'
    }[item.readStatus] || '미열람';

    const cardClasses = ['bookmark-card'];
    if (item.isDuplicate) cardClasses.push('is-duplicate');
    else if (item.isStale) cardClasses.push('is-stale');

    const catOptions = ['<option value="__AUTO__">자동 (' + escapeHtml(item.category) + ')</option>']
      .concat(state.taxonomy.map(function (r) {
        const selected = item.categoryLocked && item.category === r.name ? ' selected' : '';
        return '<option value="' + escapeHtml(r.name) + '"' + selected + '>' + escapeHtml(r.name) + '</option>';
      })).join('');

    return (
      '<article class="' + cardClasses.join(' ') + '">' +
        '<div class="bm-top">' +
          '<div style="flex:1; min-width:220px;">' +
            '<h3 class="bm-title"><a href="' + escapeHtml(safeHref(item.originalUrl)) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(item.title) + '</a></h3>' +
            '<div class="bm-url">' + escapeHtml(item.normalizedUrl || item.originalUrl) + '</div>' +
          '</div>' +
          '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
            '<span class="badge badge-cat" style="background:' + escapeHtml(item.categoryColor) + ';">' + escapeHtml(item.category) + (item.categoryLocked ? ' (수동)' : '') + '</span>' +
            (item.isDuplicate ? '<span class="badge badge-dup">중복본</span>' : (item.duplicateGroupId ? '<span class="badge badge-dup">대표 URL (' + item.duplicateCount + '중복)</span>' : '')) +
            (item.isStale ? '<span class="badge badge-stale">장기 미확인 ' + item.daysSinceCreated + '일</span>' : '') +
            (item.readStatus === 'read' ? '<span class="badge badge-read">' + statusLabel + '</span>' : '<span class="badge">' + statusLabel + '</span>') +
          '</div>' +
        '</div>' +
        '<div class="bm-meta">' +
          '<span>폴더: <strong>' + escapeHtml(item.folder) + '</strong></span>' +
          '<span>·</span>' +
          '<span>등록일: ' + escapeHtml(item.createdAt ? item.createdAt.slice(0, 10) : '날짜미상') + (item.daysSinceCreated !== null ? ' (' + item.daysSinceCreated + '일 전)' : '') + '</span>' +
          '<span>·</span>' +
          '<span>출처: ' + escapeHtml(item.provenance ? item.provenance.sourceFormat.toUpperCase() : '') + '</span>' +
          (item.removedTrackingCount ? '<span>· 트래킹 파라미터 ' + item.removedTrackingCount + '개 정리</span>' : '') +
        '</div>' +
        ((item.tags && item.tags.length)
          ? '<div class="bm-meta">' + item.tags.map(function (t) {
              return '<button type="button" class="badge" style="border:none; cursor:pointer;" data-quick-tag="' + escapeHtml(t) + '">#' + escapeHtml(t) + '</button>';
            }).join('') + '</div>'
          : '') +
        ((item.note || item.excerpt)
          ? '<div class="bm-note">' +
              (item.note ? '<div><strong>메모:</strong> ' + escapeHtml(item.note) + '</div>' : '') +
              (item.excerpt ? '<div><strong>요약:</strong> ' + escapeHtml(item.excerpt) + '</div>' : '') +
            '</div>'
          : '') +
        '<div class="bm-actions">' +
          '<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">' +
            '<label style="font-size:12px; color:var(--text-subtle);">분류 재지정:</label>' +
            '<select class="select" style="padding:4px 8px; font-size:12.5px;" data-cat-override="' + escapeHtml(item.id) + '">' + catOptions + '</select>' +
          '</div>' +
          '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-sm" data-status-id="' + escapeHtml(item.id) + '" data-status-val="read">열람완료</button>' +
            '<button type="button" class="btn btn-sm" data-status-id="' + escapeHtml(item.id) + '" data-status-val="review_later">재검토 예약</button>' +
            '<button type="button" class="btn btn-sm" data-status-id="' + escapeHtml(item.id) + '" data-status-val="unread">미열람</button>' +
            '<button type="button" class="btn btn-sm" data-status-id="' + escapeHtml(item.id) + '" data-status-val="archived_local">로컬 보관</button>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function renderExploreTab() {
    const folders = Array.from(new Set(state.enrichedItems.map(function (i) { return i.folder; }))).sort();
    const tags = Array.from(new Set(state.enrichedItems.reduce(function (acc, i) { return acc.concat(i.tags || []); }, []))).sort();
    const filtered = Classifier.filterBookmarks(state.enrichedItems, state.filters);

    const toolbar =
      '<section class="toolbar" aria-label="검색 및 필터">' +
        '<div class="toolbar-row">' +
          '<input type="search" id="filter-query" class="input search-input" placeholder="제목, URL, 태그, 폴더, 메모 통합 검색..." value="' + escapeHtml(state.filters.query) + '">' +
          '<select id="filter-category" class="select">' +
            '<option value="ALL">모든 관심사</option>' +
            state.taxonomy.map(function (r) {
              return '<option value="' + escapeHtml(r.name) + '"' + (state.filters.category === r.name ? ' selected' : '') + '>' + escapeHtml(r.name) + '</option>';
            }).join('') +
            '<option value="미분류"' + (state.filters.category === '미분류' ? ' selected' : '') + '>미분류</option>' +
          '</select>' +
          '<select id="filter-sort" class="select">' +
            '<option value="newest"' + (state.filters.sortBy === 'newest' ? ' selected' : '') + '>최신 등록순</option>' +
            '<option value="oldest"' + (state.filters.sortBy === 'oldest' ? ' selected' : '') + '>오래된 등록순</option>' +
            '<option value="stale_first"' + (state.filters.sortBy === 'stale_first' ? ' selected' : '') + '>방치일 긴 순</option>' +
            '<option value="title"' + (state.filters.sortBy === 'title' ? ' selected' : '') + '>제목 가나다순</option>' +
          '</select>' +
        '</div>' +
        '<div class="toolbar-row">' +
          '<select id="filter-folder" class="select">' +
            '<option value="ALL">모든 폴더 (' + folders.length + ')</option>' +
            folders.map(function (f) {
              return '<option value="' + escapeHtml(f) + '"' + (state.filters.folder === f ? ' selected' : '') + '>' + escapeHtml(f) + '</option>';
            }).join('') +
          '</select>' +
          '<select id="filter-tag" class="select">' +
            '<option value="ALL">모든 태그 (' + tags.length + ')</option>' +
            tags.map(function (t) {
              return '<option value="' + escapeHtml(t) + '"' + (state.filters.tag === t ? ' selected' : '') + '>#' + escapeHtml(t) + '</option>';
            }).join('') +
          '</select>' +
          '<select id="filter-status" class="select">' +
            '<option value="ALL"' + (state.filters.readStatus === 'ALL' ? ' selected' : '') + '>모든 열람 상태</option>' +
            '<option value="unread_all"' + (state.filters.readStatus === 'unread_all' ? ' selected' : '') + '>미열람 전체</option>' +
            '<option value="stale"' + (state.filters.readStatus === 'stale' ? ' selected' : '') + '>장기 미확인 (' + state.staleThresholdDays + '일+)</option>' +
            '<option value="read"' + (state.filters.readStatus === 'read' ? ' selected' : '') + '>열람완료</option>' +
            '<option value="review_later"' + (state.filters.readStatus === 'review_later' ? ' selected' : '') + '>재검토 예약</option>' +
            '<option value="archived_local"' + (state.filters.readStatus === 'archived_local' ? ' selected' : '') + '>로컬 보관</option>' +
          '</select>' +
          '<select id="filter-dup" class="select">' +
            '<option value="ALL"' + (state.filters.duplicateFilter === 'ALL' ? ' selected' : '') + '>중복 포함 전체</option>' +
            '<option value="unique_only"' + (state.filters.duplicateFilter === 'unique_only' ? ' selected' : '') + '>고유 URL만 보기</option>' +
            '<option value="duplicates_only"' + (state.filters.duplicateFilter === 'duplicates_only' ? ' selected' : '') + '>중복 그룹만 보기</option>' +
          '</select>' +
          '<select id="filter-date" class="select">' +
            '<option value="ALL"' + (state.filters.dateRangeDays === 'ALL' ? ' selected' : '') + '>전체 기간</option>' +
            '<option value="7"' + (state.filters.dateRangeDays === '7' ? ' selected' : '') + '>최근 7일</option>' +
            '<option value="30"' + (state.filters.dateRangeDays === '30' ? ' selected' : '') + '>최근 30일</option>' +
            '<option value="90"' + (state.filters.dateRangeDays === '90' ? ' selected' : '') + '>최근 90일</option>' +
          '</select>' +
          '<button type="button" class="btn btn-sm" id="btn-clear-filters">필터 초기화</button>' +
        '</div>' +
      '</section>';

    const listHtml = filtered.length
      ? '<div class="bookmark-list">' + filtered.map(renderBookmarkCard).join('') + '</div>'
      : '<div class="empty-state">조건에 맞는 북마크가 없습니다. 검색어나 필터를 조정해 보세요.</div>';

    return renderKpis() + toolbar + '<div style="margin-bottom:8px; font-size:13px; color:var(--text-subtle);">검색 결과: <strong>' + filtered.length + '건</strong></div>' + listHtml;
  }

  function renderDuplicatesTab() {
    const header =
      '<div class="panel" style="margin-bottom:14px;">' +
        '<h2 style="margin:0 0 6px; font-size:17px;">URL 정규화 및 중복 탐지 리포트</h2>' +
        '<p style="margin:0; font-size:13.5px; color:var(--text-muted);">' +
          '프로토콜(http/https), <code>www.</code>, 트래킹 파라미터(<code>utm_*</code>, <code>fbclid</code>, <code>gclid</code>, <code>ref</code> 등), 후행 슬래시, 프래그먼트(<code>#...</code>)를 정규화해 중복을 탐지합니다. ' +
          '<strong>자동 삭제는 수행하지 않으며</strong>, 대표 항목과 병합 추천 태그만 안전하게 제시합니다.' +
        '</p>' +
      '</div>';

    if (!state.duplicateGroups.length) {
      return renderKpis() + header + '<div class="empty-state">탐지된 중복 URL 그룹이 없습니다.</div>';
    }

    const cards = state.duplicateGroups.map(function (g) {
      return (
        '<section class="panel" style="margin-bottom:12px;">' +
          '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">' +
            '<div>' +
              '<span class="badge badge-dup">' + g.count + '건 중복</span> ' +
              '<strong>' + escapeHtml(g.primaryTitle) + '</strong>' +
              '<div class="bm-url" style="margin-top:3px;">정규화 URL: ' + escapeHtml(g.normalizedUrl) + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:13px; margin-bottom:8px;">' +
            '<strong>병합 추천 태그:</strong> ' +
            (g.mergedTags.length ? g.mergedTags.map(function (t) { return '<span class="badge">#' + escapeHtml(t) + '</span>'; }).join(' ') : '없음') +
          '</div>' +
          '<div style="display:flex; flex-direction:column; gap:6px;">' +
            g.members.map(function (m, idx) {
              return (
                '<div style="padding:8px 10px; border-radius:8px; background:var(--surface-alt); font-size:13px;">' +
                  '<div><strong>' + (idx === 0 ? '[대표] ' : '[중복 #' + idx + '] ') + escapeHtml(m.title) + '</strong></div>' +
                  '<div class="bm-url">' + escapeHtml(m.originalUrl) + '</div>' +
                  '<div style="color:var(--text-subtle); font-size:12px;">폴더: ' + escapeHtml(m.folder) + ' · 등록일: ' + escapeHtml(m.createdAt ? m.createdAt.slice(0, 10) : '날짜미상') + ' · 출처: ' + escapeHtml(m.sourceFormat.toUpperCase()) + '</div>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</section>'
      );
    }).join('');

    return renderKpis() + header + cards;
  }

  function renderUnreadTab() {
    const uniqueItems = state.enrichedItems.filter(function (i) { return !i.isDuplicate; });
    const unreadItems = uniqueItems
      .filter(function (i) { return i.isUnread; })
      .sort(function (a, b) { return (b.daysSinceCreated || 0) - (a.daysSinceCreated || 0); });
    const staleItems = unreadItems.filter(function (i) { return i.isStale; });

    const controls =
      '<section class="panel" style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
        '<div>' +
          '<h2 style="margin:0 0 4px; font-size:17px;">미열람 · 장기 미확인 자료 관리</h2>' +
          '<p style="margin:0; font-size:13.5px; color:var(--text-muted);">오래 방치된 자료를 자동 삭제하지 않고 재검토 큐로 정리합니다. 상태 변경은 브라우저 로컬 뷰에만 저장됩니다.</p>' +
        '</div>' +
        '<div style="display:flex; align-items:center; gap:8px;">' +
          '<label for="stale-threshold-select" style="font-size:13px; font-weight:600;">장기 미확인 기준:</label>' +
          '<select id="stale-threshold-select" class="select">' +
            [30, 60, 90, 180].map(function (d) {
              return '<option value="' + d + '"' + (state.staleThresholdDays === d ? ' selected' : '') + '>' + d + '일 이상</option>';
            }).join('') +
          '</select>' +
        '</div>' +
      '</section>';

    const staleSection =
      '<h3 style="margin:12px 0 8px; font-size:15px;">장기 미확인 재검토 큐 (' + staleItems.length + '건)</h3>' +
      (staleItems.length
        ? '<div class="bookmark-list">' + staleItems.map(renderBookmarkCard).join('') + '</div>'
        : '<div class="empty-state">현재 기준(' + state.staleThresholdDays + '일+)에 해당하는 장기 미확인 자료가 없습니다.</div>');

    const recentUnread = unreadItems.filter(function (i) { return !i.isStale; });
    const recentSection =
      '<h3 style="margin:18px 0 8px; font-size:15px;">최근 미열람 자료 (' + recentUnread.length + '건)</h3>' +
      (recentUnread.length
        ? '<div class="bookmark-list">' + recentUnread.map(renderBookmarkCard).join('') + '</div>'
        : '<div class="empty-state">최근 미열람 자료가 없습니다.</div>');

    return renderKpis() + controls + staleSection + recentSection;
  }

  function renderDigestTab() {
    const digest = DigestExporter.generateWeeklyDigest(state.enrichedItems, {
      referenceDate: state.referenceDate,
      staleThresholdDays: state.staleThresholdDays
    });

    const header =
      '<section class="panel" style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
        '<div>' +
          '<h2 style="margin:0 0 4px; font-size:17px;">관심사별 주간 요약 (' + escapeHtml(digest.period.start) + ' ~ ' + escapeHtml(digest.period.end) + ')</h2>' +
          '<p style="margin:0; font-size:13.5px; color:var(--text-muted);">주간 신규 수집 ' + digest.summary.weeklyAddedCount + '건 · 활성 관심사 ' + digest.summary.activeInterestCount + '개 · 장기 미확인 ' + digest.summary.totalStaleCount + '건</p>' +
        '</div>' +
        '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-copy-digest-md">마크다운 복사</button>' +
          '<button type="button" class="btn btn-sm" id="btn-download-digest-md">마크다운 다운로드 (.md)</button>' +
          '<button type="button" class="btn btn-sm" id="btn-download-digest-json">주간 요약 JSON 다운로드</button>' +
        '</div>' +
      '</section>';

    const cards =
      '<div class="digest-grid" style="margin-bottom:16px;">' +
      digest.byInterest.map(function (g) {
        return (
          '<section class="panel">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
              '<span class="badge badge-cat" style="background:' + escapeHtml(g.categoryColor) + '; font-size:13px;">' + escapeHtml(g.category) + '</span>' +
              '<span style="font-size:12.5px; color:var(--text-subtle);">신규 <strong>' + g.weeklyAddedCount + '</strong> / 전체 ' + g.totalCount + ' / 미열람 ' + g.unreadCount + '</span>' +
            '</div>' +
            '<div style="margin-bottom:8px;">' +
              (g.topTags.length ? g.topTags.map(function (t) { return '<span class="badge">#' + escapeHtml(t.name) + ' (' + t.count + ')</span> '; }).join('') : '<span style="font-size:12px; color:var(--text-subtle);">태그 없음</span>') +
            '</div>' +
            (g.recentHighlights.length
              ? '<ul style="margin:0; padding-left:18px; font-size:13.5px;">' +
                g.recentHighlights.map(function (it) {
                  return '<li><a href="' + escapeHtml(safeHref(it.url)) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(it.title) + '</a></li>';
                }).join('') +
                '</ul>'
              : '<div style="font-size:13px; color:var(--text-subtle);">최근 7일간 신규 수집 자료 없음</div>') +
            (g.staleReviewCandidates.length
              ? '<div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border); font-size:12.5px; color:var(--danger);">' +
                '<strong>장기 미확인 후보:</strong> ' + g.staleReviewCandidates.map(function (s) { return escapeHtml(s.title) + ' (' + s.daysSinceCreated + '일)'; }).join(', ') +
                '</div>'
              : '') +
          '</section>'
        );
      }).join('') +
      '</div>';

    const mdPreview =
      '<section class="panel">' +
        '<h3 style="margin:0 0 8px; font-size:14px;">주간 요약 마크다운 미리보기</h3>' +
        '<pre class="code-preview" id="digest-md-preview">' + escapeHtml(digest.markdown) + '</pre>' +
      '</section>';

    return header + cards + mdPreview;
  }

  function renderTaxonomyTab() {
    const addForm =
      '<section class="panel" style="margin-bottom:14px;">' +
        '<h2 style="margin:0 0 6px; font-size:17px;">사용자 정의 분류 규칙 관리</h2>' +
        '<p style="margin:0 0 12px; font-size:13.5px; color:var(--text-muted);">외부 AI 호출 없이 제목·태그·폴더·도메인 키워드 규칙으로 결정론적 분류를 수행합니다. 새 관심사를 추가하거나 기존 규칙을 수정하면 즉시 재분류됩니다.</p>' +
        '<form id="form-add-taxonomy">' +
          '<div class="form-grid">' +
            '<div class="form-field"><label>분류 이름</label><input class="input" name="name" placeholder="예: 언어학, 디자인, 음악" required></div>' +
            '<div class="form-field"><label>배지 색상</label><input class="input" name="color" type="color" value="#0f766e" style="height:38px; padding:3px;"></div>' +
            '<div class="form-field"><label>키워드 (쉼표 구분)</label><input class="input" name="keywords" placeholder="예: 디자인, UI, UX, 타이포그래피"></div>' +
            '<div class="form-field"><label>폴더 패턴 (쉼표 구분)</label><input class="input" name="folders" placeholder="예: 디자인, design"></div>' +
            '<div class="form-field"><label>도메인 패턴 (쉼표 구분)</label><input class="input" name="domains" placeholder="예: figma.com, dribbble.com"></div>' +
            '<div class="form-field"><label>설명</label><input class="input" name="description" placeholder="관심사 설명"></div>' +
          '</div>' +
          '<div style="margin-top:10px; display:flex; gap:8px;">' +
            '<button type="submit" class="btn btn-primary btn-sm">분류 추가</button>' +
            '<button type="button" class="btn btn-sm" id="btn-reset-taxonomy">기본 6개 분류로 복원</button>' +
          '</div>' +
        '</form>' +
      '</section>';

    const list = state.taxonomy.map(function (rule) {
      return (
        '<div class="rule-card">' +
          '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
            '<div><span class="badge badge-cat" style="background:' + escapeHtml(rule.color) + ';">' + escapeHtml(rule.name) + '</span> ' +
            '<span style="font-size:13px; color:var(--text-subtle);">' + escapeHtml(rule.description || '') + '</span></div>' +
          '</div>' +
          '<div style="font-size:12.5px; color:var(--text-muted); display:flex; flex-direction:column; gap:4px;">' +
            '<div><strong>폴더(+5):</strong> ' + escapeHtml((rule.folders || []).join(', ') || '-') + '</div>' +
            '<div><strong>도메인(+4):</strong> ' + escapeHtml((rule.domains || []).join(', ') || '-') + '</div>' +
            '<div><strong>키워드(태그+4 / 제목+3 / 메모+1):</strong> ' + escapeHtml((rule.keywords || []).join(', ') || '-') + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    return addForm + list;
  }

  function renderMain() {
    const main = document.getElementById('main-content');
    if (!main) return;
    if (state.activeTab === 'explore') main.innerHTML = renderExploreTab();
    else if (state.activeTab === 'duplicates') main.innerHTML = renderDuplicatesTab();
    else if (state.activeTab === 'unread') main.innerHTML = renderUnreadTab();
    else if (state.activeTab === 'digest') main.innerHTML = renderDigestTab();
    else if (state.activeTab === 'taxonomy') main.innerHTML = renderTaxonomyTab();
  }

  function renderAll() {
    renderNavigation();
    renderSidebarCategories();
    renderMain();
  }

  function buildCurrentExportPayload() {
    return DigestExporter.buildPersonalAiOsExport({
      items: state.enrichedItems,
      duplicateGroups: state.duplicateGroups,
      taxonomy: state.taxonomy,
      referenceDate: state.referenceDate,
      staleThresholdDays: state.staleThresholdDays,
      dataNotice: state.datasetLabel
    });
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copyToClipboard(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(label + ' 클립보드에 복사했습니다.');
      }).catch(function () {
        showToast('복사 권한이 없어 직접 선택 후 복사해 주세요.');
      });
    } else {
      showToast('브라우저에서 클립보드 API를 지원하지 않습니다.');
    }
  }

  function bindGlobalEvents() {
    // Theme init
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEY_THEME);
      if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
    } catch (e) {}

    document.getElementById('btn-toggle-theme').addEventListener('click', function () {
      const cur = document.documentElement.getAttribute('data-theme') || 'auto';
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem(STORAGE_KEY_THEME, next); } catch (e) {}
    });

    // Modals
    document.getElementById('btn-open-import').addEventListener('click', function () {
      document.getElementById('modal-import').classList.add('open');
    });
    document.getElementById('btn-open-export').addEventListener('click', function () {
      const payload = buildCurrentExportPayload();
      document.getElementById('export-json-preview').textContent = JSON.stringify(payload, null, 2);
      document.getElementById('modal-export').classList.add('open');
    });

    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.getElementById(btn.getAttribute('data-close-modal')).classList.remove('open');
      });
    });

    document.getElementById('btn-download-json').addEventListener('click', function () {
      const payload = buildCurrentExportPayload();
      const dateStamp = payload.meta.exportedAt.slice(0, 10);
      triggerDownload('personal-ai-os-bookmarks-' + dateStamp + '.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
      showToast('Personal AI OS JSON 파일을 다운로드했습니다.');
    });

    document.getElementById('btn-copy-json').addEventListener('click', function () {
      const payload = buildCurrentExportPayload();
      copyToClipboard(JSON.stringify(payload, null, 2), 'Personal AI OS JSON을');
    });

    // Dropzone & File Input
    const dropzone = document.getElementById('file-dropzone');
    const fileInput = document.getElementById('file-input');
    dropzone.addEventListener('click', function () { fileInput.click(); });
    dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });
    dropzone.addEventListener('dragover', function (e) {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', function () {
      dropzone.classList.remove('dragover');
    });
    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      handleImportedFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener('change', function () {
      handleImportedFiles(fileInput.files);
      fileInput.value = '';
    });

    // Sample loader buttons
    document.querySelectorAll('[data-sample]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        loadSampleDataset(btn.getAttribute('data-sample'));
      });
    });

    document.getElementById('btn-reset-local').addEventListener('click', function () {
      state.localOverrides = {};
      saveLocalOverrides();
      recompute();
      renderAll();
      showToast('로컬 열람 상태 및 수동 분류를 초기화했습니다.');
    });

    // Delegated click events
    document.body.addEventListener('click', function (e) {
      const tabBtn = e.target.closest('[data-tab]');
      if (tabBtn) {
        state.activeTab = tabBtn.getAttribute('data-tab');
        renderAll();
        return;
      }

      const catBtn = e.target.closest('[data-cat]');
      if (catBtn) {
        state.filters.category = catBtn.getAttribute('data-cat');
        state.activeTab = 'explore';
        renderAll();
        return;
      }

      const quickTag = e.target.closest('[data-quick-tag]');
      if (quickTag) {
        state.filters.tag = quickTag.getAttribute('data-quick-tag');
        state.activeTab = 'explore';
        renderAll();
        return;
      }

      const statusBtn = e.target.closest('[data-status-id]');
      if (statusBtn) {
        setItemReadStatus(statusBtn.getAttribute('data-status-id'), statusBtn.getAttribute('data-status-val'));
        return;
      }

      if (e.target.id === 'btn-clear-filters') {
        state.filters = {
          query: '', category: 'ALL', folder: 'ALL', tag: 'ALL',
          readStatus: 'ALL', duplicateFilter: 'ALL', dateRangeDays: 'ALL', sortBy: 'newest'
        };
        renderAll();
        return;
      }

      if (e.target.id === 'btn-copy-digest-md') {
        const digest = DigestExporter.generateWeeklyDigest(state.enrichedItems, {
          referenceDate: state.referenceDate,
          staleThresholdDays: state.staleThresholdDays
        });
        copyToClipboard(digest.markdown, '주간 요약 마크다운을');
        return;
      }

      if (e.target.id === 'btn-download-digest-md') {
        const digest = DigestExporter.generateWeeklyDigest(state.enrichedItems, {
          referenceDate: state.referenceDate,
          staleThresholdDays: state.staleThresholdDays
        });
        triggerDownload('weekly-bookmark-digest-' + digest.period.end + '.md', digest.markdown, 'text/markdown;charset=utf-8');
        return;
      }

      if (e.target.id === 'btn-download-digest-json') {
        const digest = DigestExporter.generateWeeklyDigest(state.enrichedItems, {
          referenceDate: state.referenceDate,
          staleThresholdDays: state.staleThresholdDays
        });
        triggerDownload('weekly-bookmark-digest-' + digest.period.end + '.json', JSON.stringify(digest, null, 2), 'application/json;charset=utf-8');
        return;
      }

      if (e.target.id === 'btn-reset-taxonomy') {
        state.taxonomy = Classifier.getDefaultTaxonomy();
        saveTaxonomy();
        recompute();
        renderAll();
        showToast('기본 6개 관심사 분류 규칙으로 복원했습니다.');
      }
    });

    // Delegated input/change events
    document.body.addEventListener('input', function (e) {
      if (e.target.id === 'filter-query') {
        state.filters.query = e.target.value;
        renderMain();
        const input = document.getElementById('filter-query');
        if (input) {
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }
      }
    });

    document.body.addEventListener('change', function (e) {
      const id = e.target.id;
      if (id === 'filter-category') { state.filters.category = e.target.value; renderAll(); }
      else if (id === 'filter-folder') { state.filters.folder = e.target.value; renderMain(); }
      else if (id === 'filter-tag') { state.filters.tag = e.target.value; renderMain(); }
      else if (id === 'filter-status') { state.filters.readStatus = e.target.value; renderMain(); }
      else if (id === 'filter-dup') { state.filters.duplicateFilter = e.target.value; renderMain(); }
      else if (id === 'filter-date') { state.filters.dateRangeDays = e.target.value; renderMain(); }
      else if (id === 'filter-sort') { state.filters.sortBy = e.target.value; renderMain(); }
      else if (id === 'stale-threshold-select') {
        state.staleThresholdDays = Number(e.target.value) || 90;
        recompute();
        renderAll();
      } else if (e.target.hasAttribute('data-cat-override')) {
        setItemManualCategory(e.target.getAttribute('data-cat-override'), e.target.value);
      }
    });

    // Custom taxonomy submit
    document.body.addEventListener('submit', function (e) {
      if (e.target.id === 'form-add-taxonomy') {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) return;
        const splitCsv = function (v) {
          return String(v || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        };
        state.taxonomy.push({
          id: 'custom_' + Date.now().toString(36),
          name: name,
          color: String(fd.get('color') || '#0f766e'),
          description: String(fd.get('description') || '').trim(),
          keywords: splitCsv(fd.get('keywords')),
          folders: splitCsv(fd.get('folders')),
          domains: splitCsv(fd.get('domains'))
        });
        saveTaxonomy();
        recompute();
        renderAll();
        showToast('"' + name + '" 사용자 정의 분류를 추가했습니다.');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindGlobalEvents();
    loadSampleDataset('all');
  });
})();

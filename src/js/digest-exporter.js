/**
 * Personal AI OS — Bookmark & Interest Manager
 * Module: Weekly Interest Digest Generator & Personal AI OS JSON Exporter
 * Schema: personal-ai-os.bookmarks.v1
 * UMD compatible (browser file:// & Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PAIOS = root.PAIOS || {};
    root.PAIOS.DigestExporter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA_VERSION = 'personal-ai-os.bookmarks.v1';
  const MODULE_VERSION = '1.0.0';

  function countFrequency(list) {
    const map = {};
    list.forEach(function (v) {
      if (!v) return;
      map[v] = (map[v] || 0) + 1;
    });
    return Object.keys(map)
      .map(function (key) { return { name: key, count: map[key] }; })
      .sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'ko'); });
  }

  /**
   * Generate weekly summary data grouped by interest category.
   * Covers [weekStart, weekEnd] (default: 7 days ending on referenceDate).
   */
  function generateWeeklyDigest(items, options) {
    const opts = Object.assign(
      {
        referenceDate: new Date().toISOString(),
        windowDays: 7,
        staleThresholdDays: 90,
        excludeSecondaryDuplicates: true
      },
      options || {}
    );

    const endMs = Date.parse(opts.referenceDate) || Date.now();
    const startMs = endMs - opts.windowDays * 86400000;

    const workingSet = opts.excludeSecondaryDuplicates
      ? items.filter(function (i) { return !i.isDuplicate; })
      : items.slice();

    const weeklyItems = workingSet.filter(function (item) {
      if (!item.createdAt) return false;
      const ms = Date.parse(item.createdAt);
      return !isNaN(ms) && ms >= startMs && ms <= endMs;
    });

    const categoryMap = new Map();

    // Initialize all categories present in the overall workingSet
    workingSet.forEach(function (item) {
      const cat = item.category || '미분류';
      if (!categoryMap.has(cat)) {
        categoryMap.set(cat, {
          category: cat,
          categoryColor: item.categoryColor || '#64748b',
          totalCount: 0,
          weeklyAddedCount: 0,
          unreadCount: 0,
          staleCount: 0,
          weeklyItems: [],
          staleHighlights: [],
          allTags: [],
          weeklyTags: []
        });
      }
      const bucket = categoryMap.get(cat);
      bucket.totalCount += 1;
      if (item.isUnread) bucket.unreadCount += 1;
      if (item.isStale) {
        bucket.staleCount += 1;
        bucket.staleHighlights.push({
          id: item.id,
          title: item.title,
          normalizedUrl: item.normalizedUrl,
          daysSinceCreated: item.daysSinceCreated,
          createdAt: item.createdAt
        });
      }
      bucket.allTags = bucket.allTags.concat(item.tags || []);
    });

    weeklyItems.forEach(function (item) {
      const cat = item.category || '미분류';
      const bucket = categoryMap.get(cat);
      if (!bucket) return;
      bucket.weeklyAddedCount += 1;
      bucket.weeklyTags = bucket.weeklyTags.concat(item.tags || []);
      bucket.weeklyItems.push({
        id: item.id,
        title: item.title,
        url: item.normalizedUrl || item.originalUrl,
        folder: item.folder,
        tags: item.tags || [],
        createdAt: item.createdAt,
        readStatus: item.readStatus
      });
    });

    const byInterest = Array.from(categoryMap.values())
      .map(function (b) {
        b.staleHighlights.sort(function (x, y) {
          return (y.daysSinceCreated || 0) - (x.daysSinceCreated || 0);
        });
        return {
          category: b.category,
          categoryColor: b.categoryColor,
          totalCount: b.totalCount,
          weeklyAddedCount: b.weeklyAddedCount,
          unreadCount: b.unreadCount,
          staleCount: b.staleCount,
          topTags: countFrequency(b.weeklyTags.length ? b.weeklyTags : b.allTags).slice(0, 5),
          recentHighlights: b.weeklyItems.slice(0, 5),
          staleReviewCandidates: b.staleHighlights.slice(0, 3)
        };
      })
      .sort(function (a, b) {
        return b.weeklyAddedCount - a.weeklyAddedCount || b.totalCount - a.totalCount;
      });

    const totalStale = workingSet.filter(function (i) { return i.isStale; }).length;
    const totalUnread = workingSet.filter(function (i) { return i.isUnread; }).length;

    const digest = {
      generatedAt: new Date(endMs).toISOString(),
      period: {
        start: new Date(startMs).toISOString().slice(0, 10),
        end: new Date(endMs).toISOString().slice(0, 10),
        windowDays: opts.windowDays
      },
      summary: {
        totalUniqueBookmarks: workingSet.length,
        weeklyAddedCount: weeklyItems.length,
        totalUnreadCount: totalUnread,
        totalStaleCount: totalStale,
        staleThresholdDays: opts.staleThresholdDays,
        activeInterestCount: byInterest.filter(function (c) { return c.weeklyAddedCount > 0; }).length
      },
      byInterest: byInterest
    };

    digest.markdown = formatDigestMarkdown(digest);
    return digest;
  }

  function formatDigestMarkdown(digest) {
    const lines = [
      '# 관심사별 주간 북마크 요약 (' + digest.period.start + ' ~ ' + digest.period.end + ')',
      '',
      '- 전체 고유 북마크: ' + digest.summary.totalUniqueBookmarks + '건',
      '- 주간 신규 수집: ' + digest.summary.weeklyAddedCount + '건',
      '- 전체 미열람: ' + digest.summary.totalUnreadCount + '건 (장기 미확인 ' + digest.summary.staleThresholdDays + '일+: ' + digest.summary.totalStaleCount + '건)',
      ''
    ];

    digest.byInterest.forEach(function (group) {
      lines.push('## ' + group.category + ' (신규 ' + group.weeklyAddedCount + '건 / 전체 ' + group.totalCount + '건 / 미열람 ' + group.unreadCount + '건)');
      if (group.topTags.length) {
        lines.push('- 주요 태그: ' + group.topTags.map(function (t) { return '#' + t.name + '(' + t.count + ')'; }).join(', '));
      }
      if (group.recentHighlights.length) {
        lines.push('- 주간 주요 자료:');
        group.recentHighlights.forEach(function (item) {
          lines.push('  - [' + item.title + '](' + item.url + ') (' + (item.createdAt ? item.createdAt.slice(0, 10) : '날짜미상') + ')');
        });
      } else {
        lines.push('- 주간 신규 수집 자료 없음');
      }
      if (group.staleReviewCandidates.length) {
        lines.push('- 장기 미확인 재검토 후보:');
        group.staleReviewCandidates.forEach(function (s) {
          lines.push('  - ' + s.title + ' (' + s.daysSinceCreated + '일 경과)');
        });
      }
      lines.push('');
    });

    return lines.join('\n');
  }

  /**
   * Build the Personal AI OS compatible JSON payload (`personal-ai-os.bookmarks.v1`).
   */
  function buildPersonalAiOsExport(params) {
    const items = params.items || [];
    const duplicateGroups = params.duplicateGroups || [];
    const taxonomy = params.taxonomy || [];
    const digest = params.weeklyDigest || generateWeeklyDigest(items, {
      referenceDate: params.referenceDate,
      staleThresholdDays: params.staleThresholdDays || 90
    });

    const sourceFormats = Array.from(
      new Set(
        items.map(function (i) {
          return i.provenance ? i.provenance.sourceFormat : 'unknown';
        })
      )
    );

    const categoryCounts = {};
    const folderCounts = {};
    const allTags = [];

    items.forEach(function (i) {
      if (!i.isDuplicate) {
        categoryCounts[i.category || '미분류'] = (categoryCounts[i.category || '미분류'] || 0) + 1;
        folderCounts[i.folder || 'Unsorted'] = (folderCounts[i.folder || 'Unsorted'] || 0) + 1;
        (i.tags || []).forEach(function (t) { allTags.push(t); });
      }
    });

    return {
      schema: SCHEMA_VERSION,
      meta: {
        module: 'personal-ai-os-bookmark-manager',
        moduleVersion: MODULE_VERSION,
        exportedAt: params.referenceDate || new Date().toISOString(),
        sourceFormats: sourceFormats,
        readOnlyLedgerPolicy: true,
        autoDeleteAllowed: false,
        externalApiUsed: false,
        dataNotice: params.dataNotice || 'Local snapshot exported for Personal AI OS integration.'
      },
      stats: {
        totalRecords: items.length,
        uniqueUrlCount: items.filter(function (i) { return !i.isDuplicate; }).length,
        duplicateGroupCount: duplicateGroups.length,
        duplicateRecordCount: items.filter(function (i) { return i.isDuplicate; }).length,
        unreadCount: items.filter(function (i) { return !i.isDuplicate && i.isUnread; }).length,
        staleCount: items.filter(function (i) { return !i.isDuplicate && i.isStale; }).length,
        categoryCounts: categoryCounts,
        folderCounts: folderCounts,
        topTags: countFrequency(allTags).slice(0, 20)
      },
      taxonomy: taxonomy.map(function (rule) {
        return {
          id: rule.id,
          name: rule.name,
          color: rule.color,
          description: rule.description || '',
          keywords: rule.keywords || [],
          folders: rule.folders || [],
          domains: rule.domains || []
        };
      }),
      weeklyDigest: {
        generatedAt: digest.generatedAt,
        period: digest.period,
        summary: digest.summary,
        byInterest: digest.byInterest
      },
      duplicateGroups: duplicateGroups,
      items: items.map(function (item) {
        return {
          id: item.id,
          title: item.title,
          originalUrl: item.originalUrl,
          normalizedUrl: item.normalizedUrl,
          domain: item.domain,
          folder: item.folder,
          tags: item.tags || [],
          category: item.category,
          categoryId: item.categoryId,
          categoryLocked: Boolean(item.categoryLocked),
          classificationScore: item.classificationScore || 0,
          matchedSignals: item.matchedSignals || [],
          createdAt: item.createdAt,
          readStatus: item.readStatus,
          daysSinceCreated: item.daysSinceCreated,
          isUnread: Boolean(item.isUnread),
          isStale: Boolean(item.isStale),
          favorite: Boolean(item.favorite),
          note: item.note || '',
          excerpt: item.excerpt || '',
          isDuplicate: Boolean(item.isDuplicate),
          duplicateOf: item.duplicateOf || null,
          duplicateGroupId: item.duplicateGroupId || null,
          provenance: item.provenance || { sourceFormat: 'unknown', sourceName: '' }
        };
      })
    };
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    MODULE_VERSION: MODULE_VERSION,
    generateWeeklyDigest: generateWeeklyDigest,
    formatDigestMarkdown: formatDigestMarkdown,
    buildPersonalAiOsExport: buildPersonalAiOsExport
  };
});

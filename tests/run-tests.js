#!/usr/bin/env node
/**
 * Personal AI OS — Bookmark & Interest Manager
 * Automated Unit, Integration & Policy Compliance Test Suite
 * Zero external dependencies (Node.js built-in assert & fs).
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const UrlNormalizer = require(path.join(ROOT, 'src/js/url-normalizer.js'));
const Parsers = require(path.join(ROOT, 'src/js/parsers.js'));
const Classifier = require(path.join(ROOT, 'src/js/classifier.js'));
const DigestExporter = require(path.join(ROOT, 'src/js/digest-exporter.js'));
const SampleData = require(path.join(ROOT, 'src/js/sample-data.js'));

const results = [];

function runTest(id, name, fn) {
  const start = Date.now();
  try {
    fn();
    const durationMs = Date.now() - start;
    results.push({ id, name, status: 'PASS', durationMs, detail: '' });
    console.log(`[PASS] ${id} — ${name} (${durationMs}ms)`);
  } catch (err) {
    const durationMs = Date.now() - start;
    results.push({ id, name, status: 'FAIL', durationMs, detail: err.message });
    console.error(`[FAIL] ${id} — ${name}: ${err.message}`);
  }
}

// T01: HTML Parser
runTest('T01', 'Raindrop.io Netscape HTML 파싱 (중첩 폴더·태그·등록일·메모)', () => {
  const res = Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html');
  assert.strictEqual(res.format, 'html');
  assert.strictEqual(res.items.length, 7);
  assert.strictEqual(res.warnings.length, 0);

  const first = res.items[0];
  assert.strictEqual(first.folder, '고고학 / 공간분석');
  assert.ok(first.tags.includes('고고학'));
  assert.ok(first.tags.includes('GIS'));
  assert.strictEqual(first.favorite, true);
  assert.ok(first.note.includes('음영기복도'));
  assert.ok(first.createdAt && first.createdAt.startsWith('2026-12-'));
});

// T02: CSV Parser
runTest('T02', 'Raindrop.io 공식 CSV 파싱 (11컬럼 헤더·RFC4180 따옴표·태그)', () => {
  const res = Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv');
  assert.strictEqual(res.format, 'csv');
  assert.strictEqual(res.items.length, 8);
  assert.strictEqual(res.warnings.length, 0);

  const career = res.items.find((i) => i.id === 'csv_1002');
  assert.ok(career);
  assert.strictEqual(career.folder, '취업 / 포트폴리오');
  assert.deepStrictEqual(career.tags, ['취업', '포트폴리오', '이력서']);
  assert.strictEqual(career.createdAt, '2026-12-06T11:30:00.000Z');
});

// T03: JSON Parser
runTest('T03', 'Raindrop.io JSON 백업 파싱 (items·collection·tags·important)', () => {
  const res = Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json');
  assert.strictEqual(res.format, 'json');
  assert.strictEqual(res.items.length, 6);
  assert.strictEqual(res.warnings.length, 0);

  const c14 = res.items.find((i) => i.id === 'json_2001');
  assert.ok(c14);
  assert.strictEqual(c14.folder, '고고학 / 연대측정');
  assert.strictEqual(c14.favorite, true);
  assert.ok(c14.tags.includes('방사성탄소'));
});

// T04: Auto-detection
runTest('T04', '파일 확장자 및 시그니처 자동 감지 (parseAuto)', () => {
  assert.strictEqual(Parsers.parseAuto(SampleData.SAMPLE_HTML, 'export.html').format, 'html');
  assert.strictEqual(Parsers.parseAuto(SampleData.SAMPLE_CSV, 'export.csv').format, 'csv');
  assert.strictEqual(Parsers.parseAuto(SampleData.SAMPLE_JSON, 'backup.json').format, 'json');

  const unknown = Parsers.parseAuto('plain text without delimiters', 'notes.txt');
  assert.strictEqual(unknown.format, 'unknown');
  assert.ok(unknown.warnings.length > 0);
});

// T05: URL Normalization
runTest('T05', 'URL 정규화 (http→https, www 제거, 트래킹 파라미터 제거, 쿼리 정렬, #제거)', () => {
  const a = UrlNormalizer.normalizeUrl('http://www.Example.org:80/path/to/page/?b=2&utm_source=mail&a=1&fbclid=xyz#section');
  const b = UrlNormalizer.normalizeUrl('https://example.org/path/to/page?a=1&b=2');
  assert.strictEqual(a.valid, true);
  assert.strictEqual(a.normalized, b.normalized);
  assert.strictEqual(a.normalized, 'https://example.org/path/to/page?a=1&b=2');
  assert.strictEqual(a.removedTrackingCount, 2);
});

// T06: Non-destructive Duplicate Detection
runTest('T06', '비파괴적 URL 중복 탐지 (원본 레코드 21건 보존 + 3개 중복 그룹 식별)', () => {
  const merged = []
    .concat(Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items)
    .concat(Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items)
    .concat(Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items);

  const dup = UrlNormalizer.detectDuplicates(merged);
  assert.strictEqual(dup.items.length, 21, '원본 레코드는 절대 삭제되지 않아야 함');
  assert.strictEqual(dup.stats.duplicateGroupCount, 3);
  assert.strictEqual(dup.stats.duplicateItemCount, 3);
  assert.strictEqual(dup.stats.uniqueUrlCount, 18);

  const gisGroup = dup.duplicateGroups.find((g) => g.normalizedUrl.includes('bronze-age-gis-2026'));
  assert.ok(gisGroup);
  assert.strictEqual(gisGroup.count, 2);
  assert.ok(gisGroup.mergedTags.includes('공간분석'));
  assert.ok(gisGroup.mergedTags.includes('청동기'));
});

// T07: Custom Taxonomy Classification
runTest('T07', '6대 기본 관심사(연구·고고학·취업·투자·개발·생활) 자동 분류 및 사용자 규칙 확장', () => {
  const merged = []
    .concat(Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items)
    .concat(Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items)
    .concat(Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items);

  const dup = UrlNormalizer.detectDuplicates(merged);
  const taxonomy = Classifier.getDefaultTaxonomy();
  const enriched = Classifier.enrichItems(dup.items, taxonomy, {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 90
  });

  const categoriesPresent = new Set(enriched.map((i) => i.category));
  ['연구', '고고학', '취업', '투자', '개발', '생활'].forEach((cat) => {
    assert.ok(categoriesPresent.has(cat), `카테고리 누락: ${cat}`);
  });

  // Add custom category and verify deterministic classification
  const extendedTaxonomy = taxonomy.concat([
    {
      id: 'custom_lidar',
      name: '원격탐사',
      color: '#0f766e',
      keywords: ['LiDAR', 'DEM', '원격탐사'],
      folders: ['원격탐사'],
      domains: ['heritage.example.org']
    }
  ]);
  const customItem = {
    id: 'custom_test_1',
    title: '항공 LiDAR DEM 원격탐사 데이터 전처리 파이프라인',
    originalUrl: 'https://remotesensing.example.org/lidar-dem',
    normalizedUrl: 'https://remotesensing.example.org/lidar-dem',
    domain: 'remotesensing.example.org',
    folder: '원격탐사 / 위성',
    tags: ['LiDAR', 'DEM', '원격탐사'],
    note: '',
    excerpt: ''
  };
  const cls = Classifier.classifyItem(customItem, extendedTaxonomy);
  assert.strictEqual(cls.category, '원격탐사');
  const lidarItem = dup.items.find((i) => i.title.includes('LiDAR'));

  // Verify manual override lock
  const manualCls = Classifier.classifyItem(Object.assign({}, lidarItem, { manualCategory: '연구' }), extendedTaxonomy);
  assert.strictEqual(manualCls.category, '연구');
  assert.strictEqual(manualCls.categoryLocked, true);
});

// T08: Search & Multi-Facet Filtering
runTest('T08', '통합 검색 및 다중 필터링(카테고리·폴더·태그·중복·기간·정렬)', () => {
  const merged = []
    .concat(Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items)
    .concat(Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items)
    .concat(Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items);
  const dup = UrlNormalizer.detectDuplicates(merged);
  const enriched = Classifier.enrichItems(dup.items, Classifier.getDefaultTaxonomy(), {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 90
  });

  const qRes = Classifier.filterBookmarks(enriched, { query: 'QGIS', duplicateFilter: 'unique_only' });
  assert.strictEqual(qRes.length, 1);
  assert.strictEqual(qRes[0].category, '고고학');

  const recent7 = Classifier.filterBookmarks(enriched, { dateRangeDays: '7', duplicateFilter: 'unique_only' });
  assert.ok(recent7.length >= 8);

  const staleOnly = Classifier.filterBookmarks(enriched, { readStatus: 'stale', duplicateFilter: 'unique_only', sortBy: 'stale_first' });
  assert.ok(staleOnly.length >= 6);
  assert.ok(staleOnly[0].daysSinceCreated >= staleOnly[staleOnly.length - 1].daysSinceCreated);
});

// T09: Unread & Stale Management
runTest('T09', '미열람·장기 미확인 기준(90일/180일) 및 열람 상태 전환 검증', () => {
  const merged = []
    .concat(Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items)
    .concat(Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items)
    .concat(Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items);
  const dup = UrlNormalizer.detectDuplicates(merged);

  const enriched90 = Classifier.enrichItems(dup.items, Classifier.getDefaultTaxonomy(), {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 90
  });
  const enriched180 = Classifier.enrichItems(dup.items, Classifier.getDefaultTaxonomy(), {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 180
  });

  const stale90 = enriched90.filter((i) => !i.isDuplicate && i.isStale);
  const stale180 = enriched180.filter((i) => !i.isDuplicate && i.isStale);
  assert.ok(stale90.length > stale180.length, '90일 기준 장기 미확인 건수가 180일 기준보다 많아야 함');

  // Marking an old item as read removes its stale flag without deleting it
  const target = Object.assign({}, dup.items.find((i) => i.title.includes('수면 위생')), { readStatus: 'read' });
  const checked = Classifier.enrichItems([target], Classifier.getDefaultTaxonomy(), {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 90
  })[0];
  assert.strictEqual(checked.isUnread, false);
  assert.strictEqual(checked.isStale, false);
});

// T10: Weekly Interest Digest
runTest('T10', '관심사별 주간 요약 데이터 및 마크다운 리포트 생성', () => {
  const merged = []
    .concat(Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items)
    .concat(Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items)
    .concat(Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items);
  const dup = UrlNormalizer.detectDuplicates(merged);
  const enriched = Classifier.enrichItems(dup.items, Classifier.getDefaultTaxonomy(), {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 90
  });

  const digest = DigestExporter.generateWeeklyDigest(enriched, {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    windowDays: 7,
    staleThresholdDays: 90
  });

  assert.strictEqual(digest.period.start, '2026-12-02');
  assert.strictEqual(digest.period.end, '2026-12-09');
  assert.strictEqual(digest.summary.totalUniqueBookmarks, 18);
  assert.ok(digest.summary.weeklyAddedCount >= 9);
  assert.strictEqual(digest.summary.activeInterestCount, 6);
  assert.ok(digest.markdown.includes('# 관심사별 주간 북마크 요약'));
  assert.ok(digest.markdown.includes('## 고고학'));
});

// T11: Personal AI OS JSON Export & Round-Trip
runTest('T11', 'Personal AI OS JSON (v1) 내보내기 스키마 검증 및 무손실 재가져오기', () => {
  const merged = []
    .concat(Parsers.parseHtml(SampleData.SAMPLE_HTML, 'raindrop_sample.html').items)
    .concat(Parsers.parseCsv(SampleData.SAMPLE_CSV, 'raindrop_sample.csv').items)
    .concat(Parsers.parseJson(SampleData.SAMPLE_JSON, 'raindrop_sample.json').items);
  const dup = UrlNormalizer.detectDuplicates(merged);
  const taxonomy = Classifier.getDefaultTaxonomy();
  const enriched = Classifier.enrichItems(dup.items, taxonomy, {
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 90
  });

  const exported = DigestExporter.buildPersonalAiOsExport({
    items: enriched,
    duplicateGroups: dup.duplicateGroups,
    taxonomy: taxonomy,
    referenceDate: SampleData.DEFAULT_REFERENCE_DATE,
    staleThresholdDays: 90
  });

  assert.strictEqual(exported.schema, 'personal-ai-os.bookmarks.v1');
  assert.strictEqual(exported.meta.readOnlyLedgerPolicy, true);
  assert.strictEqual(exported.meta.autoDeleteAllowed, false);
  assert.strictEqual(exported.meta.externalApiUsed, false);
  assert.strictEqual(exported.items.length, 21);
  assert.strictEqual(exported.duplicateGroups.length, 3);
  assert.ok(exported.weeklyDigest && Array.isArray(exported.weeklyDigest.byInterest));

  // Round-trip re-import
  const reimported = Parsers.parseJson(JSON.stringify(exported), 'exported.json');
  assert.strictEqual(reimported.format, 'personal-ai-os-json');
  assert.strictEqual(reimported.items.length, 21);
  assert.strictEqual(reimported.taxonomy.length, 6);
});

// T12: Zero-Network, Zero-Auth, Zero-Delete Policy Audit
runTest('T12', '보안·원칙 정적 감사 (외부 API·인증·네트워크 호출·자동 삭제 부재 확인)', () => {
  const filesToScan = [
    'index.html',
    'src/css/styles.css',
    'src/js/url-normalizer.js',
    'src/js/parsers.js',
    'src/js/classifier.js',
    'src/js/digest-exporter.js',
    'src/js/sample-data.js',
    'src/js/app.js'
  ];

  const forbiddenPatterns = [
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /api\.raindrop\.io/,
    /openai\.com|anthropic\.com|generativelanguage\.googleapis\.com/,
    /Authorization\s*:/i,
    /cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com/
  ];

  filesToScan.forEach((rel) => {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    forbiddenPatterns.forEach((pat) => {
      assert.strictEqual(pat.test(content), false, `${rel}에서 금지 패턴 발견: ${pat}`);
    });
  });
});

// Summary output
const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
console.log('\n----------------------------------------');
console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);
console.log('----------------------------------------');

if (failed > 0) {
  process.exit(1);
}

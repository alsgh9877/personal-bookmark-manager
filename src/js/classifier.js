/**
 * Personal AI OS — Bookmark & Interest Manager
 * Module: Rule-Based Custom Taxonomy Classifier & Unread/Stale Tracker
 * Zero external AI/API calls. Deterministic local rules.
 * UMD compatible (browser file:// & Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PAIOS = root.PAIOS || {};
    root.PAIOS.Classifier = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_TAXONOMY = [
    {
      id: 'research',
      name: '연구',
      color: '#4f46e5',
      description: '학술 논문, 연구 방법론, 문헌 검토, 아카이브',
      keywords: [
        '연구', '논문', '학술', '저널', '문헌', '연구방법', '방법론', '학회', '리뷰', '인용',
        'paper', 'arxiv', 'doi', 'journal', 'research', 'methodology', 'scholar', 'zotero', 'citation', 'literature'
      ],
      folders: ['연구', '논문', 'research', 'papers', 'academic', 'study'],
      domains: ['arxiv.org', 'scholar.google.com', 'jstor.org', 'nature.com', 'sciencedirect.com', 'kci.go.kr', 'riss.kr', 'dbpia.co.kr']
    },
    {
      id: 'archaeology',
      name: '고고학',
      color: '#b45309',
      description: '발굴 보고서, 유적, 유물, GIS 공간분석, 문화유산',
      keywords: [
        '고고학', '발굴', '유적', '유물', '토기', '청동기', '신석기', '구석기', '문화재', '문화유산',
        '매장유산', '편년', '방사성탄소', '층위', '박물관', '석기', '고분', 'gis', 'qgis', 'lidar',
        'archaeology', 'excavation', 'artifact', 'stratigraphy', 'radiocarbon', 'heritage', 'museum'
      ],
      folders: ['고고학', '발굴', '문화유산', 'archaeology', 'heritage', 'excavation'],
      domains: ['museum.go.kr', 'khs.go.kr', 'nrich.go.kr', 'cha.go.kr', 'archaeology.org', 'cambridge.org']
    },
    {
      id: 'career',
      name: '취업',
      color: '#0891b2',
      description: '채용 공고, 이력서, 포트폴리오, 면접, 커리어 전략',
      keywords: [
        '취업', '채용', '이력서', '자소서', '면접', '포트폴리오', '커리어', '연봉', '이직', '공채',
        '인턴', '경력', '직무', '코테', '코딩테스트', '모집',
        'career', 'resume', 'interview', 'hiring', 'job', 'portfolio', 'linkedin', 'wanted'
      ],
      folders: ['취업', '채용', '커리어', '이직', 'career', 'jobs', 'job search'],
      domains: ['wanted.co.kr', 'saramin.co.kr', 'jobkorea.co.kr', 'rememberapp.co.kr', 'linkedin.com', 'levels.fyi']
    },
    {
      id: 'investing',
      name: '투자',
      color: '#059669',
      description: '주식, ETF, 거시경제, 재무제표, 자산배분, 세금',
      keywords: [
        '투자', '주식', 'etf', '배당', '채권', '자산배분', '포트폴리오', '재무제표', '금리', '환율',
        '거시경제', '부동산', '연금', 'isa', 'irp', '세금', '밸류에이션', '실적', '공시',
        'investing', 'stock', 'finance', 'macro', 'dividend', 'bond', 'valuation', 'earnings', 'dart'
      ],
      folders: ['투자', '재테크', '금융', '경제', 'investing', 'finance', 'stocks'],
      domains: ['dart.fss.or.kr', 'finance.yahoo.com', 'seekingalpha.com', 'bok.or.kr', 'sec.gov', 'fred.stlouisfed.org']
    },
    {
      id: 'development',
      name: '개발',
      color: '#7c3aed',
      description: '프로그래밍, 웹/앱 아키텍처, 오픈소스, DevOps, 도구',
      keywords: [
        '개발', '코딩', '프로그래밍', '자바스크립트', '파이썬', '타입스크립트', '리액트', '웹개발',
        '아키텍처', '데이터베이스', '알고리즘', '오픈소스', '도커', '리눅스', '프론트엔드', '백엔드',
        'javascript', 'typescript', 'python', 'react', 'node', 'css', 'html', 'git', 'github', 'sql',
        'api', 'docker', 'devops', 'software', 'architecture', 'frontend', 'backend', 'testing'
      ],
      folders: ['개발', '코딩', '프로그래밍', '기술', 'dev', 'development', 'engineering', 'tech'],
      domains: ['github.com', 'developer.mozilla.org', 'stackoverflow.com', 'web.dev', 'nodejs.org', 'python.org', 'docs.rs']
    },
    {
      id: 'lifestyle',
      name: '생활',
      color: '#db2777',
      description: '건강, 요리, 여행, 독서, 생산성, 생활 정보',
      keywords: [
        '생활', '요리', '레시피', '여행', '건강', '운동', '수면', '독서', '습관', '정리', '인테리어',
        '취미', '가전', '식단', '루틴', '카페', '맛집', '생활팁',
        'lifestyle', 'recipe', 'health', 'travel', 'fitness', 'routine', 'book', 'home', 'productivity'
      ],
      folders: ['생활', '일상', '건강', '여행', '독서', 'lifestyle', 'life', 'daily', 'personal'],
      domains: ['allrecipes.com', 'nytimes.com/wirecutter', 'goodreads.com', 'brunch.co.kr']
    }
  ];

  function getDefaultTaxonomy() {
    return JSON.parse(JSON.stringify(DEFAULT_TAXONOMY));
  }

  /**
   * Score a single bookmark against the taxonomy rules.
   * Weights: folder match (+5), tag match (+4), domain match (+4), title match (+3), note/excerpt (+1).
   */
  function classifyItem(item, taxonomy) {
    const rules = taxonomy && taxonomy.length ? taxonomy : DEFAULT_TAXONOMY;

    // Respect manual override if user explicitly locked a category locally
    if (item.manualCategory) {
      const matchedRule = rules.find(function (r) {
        return r.name === item.manualCategory || r.id === item.manualCategory;
      });
      return {
        category: matchedRule ? matchedRule.name : item.manualCategory,
        categoryId: matchedRule ? matchedRule.id : 'custom',
        categoryColor: matchedRule ? matchedRule.color : '#64748b',
        score: 100,
        matchedSignals: ['manual_override'],
        categoryLocked: true
      };
    }

    const titleLower = String(item.title || '').toLowerCase();
    const folderLower = String(item.folder || '').toLowerCase();
    const noteLower = String((item.note || '') + ' ' + (item.excerpt || '')).toLowerCase();
    const domainLower = String(item.domain || '').toLowerCase();
    const tagsLower = (item.tags || []).map(function (t) { return String(t).toLowerCase(); });

    let bestRule = null;
    let bestScore = 0;
    let bestSignals = [];

    rules.forEach(function (rule) {
      let score = 0;
      const signals = [];

      // 1. Folder match
      (rule.folders || []).forEach(function (f) {
        const fl = String(f).trim().toLowerCase();
        if (fl && folderLower.includes(fl)) {
          score += 5;
          signals.push('folder:' + f);
        }
      });

      // 2. Domain match
      (rule.domains || []).forEach(function (d) {
        const dl = String(d).trim().toLowerCase();
        if (dl && (domainLower === dl || domainLower.endsWith('.' + dl) || (item.normalizedUrl || '').toLowerCase().includes(dl))) {
          score += 4;
          signals.push('domain:' + d);
        }
      });

      // 3. Keywords across tags, title, note/excerpt
      (rule.keywords || []).forEach(function (kw) {
        const kl = String(kw).trim().toLowerCase();
        if (!kl) return;

        if (tagsLower.some(function (t) { return t === kl || t.includes(kl); })) {
          score += 4;
          signals.push('tag:' + kw);
        }
        if (titleLower.includes(kl)) {
          score += 3;
          signals.push('title:' + kw);
        }
        if (noteLower.includes(kl)) {
          score += 1;
          signals.push('note:' + kw);
        }
      });

      if (score > bestScore) {
        bestScore = score;
        bestRule = rule;
        bestSignals = Array.from(new Set(signals)).slice(0, 6);
      }
    });

    if (!bestRule || bestScore === 0) {
      return {
        category: '미분류',
        categoryId: 'uncategorized',
        categoryColor: '#64748b',
        score: 0,
        matchedSignals: [],
        categoryLocked: false
      };
    }

    return {
      category: bestRule.name,
      categoryId: bestRule.id,
      categoryColor: bestRule.color || '#4f46e5',
      score: bestScore,
      matchedSignals: bestSignals,
      categoryLocked: false
    };
  }

  /**
   * Compute unread age & stale flag relative to referenceDate (ISO string or Date).
   */
  function enrichItems(items, taxonomy, options) {
    const opts = Object.assign(
      {
        staleThresholdDays: 90,
        referenceDate: new Date().toISOString()
      },
      options || {}
    );

    const refMs = Date.parse(opts.referenceDate) || Date.now();
    const MS_PER_DAY = 86400000;

    return items.map(function (item) {
      const cls = classifyItem(item, taxonomy);
      const createdMs = item.createdAt ? Date.parse(item.createdAt) : NaN;
      const daysSinceCreated = isNaN(createdMs)
        ? null
        : Math.max(0, Math.floor((refMs - createdMs) / MS_PER_DAY));

      const readStatus = item.readStatus || 'unread';
      const isUnread = readStatus === 'unread' || readStatus === 'review_later';
      const isStale = Boolean(
        isUnread && daysSinceCreated !== null && daysSinceCreated >= opts.staleThresholdDays
      );

      let ageBucket = '날짜미상';
      if (daysSinceCreated !== null) {
        if (daysSinceCreated <= 7) ageBucket = '최근 7일';
        else if (daysSinceCreated <= 30) ageBucket = '30일 이내';
        else if (daysSinceCreated <= 90) ageBucket = '31~90일';
        else if (daysSinceCreated <= 180) ageBucket = '91~180일';
        else ageBucket = '180일 이상';
      }

      return Object.assign({}, item, {
        category: cls.category,
        categoryId: cls.categoryId,
        categoryColor: cls.categoryColor,
        classificationScore: cls.score,
        matchedSignals: cls.matchedSignals,
        categoryLocked: cls.categoryLocked,
        readStatus: readStatus,
        daysSinceCreated: daysSinceCreated,
        isUnread: isUnread,
        isStale: isStale,
        ageBucket: ageBucket,
        createdYearMonth: item.createdAt ? item.createdAt.slice(0, 7) : '날짜미상'
      });
    });
  }

  /**
   * Filter and sort enriched bookmarks.
   */
  function filterBookmarks(items, filters) {
    const f = filters || {};
    const q = String(f.query || '').trim().toLowerCase();

    const filtered = items.filter(function (item) {
      if (f.category && f.category !== 'ALL' && item.category !== f.category) {
        return false;
      }
      if (f.folder && f.folder !== 'ALL' && item.folder !== f.folder) {
        return false;
      }
      if (f.tag && f.tag !== 'ALL') {
        const hasTag = (item.tags || []).some(function (t) {
          return t.toLowerCase() === f.tag.toLowerCase();
        });
        if (!hasTag) return false;
      }
      if (f.readStatus && f.readStatus !== 'ALL') {
        if (f.readStatus === 'stale') {
          if (!item.isStale) return false;
        } else if (f.readStatus === 'unread_all') {
          if (!item.isUnread) return false;
        } else if (item.readStatus !== f.readStatus) {
          return false;
        }
      }
      if (f.duplicateFilter === 'duplicates_only' && !item.duplicateGroupId) {
        return false;
      }
      if (f.duplicateFilter === 'unique_only' && item.isDuplicate) {
        return false;
      }
      if (f.dateRangeDays && f.dateRangeDays !== 'ALL') {
        const limit = Number(f.dateRangeDays);
        if (item.daysSinceCreated === null || item.daysSinceCreated > limit) {
          return false;
        }
      }
      if (q) {
        const haystack = [
          item.title,
          item.originalUrl,
          item.normalizedUrl,
          item.domain,
          item.folder,
          item.category,
          (item.tags || []).join(' '),
          item.note,
          item.excerpt
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sortBy = f.sortBy || 'newest';
    filtered.sort(function (a, b) {
      if (sortBy === 'oldest') {
        return (Date.parse(a.createdAt || '') || 0) - (Date.parse(b.createdAt || '') || 0);
      }
      if (sortBy === 'stale_first') {
        const da = a.daysSinceCreated === null ? -1 : a.daysSinceCreated;
        const db = b.daysSinceCreated === null ? -1 : b.daysSinceCreated;
        return db - da;
      }
      if (sortBy === 'title') {
        return String(a.title || '').localeCompare(String(b.title || ''), 'ko');
      }
      // newest default
      return (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0);
    });

    return filtered;
  }

  return {
    DEFAULT_TAXONOMY: DEFAULT_TAXONOMY,
    getDefaultTaxonomy: getDefaultTaxonomy,
    classifyItem: classifyItem,
    enrichItems: enrichItems,
    filterBookmarks: filterBookmarks
  };
});

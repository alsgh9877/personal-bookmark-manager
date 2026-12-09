/**
 * Personal AI OS — Bookmark & Interest Manager
 * Module: 100% Synthetic Raindrop.io-Compatible Sample Datasets (HTML / CSV / JSON)
 * Notice: Purely synthetic data for offline development and testing. No personal data.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PAIOS = root.PAIOS || {};
    root.PAIOS.SampleData = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Official Raindrop.io Netscape Bookmark HTML format (synthetic records)
  const SAMPLE_HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is a synthetic Raindrop.io HTML export for local testing -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks (Synthetic Raindrop.io Export)</TITLE>
<H1>Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1735689600">고고학 / 공간분석</H3>
  <DL><p>
    <DT><A HREF="https://archaeology.example.org/reports/bronze-age-gis-2026?utm_source=newsletter&utm_medium=email" ADD_DATE="1796515200" TAGS="고고학,GIS,청동기,발굴" IMPORTANT="true">한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론</A>
    <DD>지형 음영기복도와 수계 거리 변수를 결합한 공간분석 참고자료
    <DT><A HREF="http://www.museum.example.kr/archive/pottery-typology-guide/" ADD_DATE="1751328000" TAGS="토기,편년,유물">무문토기 편년 체계와 기형 분류 기준 요약</A>
    <DD>장기 미열람 상태 — 다음 문헌 검토 시 확인 필요
    <DT><A HREF="https://heritage.example.org/lidar-survey-korea#overview" ADD_DATE="1796342400" TAGS="LiDAR,고고학,문화유산">산림 지역 고분군 탐지를 위한 항공 LiDAR DEM 전처리 가이드</A>
  </DL><p>
  <DT><H3 ADD_DATE="1735689600">연구 / 문헌관리</H3>
  <DL><p>
    <DT><A HREF="https://arxiv.org/abs/2601.04210?ref=weekly" ADD_DATE="1796601600" TAGS="논문,연구방법론,문헌리뷰">체계적 문헌고찰(Systematic Review)을 위한 메타데이터 표준화</A>
    <DD>Zotero와 로컬 JSON 아카이브 연동 아이디어 참고
    <DT><A HREF="https://scholar.example.org/guides/qualitative-coding" ADD_DATE="1746057600" TAGS="연구,질적연구,코딩">질적 연구 자료의 재현 가능한 코딩 프로토콜</A>
  </DL><p>
  <DT><H3 ADD_DATE="1735689600">개발 / 로컬퍼스트</H3>
  <DL><p>
    <DT><A HREF="https://web.dev/articles/local-first-patterns?utm_campaign=devdigest" ADD_DATE="1796688000" TAGS="개발,로컬퍼스트,아키텍처,웹개발" IMPORTANT="true">서버 없이 동작하는 Local-First 웹 애플리케이션 설계 패턴</A>
    <DD>IndexedDB 및 파일 기반 JSON 스냅샷 전략
    <DT><A HREF="https://developer.mozilla.org/ko/docs/Web/API/FileReader" ADD_DATE="1761955200" TAGS="JavaScript,FileAPI,프론트엔드">MDN Web Docs — FileReader 및 로컬 파일 처리 API</A>
  </DL><p>
</DL><p>`;

  // Official Raindrop.io CSV export format:
  // id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite
  const SAMPLE_CSV = [
    'id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite',
    '1001,"한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론 (중복 수집본)","이메일 뉴스레터와 웹 클리퍼에서 중복 저장됨","QGIS 기반 고고학 공간분석 튜토리얼","https://www.archaeology.example.org/reports/bronze-age-gis-2026/","고고학 / 공간분석","고고학, GIS, 공간분석",2026-12-07T09:15:00.000Z,,,true',
    '1002,"2026 하반기 데이터·프론트엔드 직무 포트폴리오 체크리스트","핵심 프로젝트 3개 구조화 참고","문제 정의부터 테스트 결과까지 제시하는 이력서 및 포트폴리오 가이드","https://career.example.kr/guides/portfolio-checklist-2026?fbclid=IwAR0abc123","취업 / 포트폴리오","취업, 포트폴리오, 이력서",2026-12-06T11:30:00.000Z,,,false',
    '1003,"기술 면접 시스템 설계 질문 정리 (로컬 데이터 파이프라인)","면접 전 복습 필수","오프라인 우선 설계와 스키마 버전 관리 질문 모음","https://jobs.example.com/interview/system-design-notes","취업 / 면접준비","취업, 면접, 시스템설계",2026-06-15T08:00:00.000Z,,,false',
    '1004,"글로벌 인덱스 ETF 자산배분과 리밸런싱 주기 비교","분기별 리밸런싱 세금 영향 확인","주식·채권 비중별 변동성과 장기 수익률 백테스트 요약","https://finance.example.org/etf-rebalancing-study?utm_source=twitter","투자 / 자산배분","투자, ETF, 자산배분, 리밸런싱",2026-12-05T14:20:00.000Z,,,true',
    '1005,"전자공시(DART) 재무제표 핵심 지표 체크리스트","영업현금흐름과 부채비율 기준","초보 투자자를 위한 손익계산서·현금흐름표 읽기","https://dart.example.kr/guide/financial-statements","투자 / 기업분석","투자, 재무제표, 기업분석",2026-04-10T06:45:00.000Z,,,false',
    '1006,"서버 없이 동작하는 Local-First 웹 애플리케이션 설계 패턴","URL 중복 탐지 테스트용 CSV 레코드","브라우저 로컬 스토리지와 JSON 익스포트 패턴","http://www.web.dev/articles/local-first-patterns/#summary","개발 / 아키텍처","로컬퍼스트, 오프라인, JSON",2026-12-08T03:00:00.000Z,,,false',
    '1007,"주말 30분 밀프렙: 고단백 한식 반찬 5가지 레시피","장보기 목록 참고","평일 식단 관리를 위한 저염 반찬 준비 루틴","https://life.example.kr/recipes/korean-meal-prep-5","생활 / 요리","생활, 요리, 레시피, 식단",2026-12-04T19:10:00.000Z,,,false',
    '1008,"수면 위생과 아침 집중력 루틴 정리","장기 미확인 — 주말에 읽기","카페인 컷오프 시간과 조도 조절 기반 수면 개선 가이드","https://health.example.org/sleep-hygiene-routine","생활 / 건강","생활, 건강, 수면, 루틴",2025-11-20T22:00:00.000Z,,,false'
  ].join('\n');

  // Raindrop.io API / Backup style JSON export (synthetic records)
  const SAMPLE_JSON = JSON.stringify(
    {
      source: 'raindrop-synthetic-backup',
      exportedAt: '2026-12-09T09:00:00.000Z',
      items: [
        {
          _id: 2001,
          title: '방사성탄소연대(C14) 보정곡선 IntCal20 실무 적용 노트',
          link: 'https://archaeology.example.org/c14-intcal20-notes',
          collection: { title: '고고학 / 연대측정' },
          tags: ['고고학', '방사성탄소', '연대측정'],
          created: '2026-12-08T10:00:00.000Z',
          note: 'OxCal 모델링 시 시료 맥락 주의사항 정리',
          excerpt: 'IntCal20 보정 곡선과 베이지안 층위 모델링 기초',
          important: true
        },
        {
          _id: 2002,
          title: '오픈소스 정적 웹 모듈을 위한 무의존 테스트 패턴 (Node Test Runner)',
          link: 'https://nodejs.example.org/guides/zero-dep-testing?gclid=test999',
          collection: { title: '개발 / 테스트' },
          tags: ['개발', '테스트', 'JavaScript', 'Node.js'],
          created: '2026-12-09T01:30:00.000Z',
          note: '외부 패키지 없이 node:assert로 단위 테스트 구성',
          excerpt: 'Node.js 내장 테스트 러너를 활용한 빠른 회귀 검증',
          important: false
        },
        {
          _id: 2003,
          title: '학술 논문 인용 그래프 분석과 핵심 선행연구 탐색법',
          link: 'https://research.example.edu/citation-graph-methods',
          collection: { title: '연구 / 논문탐색' },
          tags: ['연구', '논문', '인용분석'],
          created: '2026-07-02T15:00:00.000Z',
          note: '장기 미확인 논문 탐색 가이드',
          excerpt: '초기 문헌 조사 단계에서 핵심 논문을 놓치지 않는 방법',
          important: false
        },
        {
          _id: 2004,
          title: 'ISA·연금저축 계좌 세액공제 및 절세 한도 정리 (2026)',
          link: 'https://finance.example.org/etf-rebalancing-study?utm_medium=social&ref=home',
          collection: { title: '투자 / 절세' },
          tags: ['투자', 'ISA', '연금', '세금'],
          created: '2026-12-06T16:40:00.000Z',
          note: '기존 자산배분 아티클 URL 중복 케이스 테스트용',
          excerpt: '중복 URL 정규화 시 태그 병합 제안 확인용 합성 항목',
          important: false
        },
        {
          _id: 2005,
          title: '경력 기술서 STAR 기법 작성 예시 및 성과 정량화 팁',
          link: 'https://career.example.kr/star-method-examples',
          collection: { title: '취업 / 이력서' },
          tags: ['취업', '이력서', '경력기술서'],
          created: '2026-12-07T13:15:00.000Z',
          note: '프로젝트 수치화 표현 모음',
          excerpt: '상황-과제-행동-결과 구조로 임팩트를 명확히 전달하기',
          important: true
        },
        {
          _id: 2006,
          title: '미니멀 데스크 셋업 및 디지털 파일 정리 주간 루틴',
          link: 'https://life.example.kr/digital-declutter-routine',
          collection: { title: '생활 / 정리' },
          tags: ['생활', '정리', '생산성', '루틴'],
          created: '2026-05-18T12:00:00.000Z',
          note: '매주 일요일 15분 북마크/다운로드 폴더 점검',
          excerpt: '디지털 피로도를 줄이는 로컬 파일 관리 습관',
          important: false
        }
      ]
    },
    null,
    2
  );

  return {
    SAMPLE_HTML: SAMPLE_HTML,
    SAMPLE_CSV: SAMPLE_CSV,
    SAMPLE_JSON: SAMPLE_JSON,
    DEFAULT_REFERENCE_DATE: '2026-12-09T13:00:00.000Z'
  };
});

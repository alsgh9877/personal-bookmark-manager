# 테스트 결과 보고서 (TEST_REPORT)

## 1. 테스트 환경 및 실행 개요

- **실행 일시**: 2026-12-09 (KST)
- **실행 런타임**: Node.js `v18.20.4` (외부 npm 패키지 0개, 내장 `assert`·`fs`·`path` 모듈만 사용)
- **실행 명령**: `node tests/run-tests.js`
- **테스트 데이터**: `samples/` 및 `src/js/sample-data.js` 내 100% 합성 Raindrop.io 호환 데이터셋 (HTML 7건, CSV 8건, JSON 6건 — 총 21건)
- **최종 결과**: **12 / 12 통과 (PASS 100%, FAIL 0)**

## 2. 테스트 케이스별 실행 결과

| ID | 테스트 항목 | 검증 내용 | 결과 | 소요 시간 |
| --- | --- | --- | --- | --- |
| T01 | Raindrop.io Netscape HTML 파싱 | 중첩 `<DL><DT><H3>` 폴더 경로, `ADD_DATE` Unix 타임스탬프 변환, `TAGS`, `IMPORTANT`, `<DD>` 메모 파싱 (7건) | **PASS** | 2ms |
| T02 | Raindrop.io 공식 CSV 파싱 | 11컬럼 헤더 매핑, RFC 4180 따옴표/쉼표 처리, ISO 날짜 및 태그 배열 변환 (8건) | **PASS** | 2ms |
| T03 | Raindrop.io JSON 백업 파싱 | `items[]`, `collection.title`, `tags[]`, `important`, `created` 파싱 (6건) | **PASS** | 0ms |
| T04 | 파일 형식 자동 감지 (`parseAuto`) | `.html`/`.csv`/`.json` 확장자·시그니처 분기 및 미지원 파일 경고 반환 | **PASS** | 1ms |
| T05 | URL 정규화 | `http`→`https`, `www.` 및 기본 포트 제거, `utm_source`/`fbclid` 등 트래킹 파라미터 2개 제거, 쿼리 정렬, `#section` 제거 | **PASS** | 8ms |
| T06 | 비파괴적 URL 중복 탐지 | 21건 원본 레코드 전량 보존, 고유 URL 18건 및 중복 그룹 3개(중복 레코드 3건) 식별, 병합 추천 태그 생성 | **PASS** | 2ms |
| T07 | 6대 관심사 자동 분류 및 사용자 규칙 확장 | `연구·고고학·취업·투자·개발·생활` 전 분류 커버, 사용자 정의 규칙(`원격탐사`) 추가 매칭, 수동 분류 잠금(`categoryLocked`) 검증 | **PASS** | 6ms |
| T08 | 통합 검색 및 다중 필터링 | 키워드(`QGIS`), 고유 URL 필터, 최근 7일 필터, 장기 미확인 필터, 방치일 내림차순 정렬 검증 | **PASS** | 4ms |
| T09 | 미열람 · 장기 미확인 관리 | 90일 vs 180일 기준 장기 미확인 건수 차등 산출, `read` 상태 전환 시 삭제 없이 `isStale=false` 반영 | **PASS** | 5ms |
| T10 | 관심사별 주간 요약 생성 | 기준 기간(`2026-12-02 ~ 2026-12-09`) 집계, 활성 관심사 6개, 주간 신규 10건, 마크다운 리포트 출력 검증 | **PASS** | 3ms |
| T11 | Personal AI OS JSON 내보내기 및 왕복 검증 | `personal-ai-os.bookmarks.v1` 스키마·안전 플래그 검증 및 내보낸 JSON의 무손실 재가져오기(21건·분류 규칙 6개 복원) | **PASS** | 3ms |
| T12 | 보안 · 원칙 정적 감사 | 전체 소스(`index.html`, `src/**`) 대상 `fetch(`, `XMLHttpRequest`, `api.raindrop.io`, 외부 AI API, `Authorization`, 외부 CDN 패턴 0건 확인 | **PASS** | 2ms |

## 3. 합성 데이터 통합 분석 검증 수치

합성 데이터 3종(`raindrop_sample.html` + `raindrop_sample.csv` + `raindrop_sample.json`)을 통합 처리한 실측 결과입니다.

- **총 레코드 수**: 21건 (HTML 7건 + CSV 8건 + JSON 6건)
- **정규화 후 고유 URL 수**: 18건
- **탐지된 중복 그룹**: 3그룹 (중복 레코드 3건, 원본 삭제 0건)
  - `dup_1`: `https://archaeology.example.org/reports/bronze-age-gis-2026` (2건 — HTML `utm_source` 버전 + CSV `www.`/후행슬래시 버전)
  - `dup_2`: `https://web.dev/articles/local-first-patterns` (2건 — HTML `utm_campaign` 버전 + CSV `http://www.`/`#summary` 버전)
  - `dup_3`: `https://finance.example.org/etf-rebalancing-study` (2건 — CSV `utm_source` 버전 + JSON `utm_medium`/`ref` 버전)
- **고유 URL 기준 관심사별 분포**:
  - `고고학`: 4건
  - `연구`: 3건
  - `개발`: 3건
  - `취업`: 3건
  - `생활`: 3건
  - `투자`: 2건
- **미열람 · 장기 미확인 (기준일 `2026-12-09`, 임계값 90일)**:
  - 고유 미열람: 18건
  - 장기 미확인(90일 이상): 8건
- **주간 요약 (`2026-12-02 ~ 2026-12-09`, 7일)**:
  - 주간 신규 수집: 10건
  - 활성 관심사: 6개

## 4. 테스트 중 발견 및 개선 사항

- **T07 사용자 정의 분류 경합 검증**: 기존 `고고학` 폴더(+5)·태그(+12)·제목(+6) 가중치가 높은 항목에 신규 규칙(`원격탐사`)을 추가할 경우, 기존 가중치가 더 높아 `고고학`이 유지되는 결정론적 우선순위 동작을 확인했습니다. 이에 따라 신규 커스텀 항목에 대한 매칭 검증과 수동 분류 잠금(`manualCategory`) 오버라이드 검증을 분리하여 규칙 엔진의 예측 가능성을 확인했습니다.

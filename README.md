# Personal AI OS — 북마크·관심사 관리 모듈

Raindrop.io 등 기존 북마크 서비스에서 내보낸 데이터를 **별도 서버, 유료 API, 외부 AI 모델 호출, 인증정보 없이** 브라우저 로컬 환경에서 안전하게 분석·분류·요약하고, 기존 Personal AI OS가 읽을 수 있는 표준 JSON(`personal-ai-os.bookmarks.v1`)으로 내보내는 독립형 로컬 웹 모듈입니다.

## 핵심 설계 원칙

- **기존 서비스 및 데이터 재사용**: Raindrop.io의 공식 내보내기 파일(HTML·CSV·JSON)을 그대로 재사용합니다.
- **프라이버시 및 읽기 전용 원장**: 실제 개인 북마크나 브라우저 방문 이력에 직접 접근하지 않으며, 개발·검증은 100% 합성 데이터로 수행합니다.
- **무서버·무외부 API·무인증**: `fetch`, `XMLHttpRequest`, 외부 CDN, 유료 API, AI 모델 호출, 로그인/토큰을 전혀 사용하지 않습니다. `index.html`을 브라우저에서 바로 열면(`file://`) 즉시 동작합니다.
- **자동 삭제 및 원장 변경 금지**: 중복 탐지나 장기 미확인 정리 시에도 원본 파일이나 외부 서비스 데이터를 절대 삭제·수정하지 않습니다. 열람 상태와 수동 분류 지정은 브라우저 로컬 뷰(`localStorage`)에만 비파괴적으로 저장됩니다.

## 공식 내보내기 형식 및 라이선스 확인

| 항목 | 확인 내용 | 출처 |
| --- | --- | --- |
| 공식 내보내기 형식 | Raindrop.io는 웹 앱(`Settings → Backups` 또는 컬렉션 `Export`)에서 **HTML**(Netscape Bookmark File Format), **CSV**, **TXT** 내보내기를 공식 지원합니다. | [Export & backup - Raindrop.io Help](https://help.raindrop.io/export) |
| CSV 공식 컬럼 구조 | `id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite` 헤더를 사용하며, 중첩 폴더는 `"상위 / 하위"` 형태로 기록됩니다. | [Raindrop.io Export Guide](https://docs.memrynote.com/user-guide/import) |
| JSON 백업·API 구조 | `{ items: [{ _id, link, title, excerpt, note, tags, created, collection, important }] }` 구조 및 일반 북마크 배열 JSON을 함께 지원합니다. | [Raindrop.io API Export Docs](https://developer.raindrop.io/v1/export) |
| 데이터 소유권 및 약관 | Raindrop.io는 "Your data is yours" 정책으로 사용자 내보내기 파일의 자유로운 이동·활용을 허용합니다. 본 모듈은 API를 호출하지 않는 오프라인 로컬 도구이므로 API 속도 제한이나 서비스 대체 약관에 저촉되지 않습니다. | [Raindrop.io API Terms & Guidelines](https://developer.raindrop.io/terms) |
| 오픈소스 클라이언트 라이선스 | Raindrop.io 공식 웹·데스크톱·모바일 클라이언트(`raindropio/app`, `raindropio/desktop`, `raindropio/highlight` 등)는 **MIT License**로 공개되어 있습니다. 본 모듈 역시 MIT License로 배포됩니다. | [raindropio/app - GitHub](https://github.com/raindropio/app) |

## 주요 기능

1. **멀티 포맷 북마크 가져오기 (HTML · CSV · JSON)**
   - Netscape Bookmark HTML(`<DL><DT><H3>` 중첩 폴더, `HREF`, `ADD_DATE`, `TAGS`, `IMPORTANT`, `<DD>` 메모)
   - Raindrop.io 공식 CSV(RFC 4180 따옴표·쉼표·멀티라인 완벽 파싱 및 일반 CSV 헤더 자동 매핑)
   - Raindrop.io JSON, 일반 북마크 JSON 배열, Personal AI OS 내보내기 JSON(`personal-ai-os.bookmarks.v1`) 재가져오기
   - 다중 파일 드래그 앤 드롭 및 합성 데이터 원클릭 로드 지원
2. **URL 정규화 및 비파괴적 중복 탐지**
   - `http://` → `https://` 스킴 통일, `www.` 제거, 호스트 소문자화, 기본 포트(`:80`, `:443`) 제거
   - 트래킹 파라미터(`utm_*`, `fbclid`, `gclid`, `ref`, `mc_cid`, `igshid`, `si` 등) 제거, 쿼리 파라미터 정렬, 후행 슬래시 및 프래그먼트(`#...`) 정리
   - 원본 레코드를 삭제하지 않고 대표 항목 + 중복 출처 목록 + 병합 추천 태그를 리포트로 제공
3. **규칙 기반 사용자 정의 분류**
   - 기본 6대 관심사 프리셋: **연구**, **고고학**, **취업**, **투자**, **개발**, **생활** (+ 미분류)
   - 폴더(+5), 태그(+4), 도메인(+4), 제목(+3), 메모/요약(+1) 가중치 기반 결정론적 스코어링
   - UI에서 새 사용자 정의 카테고리 추가 및 개별 북마크 수동 분류 재지정 가능
4. **통합 검색 및 다중 필터링**
   - 제목·URL·도메인·폴더·태그·메모 실시간 검색
   - 관심사, 폴더, 태그, 열람 상태, 중복 여부, 등록 기간(최근 7/30/90일), 정렬(최신순·오래된순·방치일순·제목순) 조합 필터
5. **미열람 · 장기 미확인 자료 관리**
   - 기준 일수(30 / 60 / 90 / 180일) 전환 및 장기 미확인 재검토 큐 제공
   - 열람완료 / 재검토 예약 / 미열람 / 로컬 보관 상태 전환 (자동 삭제 기능 없음)
6. **관심사별 주간 요약 및 Personal AI OS JSON 내보내기**
   - 최근 7일 기준 관심사별 신규 수집 건수, 주요 태그 Top 5, 대표 링크, 장기 미확인 재검토 후보 자동 집계
   - 마크다운(`.md`) 복사·다운로드 및 `personal-ai-os.bookmarks.v1` JSON 미리보기·복사·다운로드
7. **모바일 · PC 반응형 인터페이스**
   - 데스크톱 사이드바 레이아웃 + 모바일 상단 가로 탭 및 반응형 카드 그리드, 라이트/다크 테마 전환 지원

## 디렉터리 구조

```text
personal-ai-os-bookmark-module/
├── index.html                  # 무서버 로컬 실행 엔트리포인트
├── LICENSE                     # MIT 라이선스
├── README.md                   # 프로젝트 개요 및 사용법
├── TEST_REPORT.md              # 자동화 테스트 실행 결과 보고서
├── INTEGRATION_GUIDE.md        # 기존 Personal AI OS 통합 가이드
├── samples/                    # 100% 합성 Raindrop.io 내보내기 샘플
│   ├── raindrop_sample.html
│   ├── raindrop_sample.csv
│   └── raindrop_sample.json
├── src/
│   ├── css/
│   │   └── styles.css          # 반응형 UI 스타일시트 (외부 폰트·CDN 없음)
│   └── js/
│       ├── url-normalizer.js   # URL 정규화 및 중복 그룹 탐지 (UMD)
│       ├── parsers.js          # HTML · CSV · JSON 파서 (UMD)
│       ├── classifier.js       # 규칙 기반 분류 및 미열람/장기미확인 분석 (UMD)
│       ├── digest-exporter.js  # 주간 요약 및 Personal AI OS JSON 생성 (UMD)
│       ├── sample-data.js      # 내장 합성 데이터셋 (UMD)
│       └── app.js              # 반응형 UI 컨트롤러 및 로컬 상태 관리
└── tests/
    └── run-tests.js            # 무의존 Node.js 자동화 테스트 스위트 (12개 케이스)
```

## 빠른 시작

### 1) 웹 모듈 바로 실행 (서버 불필요)

1. 압축 해제 후 `index.html`을 Chrome, Edge, Safari, Firefox 등 최신 브라우저로 직접 엽니다.
2. 초기 실행 시 합성 데이터(`HTML + CSV + JSON` 통합 21건)가 자동 로드되어 모든 탭을 즉시 체험할 수 있습니다.
3. 실제 사용 시 Raindrop.io 웹 앱(`Settings → Backups` 또는 컬렉션 `Export`)에서 내보낸 `.html`, `.csv`, `.json` 파일을 **파일 가져오기** 모달에 드래그 앤 드롭하면 로컬에서 분석됩니다.

### 2) 자동화 테스트 실행

Node.js v18 이상 환경에서 외부 패키지 설치(`npm install`) 없이 즉시 실행할 수 있습니다.

```bash
node tests/run-tests.js
```

## 관련 문서

- 테스트 상세 결과: `TEST_REPORT.md`
- 기존 Personal AI OS 연동 및 JSON 스키마 규격: `INTEGRATION_GUIDE.md`

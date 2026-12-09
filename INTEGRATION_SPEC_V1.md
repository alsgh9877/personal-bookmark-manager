# `personal-ai-os.bookmarks.v1` 스키마·연동 규격 및 Raindrop 쓰기 승인 어댑터 설계서

> **범위 경계 안내**: 범용 웹 수집기는 별도의 Gemini Task에서 개발 중이므로 본 모듈에서는 수집 크롤러를 중복 구현하지 않습니다. 본 문서는 **기존 북마크 관리 모듈(`personal-ai-os-bookmark-module`)의 전체 JSON 스키마 규격, 검증 규칙, 외부 수집기용 가져오기 인터페이스**, 그리고 **읽기 전용 API Hub와 분리된 Raindrop 승인 기반 쓰기 어댑터 설계**를 확정합니다.

## 1. `personal-ai-os.bookmarks.v1` 전체 스키마 정의

### 1.1 최상위 구조 (Root Object)

| 필드명 | 타입 | 필수 여부 | 설명 및 제약 |
| --- | --- | --- | --- |
| `schema` | `string` | **필수** | 고정 상수 `"personal-ai-os.bookmarks.v1"` |
| `meta` | `object` | **필수** | 모듈 메타데이터 및 읽기 전용·비파괴 안전 정책 플래그 |
| `stats` | `object` | **필수** | 고유 URL, 중복 그룹, 미열람·장기미확인, 관심사·폴더·태그 집계 |
| `taxonomy` | `array<TaxonomyRule>` | **필수** | 사용자 정의 분류 규칙 배열 (빈 배열 허용, 기본 6대 관심사) |
| `weeklyDigest` | `object` | **필수** | 기준 기간(기본 7일) 관심사별 주간 요약 |
| `duplicateGroups` | `array<DuplicateGroup>` | **필수** | 정규화 URL 기준 비파괴 중복 그룹 리포트 |
| `items` | `array<BookmarkItem>` | **필수** | 정규화·분류·미열람 상태가 반영된 전체 북마크 레코드 |

### 1.2 `meta` 객체

| 필드명 | 타입 | 필수 여부 | 설명 및 제약 |
| --- | --- | --- | --- |
| `module` | `string` | **필수** | `"personal-ai-os-bookmark-manager"` |
| `moduleVersion` | `string` | **필수** | SemVer 문자열 (현재 `"1.0.0"`) |
| `exportedAt` | `string (ISO-8601)` | **필수** | UTC ISO-8601 타임스탬프 (예: `"2026-12-09T13:00:00.000Z"`) |
| `sourceFormats` | `array<string>` | **필수** | 포함된 원본 포맷 목록 (`"html"`, `"csv"`, `"json"`, `"personal-ai-os-json"`) |
| `readOnlyLedgerPolicy` | `boolean` | **필수** | 반드시 `true` (원본 원장 변경 금지) |
| `autoDeleteAllowed` | `boolean` | **필수** | 반드시 `false` (자동 삭제 금지) |
| `externalApiUsed` | `boolean` | **필수** | 로컬 모듈 기본값 `false` |
| `dataNotice` | `string` | 선택 | 데이터셋 출처 안내 (예: `"합성 데이터 (HTML+CSV+JSON)"`) |

### 1.3 `stats` 객체

| 필드명 | 타입 | 필수 여부 | 설명 |
| --- | --- | --- | --- |
| `totalRecords` | `integer (>= 0)` | **필수** | `items.length`와 일치 |
| `uniqueUrlCount` | `integer (>= 0)` | **필수** | `isDuplicate === false`인 항목 수 |
| `duplicateGroupCount` | `integer (>= 0)` | **필수** | `duplicateGroups.length`와 일치 |
| `duplicateRecordCount` | `integer (>= 0)` | **필수** | `isDuplicate === true`인 항목 수 (`totalRecords - uniqueUrlCount`) |
| `unreadCount` | `integer (>= 0)` | **필수** | 고유 항목 중 `isUnread === true` 건수 |
| `staleCount` | `integer (>= 0)` | **필수** | 고유 항목 중 `isStale === true` 건수 |
| `categoryCounts` | `Record<string, integer>` | **필수** | 관심사별 고유 북마크 수 |
| `folderCounts` | `Record<string, integer>` | 선택 | 폴더 경로별 고유 북마크 수 |
| `topTags` | `array<{ name: string, count: integer }>` | 선택 | 빈도 내림차순 상위 태그 (최대 20개) |

### 1.4 `taxonomy[]` (`TaxonomyRule`)

| 필드명 | 타입 | 필수 여부 | 설명 |
| --- | --- | --- | --- |
| `id` | `string` | **필수** | 고유 규칙 ID (예: `"archaeology"`, `"custom_..."`) |
| `name` | `string` | **필수** | 표시 분류명 (예: `"연구"`, `"고고학"`, `"취업"`, `"투자"`, `"개발"`, `"생활"`) |
| `color` | `string (Hex)` | 선택 | `#RRGGBB` 배지 색상 |
| `description` | `string` | 선택 | 분류 설명 |
| `keywords` | `array<string>` | **필수** | 태그(+4)·제목(+3)·메모(+1) 매칭 키워드 |
| `folders` | `array<string>` | **필수** | 폴더(+5) 매칭 패턴 |
| `domains` | `array<string>` | **필수** | 도메인(+4) 매칭 패턴 |

### 1.5 `items[]` (`BookmarkItem`)

| 필드명 | 타입 | 필수 여부 | 설명 및 제약 |
| --- | --- | --- | --- |
| `id` | `string` | **필수** | 스냅샷 내 고유 식별자 (결정론적 해시 또는 원본 ID 접두사) |
| `title` | `string` | **필수** | 북마크 제목 (비어 있을 경우 URL 폴백) |
| `originalUrl` | `string (URI)` | **필수** | 원본 URL 원형 보존 |
| `normalizedUrl` | `string (URI)` | **필수** | 프로토콜·`www.`·트래킹 파라미터·프래그먼트 정규화 URL |
| `domain` | `string` | 선택 | 소문자 호스트명 (`www.` 제거) |
| `folder` | `string` | **필수** | 계층 폴더 경로 (`"상위 / 하위"`, 기본 `"Unsorted"`) |
| `tags` | `array<string>` | **필수** | 중복 제거·`#` 제거된 태그 배열 |
| `category` | `string` | **필수** | 최종 분류명 (`taxonomy[].name` 또는 `"미분류"`) |
| `categoryId` | `string` | **필수** | 매칭된 규칙 ID (`"uncategorized"` 포함) |
| `categoryLocked` | `boolean` | **필수** | 사용자가 수동으로 분류를 고정했는지 여부 |
| `classificationScore` | `number (>= 0)` | 선택 | 규칙 스코어링 합산 점수 (수동 고정 시 `100`) |
| `matchedSignals` | `array<string>` | 선택 | 매칭 근거 토큰 (최대 6개, 예: `"folder:고고학"`, `"tag:GIS"`) |
| `createdAt` | `string (ISO-8601) \| null` | **필수** | 등록일시 (알 수 없으면 `null`) |
| `readStatus` | `enum` | **필수** | `"unread"` \| `"read"` \| `"review_later"` \| `"archived_local"` |
| `daysSinceCreated` | `integer \| null` | 선택 | 기준 시각 대비 경과 일수 |
| `isUnread` | `boolean` | **필수** | `readStatus`가 `"unread"` 또는 `"review_later"`이면 `true` |
| `isStale` | `boolean` | **필수** | `isUnread && daysSinceCreated >= staleThresholdDays` |
| `favorite` | `boolean` | 선택 | 중요/즐겨찾기 여부 (기본 `false`) |
| `note` | `string` | 선택 | 사용자 메모 (기본 `""`) |
| `excerpt` | `string` | 선택 | 페이지 발췌문/요약 (기본 `""`) |
| `isDuplicate` | `boolean` | **필수** | 중복 그룹의 보조 레코드 여부 (대표 항목은 `false`) |
| `duplicateOf` | `string \| null` | **필수** | `isDuplicate === true`일 때 대표 항목의 `id`, 아니면 `null` |
| `duplicateGroupId` | `string \| null` | **필수** | 소속 중복 그룹 ID (`"dup_1"` 등), 단독 항목이면 `null` |
| `provenance` | `object` | **필수** | `{ sourceFormat: string, sourceName: string, importedRow?: integer }` |

### 1.6 `weeklyDigest` & `duplicateGroups[]`

- **`weeklyDigest`**: `generatedAt` (필수), `period: { start, end, windowDays }` (필수), `summary: { totalUniqueBookmarks, weeklyAddedCount, totalUnreadCount, totalStaleCount, staleThresholdDays, activeInterestCount }` (필수), `byInterest[]` (필수: `category`, `categoryColor`, `totalCount`, `weeklyAddedCount`, `unreadCount`, `staleCount`, `topTags[]`, `recentHighlights[]`, `staleReviewCandidates[]`).
- **`duplicateGroups[]`**: `groupId` (필수), `normalizedUrl` (필수), `primaryId` (필수), `primaryTitle` (필수), `count` (필수, `>= 2`), `mergedTags[]` (필수), `members[]` (필수: `{ id, title, originalUrl, folder, createdAt, sourceFormat }`).

## 2. 실제 모듈 생성 JSON 예제 (`personal-ai-os.bookmarks.v1`)

아래 예제는 `src/js/digest-exporter.js`가 합성 데이터셋에서 실제로 생성한 출력의 핵심 구조입니다.

```json
{
  "schema": "personal-ai-os.bookmarks.v1",
  "meta": {
    "module": "personal-ai-os-bookmark-manager",
    "moduleVersion": "1.0.0",
    "exportedAt": "2026-12-09T13:00:00.000Z",
    "sourceFormats": ["html", "csv", "json"],
    "readOnlyLedgerPolicy": true,
    "autoDeleteAllowed": false,
    "externalApiUsed": false,
    "dataNotice": "합성 데이터 (HTML+CSV+JSON)"
  },
  "stats": {
    "totalRecords": 21,
    "uniqueUrlCount": 18,
    "duplicateGroupCount": 3,
    "duplicateRecordCount": 3,
    "unreadCount": 18,
    "staleCount": 8,
    "categoryCounts": {
      "고고학": 4,
      "연구": 3,
      "개발": 3,
      "취업": 3,
      "투자": 2,
      "생활": 3
    },
    "topTags": [
      { "name": "고고학", "count": 3 },
      { "name": "생활", "count": 3 },
      { "name": "취업", "count": 3 }
    ]
  },
  "taxonomy": [
    {
      "id": "archaeology",
      "name": "고고학",
      "color": "#b45309",
      "description": "발굴 보고서, 유적, 유물, GIS 공간분석, 문화유산",
      "keywords": ["고고학", "발굴", "유적", "청동기", "gis", "qgis", "lidar"],
      "folders": ["고고학", "발굴", "문화유산", "archaeology"],
      "domains": ["museum.go.kr", "khs.go.kr", "nrich.go.kr", "archaeology.org"]
    }
  ],
  "weeklyDigest": {
    "generatedAt": "2026-12-09T13:00:00.000Z",
    "period": { "start": "2026-12-02", "end": "2026-12-09", "windowDays": 7 },
    "summary": {
      "totalUniqueBookmarks": 18,
      "weeklyAddedCount": 10,
      "totalUnreadCount": 18,
      "totalStaleCount": 8,
      "staleThresholdDays": 90,
      "activeInterestCount": 6
    },
    "byInterest": [
      {
        "category": "고고학",
        "categoryColor": "#b45309",
        "totalCount": 4,
        "weeklyAddedCount": 3,
        "unreadCount": 4,
        "staleCount": 1,
        "topTags": [{ "name": "고고학", "count": 3 }],
        "recentHighlights": [
          {
            "id": "html_1e7zlw",
            "title": "한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론",
            "url": "https://archaeology.example.org/reports/bronze-age-gis-2026",
            "folder": "고고학 / 공간분석",
            "tags": ["고고학", "GIS", "청동기", "발굴"],
            "createdAt": "2026-12-06T00:00:00.000Z",
            "readStatus": "unread"
          }
        ],
        "staleReviewCandidates": [
          {
            "id": "html_vnbe4d",
            "title": "무문토기 편년 체계와 기형 분류 기준 요약",
            "normalizedUrl": "https://museum.example.kr/archive/pottery-typology-guide",
            "daysSinceCreated": 526,
            "createdAt": "2025-07-01T00:00:00.000Z"
          }
        ]
      }
    ]
  },
  "duplicateGroups": [
    {
      "groupId": "dup_1",
      "normalizedUrl": "https://archaeology.example.org/reports/bronze-age-gis-2026",
      "primaryId": "html_1e7zlw",
      "primaryTitle": "한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론",
      "count": 2,
      "mergedTags": ["고고학", "GIS", "청동기", "발굴", "공간분석"],
      "members": [
        {
          "id": "html_1e7zlw",
          "title": "한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론",
          "originalUrl": "https://archaeology.example.org/reports/bronze-age-gis-2026?utm_source=newsletter&utm_medium=email",
          "folder": "고고학 / 공간분석",
          "createdAt": "2026-12-06T00:00:00.000Z",
          "sourceFormat": "html"
        },
        {
          "id": "csv_1001",
          "title": "한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론 (중복 수집본)",
          "originalUrl": "https://www.archaeology.example.org/reports/bronze-age-gis-2026/",
          "folder": "고고학 / 공간분석",
          "createdAt": "2026-12-07T09:15:00.000Z",
          "sourceFormat": "csv"
        }
      ]
    }
  ],
  "items": [
    {
      "id": "html_1e7zlw",
      "title": "한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론",
      "originalUrl": "https://archaeology.example.org/reports/bronze-age-gis-2026?utm_source=newsletter&utm_medium=email",
      "normalizedUrl": "https://archaeology.example.org/reports/bronze-age-gis-2026",
      "domain": "archaeology.example.org",
      "folder": "고고학 / 공간분석",
      "tags": ["고고학", "GIS", "청동기", "발굴"],
      "category": "고고학",
      "categoryId": "archaeology",
      "categoryLocked": false,
      "classificationScore": 30,
      "matchedSignals": ["folder:고고학", "tag:고고학", "tag:발굴", "tag:청동기", "title:청동기", "tag:gis"],
      "createdAt": "2026-12-06T00:00:00.000Z",
      "readStatus": "unread",
      "daysSinceCreated": 3,
      "isUnread": true,
      "isStale": false,
      "favorite": true,
      "note": "지형 음영기복도와 수계 거리 변수를 결합한 공간분석 참고자료",
      "excerpt": "",
      "isDuplicate": false,
      "duplicateOf": null,
      "duplicateGroupId": "dup_1",
      "provenance": {
        "sourceFormat": "html",
        "sourceName": "raindrop_sample.html",
        "importedRow": 1
      }
    }
  ]
}
```

## 3. 검증 규칙 (Validation Rules)

외부 수집기나 Personal AI OS 코어가 `personal-ai-os.bookmarks.v1` JSON을 소비하거나 생성할 때 반드시 통과해야 하는 규칙입니다.

1. **스키마 및 정책 불변식**
   - `schema === "personal-ai-os.bookmarks.v1"` 필수.
   - `meta.readOnlyLedgerPolicy === true` 및 `meta.autoDeleteAllowed === false` 필수.
2. **식별자 및 URL 무결성**
   - 모든 `items[].id`는 비어 있지 않은 고유 문자열이어야 합니다.
   - `originalUrl`은 유효한 `http://` 또는 `https://` URI여야 합니다(공백 또는 `javascript:` 스킴 거부).
   - `normalizedUrl`은 소문자 호스트, `www.` 제거, 트래킹 파라미터(`utm_*`, `fbclid`, `gclid`, `ref`, `igshid`, `si` 등) 제거, 쿼리 키 알파벳 정렬, 프래그먼트(`#...`) 제거 규칙을 만족해야 합니다.
3. **중복 참조 무결성**
   - `isDuplicate === true`인 항목은 반드시 `duplicateOf !== null`이며, 해당 `duplicateOf` ID는 동일 배열 내 `isDuplicate === false` 항목으로 존재해야 합니다.
   - `duplicateGroups[].count`는 `members.length`와 같고 항상 `>= 2`여야 합니다.
4. **열람 상태 및 날짜 정합성**
   - `readStatus`는 `"unread" | "read" | "review_later" | "archived_local"` 중 하나여야 합니다.
   - `createdAt`은 `null` 또는 유효한 ISO-8601 문자열이어야 합니다.
   - `isUnread`는 `readStatus === "unread" || readStatus === "review_later"`와 논리적으로 일치해야 하며, `isStale === true`이면 반드시 `isUnread === true`여야 합니다.
5. **집계 정합성**
   - `stats.totalRecords === items.length`
   - `stats.uniqueUrlCount + stats.duplicateRecordCount === stats.totalRecords`
   - `stats.duplicateGroupCount === duplicateGroups.length`

## 4. 외부 범용 웹 수집기용 가져오기 인터페이스 (External Collector Import Contract)

별도 Gemini Task에서 개발 중인 범용 웹 수집기는 본 북마크 모듈을 수정하지 않고 아래 **최소 입력 JSON 규격(Minimal Collector Envelope)**을 생성해 넘기기만 하면, 본 모듈의 `Parsers.parseJson()`과 UI 드래그 앤 드롭(`기존 목록에 병합` 모드)에서 즉시 정규화·중복 탐지·관심사 분류·주간 요약까지 자동 처리됩니다.

### 4.1 최소 입력 JSON 계약 (Collector → Bookmark Module)

```json
{
  "source": "external-web-collector",
  "collectedAt": "2026-12-09T14:00:00.000Z",
  "items": [
    {
      "id": "collector_20261209_001",
      "url": "https://example.org/article?utm_source=rss",
      "title": "수집된 웹 문서 제목",
      "folder": "수집함 / 자동수집",
      "tags": ["고고학", "GIS"],
      "created": "2026-12-09T13:55:00.000Z",
      "excerpt": "수집기가 추출한 본문 요약",
      "note": "수집 규칙 또는 출처 메모",
      "favorite": false
    }
  ]
}
```

### 4.2 필드 매핑 및 호환 규칙

- **필수 필드**: `items[]` 내 `url` (또는 `originalUrl` / `link` / `href`). URL이 비어 있는 레코드는 오류를 던지지 않고 경고(`warnings[]`)에 기록 후 안전하게 건너뜁니다.
- **선택 필드 기본값**:
  - `title` 누락 시 → `url`로 자동 폴백
  - `folder` 누락 시 → `"Unsorted"`
  - `tags` → 문자열 배열 또는 쉼표 구분 문자열 모두 허용
  - `created` / `createdAt` → ISO-8601 또는 Unix Epoch(10/13자리) 자동 변환
  - `readStatus` 누락 시 → `"unread"`
- **프로그래밍 호출 인터페이스 (Node.js / Browser UMD)**:
  ```javascript
  const parsed = Parsers.parseJson(collectorJsonString, 'collector-batch.json');
  const deduped = UrlNormalizer.detectDuplicates(existingItems.concat(parsed.items));
  const enriched = Classifier.enrichItems(deduped.items, taxonomy, { staleThresholdDays: 90 });
  const snapshot = DigestExporter.buildPersonalAiOsExport({
    items: enriched,
    duplicateGroups: deduped.duplicateGroups,
    taxonomy
  });
  ```

## 5. Raindrop 쓰기 기능 분리 및 승인 게이트 기반 독립 어댑터 설계

향후 외부 수집기나 Personal AI OS가 Raindrop.io에 새 북마크·태그를 반영해야 할 경우에도, **읽기 전용 API Hub 및 로컬 북마크 모듈에는 절대 쓰기 권한이나 토큰을 넣지 않고**, 아래와 같이 완전히 분리된 독립 어댑터(`raindrop-write-adapter`)로 설계합니다.

### 5.1 책임 및 권한 분리 아키텍처

```text
[읽기 전용 영역 — No Write Scope, No Auth Token]
  ├─ Local Bookmark Module (index.html / personal-ai-os.bookmarks.v1)
  └─ Read-Only API Hub (조회·스냅샷 인덱싱 전용, GET 전용 또는 로컬 파일만 읽기)
          │
          │  (1) WriteProposal JSON 전달 (단방향)
          ▼
[독립 쓰기 어댑터 — raindrop-write-adapter (별도 프로세스/권한 격리)]
  ├─ Step 1. Schema & Policy Validator (삭제/덮어쓰기 명령 즉시 거부)
  ├─ Step 2. Dry-Run Diff Generator (기존 Raindrop 상태 대비 신규/중복/태그 추가 Diff 산출)
  ├─ Step 3. Human Approval Gate (사용자 명시 승인 + 단회성 승인 토큰·만료시간 검증)
  ├─ Step 4. Idempotent Executor (승인된 항목만 제한적 POST/PUT 실행, Rate-Limit 준수)
  └─ Step 5. Append-Only Audit Log (요청자·Diff·승인시각·응답코드 기록)
```

### 5.2 허용 연산 vs 영구 차단 연산

| 연산 유형 | 허용 여부 | 승인 게이트 | 비고 |
| --- | --- | --- | --- |
| `CREATE_BOOKMARK` | 조건부 허용 | **필수** | 정규화 URL 중복 검사 후 신규 항목만 생성 (`POST /rest/v1/raindrop`) |
| `APPEND_TAGS` | 조건부 허용 | **필수** | 기존 태그를 유지한 채 새 태그만 추가(합집합) |
| `APPEND_NOTE` | 조건부 허용 | **필수** | 기존 메모를 덮어쓰지 않고 타임스탬프와 함께 하단 추가 |
| `DELETE_BOOKMARK` / `BULK_DELETE` | **영구 금지** | 차단 | 어댑터 코드 레벨에서 메서드 미구현 및 요청 거부 |
| `OVERWRITE_COLLECTION` / `PURGE_TAGS` | **영구 금지** | 차단 | 비파괴 원칙 위반으로 영구 차단 |

### 5.3 승인 게이트 상태 머신 및 페이로드 계약

1. **초안 생성 (`PROPOSED`)**: 호출 측이 `proposalId`, `idempotencyKey`, `operations[]`를 어댑터에 전달합니다.
2. **사전 검증 및 Diff 산출 (`DRY_RUN_READY`)**: 어댑터는 실제 쓰기를 수행하지 않고 `dryRunDiff`를 반환합니다(신규 생성 예정 건수, 이미 존재해 건너뛸 중복 URL 건수, 추가될 태그 목록).
3. **사용자 명시 승인 (`APPROVED`)**: 사용자가 Diff를 검토하고 UI/CLI에서 명시적으로 승인하면 5분 유효 기간의 단회성 `approvalToken`과 `diffHash`를 발급합니다.
4. **실행 (`EXECUTED`) 또는 거절 (`REJECTED`)**: 어댑터는 `approvalToken`과 `diffHash` 일치 여부를 재검증한 뒤 승인된 연산만 실행하고, 모든 결과를 로컬 감사 로그(`audit/raindrop-write-log.jsonl`)에 기록합니다. 토큰 만료, Diff 불일치, 승인 누락 시 어떤 네트워크 쓰기도 실행하지 않습니다.

```json
{
  "schema": "personal-ai-os.raindrop-write-proposal.v1",
  "proposalId": "prop_20261209_01",
  "idempotencyKey": "sha256:...",
  "dryRun": true,
  "policy": {
    "allowDelete": false,
    "allowOverwrite": false,
    "maxBatchSize": 25
  },
  "operations": [
    {
      "op": "CREATE_BOOKMARK",
      "normalizedUrl": "https://archaeology.example.org/c14-intcal20-notes",
      "title": "방사성탄소연대(C14) 보정곡선 IntCal20 실무 적용 노트",
      "targetCollectionName": "고고학 / 연대측정",
      "tagsToAppend": ["고고학", "방사성탄소"]
    }
  ],
  "approvalGate": {
    "status": "AWAITING_HUMAN_APPROVAL",
    "diffHash": "sha256:...",
    "expiresAt": "2026-12-09T14:15:00.000Z",
    "approvalToken": null
  }
}
```

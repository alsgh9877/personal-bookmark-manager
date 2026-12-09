# 기존 Personal AI OS 통합 가이드 (INTEGRATION_GUIDE)

본 문서는 **북마크·관심사 관리 모듈**이 생성하는 JSON 스냅샷(`personal-ai-os.bookmarks.v1`)을 기존 Personal AI OS 워크플로, 대시보드, 주간 브리핑 파이프라인에 안전하게 연동하는 방법을 안내합니다.

## 1. 연동 아키텍처 (Read-Only Snapshot Contract)

```text
[Raindrop.io / Browser Export]
   │  (사용자가 수동 내보낸 .html / .csv / .json)
   ▼
[로컬 북마크·관심사 관리 모듈 (index.html)]
   │  - URL 정규화 & 비파괴적 중복 탐지
   │  - 사용자 정의 관심사 분류 (연구·고고학·취업·투자·개발·생활 등)
   │  - 미열람·장기 미확인 큐 & 주간 요약 생성
   ▼  (수동 내보내기: personal-ai-os-bookmarks-YYYY-MM-DD.json)
[기존 Personal AI OS]
   ├─ 주간 브리핑 엔진: weeklyDigest.byInterest 소비
   ├─ 지식 그래프/검색 인덱스: items[] (isDuplicate === false 기준) 인덱싱
   └─ 회고·리마인드 모듈: items[] 중 isStale === true 항목 추천
```

- **단방향 읽기 전용 계약**: 본 모듈은 기존 Personal AI OS의 원장이나 Raindrop.io 서버에 쓰기/삭제 요청을 보내지 않습니다. Personal AI OS 측에서도 내보낸 JSON 파일을 **읽기 전용 입력 스냅샷**으로 취급하는 것을 권장합니다.

## 2. 내보내기 JSON 스키마 규격 (`personal-ai-os.bookmarks.v1`)

### 최상위 구조

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `schema` | `string` | 고정 스키마 식별자 `"personal-ai-os.bookmarks.v1"` |
| `meta` | `object` | 모듈 버전, 내보내기 시각(`exportedAt`), 원본 포맷 목록, 안전 정책 플래그(`readOnlyLedgerPolicy`, `autoDeleteAllowed`, `externalApiUsed`) |
| `stats` | `object` | 전체 레코드 수, 고유 URL 수, 중복 그룹 수, 미열람/장기미확인 수, 관심사별·폴더별 집계, 상위 태그 Top 20 |
| `taxonomy` | `array` | 사용자 정의 분류 규칙 배열 (`id`, `name`, `color`, `keywords`, `folders`, `domains`) |
| `weeklyDigest` | `object` | 최근 7일 기준 주간 요약 (`period`, `summary`, `byInterest[]`) |
| `duplicateGroups` | `array` | 정규화 URL 기준 중복 그룹 리포트 (`groupId`, `normalizedUrl`, `primaryId`, `mergedTags`, `members[]`) |
| `items` | `array` | 정규화·분류·미열람 메타데이터가 부착된 전체 북마크 레코드 배열 |

### `items[]` 개별 레코드 주요 필드

```json
{
  "id": "html_1a2b3c",
  "title": "한반도 청동기 취락의 QGIS 가시권 및 입지 분석 방법론",
  "originalUrl": "https://archaeology.example.org/reports/bronze-age-gis-2026?utm_source=newsletter&utm_medium=email",
  "normalizedUrl": "https://archaeology.example.org/reports/bronze-age-gis-2026",
  "domain": "archaeology.example.org",
  "folder": "고고학 / 공간분석",
  "tags": ["고고학", "GIS", "청동기", "발굴"],
  "category": "고고학",
  "categoryId": "archaeology",
  "categoryLocked": false,
  "classificationScore": 25,
  "matchedSignals": ["folder:고고학", "tag:고고학", "title:청동기"],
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
```

## 3. 기존 Personal AI OS 연동 예제

### A. JavaScript / Node.js 기반 Personal AI OS 로더

```javascript
const fs = require('fs');

function loadBookmarkSnapshot(jsonPath) {
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  if (data.schema !== 'personal-ai-os.bookmarks.v1') {
    throw new Error(`Unsupported bookmark schema: ${data.schema}`);
  }

  // 중복본을 제외한 고유 북마크만 추출
  const uniqueItems = data.items.filter((item) => !item.isDuplicate);

  // 장기 미확인(90일+) 재검토 대상 추출
  const staleQueue = uniqueItems
    .filter((item) => item.isStale)
    .sort((a, b) => (b.daysSinceCreated || 0) - (a.daysSinceCreated || 0));

  return {
    exportedAt: data.meta.exportedAt,
    stats: data.stats,
    weeklyDigest: data.weeklyDigest,
    uniqueItems,
    staleQueue
  };
}
```

### B. Python 기반 Personal AI OS 주간 브리핑 수집기

```python
import json
from pathlib import Path

def load_weekly_interest_brief(snapshot_path: str) -> dict:
    payload = json.loads(Path(snapshot_path).read_text(encoding="utf-8"))
    assert payload.get("schema") == "personal-ai-os.bookmarks.v1"

    digest = payload["weeklyDigest"]
    return {
        "period": digest["period"],
        "weekly_added": digest["summary"]["weeklyAddedCount"],
        "stale_count": digest["summary"]["totalStaleCount"],
        "interests": [
            {
                "category": g["category"],
                "added": g["weeklyAddedCount"],
                "unread": g["unreadCount"],
                "top_tags": [t["name"] for t in g["topTags"]],
                "highlights": [h["title"] for h in g["recentHighlights"]],
            }
            for g in digest["byInterest"]
        ],
    }
```

### C. 웹 기반 Personal AI OS 대시보드 임베드

- `index.html`은 외부 서버 없이 독립 실행되므로, 기존 로컬 Personal AI OS 대시보드에서 `<iframe src="./modules/bookmark-manager/index.html">` 또는 로컬 파일 링크로 바로 연결할 수 있습니다.
- 핵심 로직(`src/js/url-normalizer.js`, `parsers.js`, `classifier.js`, `digest-exporter.js`)은 UMD 모듈로 작성되어 브라우저 전역(`window.PAIOS`)과 Node.js(`require(...)`) 양쪽에서 동일하게 재사용할 수 있습니다.

## 4. 권장 운영 워크플로

1. **주 1회 수동 내보내기**: Raindrop.io 웹 앱(`Settings → Backups` 또는 컬렉션 `Export`)에서 HTML 또는 CSV 백업 파일을 로컬 폴더에 내려받습니다.
2. **로컬 모듈 분석**: `index.html`에 파일을 드래그 앤 드롭하여 중복 URL과 장기 미확인 자료를 확인하고, 필요한 경우 로컬 뷰에서 열람 상태를 표시합니다.
3. **Personal AI OS 스냅샷 갱신**: **Personal AI OS JSON 내보내기** 버튼으로 `personal-ai-os-bookmarks-YYYY-MM-DD.json`을 저장하여 Personal AI OS의 지정 데이터 폴더(예: `data/snapshots/bookmarks/`)에 배치합니다.
4. **재가져오기(연속성 유지)**: 다음 주에 기존 내보내기 JSON을 먼저 불러온 뒤 새 백업을 `기존 목록에 병합` 모드로 가져오면 사용자 정의 분류 규칙(`taxonomy`)과 수동 분류·열람 상태를 그대로 이어갈 수 있습니다.

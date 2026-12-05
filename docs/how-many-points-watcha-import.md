# 너는몇점? — 왓챠피디아 평점 가져오기

## 결론

| 방법 | 가능 여부 | 비고 |
|------|-----------|------|
| 왓챠피디아 **공식 Export API** | ❌ 없음 | 개발자용 데이터보내기 미제공 |
| **브라우저 스크립트 → CSV** | ✅ (비공식) | 로그인·전체공개 프로필 필요, API 변경 시 스크립트 수정 필요 |
| 포털 **너는몇점?** CSV 가져오기 | ✅ | `watchapedia-export` 형식 (영화·시리즈·책·웹툰) 지원 |

포털의 v2 스크립트(`watchapedia_export_v2.js`)는 영화·시리즈에 더해 **책·웹툰 평점과 리뷰까지** 수집합니다.

## 권장 절차 (watchapedia-export)

### 준비

1. Chrome으로 [pedia.watcha.com](https://pedia.watcha.com) 로그인
2. 프로필 공개 범위를 **전체 공개**로 설정

### Console 노란 경고 (`allow pasting`)

Chrome·Edge가 **콘솔 붙여넣기를 막을 때** 나오는 정상 안내입니다. 오류가 아닙니다.

- **Console에 붙여넣을 때:** 입력줄에 `allow pasting` 을 **손으로** 입력(따옴표 없음) → Enter → 그다음 `Ctrl+V`
- **번거로우면:** 아래 Snippets 방법 사용 → `allow pasting` **불필요**

### 방법 A — Snippets (추천)

1. 포털 **가져오기** → **스크립트 복사**
2. 왓챠 탭 `F12` → **Sources(소스)** → 왼쪽 **Snippets** → **+ New snippet**
3. 편집 칸에 `Ctrl+V` → `Ctrl+S` 저장
4. 스니펫 우클릭 **Run** (또는 `Ctrl+Enter`)
5. `{아이디}-watcha.csv` 다운로드

### 방법 B — Console

1. 스크립트 복사 후 `F12` → **Console**
2. `allow pasting` 입력 → Enter
3. `Ctrl+V` → Enter

`Images loaded lazily…` 는 무시해도 됩니다.

### 방법 B — 주소창

1. 주소창에 `javascript:` 입력 (콜론까지, **Enter는 아직 누르지 않음**)
2. [스크립트 원문](https://raw.githubusercontent.com/erinyskim/watchapedia-export/main/watchapedia_export.js)을 `javascript:` **바로 뒤**에 붙여넣기
3. Enter → CSV 다운로드  
   (차단 메시지가 나오면 방법 A 사용)

### 포털에 넣기

5. 다운로드된 `{username}-watcha.csv` 를 **너는몇점? → 가져오기 → 왓챠 CSV 가져오기** 에 업로드

### CSV 컬럼 (스크립트 기준)

`ID, URL, Title, Type, Year, Directors, WatchedAt, Rating, Review, Spoiler`

- **Type:** `MOVIE` → 영화, `TV` → 시리즈, `BOOK` → 책, `WEBTOON` → 웹툰
- **Rating:** 스크립트에서 왓챠 10점 척도를 5점 만점으로 변환한 값

## 포털 앱 동작

- CSV와 평점 JSON 모두 **안전 병합**하며 전체 교체는 지원하지 않습니다. **취소는 아무것도 저장하지 않습니다.**
- 작품은 **source + externalId**로 식별합니다. 같은 제목이어도 출처나 외부 ID가 다르면 새 항목입니다. 같은 파일 안의 반복 ID는 첫 번째 행만 사용합니다.
- 기본값은 중복 작품의 기존 평점·리뷰·날짜·포스터 등 전체 정보 유지입니다. 미리보기에서 **덮어쓰기**를 직접 선택했을 때만 파일 값으로 변경합니다. 이때 빈 평점·리뷰도 반영됩니다.
- 파일 선택 → 신규·중복·차이 있음·변경 예정·파일 내 반복·최종 총건수 미리보기 → **백업 저장** → **확인 후 병합** 순서입니다.
- 백업은 현재 전체 데이터와 revision을 JSON으로 만들어 Supabase의 별도 `how-many-points-backups` namespace에 먼저 저장합니다. 백업 저장에 실패하면 병합할 수 없습니다.
- 파일 저장 API를 지원하는 브라우저는 쓰기 및 닫기 완료까지 기다립니다. 일반 다운로드 방식은 완료를 감지할 수 없으므로 다운로드 폴더에서 JSON 파일을 확인했다는 체크가 필요합니다.
- CSV 파서는 UTF-8 BOM, 쉼표, 이중 따옴표, 여러 줄 리뷰를 지원하며 잘못된 열 수나 닫히지 않은 따옴표는 저장 전에 거부합니다.
- 원본 링크는 `sourceUrl`에 보관 (편집 화면에서 왓챠피디아 링크)

저장 구조·오류 복구·배포 전 확인은 [안전 병합 운영 안내](how-many-points-safe-import.md)를 참고하세요.

## `403 Forbidden` — 전체 공개·내 평가 페이지인데도

2026-12 이전 스크립트는 왓챠가 더 이상 받지 않는 **구 헤더**(`x-watcha-client: watcha-WebApp`)를 써서 `403 Forbidden`(`not_allowed_client`)이 났습니다. 포털/스크립트 버그가 아니라 왓챠 쪽 클라이언트 검사였습니다.

**현재 배포본**(`watchapedia_export_v2.js`)은 왓챠피디아 웹앱이 실제로 쓰는 헤더를 씁니다.

```
accept: application/vnd.frograms+json;version=2.1.0
x-frograms-app-code: Galaxy
x-frograms-client: Galaxy-Web-App
x-frograms-client-version: 2.1.0
x-frograms-version: 2.1.0
x-frograms-galaxy-language: ko
x-frograms-galaxy-region: KR
```

- 요청은 `https://api-pedia.watcha.com/api/users/{아이디}/contents/{movies|tv_seasons|books|webtoons}/{ratings|comments}` 에 30건씩 페이지를 넘기며 보냅니다. 프로필이 전체 공개면 **로그인 토큰 없이** 읽힙니다.
- 연속 호출 시 `429 too_many_requests`가 오므로 **요청 사이 1.2초 간격**을 두고, 429·5xx면 5초→15초→45초→135초 쉬었다 다시 시도합니다 (간격은 최대 4초까지 자동으로 늘어납니다).
- 전체 2,000건 남짓이면 **2~3분** 걸립니다.
- 그래도 API가 403이면: **화면에 로드된 평가 카드만** 수집합니다 (평가 목록 **끝까지 스크롤** 후 실행·대기). 그마저 비면 **너는몇점?** 에 수동 입력입니다.

v1 (구 스크립트, `/how-many-points/assets/watchapedia_export.js`)은 구 헤더 그대로라 지금은 403이 납니다. v2를 쓰세요.

## 한계·주의

- 스크립트는 Watcha **내부 API**를 호출하므로 서비스 업데이트 시 **동작이 끊길 수 있음**
- 본 날짜(`WatchedAt`)는 리뷰(코멘트)가 있는 경우에만 채워지는 경우가 많음
- 포털은 왓챠에 로그인하지 않으며, **사용자 PC에서 받은 CSV만** 처리합니다

## 참고 링크

- https://github.com/erinyskim/watchapedia-export
- 레터박스 등 타 서비스 이전 글 (동일한 CSV 추출 아이디어): 익스트림무비 등 커뮤니티 가이드

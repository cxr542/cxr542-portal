# cxr542 모듈 스펙 (MVP)

## 1) vision-font
- **경로:** `/vision-font/` (`public/vision-font/`) — 개발·운영 동일
- **UI:** 포털 iframe 또는 `/vision-font/` 직접 접속
- **기능:** 5단계 시력 테스트 → 맞춤 글꼴 → 기사·URL 읽기, localStorage·JSON 백업
- **소개:** `/vision-font/about.html` (Expo 앱 설명)

## 2) 러닝 관리 대장
- **경로** `/?m=today-shoes` · 기존 브라우저 신발장과 JSON 백업은 `/today-shoes/index.html`
- **기록 관리** Google Sheets의 `러닝화`와 `러닝 기록` 탭에서 수정한다. 신발 ID는 한 번 정하면 유지하고 새 기록의 `신발 ID`에 그대로 사용한다. 날짜는 시트 날짜 또는 `YYYY-MM-DD`, 거리는 km 단위 숫자로 입력한다.
- **조회** 포털에서 Google 계정 로그인 후 누적거리·착용 횟수·최근 착용일·러닝 기록을 확인한다. 포털의 **새로고침**으로 시트의 최신 값을 가져온다.
- **그림일기** Google Photos 웹의 사진 목록에서 개별 사진을 열고 `https://photos.google.com/photo/…` 주소를 `러닝 기록` 탭의 해당 행 `그림일기 링크`에 붙여넣는다. 포털에서 **그림일기 열기**를 누르고, 사진을 백업한 Google 계정으로 본다.
- **Google Cloud** Sheets API를 사용 설정한다. 이 대장에만 전용 서비스 계정을 뷰어로 공유하고, Google OAuth 웹 클라이언트에 운영 포털의 웹 원본을 등록한다.
- **Vercel 환경변수** `TODAY_SHOES_GOOGLE_CLIENT_ID`, `TODAY_SHOES_OWNER_SUB` 또는 `TODAY_SHOES_OWNER_EMAIL`, `TODAY_SHOES_SESSION_SECRET`(최소 32자 랜덤 값), `TODAY_SHOES_SPREADSHEET_ID`, `TODAY_SHOES_SERVICE_EMAIL`, `TODAY_SHOES_SERVICE_KEY`. 이메일 방식은 Google이 소유를 검증하는 Gmail 또는 Workspace 계정만 허용한다.
- **실행** Vercel Function을 포함한 로컬 확인에는 `PORTAL_DATA_MODE=supabase vercel dev`와 테스트 시트의 연동 설정을 사용한다. Mock Preview에서는 실데이터 API가 차단된다. 배포 후 로그아웃 상태에서 `/api/today-shoes`가 401을 반환하고, 지정 Google 계정으로 로그인한 뒤 실제 대장이 보이는지 확인한다.

## 3) 마라톤 기록장
- **경로:** `/marathon-log/` (포털과 동일 origin · `public/marathon-log/`)
- **UI:** 포털 홈 카드·사이드바 → iframe 또는 `/marathon-log/` 직접 접속
- **저장:** IndexedDB `marathon-log` / fallback `marathon-log-races` (localStorage)
- **기능:** 대회 기록·PB·통계, 거리/결과 필터, 기상청 조회, JSON 보내기/가져오기, Keep 시드
- **이전:** [GitHub Pages marathon-log](https://cxr542.github.io/cxr542-ai/projects/marathon-log/) 데이터 → JSON보내기 후 포털 `/marathon-log/`에서 JSON 가져오기

## 4) AI-Synapse Wiki
- **경로:** `/ai-synapse-wiki/` (`public/ai-synapse-wiki/`) — 개발·운영 동일(읽기·편집 UI)
- **UI:** 포털 iframe · 주제 등록/목록 바로가기 · Wiki `/admin` 화면
- **편집 API:** `api/admin/*` — Vercel `GITHUB_TOKEN` + `WIKI_ADMIN_PIN` → [AI-Synapse-Wiki](https://github.com/cxr542/AI-Synapse-Wiki)에 커밋
- **대안:** `WIKI_ADMIN_API_URL` → 외부 Wiki dev 서버 프록시
- **로컬:** Wiki dev(`5174`) + 포털 `/api/admin` 프록시 · `npm run wiki:check`
- **읽기 갱신:** 저장 후 `npm run wiki:sync` → 포털 배포 (정적 entries 반영)
- **가이드:** [docs/ai-synapse-wiki-improve.md](ai-synapse-wiki-improve.md)
- **미러:** [GitHub Pages Wiki](https://cxr542.github.io/cxr542-ai/projects/ai-synapse-wiki/)
- **소개:** `/ai-synapse-wiki/about.html`

## 5) GeminiTuner
- **경로:** `/gemini-tuner/` (`public/gemini-tuner/`) — 개발·운영 동일
- **UI:** 포털 iframe 또는 `/gemini-tuner/` 직접 접속
- **기능:** FinOps 패널 미리보기 · 스파클 캐릭터 · 5h/1w 한도 · 월 예산 (localStorage·JSON)
- **실사용:** [Chrome 확장](https://github.com/cxr542/GeminiTuner) · gemini.google.com 사이드 패널
- **소개:** `/gemini-tuner/about.html`

## 6) 아이디어 뱅크
- **경로:** `/idea-bank/` (포털과 동일 origin · `public/idea-bank/`)
- **UI:** 포털 홈 카드·사이드바 → iframe 또는 `/idea-bank/` 직접 접속
- **저장:** IndexedDB / `idea-bank-ideas` (포털 도메인 `vercel.app`)
- **기능:** 검색, 카테고리, 고정함, JSON 보내기/가져오기
- **이전:** [GitHub Pages idea-bank](https://cxr542.github.io/cxr542-ai/projects/idea-bank/) 데이터 → JSON보내기 후 포털 `/idea-bank/`에서 JSON 가져오기

## 7) 나는누구?
- **경로:** `/who-are-you/`
- **UI:** [career.sw.or.kr](https://career.sw.or.kr) 항목 구조 — 근무경력·기술경력(프로젝트)·학력·자격·자기소개서
- **저장:** IndexedDB `who-are-you` / fallback `who-are-you-bundle`
- **기능:** 대시보드 완성도, 표·타임라인, 인쇄/PDF용 미리보기, JSON·`## 항목` 붙여넣기 가져오기
- **참고:** 공식 경력관리시스템은 증빙·기업확인 별도 — 이 앱은 개인 원고·구조화용

## 8) 너는몇점?
- **경로:** `/how-many-points/` (`public/how-many-points/`)
- **UI:** 왓챠피디아형 포스터 그리드 · 종류별 필터(영화/시리즈/책/웹툰) · 0.5~5점 · 리뷰
- **저장:** IndexedDB `how-many-points` / fallback `how-many-points-ratings`
- **가져오기:** 왓챠피디아 CSV ([watchapedia-export](https://github.com/erinyskim/watchapedia-export) 등 브라우저 스크립트) · JSON 보내기/가져오기
- **왓챠 이전:** 공식 Export API 없음 → `가져오기` 메뉴 안내 참고

## 9) 프롬프트 모음
- **경로:** `/prompt-collection/` (`public/prompt-collection/`)
- **UI:** 아이디어 뱅크와 동일 셸(사이드바·목록·편집) · 포털 iframe 또는 직접 접속
- **저장:** IndexedDB `prompt-collection` / fallback `prompt-collection-prompts`
- **기능:** 제목·프롬프트 본문, 검색, 고정함, 목록/카드에서 본문 복사, JSON 보내기/가져오기
- **용도:** Google Keep 등에 흩어 둔 AI·업무 프롬프트를 포털 도메인에서 관리

## 릴리즈 노트 (포털 본문)
- **위치:** 사이드바 하단 「릴리즈 노트」(설정 위) — 주 메뉴 순서·이름 변경 대상 아님
- **URL:** `?m=release-notes`
- **데이터:** `src/constants/releaseNotes.js` — 버전별 변경 목록 (배포 전 갱신)

## 공통 규칙
- 모든 모듈 데이터는 브라우저 localStorage 사용
- 서버 DB 연동은 차기 버전에서 검토
- 기본 CRUD와 빠른 입력 흐름에 집중

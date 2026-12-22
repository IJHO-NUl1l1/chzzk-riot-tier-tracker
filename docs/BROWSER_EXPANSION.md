# 웨일 · Edge 확장 계획

작성일: 2026-09-17

## 개요

기존 Chrome 확장을 포크하지 않고 그대로 유지하면서, 같은 빌드 결과물(zip)을 네이버 웨일 스토어와 Microsoft Edge Add-ons에도 배포한다.

- **근거:** Edge와 웨일은 모두 Chromium 기반이고 `chrome.*` 네임스페이스를 그대로 지원한다. Edge 공식 문서는 Chrome API와 "code-compatible"하다고 하고, 웨일 공식 문서는 "기존 Chrome 확장 프로그램도 수정없이 동작"한다고 명시한다.
- **코드 수정 범위:** 사실상 없다. 실제로 테스트해봐야 하는 항목은 웨일에서의 `chrome.storage.session`과, 웨일 사이드바에서 치지직이 모바일 화면을 내려주는지 여부 2건이다.
- **실제 작업의 대부분:** manifest 권한 정리, 스토어별 제출물(설명문, 이미지, 개인정보처리방침) 준비, 심사 대응.
- **포크하지 않는 이유:** 버그 수정과 기능 추가를 저장소 3곳에 반영해야 해서 유지보수 부담만 늘고 얻는 게 없다.

Firefox는 이번 범위에서 뺀다. Firefox는 `browser.*` 네임스페이스를 쓰고 백그라운드 스크립트 방식도 달라서 따로 분기 작업이 필요하다.

## 검증 메모

**2026-12-10** — 웨일(API 호환성, 매니페스트, sidebarAction, 웹 API, 배포, 업데이트, 심사 가이드)과 Edge(API 지원, 포팅, 개발자 등록, 게시) 공식 문서를 다시 읽고 이 문서와 대조했다. 코드 호환성 결론은 바뀌지 않았다. 바뀐 점은 다음과 같다.

- **웨일 공개 범위 이름이 바뀌었다.** "일부공개"가 아니라 **공개 / 미등록 / 비공개**다. 링크로만 접근하게 하려면 「미등록」을 고른다.
- **웨일 심사 가이드(9개 항목)를 반영했다.** 상표·타사 서비스 권리 침해, 네이버 공식 확장으로 오인시키는 것 금지 항목이 있어서, 이름에 "Chzzk"를 쓰는 것을 리스크로 추가했다.
- **웨일 사이드바는 기본으로 모바일 User-Agent를 쓴다.** 치지직이 사이드바 안에서 모바일 DOM을 내려주면 뱃지가 아예 안 붙을 수 있어서, 해당 리스크를 "낮음"에서 "중간"으로 올리고 테스트 항목을 바꿨다.
- **`action`과 `sidebar_action`은 같이 쓸 수 없다.** 사이드바앱은 웨일 전용 manifest가 필요하므로, 「웨일 전용 기능」과 「배포 운영 원칙」에 빌드 분기 방식을 적었다.
- **Edge 세부 규칙을 보탰다.** 출시 국가 기본값(전체), MV3에서는 원격 코드 자체가 금지라는 점, 검색어 글자 수 제한, 짧은 설명이 manifest `description`이라는 점.
- **아이콘과 패키징을 처리했다.** manifest가 1024px 이상 원본을 16·48·128 아이콘으로 쓰고 있어서 실제 크기 아이콘(`images/icons/`)을 만들었고, `npm run package`를 추가했다.

**2026-09-18** — 아래 계획을 실제 코드와 대조했다. 결과를 각 체크리스트에 반영했으며, 새로 발견한 것은 다음 두 가지다.

- **패키징 절차가 빠져 있었다.** `dist/`가 `.gitignore`에 있어서 빌드 없이 ZIP을 만들면 팝업이 통째로 누락된다. 아래 「패키징」 절 추가.
- **제출 자료 일부는 이미 준비되어 있었다.** `/privacy` 페이지가 웹 프로젝트에 존재하고, 로고 원본이 1024×1024라 리사이즈만 하면 된다.

아래 「manifest 정리」는 **버전 1.3.0에서 적용을 마쳤다.** 남은 확인 사항은 축소한 `web_accessible_resources`가 실제 치지직 채팅창에서 뱃지 이미지를 깨뜨리지 않는지 눈으로 보는 것이다(`content.css`에 `url()` 참조가 없고 `getURL()` 호출이 두 종류뿐인 것은 확인했다).

## 현재 코드 호환성 분석

현재 확장이 쓰는 API는 모두 Edge와 웨일에서 지원된다. 웨일의 `storage.session`만 공식 문서에 명시되어 있지 않아 직접 확인해야 한다.

| API / 기능 | 사용 위치 | Edge | 웨일 |
| --- | --- | --- | --- |
| `chrome.storage.local`, `onChanged` | popup 훅, content.js, config.js | 지원 | 지원 |
| `chrome.storage.session` | background.js (OAuth 탭 ID 보관) | 지원 | 문서에 명시 없음, 확인 필요 |
| `chrome.tabs` (create, get, update, remove, query, onUpdated, onRemoved) | background.js, popup/lib/auth.ts | 지원 | 지원 |
| `chrome.runtime` (onMessage, sendMessage, getURL) | content.js, popup | 지원 | 지원 |
| MV3 `service_worker` 백그라운드 | manifest.json | 지원 | 지원 (MV3만 지원) |
| `MutationObserver` | content.js | 웹 표준이라 상관없음 | 웹 표준이라 상관없음 |

- **치지직 DOM과 뱃지 삽입 로직은 건드리지 않는다.** 세 브라우저 모두 같은 Blink 엔진을 쓰고, 치지직은 브라우저에 따라 다른 DOM을 내려주지 않는다.
- **`MutationObserver`는 Chrome API가 아니라 W3C DOM 표준이다.** 수정할 필요가 없다.
- **OAuth는 이미 호환되는 방식이다.** 로그인은 `chrome.identity`가 아니라 `chrome.tabs`로 인증 탭을 열고 콜백 URL을 감지하는 방식이다. Edge는 `identity.getAuthToken`을 지원하지 않고 웨일은 `identity`를 일부만 지원하므로, 지금 방식을 그대로 써야 한다.
- **웨일 사이드바 모드**에서는 화면 폭이 좁아서 뱃지 CSS(`content.css`)가 깨질 수 있다. API 문제가 아니라 레이아웃을 확인할 항목이다.

웨일 문서에 나오는 "`sessions` 미지원"은 닫은 탭을 복원하는 `chrome.sessions` API를 말하는 것으로, `chrome.storage.session`과는 다른 API다. 이 프로젝트는 `chrome.sessions`를 쓰지 않는다.

## 공통 사전 작업

두 스토어에 제출하기 전에 manifest 권한을 좁히고 제출 자료를 한 번에 준비한다. Chrome 웹스토어 버전에도 똑같이 반영한다.

### manifest 정리

- [x] `host_permissions`의 `*://*.railway.app/*`를 우리 서브도메인으로 좁힌다. **(1.3.0 적용)** 이전 값은 Railway에 올라간 다른 사람의 앱까지 전부 접근 권한을 요청하는 셈이어서, 최소 권한 원칙 심사에서 지적받을 여지가 있었다.
  ```diff
  - "*://*.railway.app/*"
  + "https://chzzk-riot-tier-tracker-fastify-production.up.railway.app/*"
  ```
- [x] `web_accessible_resources`를 실제로 쓰는 파일만 나열하도록 줄인다. **(1.3.0 적용)** content.js의 `getURL()` 호출은 티어 엠블럼과 게임 아이콘 두 종류뿐이고(content.js:261, 265), `content.css`에는 `url()` 참조가 없다. 이를 근거로 아래와 같이 줄였다.
  ```diff
  - "resources": ["*.js", "*.css", "images/RankedEmblemsLatest/*.png", "images/*.svg", "images/*.png"]
  + "resources": ["images/RankedEmblemsLatest/Rank=*.png", "images/lol-icon.svg", "images/tft-icon.svg"]
  ```
  `*.js`, `*.css` 와일드카드는 확장 내부 스크립트를 웹페이지에 통째로 노출하는 설정이라, 불필요하면서 심사에서 가장 눈에 띈다.
- [ ] `permissions`의 `tabs`, `storage`는 실제로 쓰고 있으니 그대로 두고, 심사 때 제출할 사용 이유를 준비한다.
- [x] `version`을 올리고 세 스토어에 같은 버전으로 배포한다. **manifest·package.json 모두 `1.3.0`으로 맞췄다** (이전에는 `1.2.0` / `1.0.0`으로 어긋나 있었다). 스토어 업로드는 아직 남았다.
- [x] `update_url` 필드가 없는지, 이름과 설명에 "Chrome"이라는 말이 없는지 확인한다. 둘 다 문제없음을 확인했다. Edge 문서는 이 두 가지를 심사 통과에 필요한 수정으로 명시한다.
- [x] **manifest 아이콘을 실제 크기 파일로 바꾼다.** `icons`와 `action.default_icon`이 원본(`logo_without_text.png` 1254×1254, `logo.png` 1024×1024, 각 600KB 이상)을 그대로 가리키고 있었다. `images/icons/icon-16.png`, `icon-48.png`, `icon-128.png`를 만들어 교체했다. 16·48은 텍스트 없는 로고, 128은 텍스트 있는 로고에서 줄였다. 원본 두 파일은 저장소에 남기되 ZIP에서는 뺀다.
- [x] 웨일 manifest 규칙과 대조했다. `name` 45자, `description` 132자 이내이고, `default_locale`이 없어 다국어 관련 오류가 날 일이 없다.

> **참고** — 좁힌 `host_permissions`는 `https://`만 허용한다. 로컬에서 `http://localhost` 백엔드로 테스트할 때는 해당 호스트를 임시로 추가해야 한다.

### 패키징

3개 스토어에 같은 ZIP을 반복 업로드하므로 수동 실수가 나기 쉽다. 현재 `npm` 스크립트에는 패키징이 없다(`build`만 있음).

- [x] **ZIP을 만들기 전에 반드시 `npm run build`를 실행한다.** `dist/`는 `.gitignore` 대상이라 깨끗한 클론에는 없다. 빌드를 빼먹으면 `manifest.json`이 가리키는 `dist/popup/index.html`이 없어 팝업이 열리지 않고, 팝업이 안 열리는 확장은 즉시 반려된다. → `npm run package`가 빌드부터 실행한다.
- [x] **포함할 것**: `manifest.json`, `background.js`, `content.js`, `content.css`, `js/`, `images/`(아이콘 원본 2개 제외), `dist/`
- [x] **제외할 것**: `node_modules/`, `popup/`(소스), `design/`, `docs/`, `scripts/`, `store-assets/`, `package*.json`, `tsconfig.json`, `vite.config.ts`, `README.md`
- [x] `npm run package` 스크립트를 추가해 위 과정을 자동화한다.

**사용법:** `npm run package`를 실행하면 `release/chzzk-riot-tier-tracker-v{버전}.zip`이 생긴다(`release/`는 `.gitignore` 대상). 이 파일 하나를 세 스토어에 똑같이 올린다. 스크립트는 [scripts/package.mjs](../scripts/package.mjs)이며 의존성 없이 Node 내장 `zlib`만 쓴다(Node 22.2 이상).

스크립트는 ZIP을 만들기 전에 다음을 검사하고, 하나라도 걸리면 ZIP을 만들지 않는다.

- `manifest.json`과 `package.json`의 버전이 같은가
- `update_url`이 없는가
- manifest가 참조하는 아이콘, 팝업, 서비스 워커, 콘텐츠 스크립트·CSS가 실제로 있는가
- `web_accessible_resources`의 각 패턴과 맞는 파일이 하나 이상 있는가

기존 수동 ZIP(v1.2.0)은 엔트리 경로가 역슬래시(`dist\popup\index.html`)로 기록되어 있었다. 스크립트는 항상 `/`로 기록하므로 이 문제는 없어졌다. 1.3.2로 만든 ZIP은 v1.2.0과 비교해 아이콘 원본 2개가 `images/icons/` 3개로 바뀐 것 외에는 구성이 같다(36개 파일, 약 5MB).

> **참고** — ZIP 용량 5MB 중 대부분은 `images/RankedEmblemsLatest/`의 티어 엠블럼이다(파일당 최대 700KB). 채팅창에서는 작게 표시되므로 줄일 여지가 크지만, 이번 배포 범위에는 넣지 않는다.

### 권한 사용 이유 (초안)

| 권한 | 사유 |
| --- | --- |
| `storage` | 치지직 로그인 정보, JWT, 표시 설정(LoL/TFT 표시 여부, 지역) 저장 |
| `tabs` | OAuth 인증 탭을 열고 완료 URL 감지, 현재 보고 있는 방송 ID 확인 |
| `*.chzzk.naver.com` | 치지직 채팅창에 티어 뱃지 표시 |
| 백엔드 서브도메인 | 티어 조회·등록 API 호출 |

### 제출 자료

- [x] **개인정보처리방침 URL**: 치지직 채널 정보와 Riot 계정 정보를 수집하므로 Edge에서는 반드시 있어야 한다. **웹 프로젝트에 `/privacy` 페이지가 이미 있다** → `https://chzzk-riot-tier-tracker-web.vercel.app/privacy`
- [ ] **개인정보처리방침 문구 정리**: 제출 전에 웹 저장소 `docs/POLICY_UPDATES.md`의 「B. Edge·웨일 스토어 제출 전」 항목을 처리한다. 연령 기준(한국어 14세, 영어 13세) 불일치, `chrome.storage`·Chrome 웹 스토어만 언급하는 표현이 대상이다.
- [x] **이용약관 URL**: `https://chzzk-riot-tier-tracker-web.vercel.app/terms` (2026-12-22 추가, RSO 신청용으로 만들었지만 스토어 제출에도 쓸 수 있다)
- [ ] **상세 설명문**: 250자 이상 (Edge 최소 기준). 웨일은 일반 텍스트만 받으므로 HTML 없이 써서 두 스토어에 같이 쓴다. README의 「프로젝트 개요」·「주요 기능」에서 뽑아 쓴다.
- [ ] **확장의 목적 설명**: "치지직 채팅창에 시청자의 LoL/TFT 티어를 표시" 정도로 짧게 쓴다.
- [x] **스토어 로고**: 300×300 PNG (Edge 권장)와 128×128 PNG (웨일 규격). `store-assets/logo-300.png`, `store-assets/logo-128.png`로 만들었다. `store-assets/`는 ZIP에 들어가지 않는 제출용 폴더다.
- [ ] **스크린샷**: 1280×800으로 맞춰 두 스토어에 같이 쓴다. 웨일은 **필수 1~4장**, Edge는 선택이며 최대 6장(640×480 또는 1280×800)이므로 4장을 만든다 (채팅 뱃지, 팝업 홈, 계정 연동, 오버레이). 만든 파일은 `store-assets/`에 둔다.
- [ ] **비공식 표기**: 상세 설명 첫 줄에 "네이버·치지직, Riot Games와 관계없는 비공식 확장 프로그램"이라고 적는다. 웨일 심사 가이드의 「권리 침해」·「Whale 및 네이버 서비스」 항목 대응이다.

## 네이버 웨일 진행 계획

웨일부터 진행한다. 치지직과 웨일은 둘 다 네이버 서비스라 사용자층이 겹치고, 따로 계정을 만들 필요 없이 네이버 ID로 바로 등록할 수 있다.

### 1단계: 내 컴퓨터에서 테스트

1. 웨일에서 `whale://extensions`를 열고 개발자 모드를 켠다.
2. `npm run package`를 실행한 뒤 `release/`의 ZIP을 풀어서 그 폴더를 "압축해제된 확장 프로그램"으로 불러온다. 프로젝트 폴더 대신 ZIP을 푼 폴더로 테스트해야 스토어에 올라갈 구성 그대로 확인할 수 있다.
3. 테스트 체크리스트를 전부 확인한다. 특히 치지직 로그인 도중 서비스 워커를 강제로 종료해도 인증이 끝나는지 본다 (`storage.session` 동작 확인). 웨일 문서는 `storage`가 "Chrome과 다른 점 없음"이라고만 하고 `session` 영역은 따로 언급하지 않는다.
4. 치지직을 웨일 사이드바에 띄운 상태에서 데스크톱 화면이 나오는지, 뱃지가 붙는지 확인한다 (리스크 표 참고).

### 2단계: 개발자 등록

1. [웨일 스토어](https://store.whale.naver.com/)에 네이버 ID로 로그인한다.
2. 계정 정보 > 개발자 메뉴에서 개발자로 등록한다.

### 3단계: 제출

| 항목 | 규격 |
| --- | --- |
| 패키지 | 확장앱 폴더를 ZIP으로 압축 (`npm run package` 결과물) |
| 언어 (필수) | 패키지에서 선택. 다국어를 쓰지 않으므로 한국어 하나 |
| 아이콘 (필수) | 128×128 PNG → `store-assets/logo-128.png` |
| 스크린샷 (필수) | 1280×800 JPG/PNG, 1~4장 |
| 상세 설명 (선택) | 일반 텍스트만 가능. HTML·마크다운 불가 |
| 분류 (필수) | 스토어 화면에서 선택 |
| 공개 설정 (필수) | 공개 / 미등록(링크가 있는 사람만) / 비공개(개발자만) |
| 성인용 콘텐츠 | 해당 없음. 체크하지 않는다 |

1. 상단 메뉴에서 "확장앱 관리" > "새로운 확장앱 추가"를 누른다.
2. ZIP을 올리고 항목을 입력한다. 리뷰를 요청하기 전까지는 다른 사람에게 보이지 않으며, "임시 저장"으로 중간 저장할 수 있다.
3. 처음에는 공개 설정을 **미등록**으로 제출하고, 몇몇 스트리머에게 링크로 먼저 써보게 한 뒤 공개로 바꾸는 것을 권장한다.
4. "리뷰요청"을 누른다. 리뷰가 끝나면 스토어에 등록되고, 공개 설정에 따라 노출된다.

### 심사 가이드 대응

[웨일 심사 가이드](https://whale.dev/review_guides/)는 9개 항목(안전성, 완전성, 정확성, 사용성, 보안, 개인정보보호, 권리 침해, 수익 창출, Whale 및 네이버 서비스)으로 되어 있다. 우리 확장과 관련된 항목과 대응은 다음과 같다.

| 항목 | 가이드 내용 (요약) | 대응 |
| --- | --- | --- |
| 정확성 | 이름·설명·스크린샷이 기능을 정확히 나타내야 함 | 스크린샷은 실제 화면으로만 만든다 |
| 개인정보보호 | 수집 전 명시적 동의, 핵심 기능에 필요한 최소 데이터만, 동의 철회 가능 | 치지직 로그인과 Riot 연동은 사용자가 직접 누를 때만 진행되고, 「연동 해제」로 철회할 수 있다. 상세 설명에 수집 항목과 철회 방법을 적는다 |
| 권리 침해 | 상표, 타사 서비스 등 제3자 권리 침해 금지 | 상세 설명에 비공식 확장임을 밝힌다. 이름의 "Chzzk"는 리스크 표 참고 |
| Whale 및 네이버 서비스 | 네이버 공식 확장으로 오인시키는 것 금지 | 위와 같음 |

개인정보처리방침 URL은 웨일 문서상 필수 항목이 아니지만, 상세 설명 끝에 Edge와 같은 `/privacy` 링크를 적어 둔다.

### 업데이트

[업데이트 문서](https://whale.dev/distribution/update/) 기준으로, 개발자 대시보드 > 확장앱 관리 > 수정에서 새 ZIP을 올리고 "새로운 기능"(일반 텍스트, 상세 페이지에 버전과 함께 표시됨)을 적은 뒤 다시 리뷰를 요청한다. 업데이트마다 리뷰를 새로 받는다. 승인 후 기존 사용자에게는 자동 업데이트로 배포되며, 시점은 사용자마다 다르다.

### 웨일 전용 기능 (이번 범위 밖)

사이드바앱(`whale.sidebarAction`)은 이번 범위에 넣지 않는다. 나중에 검토할 때 걸리는 점을 미리 적어 둔다.

| 항목 | 웨일 문서 | 우리 코드 | 해야 할 일 |
| --- | --- | --- | --- |
| manifest | `action`과 `sidebar_action`은 같이 쓸 수 없음 | `action` 팝업 사용 | 웨일 사용자는 툴바 버튼 대신 사이드바 버튼만 갖게 된다. 웨일 전용 manifest와 웨일용 ZIP이 필요하다 (「배포 운영 원칙」 참고) |
| `default_page` | 확장 내부 HTML만 가능 | `dist/popup/index.html` | 지금 팝업을 그대로 쓸 수 있다 |
| 너비 | 390~590px, 사용자가 조절 | `popup/popup.css`에 `width: 340px` 고정 | 너비를 유동적으로 바꾼다 |
| 현재 방송 찾기 | 언급 없음 | `popup/lib/auth.ts`의 `getLiveId()`가 `tabs.query({active, currentWindow})` 사용 | 사이드바에서 열었을 때 메인 창의 활성 탭을 돌려주는지 확인한다 |
| API | `whale.sidebarAction`은 웨일 전용 | 해당 없음 | `typeof whale !== 'undefined'`로 감싼다 |

웨일 웹 API(`rel="whale-sidebar"` 등)는 확장이 아니라 웹페이지 기능이고, 다른 브라우저는 일반 링크로 처리한다. 필요하면 웹 프로젝트에서 쓸 수 있지만 사이드바 모바일 User-Agent 문제를 확인하기 전에는 쓰지 않는다.

아직 확인하지 못한 것: 웨일 스토어 리뷰 기간과 등록비는 배포 문서와 심사 가이드 어디에도 나와 있지 않다(2026-12-10 재확인). 개발자 등록할 때 화면에서 확인해야 한다.

## Microsoft Edge 진행 계획

Edge는 등록비가 없고 코드도 그대로 쓰지만, 심사 때 입력할 내용(권한별 사용 이유, 개인정보, 250자 이상 설명)이 웨일보다 까다롭다. 심사는 영업일 기준 최대 7일 걸린다.

### 1단계: 내 컴퓨터에서 테스트

1. Edge에서 `edge://extensions`를 열고 개발자 모드를 켠다.
2. 웨일과 마찬가지로 `npm run package`로 만든 ZIP을 푼 폴더를 "압축해제된 확장 프로그램"으로 불러와서 테스트 체크리스트를 진행한다.
3. 문제가 있으면 Edge 개발자 도구로 서비스 워커와 콘텐츠 스크립트를 디버깅한다.

### 2단계: 개발자 등록 (Partner Center)

- **등록비는 없다.**
- **Microsoft 계정(MSA)이 필요하다.** GitHub 계정으로 로그인하면 MSA가 자동으로 만들어진다. 회사·학교 계정으로는 등록할 수 없다.
- **계정 유형은 개인(Individual)으로 한다.** 등록 후에는 바꿀 수 없고, 회사 계정은 확인 절차에 며칠에서 몇 주가 걸리며 전화 확인도 받는다.
- **국가/지역도 등록 후에는 바꿀 수 없다.** 대한민국을 선택한다.
- 스토어에 표시되는 게시자 이름은 50자 이내로 정한다.

### 3단계: 제출

| 단계 | 입력 내용 |
| --- | --- |
| 패키지 | ZIP 업로드 (`npm run package` 결과물). manifest의 name·description을 바꾸려면 ZIP을 다시 올려야 함 |
| Availability | 공개 범위 Public/Hidden. 출시 국가는 **기본값이 전체 국가**이므로 "Change markets"에서 대한민국만 선택한다 |
| Properties | 카테고리(필수), 웹사이트(선택, 스토어 페이지가 아닌 자체 사이트), 지원 연락처(선택, URL 또는 이메일), 성인용 콘텐츠(해당 없음) |
| Privacy | 단일 목적 설명, 권한별 사용 이유(권한마다 입력란), 원격 코드 사용 여부, 수집하는 데이터, 개인정보처리방침 URL |
| Store listing | 설명 250~10,000자(필수), 로고 1:1 권장 300×300·최소 128×128(필수) → `store-assets/logo-300.png`, 스크린샷 640×480 또는 1280×800 최대 6장(선택), 검색어 최대 7개·각 30자 이내·전체 21단어 이내(선택) |
| 선택 항목 | 프로모션 타일(440×280, 1400×560), YouTube 영상. 이번에는 넣지 않는다 |
| 인증 메모 | 심사자에게 알려줄 테스트 방법 |

- **스토어의 짧은 설명은 manifest의 `description`이 그대로 쓰인다.** 지금 값 "치지직 채팅창에 LoL/TFT 티어를 표시합니다"가 노출되므로, 바꾸고 싶으면 제출 전에 manifest를 고친다.
- **원격 코드는 "사용하지 않음"으로 답한다.** Edge 문서에 따르면 MV3에서는 원격 코드를 불러와 실행하는 것 자체가 허용되지 않는다. `supabase.min.js`는 확장 안에 파일로 들어 있고, Realtime 연결과 API 호출은 코드가 아니라 데이터를 주고받는 것이다.
- **수집하는 데이터**에는 치지직 채널 ID·닉네임, Riot PUUID·게임 닉네임, 티어 정보를 적는다. README의 「신뢰 모델」 절에 보장 범위와 수집 항목이 정리되어 있어 그대로 옮겨 쓸 수 있다.
- **인증 메모**에는 심사자가 치지직 방송 페이지에서 뱃지를 확인하는 방법을 적는다. 한국 서비스라 심사자에게 치지직 계정이 없을 수 있으니, 로그인하지 않고도 볼 수 있는 기능(다른 시청자의 뱃지 표시)부터 안내한다.
- 심사를 통과하면 상태가 "In the Store"로 바뀐다.

## 테스트 체크리스트

웨일과 Edge에서 각각 아래 항목을 전부 통과해야 제출한다. 브라우저마다 따로 체크한다.

### 설치와 로그인

- [ ] 확장을 불러올 때 manifest 오류나 경고가 없다
- [ ] 팝업에서 치지직 로그인을 누르면 인증 탭이 열리고, 완료되면 탭이 자동으로 닫히면서 로그인 상태로 표시된다
- [ ] 인증 탭이 열린 동안 확장 관리 페이지에서 서비스 워커를 멈춰도 로그인이 끝난다 (`storage.session` 확인)
- [ ] JWT가 만료된 뒤 요청하면 토큰이 새로 발급된다

### 계정 연동

- [ ] Riot 계정 검색 (LoL, TFT)
- [ ] 아이콘 변경 인증 (인증 시작 → 확인)
- [ ] 티어 등록, 새로고침(5분 쿨다운 메시지 포함), 공개/비공개 전환, 연동 해제

### 채팅 뱃지

- [ ] `chzzk.naver.com/live/*` 채팅창에 다른 사용자의 LoL/TFT 뱃지가 표시된다
- [ ] 팝업 설정에서 LoL/TFT 표시를 끄면 바로 반영된다
- [ ] 다른 창에서 내 티어를 새로고침하면 Realtime으로 뱃지가 갱신된다
- [ ] `studio.chzzk.naver.com` 페이지에서도 동작한다
- [ ] OBS 오버레이 URL 복사가 동작한다

### 브라우저별 추가 확인

- [ ] **웨일**: 툴바 아이콘(16·48)과 확장 관리 페이지 아이콘(128)이 흐리지 않게 보인다 (Chrome·Edge에서도 같이 확인)
- [ ] **웨일**: 치지직을 사이드바에 띄웠을 때 모바일 화면이 아니라 데스크톱 화면이 나온다. 모바일 화면이 나오면 채팅 DOM이 다른지 개발자 도구로 확인한다
- [ ] **웨일**: 치지직을 사이드바에 띄워도 뱃지가 붙고 레이아웃이 깨지지 않는다
- [ ] **웨일**: 사이드바에서 팝업을 열었을 때 `getLiveId()`가 현재 방송을 제대로 찾는다 (활성 탭 기준으로 찾기 때문에 사이드바 탭은 못 찾을 수 있음)
- [ ] **Edge**: 세로 탭 레이아웃에서도 팝업과 뱃지가 정상이다

## 실행 순서와 일정

제출까지 약 1주, Edge 심사 대기까지 포함하면 최대 2주로 본다. 아래 일차는 작업 시작일을 1일로 센 것이다.

```mermaid
flowchart LR
    A[manifest 정리] --> B[웨일 로컬 테스트]
    A --> C[Edge 로컬 테스트]
    B --> D[제출 자료 준비]
    C --> D
    D --> E[웨일 미등록 제출]
    D --> F[Edge Hidden 제출]
    E --> G[스트리머 검증 후 공개]
    F --> G
```

두 브라우저 테스트와 두 스토어 제출은 동시에 진행해도 된다.

| 일차 | 작업 | 완료 기준 |
| --- | --- | --- |
| 1일 | manifest 권한 줄이기, 버전 올리기, Chrome에서 기존 기능 재확인 | 기존 Chrome 기능 정상 |
| 2일 | 웨일·Edge에 불러와서 테스트 체크리스트 전체 진행 | 두 브라우저 체크리스트 통과 |
| 3~4일 | 개인정보처리방침 페이지, 설명문, 아이콘, 스크린샷 4장 | 자료 완성, 방침 URL 접속 가능 |
| 3~4일 | 웨일 개발자 등록, Edge Partner Center 등록 | 두 계정 활성화 |
| 5일 | 웨일(미등록), Edge(Hidden) 제출 | 리뷰 요청 완료 |
| 5~12일 | 심사 대기, 반려되면 수정 후 다시 제출 | 두 스토어 등록 |
| 등록 후 | 몇몇 스트리머에게 먼저 써보게 한 뒤 공개로 전환 | 공개 상태 |

### 배포 운영 원칙

- 저장소는 하나로 유지하고, 릴리스할 때마다 `npm run package`로 만든 같은 ZIP을 Chrome·웨일·Edge에 올린다.
- 브라우저 전용 브랜치를 오래 유지하지 않는다. 작업은 짧게 쓰고 지우는 브랜치에서 한 뒤 `main`에 합친다.
- 스토어마다 심사 속도가 달라서 잠깐 버전이 서로 다를 수 있다. 그래서 백엔드 API는 이전 버전 확장에서도 계속 동작하게 유지해야 한다.
- 브라우저별 차이가 생기면 성격에 따라 두 가지로 나눠 처리한다.
  - **코드에서 분기:** 팝업 UI 차이나 웨일 전용 API 호출처럼 실행 중에 판단할 수 있는 것은 같은 코드 안에서 처리한다. User-Agent 문자열보다 기능 존재 여부로 판별한다(예: `typeof whale !== 'undefined' && whale.sidebarAction`). Edge 판별이 꼭 필요할 때만 `navigator.userAgentData.brands`를 본다.
  - **빌드에서 분기:** `action`과 `sidebar_action`처럼 manifest 단계에서 정해져 실행 중에 바꿀 수 없는 것은, 포크하지 말고 `scripts/package.mjs`가 브라우저별 manifest(예: `manifest.whale.json`)로 브라우저별 ZIP을 만들게 한다.
- 지금(첫 배포)은 둘 다 필요 없다. 세 브라우저에서 같은 코드가 똑같이 동작한다.

## 리스크와 대응

가장 일어날 가능성이 높은 문제는 코드가 아니라 Edge 심사 반려다.

| 리스크 | 가능성 | 대응 |
| --- | --- | --- |
| Edge 심사에서 권한을 너무 많이 요청한다는 이유(`*.railway.app`, `*.js` 노출)로 반려 | 높음 | 제출 전에 manifest를 정리해서 미리 막는다 |
| 심사자에게 치지직 계정이 없어서 기능을 확인하지 못함 | 중간 | 인증 메모에 로그인 없이 뱃지를 확인하는 방법과 라이브 채널 예시를 적는다 |
| 개인정보처리방침이 없거나 내용이 맞지 않아 반려 | 중간 | 제출 양식에 적은 수집 데이터와 방침 내용을 똑같이 맞춘다 |
| 웨일에서 `storage.session`이 동작하지 않음 | 낮음 | `authTabId`를 `storage.local`에 저장하고, 인증이 끝나거나 탭이 닫히면 지운다 |
| 웨일 사이드바에서 뱃지가 안 붙거나 레이아웃이 깨짐 | 중간 | 웨일 사이드바는 기본으로 모바일 User-Agent를 쓰므로(sidebarAction 문서 기준. 웹페이지를 사이드바에 띄우는 기본 기능에도 적용되는지는 문서에 없음) 치지직이 모바일 DOM을 내려줄 수 있다. 데스크톱 DOM이면 `content.css`에 좁은 화면용 스타일을 추가하고, 모바일 DOM이면 `content.js`에 모바일 채팅 선택자를 추가하거나 사이드바를 지원 범위 밖으로 안내한다 |
| 이름의 "Chzzk"가 상표·타사 서비스 권리 침해나 네이버 공식 확장 오인으로 지적됨 (웨일 심사 가이드 7·9항) | 중간 | 상세 설명 첫 줄에 비공식 확장임을 밝힌다. 그래도 반려되면 이름을 바꿔야 하며, 이름은 manifest 값이라 세 스토어 모두 새 버전으로 다시 올려야 한다 |
| 웨일 사이드바에서 `getLiveId()`가 방송을 못 찾음 | 중간 | 직접 확인해보고, 필요하면 콘텐츠 스크립트에서 `location`으로 liveId를 넘겨주는 방식으로 바꾼다 |
| 스토어마다 버전이 어긋남 | 높음 | 백엔드 API가 이전 버전과 계속 호환되게 유지하고, 스키마를 바꿀 때 구버전 확장에서도 동작하는지 확인한다 |
| Realtime 연결이 늘어서 Supabase 무료 한도에 가까워짐 | 중간 | 전체 공개 후 Supabase Usage 화면에서 Egress·Realtime 수치를 지켜본다. 한도를 넘어도 60초 폴링으로 자동 전환된다 |

## 참고 문서

- [Port a Chrome extension to Microsoft Edge](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/port-chrome-extension)
- [Supported APIs for Microsoft Edge extensions](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support)
- [Register as a Microsoft Edge extension developer](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account)
- [Publish a Microsoft Edge extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)
- [웨일 개발자센터 — API 호환성](https://whale.dev/api/)
- [웨일 개발자센터 — 확장앱 API](https://whale.dev/api/extensions/)
- [웨일 개발자센터 — 배포](https://whale.dev/distribution/)
- [웨일 개발자센터 — 업데이트](https://whale.dev/distribution/update/)
- [웨일 개발자센터 — 심사 가이드](https://whale.dev/review_guides/)

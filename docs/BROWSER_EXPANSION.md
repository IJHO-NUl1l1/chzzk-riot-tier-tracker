# 웨일 · Edge 확장 계획

작성일: 2026-09-17

## 개요

기존 Chrome 확장을 포크하지 않고 그대로 유지하면서, 같은 빌드 결과물(zip)을 네이버 웨일 스토어와 Microsoft Edge Add-ons에도 배포한다.

- **근거:** Edge와 웨일은 모두 Chromium 기반이고 `chrome.*` 네임스페이스를 그대로 지원한다. Edge 공식 문서는 Chrome API와 "code-compatible"하다고 하고, 웨일 공식 문서는 "기존 Chrome 확장 프로그램도 수정없이 동작"한다고 명시한다.
- **코드 수정 범위:** 사실상 없다. 실제로 테스트해봐야 하는 항목은 웨일에서의 `chrome.storage.session` 1건뿐이다.
- **실제 작업의 대부분:** manifest 권한 정리, 스토어별 제출물(설명문, 이미지, 개인정보처리방침) 준비, 심사 대응.
- **포크하지 않는 이유:** 버그 수정과 기능 추가를 저장소 3곳에 반영해야 해서 유지보수 부담만 늘고 얻는 게 없다.

Firefox는 이번 범위에서 뺀다. Firefox는 `browser.*` 네임스페이스를 쓰고 백그라운드 스크립트 방식도 달라서 따로 분기 작업이 필요하다.

## 검증 메모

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
- [x] `update_url` 필드가 없는지, 이름과 설명에 "Chrome"이라는 말이 없는지 확인한다. 둘 다 문제없음을 확인했다.

> **참고** — 좁힌 `host_permissions`는 `https://`만 허용한다. 로컬에서 `http://localhost` 백엔드로 테스트할 때는 해당 호스트를 임시로 추가해야 한다.

### 패키징

3개 스토어에 같은 ZIP을 반복 업로드하므로 수동 실수가 나기 쉽다. 현재 `npm` 스크립트에는 패키징이 없다(`build`만 있음).

- [ ] **ZIP을 만들기 전에 반드시 `npm run build`를 실행한다.** `dist/`는 `.gitignore` 대상이라 깨끗한 클론에는 없다. 빌드를 빼먹으면 `manifest.json`이 가리키는 `dist/popup/index.html`이 없어 팝업이 열리지 않고, 팝업이 안 열리는 확장은 즉시 반려된다.
- [ ] **포함할 것**: `manifest.json`, `background.js`, `content.js`, `content.css`, `js/`, `images/`, `dist/`
- [ ] **제외할 것**: `node_modules/`, `popup/`(소스), `design/`, `docs/`, `package*.json`, `tsconfig.json`, `vite.config.ts`, `README.md`
- [ ] `npm run package` 스크립트를 추가해 위 과정을 자동화한다.

기존 `chzzk-riot-tier-tracker-v1.2.0.zip`의 구성은 위 기준에 이미 맞다(35개 엔트리, 불필요한 파일 없음). 다만 엔트리 경로가 역슬래시(`dist\popup\index.html`)로 기록되어 있다. Chrome 웹스토어는 통과시켰으므로 실제 문제는 아닐 수 있으나, 다른 스토어에서 패키지 업로드가 이유 없이 거부되면 이것을 먼저 의심한다.

### 권한 사용 이유 (초안)

| 권한 | 사유 |
| --- | --- |
| `storage` | 치지직 로그인 정보, JWT, 표시 설정(LoL/TFT 표시 여부, 지역) 저장 |
| `tabs` | OAuth 인증 탭을 열고 완료 URL 감지, 현재 보고 있는 방송 ID 확인 |
| `*.chzzk.naver.com` | 치지직 채팅창에 티어 뱃지 표시 |
| 백엔드 서브도메인 | 티어 조회·등록 API 호출 |

### 제출 자료

- [x] **개인정보처리방침 URL**: 치지직 채널 정보와 Riot 계정 정보를 수집하므로 Edge에서는 반드시 있어야 한다. **웹 프로젝트에 `/privacy` 페이지가 이미 있다** → `https://chzzk-riot-tier-tracker-web.vercel.app/privacy`
- [ ] **상세 설명문**: 250자 이상 (Edge 최소 기준). 웨일은 일반 텍스트만 받으므로 HTML 없이 써서 두 스토어에 같이 쓴다. README의 「프로젝트 개요」·「주요 기능」에서 뽑아 쓴다.
- [ ] **확장의 목적 설명**: "치지직 채팅창에 시청자의 LoL/TFT 티어를 표시" 정도로 짧게 쓴다.
- [ ] **아이콘**: 300×300 PNG (Edge 권장)와 128×128 PNG (웨일 규격). `images/logo.png` 원본이 1024×1024이므로 다운스케일만 하면 된다.
- [ ] **스크린샷**: 1280×800으로 맞춰 두 스토어에 같이 쓴다. 웨일은 1~4장, Edge는 최대 6장이므로 4장을 만든다 (채팅 뱃지, 팝업 홈, 계정 연동, 오버레이).

## 네이버 웨일 진행 계획

웨일부터 진행한다. 치지직과 웨일은 둘 다 네이버 서비스라 사용자층이 겹치고, 따로 계정을 만들 필요 없이 네이버 ID로 바로 등록할 수 있다.

### 1단계: 내 컴퓨터에서 테스트

1. 웨일에서 `whale://extensions`를 열고 개발자 모드를 켠다.
2. `npm run build`를 실행한 뒤 프로젝트 폴더를 "압축해제된 확장 프로그램"으로 불러온다.
3. 테스트 체크리스트를 전부 확인한다. 특히 치지직 로그인 도중 서비스 워커를 강제로 종료해도 인증이 끝나는지 본다 (`storage.session` 동작 확인).
4. 치지직을 웨일 사이드바에 띄운 상태에서 뱃지 레이아웃을 확인한다.

### 2단계: 개발자 등록

1. 웨일 스토어에 네이버 ID로 로그인한다.
2. 계정 정보 > 개발자 메뉴에서 개발자로 등록한다.

### 3단계: 제출

| 항목 | 규격 |
| --- | --- |
| 패키지 | 확장앱 폴더를 ZIP으로 압축 |
| 아이콘 | 128×128 PNG |
| 스크린샷 | 1280×800 JPG/PNG, 1~4장 |
| 상세 설명 | 일반 텍스트만 가능 (선택) |
| 입력 항목 | 언어, 카테고리, 공개 범위 |

1. 상단 메뉴에서 "확장앱 관리" > "신규 확장앱 추가"를 누른다.
2. ZIP을 올리고 항목을 입력한다.
3. 처음에는 공개 범위를 **일부공개(링크)**로 제출하고, 몇몇 스트리머에게 먼저 써보게 한 뒤 전체 공개로 바꾸는 것을 권장한다.
4. "검수 요청"을 누른다. 네이버 보안팀과 웨일팀이 확장이 적합한지 검토한 뒤 스토어에 올려준다.

웨일 전용 기능(`whale.sidebarAction`)은 이번 범위에 넣지 않는다. 이걸 쓰면 Chrome과 Edge에는 없는 API라서 브라우저별로 코드를 나눠야 하므로, 배포가 끝난 뒤 따로 검토한다.

아직 확인하지 못한 것: 웨일 스토어 검수 기간과 등록비는 공식 문서에 나와 있지 않다. 개발자 등록할 때 확인해야 한다.

## Microsoft Edge 진행 계획

Edge는 등록비가 없고 코드도 그대로 쓰지만, 심사 때 입력할 내용(권한별 사용 이유, 개인정보, 250자 이상 설명)이 웨일보다 까다롭다. 심사는 영업일 기준 최대 7일 걸린다.

### 1단계: 내 컴퓨터에서 테스트

1. Edge에서 `edge://extensions`를 열고 개발자 모드를 켠다.
2. "압축해제된 확장 프로그램"으로 불러와서 테스트 체크리스트를 진행한다.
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
| 패키지 | ZIP 업로드. manifest의 name·description은 올린 뒤에는 바꿀 수 없음 |
| Availability | 공개 범위 Public/Hidden, 출시 국가 (한국만 선택 가능) |
| Properties | 카테고리(필수), 웹사이트, 지원 연락처 |
| Privacy | 확장의 목적, 권한별 사용 이유, 원격 코드 사용 여부, 수집하는 데이터, 개인정보처리방침 URL |
| Store listing | 설명 250~10,000자, 로고 1:1 (권장 300×300, 최소 128×128), 스크린샷 1280×800 최대 6장, 검색어 최대 7개 |
| 인증 메모 | 심사자에게 알려줄 테스트 방법 |

- **원격 코드는 "사용하지 않음"으로 답한다.** `supabase.min.js`는 확장 안에 파일로 들어 있고, Realtime 연결과 API 호출은 코드가 아니라 데이터를 주고받는 것이다.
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

- [ ] **웨일**: 치지직을 사이드바에 띄워도 뱃지가 깨지지 않는다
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
    D --> E[웨일 일부공개 제출]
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
| 5일 | 웨일(일부공개), Edge(Hidden) 제출 | 검수 요청 완료 |
| 5~12일 | 심사 대기, 반려되면 수정 후 다시 제출 | 두 스토어 등록 |
| 등록 후 | 몇몇 스트리머에게 먼저 써보게 한 뒤 공개로 전환 | 공개 상태 |

### 배포 운영 원칙

- 저장소는 하나로 유지하고, 릴리스할 때마다 같은 ZIP을 Chrome·웨일·Edge에 올린다.
- 스토어마다 심사 속도가 달라서 잠깐 버전이 서로 다를 수 있다. 그래서 백엔드 API는 이전 버전 확장에서도 계속 동작하게 유지해야 한다.
- 나중에 스토어마다 manifest가 달라져야 하면, 포크하지 말고 빌드 스크립트에서 브라우저별 ZIP을 만든다.

## 리스크와 대응

가장 일어날 가능성이 높은 문제는 코드가 아니라 Edge 심사 반려다.

| 리스크 | 가능성 | 대응 |
| --- | --- | --- |
| Edge 심사에서 권한을 너무 많이 요청한다는 이유(`*.railway.app`, `*.js` 노출)로 반려 | 높음 | 제출 전에 manifest를 정리해서 미리 막는다 |
| 심사자에게 치지직 계정이 없어서 기능을 확인하지 못함 | 중간 | 인증 메모에 로그인 없이 뱃지를 확인하는 방법과 라이브 채널 예시를 적는다 |
| 개인정보처리방침이 없거나 내용이 맞지 않아 반려 | 중간 | 제출 양식에 적은 수집 데이터와 방침 내용을 똑같이 맞춘다 |
| 웨일에서 `storage.session`이 동작하지 않음 | 낮음 | `authTabId`를 `storage.local`에 저장하고, 인증이 끝나거나 탭이 닫히면 지운다 |
| 웨일 사이드바에서 뱃지 레이아웃이 깨짐 | 낮음 | `content.css`에 좁은 화면용 스타일을 추가한다 |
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

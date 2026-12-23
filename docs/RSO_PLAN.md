# RSO(Riot Sign On) 구현 계획

작성일: 2026-12-22

## 개요

프로필 아이콘 변경 인증을 Riot 계정 직접 로그인(RSO)으로 바꾼다. 목표는 README 「신뢰 모델」의 "보장하지 않는 것" 두 가지를 없애는 것이다.

| 항목 | 지금 | RSO 이후 |
| --- | --- | --- |
| Riot 계정 소유권 | 닉네임 검색으로 등록. 타인 계정 연결을 서버가 못 막음. 아이콘 인증은 UI 게이트일 뿐 | Riot 로그인으로 서버가 PUUID를 직접 받음 |
| 최초 등록 티어 값 | 클라이언트가 보낸 tier/LP/`isVerified`를 그대로 저장 | 서버가 Riot API에서 직접 조회한 값만 저장 |

**핵심 설계:** 치지직 로그인은 그대로 기본 신원으로 두고, RSO는 "이 치지직 사용자에게 Riot 계정을 연결하는 절차"로만 쓴다. 서버는 RSO로 PUUID와 Riot ID만 확인하고 **Riot 토큰은 저장하지 않는다.** 이후 티어 조회와 갱신은 지금처럼 Production API 키와 PUUID로 한다.

## 이어서 할 일 (2026-12-23 기준)

다른 기기에서 이어갈 때 여기부터 본다. 확장 저장소는 `release/edge-whale` 브랜치를 체크아웃한다(`main`에는 아직 병합 전).

1. **TFT Production 키 교체 확인 (진행 중).**
   - 교체 전 기준값: 운영 백엔드에서 `GET /api/riot/tft/account/by-riot-id/Hide%20on%20bush/KR1?region=kr`로 받은 PUUID(옛 Personal 키 기준)
     `5Nef_Ehl5Bi79lCLiepApVMsJ_KeSg6uuz6qwaGhRPcHmk8MOK6_IImB-t1elUU_uIVyoedOgGcP_g`
   - 할 일: Railway에서 `RIOT_TFT_API_KEY`만 새 Production 키로 바꾸고, 재배포 후 같은 URL을 다시 호출해 PUUID를 비교한다.
     ```sh
     curl -s "https://chzzk-riot-tier-tracker-fastify-production.up.railway.app/api/riot/tft/account/by-riot-id/Hide%20on%20bush/KR1?region=kr"
     ```
   - 같으면 끝. 다르면 키를 되돌리고 아래 0단계의 「다르면」 작업(PUUID 이전 스크립트, 재조회 안전장치)을 한다.
2. **보안 수정:** 치지직 로그인 콜백의 열린 리다이렉트(0단계 첫 항목). 백엔드 `main`에서 바로 고쳐도 된다.
3. **Edge·웨일 1.3.2:** 개발자 모드 테스트, 스크린샷, 스토어 제출. 남은 항목은 [BROWSER_EXPANSION.md](BROWSER_EXPANSION.md) 참고. 제출 전에 웹 저장소 `docs/POLICY_UPDATES.md` B항목을 먼저 고친다.
4. **RSO 승인 대기:** 승인되면 1단계부터. 아래 「결정할 것」 4가지를 먼저 정한다.
5. **백엔드 로컬 `.env`:** git에 없으므로 기존 기기에서 옮겨야 한다. 운영은 Railway 환경 변수를 쓴다.

## 현재 상태

- **RSO 클라이언트:** 2026-12-22 신청 완료, 승인 대기. 연결된 Production 앱 ID `813994`.
- **등록한 값:**

  | 항목 | 값 |
  | --- | --- |
  | Game Access | League of Legends, Teamfight Tactics |
  | Redirect URI | `https://chzzk-riot-tier-tracker-fastify-production.up.railway.app/api/riot/auth/callback` |
  | Post Logout Redirect URI | `https://chzzk-riot-tier-tracker-web.vercel.app/demo` (실제로 쓰지 않음, 아래 「로그아웃」 참고) |
  | Privacy / Terms | 웹 `/privacy`, `/terms` |

- **바꾸려면** developer.riotgames.com에서 별도 요청을 해야 한다. 특히 Redirect URI는 등록한 값과 글자 하나까지 같아야 동작한다.

## RSO 기술 사양 (공식 문서 기준)

출처는 Riot 개발자 문서(LoL·TFT 페이지의 「RSO Integration」)와, 그 페이지가 링크한 공식 가이드 「Implementing Riot Sign On」(Google Docs)이다.

| 항목 | 내용 |
| --- | --- |
| 인가 | `GET https://auth.riotgames.com/authorize` — `client_id`, `redirect_uri`, `response_type=code`, `scope`(필수 `openid`), 선택 `state`, `login_hint`, `ui_locales` |
| 토큰 | `POST https://auth.riotgames.com/token` (form-urlencoded) — `grant_type=authorization_code`, `code`, `redirect_uri` |
| 클라이언트 인증 | 두 방식 중 Riot이 발급하는 쪽을 쓴다. **client_secret_basic**: `Authorization: Basic base64(client_id:client_secret)`. **private_key_jwt**: `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`, `client_assertion=<서명한 JWT>`. 가이드상 최근 클라이언트는 개인키(JWT) 방식으로 발급된다 |
| 토큰 응답 | `access_token`, `id_token`, `refresh_token`(`offline_access`일 때), `expires_in`(예시 600초), `token_type`, `scope`, `sub_sid`. 액세스 토큰은 암호화돼 있어 해독할 수 없다 |
| 스코프 | `openid`(필수), `cpid`(LoL 게임 지역, 예 `"KR"`), `offline_access`(리프레시 토큰) |
| 계정 조회 | `GET https://{asia\|americas\|europe}.api.riotgames.com/riot/account/v1/accounts/me` + `Authorization: Bearer <access_token>`. 클러스터마다 결과가 같다 |
| 지역 조회 | `GET https://auth.riotgames.com/userinfo` + Bearer → `{ sub, cpid }` |
| 로그아웃·폐기 | 문서에 엔드포인트가 없다 |
| PKCE | 문서에 언급이 없다 |

**우리가 쓸 스코프는 `openid cpid`다.** 연결할 때 한 번만 신원을 확인하면 되므로 `offline_access`(리프레시 토큰)는 요청하지 않는다. 그래서 Riot 토큰을 저장할 이유가 없고, 개인정보처리방침에도 "Riot 토큰은 저장하지 않는다"고 쓸 수 있다.

## 전체 흐름

```mermaid
sequenceDiagram
    participant P as 팝업
    participant B as background.js
    participant S as Fastify 서버
    participant R as Riot (auth / API)

    P->>S: POST /api/riot/auth/start (JWT)
    S->>S: state 생성, rso_states에 저장 (채널 ID, 10분)
    S-->>P: authorizeUrl
    P->>B: riot_login(authorizeUrl)
    B->>R: 새 탭으로 authorize 열기
    R-->>S: GET /api/riot/auth/callback?code&state
    S->>S: state 확인 후 즉시 삭제 (1회용)
    S->>R: POST /token (code 교환)
    S->>R: accounts/me, userinfo (PUUID, Riot ID, cpid)
    S->>R: LoL·TFT 랭크 조회 (API 키)
    S->>S: tier_cache upsert (is_verified = true)
    S-->>B: 302 /auth/riot/success?status=ok
    B->>B: 탭 닫기, riotLinkedAt 저장
    P->>S: GET /api/chzzk/tier-cache (다시 불러오기)
```

**state에 채널 ID를 묶는 이유:** RSO 탭은 브라우저 주소 이동이라 `Authorization` 헤더를 실을 수 없다. 그래서 팝업이 JWT를 담아 먼저 `start`를 호출하고, 서버가 만든 `state`를 그 사용자에게 묶어 둔다. 콜백은 `state`로만 누구의 연결인지 알아낸다. `state`는 추측할 수 없는 난수, 1회용, 10분 만료로 한다. 이것이 CSRF 방어도 겸한다.

## 단계별 작업

### 0단계: 선행 작업 (RSO 승인 전에 할 수 있음)

- [ ] **치지직 콜백의 열린 리다이렉트를 고친다 (보안, 우선).** `GET /api/chzzk/auth?redirect=...`가 받은 값을 쿠키에 넣고, 콜백이 그 주소로 `jwt_token`을 붙여 리다이렉트한다(`routes/chzzk/auth.ts`, `routes/chzzk/callback.ts`의 `basePath.startsWith('http')` 분기). 허용 목록 검사가 없어서, 공격자가 `redirect=https://공격자주소`를 넣은 링크를 보내 피해자가 로그인하면 **피해자의 JWT가 공격자 서버로 전달된다.** 허용 목록(서버 자신과 웹 도메인)에 있는 주소나 `/`로 시작하는 상대 경로만 받도록 바꾼다. RSO 콜백도 같은 구조로 만들 것이라 먼저 고쳐 둔다.
- [x] **TFT API 키를 확인한다.** Production 키는 현재 **TFT만** 받았다(앱 813994). LoL은 아직 Personal 키다. 백엔드는 `RIOT_TFT_API_KEY`와 `RIOT_LOL_API_KEY`를 따로 읽으므로, TFT 관련 경로(계정 검색·리그·매치·인증·티어 갱신)는 모두 TFT 키만 쓴다.
- [ ] **TFT 키를 Production 키로 교체한다.** 공개 서비스에 Personal 키를 쓰는 것은 규정 위반이므로 RSO와 관계없이 먼저 한다. 단, Railway 환경 변수만 바꾸면 안 될 수 있다.
  - **위험:** Riot의 PUUID는 앱마다 다르게 암호화된다(미검증). 그렇다면 `tier_cache`에 저장된 TFT 행의 `riot_puuid`(옛 Personal 키 기준)는 새 키로 조회할 때 `Exception decrypting` 400이 나고, 기존 사용자의 티어 갱신(`tier-refresh`)이 멈춘다.
  - **먼저 확인:** 로컬 백엔드 `.env`에 옛 키와 새 키를 넣고, 같은 Riot ID를 두 키로 조회해 PUUID가 같은지 비교한다. (이 PC에는 백엔드 `.env`가 아직 없어 다른 PC에서 옮겨야 한다.)
  - **같으면:** Railway의 `RIOT_TFT_API_KEY`만 바꾼다.
  - **다르면:** ① `tier_cache`의 TFT 행을 `riot_game_name`·`riot_tag_line`으로 새 키 account-v1에서 다시 조회해 `riot_puuid`를 덮어쓰는 1회성 이전 스크립트, ② `tier-refresh`에서 decrypt 400이 나면 Riot ID로 PUUID를 다시 받아 저장 후 1회 재시도하는 안전장치를 만든다. 순서는 코드 배포 → 키 교체 → 이전 스크립트 실행. 닉네임이 바뀐 계정은 실패 목록으로 남긴다.
- [ ] **LoL Production 키를 받는다.** 받기 전까지 LoL은 Personal 키로 유지한다. 교체할 때도 위와 같은 PUUID 확인·이전을 한다.
- [ ] **Riot 법적 고지를 팝업에 넣는다.** Riot 정책상 "[제품명] isn't endorsed by Riot Games..." 문구가 플레이어에게 잘 보이는 곳에 있어야 한다. 웹 `/terms`에는 넣었고, 팝업 설정 화면 하단에도 넣는다.

### 1단계: 백엔드

**DB**

- [ ] `rso_states` 테이블을 만든다: `state`(PK), `chzzk_channel_id`, `expires_at`. 기존 `verification_sessions`처럼 RLS를 켜고 서버만 쓴다.
- [ ] `tier_cache`에 `verified_via` 컬럼(`'rso' | 'icon' | null`)을 추가한다. 기존 아이콘 인증 사용자와 RSO 사용자를 구분해서 나중에 표시 정책을 정할 수 있게 한다.

**환경 변수**

- [ ] `RIOT_RSO_CLIENT_ID`, 그리고 발급 방식에 따라 `RIOT_RSO_CLIENT_SECRET` 또는 `RIOT_RSO_PRIVATE_KEY`. Railway에만 둔다.

**라우트** (`src/routes/riot/rso.ts` 새 파일)

- [ ] `POST /api/riot/auth/start` — JWT로 `requireSelf` 확인 → `state` 생성·저장 → `authorizeUrl` 반환. `scope=openid cpid`, `ui_locales=ko-KR`.
- [ ] `GET /api/riot/auth/callback`
  1. `code`, `state`가 없거나 `error` 파라미터가 오면 실패 페이지로 보낸다 (사용자가 로그인을 취소한 경우).
  2. `rso_states`에서 `state`를 찾아 **바로 삭제**한다. 없거나 만료면 실패.
  3. `/token`으로 코드를 교환한다 (클라이언트 인증 방식은 환경 변수에 따라).
  4. `accounts/me`(asia 클러스터)로 `puuid`, `gameName`, `tagLine`을, `userinfo`로 `cpid`를 받는다.
  5. `cpid`를 지역 키로 바꾼다 (`KR`→`kr`, `NA1`→`na` 등. `riot-api.ts`의 `REGION_TO_PLATFORM`을 거꾸로 쓴다).
  6. LoL(`league/v4/entries/by-puuid`)과 TFT(`tft/league/v1/by-puuid`) 랭크를 API 키로 조회해 **두 게임을 한 번에** `tier_cache`에 upsert한다. `is_verified=true`, `verified_via='rso'`. 언랭이어도 행을 만든다.
  7. 같은 PUUID가 **다른 치지직 채널에 이미 연결돼 있으면** 거부할지 옮길지 정한다 (아래 「결정할 것」).
  8. 캐시 무효화와 Realtime `tier_updated` 브로드캐스트는 기존 `tier-cache` 라우트와 같이 한다.
  9. 성공하면 `/auth/riot/success?status=ok`, 실패하면 `/auth/riot/success?status=error&reason=...`로 302. **JWT나 토큰은 URL에 넣지 않는다.** 리다이렉트 주소는 고정값이다.
- [ ] 받은 액세스 토큰은 응답 처리 후 버린다. 로그에도 남기지 않는다.

**기존 라우트**

- [ ] `POST /api/chzzk/tier-cache`: 클라이언트가 보낸 `isVerified`를 **무시하고 항상 false**로 저장한다. 구버전 확장(1.3.x)이 스토어에 남아 있는 동안 등록 자체는 막지 않되, 인증 표시는 RSO로만 얻게 한다.
- [ ] `POST /api/chzzk/tier-refresh`: `is_verified`, `verified_via`를 건드리지 않는지 확인한다.

### 2단계: 확장 (1.4.0)

- [ ] `background.js`: 지금의 `chzzk_login` 처리를 일반화해 `riot_login` 메시지도 받는다. 인증 탭 ID 저장 키를 따로 쓴다(`riotAuthTabId`). 완료 감지는 `/auth/riot/success` 경로로 한다. 탭을 닫고 `riotLinkResult`를 `storage.local`에 저장해 팝업이 결과를 알 수 있게 한다.
- [ ] 팝업 `RiotCard`: "Riot 계정으로 연결" 버튼 하나로 바꾼다. 연결되면 LoL과 TFT가 함께 표시된다.
- [ ] `useRiotAuth`: `register()`(검색 결과를 클라이언트가 저장하는 방식)를 RSO 시작 호출로 바꾼다. 연결 완료를 `storage.onChanged`로 감지해 `load()`한다.
- [ ] `useVerify`, `VerifyCard`(아이콘 인증)와 검색 기반 등록 UI를 뺀다. 검색 페이지를 다른 소환사 조회용으로 남길지는 「결정할 것」 참고.
- [ ] `chrome.identity`는 쓰지 않는다. 지금의 탭 방식 그대로라 Edge·웨일 호환성이 유지된다.

### 3단계: 웹·문서

- [ ] 웹 `docs/POLICY_UPDATES.md`의 「A. RSO 도입 시」 항목을 처리한다 (수집 시점, 처리 목적, 제3자 제공, 보관 기간, 이용약관 4항). 스코프를 `openid cpid`로 하고 토큰을 저장하지 않으므로, "Riot 계정 로그인 시 PUUID·Riot ID·게임 지역을 받으며 Riot 토큰은 저장하지 않는다"로 쓸 수 있다.
- [ ] README 「신뢰 모델」을 갱신한다. "보장하지 않는 것"에서 Riot 계정 소유권과 최초 등록 티어 값을 뺀다.
- [ ] Edge·웨일 스토어 제출 양식의 데이터 수집 항목과 권한 사유를 맞춘다.

### 4단계: 정리 (구버전 확장이 거의 사라진 뒤)

- [ ] `POST /api/chzzk/tier-cache`의 쓰기 경로와 `/api/verify/*`, `verification_sessions` 테이블을 없앤다.
- [ ] 표시 단계(`GET /api/tier`)에서 `is_verified`를 반영할지 정한다 (인증 표시 아이콘 등).

## 테스트

**제약:** Redirect URI를 운영 서버 주소 하나만 등록했다. 로컬(`localhost`)에서는 RSO 콜백을 받을 수 없다.

- 백엔드는 새 라우트만 추가하므로 **운영 서버에 먼저 배포해도 기존 사용자에게 영향이 없다.** 확장 UI가 RSO를 부르기 전까지는 아무도 호출하지 않는다.
- 개발자 모드로 불러온 확장(1.4.0 개발 빌드)으로 운영 서버에 붙어서 끝까지 테스트한다.
- 로컬 개발이 계속 필요하면 Riot에 `http://localhost:3000/api/riot/auth/callback`을 Redirect URI로 추가 요청한다. https만 허용될 가능성이 있다.

**체크리스트**

- [ ] 연결 성공: LoL·TFT 행이 서버 조회 값으로 생기고 `is_verified=true`, `verified_via='rso'`
- [ ] Riot 로그인 화면에서 취소: 탭이 닫히고 팝업에 실패 안내
- [ ] `state` 재사용(콜백 URL 새로고침), 만료(10분 후), 위조: 모두 거부
- [ ] 다른 채널에 이미 연결된 PUUID: 「결정할 것」에서 정한 대로 동작
- [ ] 언랭 계정: 행은 생기고 티어는 null
- [ ] KR 외 지역 계정: `cpid`로 지역이 맞게 잡힘
- [ ] 연결 해제(Unlink)·로그아웃: 기존과 같이 데이터 삭제
- [ ] 구버전 1.3.x로 등록: 여전히 되지만 `is_verified=false`
- [ ] Chrome, Edge, 웨일 각각에서 RSO 탭 흐름이 동작

## 로그아웃

Riot 문서에 로그아웃·토큰 폐기 엔드포인트가 없고, 우리는 토큰을 저장하지 않는다. 그래서 "Riot 로그아웃"은 따로 구현하지 않는다. 팝업의 연결 해제와 로그아웃은 지금처럼 우리 DB의 데이터만 지운다. 신청서에 넣은 Post Logout Redirect URI는 필수 입력이라 넣은 값이고 쓰이지 않는다.

## 결정할 것

1. **같은 Riot 계정을 여러 치지직 채널에 연결하는 것을 허용할지.** 부계정 치지직을 쓰는 사람이 있을 수 있지만, 허용하면 한 사람이 여러 채널에 같은 티어를 붙일 수 있다. 권장: **거부**하고 "다른 채널에 연결돼 있음, 그 채널에서 해제 후 다시 시도" 안내.
2. **기존 사용자(아이콘 인증·미인증) 처리.** 권장: 기존 배지는 그대로 두되 `verified_via`가 `rso`가 아니면 4단계 표시 정책에서 구분한다. 강제 재연결은 하지 않는다.
3. **검색 페이지를 남길지.** 등록용으로는 필요 없어진다. 다른 소환사 조회 기능으로 남길 수 있지만 Riot 정책상 문제는 없는지 확인이 필요하다. 권장: 1.4.0에서는 숨기고 반응을 본다.
4. **LoL·TFT를 한 번에 연결할지.** 같은 Riot 계정이므로 권장은 한 번에. 한쪽만 보이고 싶으면 기존 공개/비공개 토글로 끈다.
   - **단, LoL Production 키가 없는 동안은 TFT만 연결한다.** RSO로 받는 PUUID는 RSO 클라이언트의 앱(813994) 기준일 가능성이 높아, TFT Production 키와는 맞지만 LoL Personal 키로는 조회되지 않을 수 있다. 주 사용자층이 TFT이므로 1.4.0은 TFT 우선으로 내고, LoL은 Production 키를 받으면 추가한다.

## 일정과 순서

1. **Edge·웨일 1.3.2 배포를 먼저 끝낸다.** RSO는 승인 대기 중이고 기간을 알 수 없으므로, 기다리는 동안 1.3.2 스토어 배포와 0단계를 진행한다.
2. **RSO 승인 후:** 1단계(백엔드) 배포 → 2단계(확장 1.4.0) 개발자 모드 테스트 → 3단계(정책·README) 같은 날 반영 → 세 스토어에 1.4.0 제출.
3. **브랜치:** 확장은 1.3.2가 `main`에 합쳐진 뒤 `main`에서 `feat/rso` 브랜치를 만든다. 백엔드도 `feat/rso`.

## 참고 문서

- [Riot 개발자 문서 — LoL (RSO Integration 절)](https://developer.riotgames.com/docs/lol)
- [Riot 개발자 문서 — TFT](https://developer.riotgames.com/docs/tft)
- [Implementing Riot Sign On (공식 가이드)](https://docs.google.com/document/d/e/2PACX-1vTSthxkWOIqPFe8Xqqjv4Ona5pRa5W3X6bLg4I47X15gJjG9ae-HU5a0by7VIVLWdPMgB9fTr5gvQcY/pub)
- [Developer Portal — Personal 키 정책](https://developer.riotgames.com/docs/portal)
- 웹 저장소 `docs/POLICY_UPDATES.md`

# F1 경주 내기 (f1_race_261203)

## JIRA

없음(취미 프로젝트).

## 목적

지인끼리 하는 F1 경주 내기 휴대폰 웹게임. 플레이어는 차를 몰지 않고 경기를 보며 돈을 건다. 4분마다(3바퀴 2분 경기 + 쉬기 2분) 경기가 쉬지 않고 열리고, 아무도 접속하지 않아도 진행·정산된다. 실제 2026 그리드 11팀 22명, 매번 다른 코스·날씨, 우승 확률 배당, 매시간 돈 지급, 하루 시즌(자정에 돈 초기화), 꾸미기·정보 구매·1시간 팀 후원, 관리자 페이지. 도트 그래픽 중계 화면, 한글 화면.

## 현재 상태

2026-12-03 1단계 완료·배포: 서버가 10분마다 경기를 열고, https://yongbard.github.io/f1-race/ 에서 도트 중계·순위·다음 경기 배당·시상대를 본다.
2026-12-03 2단계 완료·배포: 아이디·비밀번호 로그인(비회원은 구경만), 시작 1,000·매시간 100, 다음 회차에 우승·3위 안·맞대결 베팅(회차 한도 500, 최종전 5000), 출발 7분 15초 뒤 자동 정산, 주간 드라이버·팀 챔피언십, 1주일 시즌 마감(돈 1 ~ 3위·챔피언 → 명예의 전당, 돈 1,000), 내 정보 탭, 동시 접속 30.
2026-12-04 3단계 완료·배포: 정보 탭(다음 회차 날씨 변화 확률 10, 팀별 타이어 계획 10, 드라이버 컨디션 140, 최종전 10배, 산 사람만), 후원 탭(팀 후원 → 다음 경기부터 그 팀이 최대 1% 빨라짐, 시즌 끝에 순위 + 예상보다 오른 만큼 0.5 ~ 2배로 돌려받음, 일찍 낼수록 몫이 큼), 꾸미기(업적 칭호, 닉네임 색 8개 300, 응원 깃발 11개 200, 영구), 시즌 마감에 후원 보상금·업적. 숨은 컨디션 폭 0.4 → 0.2.

2026-12-04 4단계 구현 완료(가지 stage4, 아직 배포 안 함): 3바퀴 2분 경기·4분 회차(하루 360경기), 타이어 빨리 닳음, 팀·선수 격차 줄임(SPREAD 0.09), 추월 많이(맨 앞 출발 우승 약 43%), 하루 시즌(한도 300, 최종전 = 하루 마지막 23:56 경기 3000), 맞대결 베팅 없앰, 출발 전 베팅 취소, 1시간 후원(다음 1시간 가장 많이 이긴 팀 맞히기, 팀별 고정 배수 ×2.78 ~ ×100, 56분 마감, 한 사람 한 시간 300까지), 정보 가격 20 / 110 / 170, 관리자(돈 주기·사용자 찾기·정지·이름 바꾸기·회차 무효·공지·서버 상태·기록·전체 리셋, admin.html), 전면 한글·초보자 화면(Pretendard 본문 + 도트 숫자), 도트 320×192·1인칭 원근. 2026-12-04 배포(서버 ade3a986, ADMIN_UID 설정), push. 시즌 시작 시각 옮기기(관리자 리셋 → 그 시각의 정시부터 24시간, 매일 그 시각에 초기화)도 배포(서버 15d09237, push e213d41).

2026-12-04 5단계 구현 완료(가지 stage5, 아직 배포 안 함): 선수 스타일 6가지·팀 스타일 4가지(공개, 결과에 영향), 선수 카드(순위표·랭킹의 선수를 누르면 스타일·능력치·오늘 성적, 따라가기는 카드 안), 피트에서 잃는 시간만큼 차가 멈춰 서는 장면, 줄 4개로 옆으로 비켜 추월(옆 화면 바퀴당 8000px), 1인칭에서 6초 앞 차까지 서서히 나타나고 옆으로 지나감, 체크무늬 결승선·깃발·결승 앞뒤 0.3배 슬로모션·우승 띠, 랭킹 탭(경기/베팅/정보/후원/랭킹/내 정보), 배당 최대 30배(넘으면 "가능성 낮음", 걸 수 없음, 후원도 같음). 능력 상위 8명 우승 약 78%(사용자 결정 70 ~ 80%): 격차 SPREAD 0.12, 출발 칸 0.001(맨 앞 출발 우승 45% → 19%), 타이어 계획이 실제 경기에서 고르게(소프트 0.33·하드 0.12), 컨디션 폭 0.015. 후원은 맥라렌 ×2.86, 페라리 ×3.69, 레드불 ×2.47, 메르세데스 ×12.5 만, 나머지 7팀은 가능성 낮음.

- 설계: docs/2026-12-03-f1-race-design.md, 4단계 docs/2026-12-04-f1-race-design4.md, 5단계 docs/2026-12-04-f1-race-design5.md, 관리자 기능 docs/2026-12-04-admin-features.md
- 1단계 구현 계획: docs/2026-12-03-f1-race-plan.md (작업 10개: 경기 시뮬레이션·배당·서버 회차 진행·중계 화면·배포). 아이폰 13 에서 부드럽게 돎 확인(2026-12-03)
- 2단계 구현 계획: docs/2026-12-03-f1-race-plan2.md (작업 8개: 돈·시즌 규칙, 표 v2·알람 일, 장부, 서버 로그인·베팅 메시지·동시 접속 상한, 로그인 화면, 베팅 창, 내 정보 탭, 배포). 완료
- 3단계 구현 계획: docs/2026-12-04-f1-race-plan3.md (작업 8개: 돈 쓰는 곳 규칙, 정보 가격 재기, 장부, 서버 메시지, 정보 탭, 후원 탭, 꾸미기, 배포)
- 4단계 구현 계획: docs/2026-12-04-f1-race-plan4.md (작업 13개). 완료, 배포
- 5단계 구현 계획: docs/2026-12-04-f1-race-plan5.md (작업 9개: 스타일, 피트 멈춤, 배당 30배·격차, 랭킹 탭, 선수 카드, 옆 화면 줄, 1인칭 추월, 결승, 기록). 완료, 배포 전
- 화면 시안: .superpowers/brainstorm/149-1796266299/content/race-screen.html (경기 화면 배치), pixel-style.html (도트 스타일 세 가지), 4단계 docs/mockups/2026-12-04-ui4.html

## 데이터

없음. 팀·드라이버 능력치는 대략적인 인상으로 직접 매긴다.

## 모델(출처)

없음.

## 폴더 구조

```
f1_race_261203/
├── README.md, HISTORY.md, .gitignore
├── package.json, tsconfig.json, vite.config.ts   화면 빌드(root src/client, base /f1-race/)와 시험 설정
├── wrangler.jsonc   Cloudflare Worker·Durable Object 설정 (이름 f1-race)
├── docs/            설계·계획, mockups/(화면 시안)
├── archive/tools/   안 쓰는 도구 (seasonspread.ts: 1주일 시즌 팀 순위 재기)
├── conversations/   대화 요약({날짜}.md), 원문(raw/)
├── logs/            실행 로그, 화면 확인 사진 (git 제외)
├── .superpowers/    설계 시안, 작업 기록 (git 제외)
└── src/
    ├── sim/         순수 경기 모듈 (Workers·브라우저·Node 공용, Math.random 금지)
    │   ├── rng.ts        시드 난수 (mulberry32, fork 로 갈래)
    │   ├── schedule.ts   회차 번호·시각 (회차 0 = 2026-11-30 00:00 KST, 4분 회차, 경기 2분)
    │   ├── grid.ts       2026 팀 11개·드라이버 22명과 능력치(대략), 한글 이름(ko), 스타일(선수 6·팀 4, STYLE_KO 화면 글, STYLE_FX 효과 크기), 격차 비율 SPREAD 0.12, 후원 효과 상한 0.0001
    │   ├── track.ts      코스 생성 (닫힌 곡선 64점, 구간 8개의 직선 정도)
    │   ├── round.ts      회차 준비: 3바퀴, 날씨, 숨은 값(컨디션 폭 0.015, 팀 타이어 계획 세 가지), 예선, 후원 효과(공개), 구간 시간 계산(paceOf, 타이어 소프트 0.33·하드 0.12, 스타일: 타이어·비·직선/코너)
    │   ├── race.ts       경기 시뮬레이션 → 타임라인 (타이어, 피트와 잃은 시간, 비, 리타이어, 세이프티카, 추월 기본 확률 0.75, 출발 칸 0.001, 스타일: 추월·수비·출발·사고·피트·날씨 교체, 120초에 멈춤)
    │   ├── odds.ts       배당(1위, 3위 안): 숨은 값을 새로 뽑아 300번 미리 돌림, 집 몫 10%, 한 알람에 4번, 최대 30배(넘으면 0 = 가능성 낮음)
    │   └── slice.ts      타임라인 자르기(서버)·이어 붙이기(화면)
    ├── shared/
    │   ├── protocol.ts   서버 ↔ 화면 메시지, DELAY_MS 12초, SYNC_MS 3초
    │   ├── economy.ts    돈·시간 규칙: 하루 시즌(360회차, 시작 정시는 setSeasonShift 로 옮김), 매시간 지급, 베팅 한도 300·최종전(23:56) 3000·검사, 배당금, 챔피언십 점수
    │   ├── loginid.ts    아이디 규칙(영문 소문자·숫자 4 ~ 16자), 가짜 이메일 ↔ 이름
    │   └── spend.ts      돈 쓰는 곳: 정보 가격, 꾸미기 물건, 1시간 후원(받는 시간·56분 마감, 한 시간 300까지, 팀별 배수, 효과, 1시간 1위 = 우승 수), 칭호 글
    ├── server/      Cloudflare Worker·Durable Object
    │   ├── cycle.ts      다음에 할 일 정하기 (준비 → 배당 → 출발 때 경기 → 2분 15초 정산, 정시 지급, 하루 마감, 1시간 후원 정산, 늦게 깨면 따라잡기)
    │   ├── schema.ts     SQLite 표·색인·쿼리. 표 v4(하드 리셋 resetGame: 게임 표를 DROP 하고 새로 만듦, admin_log·notice 는 남김)
    │   ├── testdb.ts     시험 도구: node:sqlite 를 서버 Db 모양으로
    │   ├── ledger.ts     장부: 돈이 움직이는 SQL 전부(베팅·취소, 150개씩 나눈 정산, 매시간 지급, 1시간 후원·정산, 정보·꾸미기 사기, 정지 검사, 하루 마감: 오늘의 큰손·돈 1 ~ 3위·명예의 전당)와 화면용 조회
    │   ├── admin.ts      관리자 동작(돈 주기, 사용자 찾기, 정지, 이름 바꾸기, 회차 무효, 공지, 리셋, 기록)
    │   ├── view.ts       sync 에 줄 답 (경과 시각까지만)
    │   ├── paddock.ts    Durable Object "패독": 알람 한 번에 일 하나, 웹소켓 메시지(sync, auth, bet, cancel, info, sponsor, intel, shop, wear, admin), 회차 준비 때 그 시간 후원 효과, 공지, 소켓에 사용자 붙이기, 내 정보 캐시
    │   ├── auth.ts       토큰 확인 (Supabase /auth/v1/user 에 묻기, 로컬은 dev:{아이디})
    │   ├── parse.ts      화면이 보낸 메시지 검사
    │   ├── sockets.ts    동시 접속 상한 30 (넘으면 오래된 비회원부터 닫기), 베팅 가능한 소켓인지, 관리자 소켓인지(ADMIN_UID), 다음 회차만 배당·숨은 값 읽기
    │   ├── worker.ts     Worker 입구 (/ws, /health, 10분 cron)
    │   ├── tsconfig.json Workers 타입용 (worker-configuration.d.ts 는 npx wrangler types 로 만듦)
    ├── client/      화면
    │   ├── clock.ts      서버 시각 맞추기
    │   ├── playback.ts   t 초의 차 상태(거리, 순위, 선두와 차, 타이어, 피트에 멈춘 남은 시간)
    │   ├── finish.ts     결승 슬로모션 (1위 결승 2초 전 ~ 1초 뒤 0.3배, 그 뒤 2배로 따라잡기)
    │   ├── net.ts        웹소켓: 3초마다 sync, 이어 붙이기, 답이 7초 없으면 다시 붙기, 열리면 auth, request(답 8초 기다림), 꽉 참(4000)이면 60초 뒤
    │   ├── auth.ts       로그인(Supabase Auth, 아이디 → 가짜 이메일), 사용자 번호, 개발 중 ?dev={아이디} 는 로컬 dev 토큰(?dev= 는 로그아웃 상태)
    │   ├── index.html, main.ts, style.css   화면 (서버 시각보다 12초 늦게, 30fps, 공지·다음 경기 줄·처음 안내)
    │   ├── admin.html, admin.ts   관리자 페이지 (메뉴에 없는 주소, 권한은 서버가 봄)
    │   ├── draw/         320×192 도트: sprites.ts(차 옆·뒤), lanes.ts(차마다 줄 4개 + 피트 줄, 겹치지 않게 그릴 자리), side.ts(옆 중계, 피트 줄, 결승선·깃발, 우승 띠), minimap.ts(미니맵 240×210), chase.ts(뒤에서 따라가기, 6초 앞까지 원근·흐림, 옆으로 지나가는 차, 결승선), podium.ts(시상대)
    │   ├── ui/           ko.ts(조사·경기 번호·타이어·베팅 문장), top.ts(다음 경기 줄·처음 안내·공지), board.ts(경기 탭 순위표, 줄 누르면 선수 카드), card.ts(선수 카드), rank.ts(랭킹 탭: 오늘 돈·선수·팀 순위, 명예의 전당), next.ts(베팅 탭: 다음 경기·배당(가능성 낮음)·내가 건 것·취소), betsheet.ts(베팅 창: 1위/3위 안, 남은 한도), tabs.ts, login.ts, intel.ts(정보 탭), sponsor.ts(1시간 후원 탭·창), look.ts(꾸민 이름), me.ts(내 정보: 돈·칭호·꾸미기·내 기록), admin.ts(관리자 페이지 조각)
    │   ├── settle.ts     정산 알림 (정산 전이던 베팅이 정산되면 회차별로 묶음)
    └── tools/
        ├── bench.ts      한 알람 일의 CPU 측정 (npm run bench)
        ├── smoke.ts      서버 확인: 이어 받기, 토큰을 주면 로그인·걸기·취소·공지 칸·순위·후원·관리자 거절·정보·꾸미기 거절 (npm run smoke [-- 주소 [토큰]])
        ├── spread.ts     팀 격차 재기: 팀별 경기 우승 %, 1시간 1위 % (npm run spread -- {시간 수} [{팀} {효과}])
        ├── boostcheck.ts 후원 효과 상한 고르기: 효과를 준 팀의 1시간 1위 % 변화 (npm run boostcheck -- {시간 수} {팀들} {효과들})
        ├── intelvalue.ts    정보마다 얼마나 이득인지 재기 → 정보 가격 (npm run intelvalue -- {회차 수})
        ├── stylecheck.ts 스타일별·조건별 우승 % (npm run stylecheck -- {경기 수})
        ├── stylefx.ts    스타일 하나를 켰을 때와 껐을 때 그 선수들의 우승 수 (npm run stylefx -- {경기 수} [{스타일}])
        ├── gridwin.ts    출발 자리별 우승 %, 능력 상위 8명 우승 %, 경기마다 30배 안 선수 수 (npm run gridwin -- {경기 수} {배당 볼 경기 수})
        └── planwin.ts    마른 날 타이어 계획별 우승 비율 (npx tsx src/tools/planwin.ts {경기 수})
```

## 실행

Node 24, npm.

```
npm install
npm test            시험 (vitest)
npm run typecheck   타입 검사
npm run bench       CPU 측정 (한 알람 일: 회차 준비, 경기, 배당 묶음, 정산 한 몫, 1시간 후원 정산, 하루 마감, 리셋 — 목표 p99 4ms 이하)
npm run intelvalue -- 600   정보 값 측정 (코어 1개, 약 3 ~ 4분)
npm run spread -- 1500      팀 격차 (1500시간 = 22,500경기, 약 1 ~ 2분), 선수 우승 최소·최대
npm run gridwin -- 3000 30  능력 상위 8명 우승 %, 출발 자리별 우승 %, 경기마다 30배 안 선수 수 (약 3분)
npm run stylefx -- 1500 attack   스타일 하나의 효과 (스타일을 빼면 10개 모두, 하나에 약 1분)
npm run boostcheck -- 4000 7,10 0.0002,0.0001   후원 효과 상한 (약 6분)
npm run dev:server  로컬 서버 (wrangler dev, http://127.0.0.1:8787)
npm run smoke -- ws://127.0.0.1:8787/ws dev:tester1   로컬 서버 확인 (.dev.vars 에 DEV_AUTH=1, ADMIN_UID=dev-admin1, git 제외)
npm run dev         화면 (http://localhost:5173/f1-race/), 서버 주소는 .env.local 의 VITE_SERVER_URL (없으면 ws://127.0.0.1:8787/ws).
                    로그인은 VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (없으면 구경만). 로컬 시험은 주소 뒤에 ?dev=tester1
                    관리자 페이지 http://localhost:5173/f1-race/admin.html?dev=admin1
npm run build       화면 빌드 → dist/
```

## 경로

- 로컬: C:\Users\USER\Desktop\yongbeom\f1_race_261203
- 화면: https://yongbard.github.io/f1-race/ , 관리자 https://yongbard.github.io/f1-race/admin.html (레포 yongbard/f1-race, main push 때 Actions 가 시험·빌드·배포, 레포 변수 VITE_SERVER_URL)
- 서버: https://f1-race.dydqkem.workers.dev (웹소켓 wss://f1-race.dydqkem.workers.dev/ws, Cloudflare 계정 dydqkem@gmail.com, 배포는 npx wrangler deploy. 관리자는 wrangler.jsonc vars 의 ADMIN_UID = 운영자 계정의 Supabase 사용자 번호, 비어 있으면 관리자 없음)
- 로그인: Supabase Auth, 프로젝트 f1-race (https://vhqtocjffyriemovnier.supabase.co, 공개 키 sb_publishable_ugZFQLyWCO4FHPSyJnLVCw_FWJpdN4X, 이메일 확인 꺼짐). 서버는 wrangler.jsonc vars, 화면은 레포 변수 VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY. 일주일 동안 아무도 로그인하지 않으면 Supabase 가 프로젝트를 멈춤 → 대시보드에서 다시 켜기(경기는 계속 돎)

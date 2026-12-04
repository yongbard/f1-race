# F1 경주 내기 (f1_race_261203)

## JIRA

없음(취미 프로젝트).

## 목적

지인끼리 하는 F1 경주 내기 휴대폰 웹게임. 플레이어는 차를 몰지 않고 경기를 보며 돈을 건다. 10분마다 경기가 쉬지 않고 열리고, 아무도 접속하지 않아도 진행·정산된다. 실제 2026 그리드 11팀 22명, 매번 다른 코스·날씨, 우승 확률 배당, 매시간 돈 지급, 1주일 시즌(돈 초기화), 꾸미기·정보 구매·팀 후원. 도트 그래픽 중계 화면.

## 현재 상태

2026-12-03 1단계 완료·배포: 서버가 10분마다 경기를 열고, https://yongbard.github.io/f1-race/ 에서 도트 중계·순위·다음 경기 배당·시상대를 본다.
2026-12-03 2단계 완료·배포: 아이디·비밀번호 로그인(비회원은 구경만), 시작 1,000·매시간 100, 다음 회차에 우승·3위 안·맞대결 베팅(회차 한도 500, 최종전 5000), 출발 7분 15초 뒤 자동 정산, 주간 드라이버·팀 챔피언십, 1주일 시즌 마감(돈 1 ~ 3위·챔피언 → 명예의 전당, 돈 1,000), 내 정보 탭, 동시 접속 30.
2026-12-04 3단계 구현(가지 stage3, 배포 전): 정보 탭(다음 회차 날씨 변화 확률 10, 팀별 타이어 계획 10, 드라이버 컨디션 140, 최종전 10배, 산 사람만), 후원 탭(팀 후원 → 다음 경기부터 그 팀이 최대 1% 빨라짐, 시즌 끝에 순위 + 예상보다 오른 만큼 0.5 ~ 2배로 돌려받음, 일찍 낼수록 몫이 큼), 꾸미기(업적 칭호, 닉네임 색 8개 300, 응원 깃발 11개 200, 영구), 시즌 마감에 후원 보상금·업적. 숨은 컨디션 폭 0.4 → 0.2.

- 설계: docs/2026-12-03-f1-race-design.md
- 1단계 구현 계획: docs/2026-12-03-f1-race-plan.md (작업 10개: 경기 시뮬레이션·배당·서버 회차 진행·중계 화면·배포). 아이폰 13 에서 부드럽게 돎 확인(2026-12-03)
- 2단계 구현 계획: docs/2026-12-03-f1-race-plan2.md (작업 8개: 돈·시즌 규칙, 표 v2·알람 일, 장부, 서버 로그인·베팅 메시지·동시 접속 상한, 로그인 화면, 베팅 창, 내 정보 탭, 배포). 완료
- 3단계 구현 계획: docs/2026-12-04-f1-race-plan3.md (작업 8개: 돈 쓰는 곳 규칙, 정보 가격 재기, 장부, 서버 메시지, 정보 탭, 후원 탭, 꾸미기, 배포)
- 화면 시안: .superpowers/brainstorm/149-1796266299/content/race-screen.html (경기 화면 배치), pixel-style.html (도트 스타일 세 가지)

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
├── docs/            설계·계획
├── conversations/   대화 요약({날짜}.md), 원문(raw/)
├── logs/            실행 로그, 화면 확인 사진 (git 제외)
├── .superpowers/    설계 시안, 작업 기록 (git 제외)
└── src/
    ├── sim/         순수 경기 모듈 (Workers·브라우저·Node 공용, Math.random 금지)
    │   ├── rng.ts        시드 난수 (mulberry32, fork 로 갈래)
    │   ├── schedule.ts   회차 번호·시각 (회차 0 = 2026-11-30 00:00 KST, 10분 회차)
    │   ├── grid.ts       2026 팀 11개·드라이버 22명과 능력치(대략), 후원 효과 상한 1%, 후원 없을 때 예상 팀 순위
    │   ├── track.ts      코스 생성 (닫힌 곡선 64점, 구간 8개의 직선 정도)
    │   ├── round.ts      회차 준비: 날씨, 숨은 값(컨디션 폭 0.2), 예선, 후원 효과(공개), 구간 시간 계산(paceOf)
    │   ├── race.ts       경기 시뮬레이션 → 타임라인 (타이어, 피트, 비, 리타이어, 세이프티카)
    │   ├── odds.ts       배당: 숨은 값을 새로 뽑아 300번 미리 돌림, 집 몫 10%, 한 알람에 2번
    │   └── slice.ts      타임라인 자르기(서버)·이어 붙이기(화면)
    ├── shared/
    │   ├── protocol.ts   서버 ↔ 화면 메시지, DELAY_MS 12초, SYNC_MS 3초
    │   ├── economy.ts    돈·시간 규칙: 시즌(1008회차), 매시간 지급, 베팅 한도·검사, 배당금, 챔피언십 점수
    │   ├── loginid.ts    아이디 규칙(영문 소문자·숫자 4 ~ 16자), 가짜 이메일 ↔ 이름
    │   └── spend.ts      돈 쓰는 곳: 정보 가격, 꾸미기 물건, 후원 효과·돌려받는 몫·보상 배수, 팀 순위, 칭호 글
    ├── server/      Cloudflare Worker·Durable Object
    │   ├── cycle.ts      다음에 할 일 정하기 (준비 → 배당 → 출발 때 경기 → 7분 15초 정산, 정시 지급, 시즌 마감, 늦게 깨면 따라잡기)
    │   ├── schema.ts     SQLite 표·색인·쿼리와 표 버전 올리기(v2: players, bets, standings, fame, meta / v3: sponsors, achievements, owned, intel, players 꾸미기 칸)
    │   ├── testdb.ts     시험 도구: node:sqlite 를 서버 Db 모양으로
    │   ├── ledger.ts     장부: 돈이 움직이는 SQL 전부(베팅, 150개씩 나눈 정산, 매시간 지급, 후원, 정보·꾸미기 사기, 시즌 마감: 후원 보상금·업적·명예의 전당)와 화면용 조회
    │   ├── view.ts       sync 에 줄 답 (경과 시각까지만)
    │   ├── paddock.ts    Durable Object "패독": 알람 한 번에 일 하나, 웹소켓 메시지(sync, auth, bet, info, sponsor, intel, shop, wear), 회차 준비 때 후원 효과, 소켓에 사용자 붙이기, 내 정보 캐시
    │   ├── auth.ts       토큰 확인 (Supabase /auth/v1/user 에 묻기, 로컬은 dev:{아이디})
    │   ├── parse.ts      화면이 보낸 메시지 검사
    │   ├── sockets.ts    동시 접속 상한 30 (넘으면 오래된 비회원부터 닫기), 베팅 가능한 소켓인지, 다음 회차만 배당·숨은 값 읽기
    │   ├── worker.ts     Worker 입구 (/ws, /health, 10분 cron)
    │   ├── tsconfig.json Workers 타입용 (worker-configuration.d.ts 는 npx wrangler types 로 만듦)
    ├── client/      화면
    │   ├── clock.ts      서버 시각 맞추기
    │   ├── playback.ts   t 초의 차 상태(거리, 순위, 선두와 차, 타이어, 피트)
    │   ├── net.ts        웹소켓: 3초마다 sync, 이어 붙이기, 답이 7초 없으면 다시 붙기, 열리면 auth, request(답 8초 기다림), 꽉 참(4000)이면 60초 뒤
    │   ├── auth.ts       로그인(Supabase Auth, 아이디 → 가짜 이메일), 개발 중 ?dev={아이디} 는 로컬 dev 토큰(?dev= 는 로그아웃 상태)
    │   ├── index.html, main.ts, style.css   화면 (서버 시각보다 12초 늦게, 30fps)
    │   ├── draw/         sprites.ts(도트 차), side.ts(옆 중계), minimap.ts(미니맵), chase.ts(뒤에서 따라가기), podium.ts(시상대)
    │   ├── ui/           board.ts(순위표, 📷, 내가 건 드라이버 노란 줄), next.ts(베팅 탭: 다음 경기·배당·내가 건 것), betsheet.ts(베팅 창: 우승/3위 안/맞대결, 금액 칩), tabs.ts(순위/베팅/정보/후원/내 정보), login.ts(로그인·가입·구경만 창), intel.ts(정보 탭), sponsor.ts(후원 탭·후원 창), look.ts(꾸민 이름), me.ts(내 정보: 돈·시즌 남은 시간·업적·칭호·꾸미기·돈 순위·챔피언십·내 기록·명예의 전당)
    │   ├── settle.ts     정산 알림 (정산 전이던 베팅이 정산되면 회차별로 묶음)
    └── tools/
        ├── bench.ts      한 알람 일의 CPU 측정 (npm run bench)
        ├── smoke.ts      서버 확인: 이어 받기, 토큰을 주면 로그인·걸기·내 돈·시즌 순위·후원·정보·꾸미기 거절 (npm run smoke [-- 주소 [토큰]])
        ├── seasonspread.ts  시즌(1008경기) 팀 순위와 후원 효과 재기 (npx tsx src/tools/seasonspread.ts {시즌 수} [{팀} {효과}])
        └── intelvalue.ts    정보마다 얼마나 이득인지 재기 → 정보 가격 (npm run intelvalue -- {회차 수})
```

## 실행

Node 24, npm.

```
npm install
npm test            시험 (vitest)
npm run typecheck   타입 검사
npm run bench       CPU 측정 (한 알람 일: 회차 준비, 경기, 배당 묶음, 정산 한 몫, 시즌 마감 — 목표 p99 4ms 이하)
npm run intelvalue -- 150   정보 값 측정 (코어 1개, 약 2 ~ 3분)
npx tsx src/tools/seasonspread.ts 4   후원 없을 때 시즌 팀 순위 (4시즌, 약 8초)
npm run dev:server  로컬 서버 (wrangler dev, http://127.0.0.1:8787)
npm run smoke -- ws://127.0.0.1:8787/ws dev:tester1   로컬 서버 확인 (.dev.vars 에 DEV_AUTH=1, git 제외)
npm run dev         화면 (http://localhost:5173/f1-race/), 서버 주소는 .env.local 의 VITE_SERVER_URL (없으면 ws://127.0.0.1:8787/ws).
                    로그인은 VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (없으면 구경만). 로컬 시험은 주소 뒤에 ?dev=tester1
npm run build       화면 빌드 → dist/
```

## 경로

- 로컬: C:\Users\USER\Desktop\yongbeom\f1_race_261203
- 화면: https://yongbard.github.io/f1-race/ (레포 yongbard/f1-race, main push 때 Actions 가 시험·빌드·배포, 레포 변수 VITE_SERVER_URL)
- 서버: https://f1-race.dydqkem.workers.dev (웹소켓 wss://f1-race.dydqkem.workers.dev/ws, Cloudflare 계정 dydqkem@gmail.com, 배포는 npx wrangler deploy)
- 로그인: Supabase Auth, 프로젝트 f1-race (https://vhqtocjffyriemovnier.supabase.co, 공개 키 sb_publishable_ugZFQLyWCO4FHPSyJnLVCw_FWJpdN4X, 이메일 확인 꺼짐). 서버는 wrangler.jsonc vars, 화면은 레포 변수 VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY. 일주일 동안 아무도 로그인하지 않으면 Supabase 가 프로젝트를 멈춤 → 대시보드에서 다시 켜기(경기는 계속 돎)

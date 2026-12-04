# HISTORY

## 2026-12-03

- 한 일: 아이디어 정리와 설계. 도트 화면 시안 두 개(스타일 세 가지 비교, 경기 화면 배치). 무료로 늘 켜진 서버를 조사해 Cloudflare Durable Objects 무료 플랜으로 결정.
- 데이터: 없음
- 설정: GitHub Pages + Cloudflare Workers·Durable Objects + Supabase Auth, Vite + TypeScript + Canvas 2D
- 결과: docs/2026-12-03-f1-race-design.md, .superpowers/brainstorm/149-1796266299/content/
- 같은 날: 설계 승인, 1단계 구현 계획 docs/2026-12-03-f1-race-plan.md (작업 10개)
- 같은 날: 1단계 Task 1 — git init(가지 stage1), Vite + TypeScript + vitest 뼈대, 시드 난수(src/sim/rng.ts), 회차 시각(src/sim/schedule.ts). 시험 7개 통과.
- 같은 날: Task 2 — 2026 그리드와 능력치, 코스 생성(직선 정도 평균 0.53, 표준편차 0.10), 회차 준비(날씨 50/30/20, 숨은 값, 예선). 시험 17개.
- 같은 날: Task 3 — 경기 시뮬레이션(src/sim/race.ts). 2000판 보정: 최강 팀(McLaren) 우승 26%, 꼴찌 팀도 우승 있음, 리타이어 1.26/판, 세이프티카 0.37/판, 선두 완주 평균 347초, 가장 늦은 완주 415초. 이 PC 에서 경기 하나 0.61ms, 회차 준비 0.69ms. 시험 26개.
- 같은 날: Task 4 — 배당(src/sim/odds.ts)과 CPU 측정(src/tools/bench.ts). 처음 측정에서 회차 준비 p99 9ms(코스 꼬임 검사), 경기 p99 4.09ms 로 기준 초과 → 꼬임 검사를 64점만, 경기 코드에서 바뀌는 변수를 잡는 클로저 제거, 통과 시각 1/1000초 반올림. 최종(이 PC, 200회차): 회차 준비 p50 0.62 / p99 1.20ms, 경기+저장 p50 0.79 / p99 1.51ms, 배당 4번 묶음 p50 2.39 / p99 3.89ms → ODDS_CHUNK 4 (400번 = 알람 100번). 예선은 숨은 컨디션과 무관하게 바꿈(배당이 실제 결과와 0.11 어긋나서). 시험 31개.
- 같은 날: Task 5 — 타임라인 자르기·합치기(src/sim/slice.ts), 메시지(src/shared/protocol.ts), 회차 진행 규칙(src/server/cycle.ts), sync 답(src/server/view.ts). 경기 기록의 젖은 정도는 5초 간격 점. 시험 47개.
- 같은 날: Task 6 — Durable Object 패독(src/server/paddock.ts)과 Worker(src/server/worker.ts), wrangler 4.170. 로컬 wrangler dev 에서 smoke 확인: 회차 514 경기 계산, 이어 받기 맞음, 다음 회차 배당 약 50초 만에 채워짐, 오류 없음. 알람이 빠질 때를 대비해 10분 cron 으로 패독을 깨움.
- 같은 날: Task 7 — 화면 쪽 서버 시각 맞추기(src/client/clock.ts), 재생(src/client/playback.ts), 웹소켓 연결(src/client/net.ts). 시험 59개.
- 같은 날: Task 8 — 도트 중계 화면(옆 중계 + 미니맵, 📷 로 뒤에서 따라가기, 순위표). 로컬 서버 + vite 로 420×860 창에서 확인: 차가 움직이고 순위·차이가 바뀜, 따라가기 전환·복귀, 새로고침해도 같은 장면에서 이어짐, 콘솔 오류 없음. 사진 logs/2026-12-03-task8-*.jpg
- 같은 날: Task 9 — 베팅 탭(다음 경기 코스·성격·날씨·예선·배당, 베팅 단추는 꺼 둠), 시상대와 다음 코스 소개. 로컬에서 R#515 7:00 에 시상대(RUS 1위)·최종 순위·다음 코스 미니맵, 10:00 에 R#516 중계로 넘어감 확인. 사진 logs/2026-12-03-task9-*.jpg
- 같은 날: 사용자 승인으로 공개 레포 yongbard/f1-race 만들고 main push, Pages(Actions) 켬. Actions 성공, https://yongbard.github.io/f1-race/ 200. 서버(Cloudflare)는 아직 배포 전이라 화면은 '연결 중…'.
- 같은 날: 전체 코드 검토(새 검토자) 반영. (1) 알람마다 rounds 표 전체를 읽어 무료 플랜 하루 읽기 한도(500만 줄)를 이틀째부터 넘길 문제 → 쿼리를 둘로 나누고 부분 색인(src/server/schema.ts), node:sqlite 로 실행 계획 시험. (2) 열린 채로 죽은 웹소켓 → 답이 11초 없으면 다시 붙기. (3) 옛 소켓 알림이 새 소켓 타이머를 끄던 문제 → 옛 소켓 알림 무시. (4) 화면 지연 6초/동기화 5초는 여유가 없어 차가 구간 끝에서 멈칫 → 12초/3초, 시험으로 고정. 이 과정에서 시뮬레이션 버그 발견: 피트에 들어간 차 뒤의 차가 피트 손실만큼 같이 막힘 → 앞차보다 1초 넘게 빠르면 다툼 없이 지나감(세이프티카 중 포함). 재측정(PC 사용률 37%): 경기 p99 1.75ms, 배당 2번 묶음 p99 2.76ms → ODDS_CHUNK 2, ODDS_RUNS 300 (알람 하루 약 21,600번). 2000판 보정: 최강 팀 우승 30%, 리타이어 1.29/판, 선두 평균 350초. 시험 64개.
- 같은 날: 사용자 승인으로 서버 배포(npx wrangler deploy) → https://f1-race.dydqkem.workers.dev, 10분 cron. smoke 확인(회차 521, 이어 받기 맞음). 레포 변수 VITE_SERVER_URL 설정 후 main push.
- 같은 날: 배포 뒤 30분 실제 기록(npx wrangler tail, logs/tail-2026-12-03.jsonl, logs/tailstat.cjs 로 집계). 이벤트 246개 모두 정상(예외 0, CPU 초과로 멈춘 것 0). 알람 228번: CPU 중앙값 2ms, 85% 가 3ms 이하, 10ms 넘은 것 22번(약 10%, 최대 39ms) — 새 회차 시작 직후 몇 초에 몰림(처음 실행 때 JIT 로 보임). 무료 플랜 10ms 를 넘었지만 Cloudflare 가 멈추지 않음. 멈추더라도 알람은 자동 재시도되고 일은 저장 전에 끝나므로 다시 하면 됨. 계속 지켜볼 것: 대시보드에서 알람 오류가 생기면 ODDS_CHUNK 를 1로.
- 같은 날: 사용자가 아이폰 13 에서 배포 화면이 부드럽게 돎을 확인. 2단계 구현 계획 작성(docs/2026-12-03-f1-race-plan2.md, 작업 8개). 만드는 사람이 정한 값: 회차당 베팅 한도 500(최종전 5000), 최소 10, 회차당 20개, 정산은 출발 7분 15초 뒤(화면 12초 지연 때문), 이름 = 로그인 아이디, 동시 웹소켓 30개, 토큰은 패독이 Supabase /auth/v1/user 로 확인.
- 같은 날: 2단계 시작(가지 stage2, 직접 실행). Task 1 — 돈·시간 규칙(src/shared/economy.ts: 시작 1000, 매시간 100, 회차 한도 500·최종전 5000, 최소 10, 회차당 20개, 정산 출발 + 7분 15초, 점수 25 ~ 1), 아이디 규칙(src/shared/loginid.ts, 도메인 f1-race.invalid). 시험 73개.
- 같은 날: Task 2 — 표 v2(src/server/schema.ts: players, bets, standings, fame, meta, 정산 안 된 회차 부분 색인, 1단계 회차는 정산됨으로) 와 알람 일 추가(src/server/cycle.ts: 정산, 매시간 지급, 시즌 마감, 시즌을 넘겨 깨어나면 지급 → 마감 → 지급). 시험 80개.
- 같은 날: Task 3 — 장부(src/server/ledger.ts): 베팅(검사 후 돈 빼기), 정산(배당금·점수, 두 번 해도 한 번, 150개씩 나눠 여러 알람), 매시간 지급, 시즌 마감(돈 1 ~ 3위·챔피언 드라이버·팀 → 명예의 전당, 돈 1000), 화면용 조회. 패독 알람에 연결. 측정(node:sqlite): 정산 한 몫 p50 0.7ms, 시즌 마감 200명 p50 0.2ms. 처음엔 1000개 한 번에 p50 14ms 라 나눔. 시험 94개.
- 같은 날: Task 4 — 서버 연결: 웹소켓 메시지 auth(토큰을 Supabase /auth/v1/user 로 확인, 로컬은 dev 토큰)·bet·info, sync 답에 내 정보(me, 메모리 캐시), 동시 접속 상한 30(넘으면 오래된 비회원부터 닫음, 코드 4000), 메시지 검사(src/server/parse.ts). 로컬 wrangler dev(1단계 로컬 DB 를 v2 로 올림)에서 smoke: 로그인 → R#528 우승 100 걸기 → 💰1000 → 900, 시즌 순위에 이름, 지금 회차 베팅 거절. 시험 110개.
- 같은 날: Task 5 — 화면 로그인(src/client/auth.ts, ui/login.ts: 로그인·가입·구경만, jamo_word 와 같은 아이디 규칙), 머리줄 💰 돈·[로그인], net.ts 에 auth·request·꽉 참 처리, @supabase/supabase-js 설치. 로컬(dev 토큰)에서 tester1 💰1,000(걸고 900 → 16시 지급 +100), ?dev= 로 로그인 창·잘못된 아이디 문구·가입 전환·tester2 로그인·구경만 뒤 다시 안 뜸 확인, 콘솔 오류 없음. 사진 logs/2026-12-03-task5-login.jpg. 시험 113개.
- 같은 날: Task 6 — 베팅 창(src/client/ui/betsheet.ts: 우승/3위 안/맞대결, 칩 10·50·100·전부, 맞으면 받을 돈 미리 보기, 실패 문구), 베팅 탭에서 드라이버 눌러 걸기·내가 건 것, 순위표 노란 줄·미니맵 노란 테두리, 정산 알림(src/client/settle.ts). 로컬(dev 토큰 tester1): R#528 PIA 우승 100 → 7분 15초 뒤 알림 'R#528 정산 +208 (건 돈 100)'·💰1,208, R#529 VER 100 + 전부 400 → 💰708, 한도를 다 쓰면 칩 꺼짐, R#529 출발 뒤 VER 줄 노랑. 사진 logs/2026-12-03-task6-mine.jpg. 시험 116개.
- 같은 날: Task 7 — 내 정보 탭(src/client/ui/me.ts): 내 돈·로그아웃, 시즌 남은 시간, 이번 시즌 돈 순위(지난 시즌 트로피 🏆🥈🥉), 드라이버·팀 챔피언십, 내 기록 30개, 명예의 전당. 열 때와 30초마다 서버에 물음. 로컬에서 tester1·tester2 순위, R#527·528 점수, 내 기록(R#528 +208), 로그아웃 확인. 명예의 전당은 가짜 값으로 그려 확인. 사진 logs/2026-12-03-task7-me.jpg, task7-fame.jpg. 시험 118개.
- 같은 날: 마지막 검토(새 검토자) 반영. (1) 표 v1 → v2 올리기가 배포 서버의 지난 경기 약 1000줄(각 약 20KB)을 다시 써서 CPU 한도를 몇 배 넘을 문제 → 줄은 그대로 두고 meta settled_below 경계 아래는 정산된 것으로 봄(실제 크기 측정 p50 0.85ms). (2) 조작한 회차 번호의 베팅이 지난 회차를 읽어 메모리에 쌓는 문제 → 다음 회차가 아니면 읽지 않음. 사소한 것 8개는 미룸(.superpowers 기록). 시험 120개.
- 같은 날: Task 8 준비 — 사용자가 Supabase 새 프로젝트 f1-race 를 만들고 주소·공개 키(publishable)를 줌. 설정 확인(이메일 확인 꺼짐, 가입 열림). wrangler.jsonc vars, .github/workflows/pages.yml 빌드 env 에 넣음. 빌드 확인.
- 같은 날: 사용자 승인으로 2단계 배포. (1) npx wrangler deploy(버전 663d7460), 첫 접속에서 표 v2 로 올림 CPU 1ms 이하, 오류 없음, 배포 서버는 dev 토큰 거절 확인. (2) 레포 변수 VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY. (3) stage2 를 main 에 ff 로 합쳐 push(fd07d7b..5e17845), Actions 성공, 배포 화면에 로그인 창·탭 3개, 콘솔 오류 없음. 사진 logs/2026-12-03-stage2-deployed.jpg. 실제 기록 logs/tail-2026-12-03-stage2.jsonl.

## 2026-12-04

- 3단계 계획(docs/2026-12-04-f1-race-plan3.md, 작업 8개). 측정(src/tools/seasonspread.ts, 시즌 1008경기 × 4): 후원이 없으면 팀 순위가 매번 같음(McLaren, Red Bull, Ferrari, Mercedes, Williams, Aston Martin, Racing Bulls, Haas, Audi, Alpine, Cadillac). 후원 효과 3% 면 Cadillac 우승 → 사용자 결정으로 상한 1%, 보상 배수 = 순위 기본(1위 1.5 ~ 11위 0.5) + 0.2 × (예상 순위 − 실제 순위), 0.5 ~ 2배.
- Task 1 — 돈 쓰는 곳 규칙(src/shared/spend.ts: 정보 가격, 닉네임 색 8개 300, 응원 깃발 11개 200, 후원 효과 boostOf(반 효과 20,000), 돌려받는 몫(후원금 × 남은 시즌 비율), 보상 배수, 팀 순위, 칭호 글), BOOST_MAX 0.01, EXPECT_RANK, 회차 공개 정보에 boost. 시험 128개.
- Task 2 — 정보 값 측정(src/tools/intelvalue.ts, npm run intelvalue -- 150, 코어 1개 약 2 ~ 3분). 회차마다 산 숨은 값만 고정해 400번 돌린 우승 확률로 "배당 30 이하 중 확률 × 배당 > 1.1 인 차에 500" 을 걸고 실제 경기로 정산.

```
컨디션 폭(초/바퀴)  회차 수  날씨       타이어 계획  컨디션
0.4 (이전)          150     -6 (118)   +270 (155)  +1,121 (187)
0.2 (지금)          150     -116 (52)  +10 (78)    +282 (91)
```
  (회차당 평균 이익, 괄호는 표준오차. 정보 없이 같은 전략은 집 몫 때문에 걸지 않아 0.)
  0.4 면 컨디션 하나로 건 돈의 2배 넘게 벌어 최종전(한도 5000)에서 게임이 깨짐 → 숨은 컨디션 폭을 0.2 로 줄임(설계 5.5 "조금씩"). 팀 예상 순위는 그대로. 가격: 컨디션 140, 날씨 10, 타이어 계획 10(표준오차 2배 안이라 약한 정보). 최종전은 베팅 한도처럼 10배.
- Task 3 — 장부(src/server/ledger.ts): 후원(시즌별, 몫 = 후원금 × 남은 시즌 비율), 팀별 후원 효과, 정보 사기(다음 회차·출발 전만, 다시 받으면 무료), 꾸미기 사기·달기(갖지 않은 것은 거절), 시즌 마감에 후원 보상금 → 업적(메인 스폰서, 후원 팀 우승, 돈 1 ~ 3위) → 전당 → 돈 1,000. 표 v3(sponsors, achievements, owned, intel, players 꾸미기 칸). 측정: 후원 600줄·200명 시즌 마감만 따로 p50 1.5ms, p99 3.0ms. 시험 139개.
- Task 4 — 서버 연결: 회차 준비 때 그 시즌 후원금으로 후원 효과를 정해 공개 정보에 넣고 배당·경기에 씀(배포 전 준비된 회차는 0), 메시지 sponsor·intel·shop·wear, info sponsor. 로컬 smoke 모두 OK(후원 50, 컨디션 정보 140, 다시 받아도 돈 그대로, 지금 회차 정보 거절, 없는 칭호 거절).
- Task 5 — 정보 탭(src/client/ui/intel.ts), 탭 5개. 로컬 확인 사진 logs/2026-12-04-task5-intel.jpg.
- Task 6 — 후원 탭·후원 창(src/client/ui/sponsor.ts): 팀별 순위·예상 순위·배수·합·효과·위 3명·내 후원, 창에 몫 비율과 돌려받을 돈 미리 보기. 로컬에서 두 아이디로 Williams 800 확인, 후원 효과는 그다음 준비되는 회차부터. 사진 logs/2026-12-04-task6-sponsor.jpg.
- Task 7 — 꾸민 이름(src/client/ui/look.ts), 내 정보 탭 업적·칭호·꾸미기. 로컬에서 색·깃발 사서 달기 확인. 사진 logs/2026-12-04-task7-deco.jpg.
- 같은 날: 마지막 검토(새 검토자) 반영 — 개막전 출발 ~ 지난 시즌 마감 사이 후원 막음, 후원 업적을 몫 기준으로. 시험 155개. 사용자 승인으로 3단계 배포: npx wrangler deploy(버전 4d1057aa), 첫 접속에서 표 v3 로 올림, 배포 서버 smoke(이어 받기)·후원 정보 답 확인. stage3 를 main 에 ff 로 합쳐 push(5e17845..25bdc3e), Actions 성공, 배포 화면에 탭 5개·정보·후원 탭, 콘솔 오류 없음. 배포 뒤 기록(logs/tail-2026-12-04-stage3.jsonl): 이벤트 108개 모두 ok, 알람 77번 CPU 중앙값 2ms·최대 18ms(배포 직후, 멈춘 것 없음), 예외는 끊긴 소켓 닫기(1006) 하나(2단계부터 있던 것).

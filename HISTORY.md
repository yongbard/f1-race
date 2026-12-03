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

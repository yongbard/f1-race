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

// 패독 SQLite 표와 쿼리. 무료 플랜의 하루 읽기 한도 때문에 알람마다 쓰는 쿼리는 표 전체를 읽지 않는다.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS rounds(
    round INTEGER PRIMARY KEY, status TEXT NOT NULL, pub TEXT NOT NULL, secret TEXT NOT NULL,
    pub_seed INTEGER NOT NULL, odds_acc TEXT, odds TEXT, race_seed INTEGER, timeline TEXT)`,
  // 경기하지 않은 회차만 담는 부분 색인 (보통 0 ~ 2줄)
  "CREATE INDEX IF NOT EXISTS pending ON rounds(round, status) WHERE status != 'raced'",
];

// 지금 회차부터
export const Q_RECENT = 'SELECT round, status FROM rounds WHERE round >= ?';
// 경기하지 않은 회차 (늦게 깨어났을 때 따라잡기)
export const Q_PENDING = "SELECT round, status FROM rounds WHERE status != 'raced'";

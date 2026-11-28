-- 방송 1000일 기념 메시지 테이블
CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname   TEXT    NOT NULL,
  content    TEXT    NOT NULL,           -- 에디터에서 작성한 HTML (허용 태그만)
  color      TEXT    NOT NULL DEFAULT 'cream',
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

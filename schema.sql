-- 방송 1000일 기념 메시지 테이블
CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname   TEXT    NOT NULL,
  content    TEXT    NOT NULL,           -- 에디터에서 작성한 HTML (허용 태그만)
  color      TEXT    NOT NULL DEFAULT 'cream',
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 도배 방지용 기록 (IP는 해시로만 저장, 하루 지나면 자동 삭제)
-- 서버가 처음 글을 받을 때 자동으로 만들기 때문에 직접 실행하지 않아도 됩니다.
CREATE TABLE IF NOT EXISTS post_log (
  ip_hash    TEXT    NOT NULL,
  created_at INTEGER NOT NULL
);

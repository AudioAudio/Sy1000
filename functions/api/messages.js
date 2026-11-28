// GET  /api/messages?before=<id>&limit=30  → 최신순 목록
// POST /api/messages  { nickname, content, color } → 메시지 저장

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

const COLORS = ["cream", "pink", "sky", "mint", "lavender", "gold"];
const MAX_NICK = 20;
const MAX_TEXT = 1000;   // 글자 수(태그 제외)
const MAX_HTML = 20000;  // 저장되는 HTML 길이

// 서버 측 1차 정리: 허용 태그 이외 제거 + 위험한 속성 제거
// (화면에 그릴 때 브라우저에서 한 번 더 엄격하게 정리합니다)
function roughSanitize(html) {
  return html
    .replace(/<(script|style|iframe|object|embed|svg|math|template)[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(?!\/?(b|strong|i|em|u|s|strike|br|div|p|span|font)\b)[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/expression\s*\(/gi, "");
}

const textLength = (html) =>
  html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z#0-9]+;/gi, "x")
    .trim().length;

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const before = parseInt(url.searchParams.get("before") || "", 10);
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "30", 10) || 30, 1), 60);

  const stmt = Number.isFinite(before)
    ? env.DB.prepare(
        "SELECT id, nickname, content, color, created_at FROM messages WHERE id < ? ORDER BY id DESC LIMIT ?"
      ).bind(before, limit + 1)
    : env.DB.prepare(
        "SELECT id, nickname, content, color, created_at FROM messages ORDER BY id DESC LIMIT ?"
      ).bind(limit + 1);

  const [{ results }, count] = await Promise.all([
    stmt.all(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM messages").first(),
  ]);

  const hasMore = results.length > limit;
  return json({
    messages: hasMore ? results.slice(0, limit) : results,
    hasMore,
    total: count?.total ?? 0,
  });
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "잘못된 요청이에요." }, 400);
  }

  const nickname = String(body.nickname || "").replace(/[<>]/g, "").trim();
  const raw = String(body.content || "");
  const color = COLORS.includes(body.color) ? body.color : "cream";

  if (!nickname) return json({ error: "닉네임을 입력해 주세요." }, 400);
  if ([...nickname].length > MAX_NICK) return json({ error: `닉네임은 ${MAX_NICK}자까지 가능해요.` }, 400);
  if (raw.length > MAX_HTML) return json({ error: "메시지가 너무 길어요." }, 400);

  const content = roughSanitize(raw);
  const len = textLength(content);
  if (len === 0) return json({ error: "메시지 내용을 입력해 주세요." }, 400);
  if (len > MAX_TEXT) return json({ error: `메시지는 ${MAX_TEXT}자까지 가능해요.` }, 400);

  const row = await env.DB.prepare(
    "INSERT INTO messages (nickname, content, color) VALUES (?, ?, ?) RETURNING id, created_at"
  )
    .bind(nickname, content, color)
    .first();

  return json({ ok: true, id: row.id, created_at: row.created_at }, 201);
}

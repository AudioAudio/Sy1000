// POST   /api/messages              누구나 작성 (도배 방지 있음)
// GET    /api/messages?before=<id>  관리자·스트리머 비밀번호 필요
// DELETE /api/messages?id=<id>      관리자 비밀번호 필요
import { json, requireRole, sha256, toHex } from "../../lib/auth.js";
import { hasBannedWord, maskHtml, maskText } from "../../lib/filter.js";

const COLORS = ["cream", "pink", "sky", "mint", "lavender", "gold"];
const MAX_NICK = 20;
const MAX_TEXT = 1000;   // 글자 수(태그 제외)
const MAX_HTML = 20000;  // 저장되는 HTML 길이

// 도배 방지: 같은 사람(IP)이 RATE_WINDOW 초 안에 RATE_MAX 개까지만
const RATE_MAX = 3;
const RATE_WINDOW = 600;

// 서버 측 1차 정리 (화면에 그릴 때 브라우저에서 한 번 더 엄격하게 정리)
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
  const auth = await requireRole(request, env);
  if (auth instanceof Response) return auth;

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
  // 금칙어 목록이 나중에 바뀌어도 기존 메시지에 적용되도록 보여줄 때도 한 번 더 가림
  const list = (hasMore ? results.slice(0, limit) : results).map((m) => ({
    ...m,
    nickname: maskText(m.nickname, env),
    content: maskHtml(m.content, env),
  }));

  return json({
    messages: list,
    hasMore,
    total: count?.total ?? 0,
    role: auth.role,
  });
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "잘못된 요청이에요." }, 400);
  }

  // 봇이 채우는 숨은 칸 — 채워져 있으면 저장하지 않고 성공한 척
  if (body.website) return json({ ok: true }, 201);

  const nickname = String(body.nickname || "").replace(/[<>]/g, "").trim();
  const raw = String(body.content || "");
  const color = COLORS.includes(body.color) ? body.color : "cream";

  if (!nickname) return json({ error: "닉네임을 입력해 주세요." }, 400);
  if ([...nickname].length > MAX_NICK) return json({ error: `닉네임은 ${MAX_NICK}자까지 가능해요.` }, 400);
  if (hasBannedWord(nickname, env)) return json({ error: "사용할 수 없는 닉네임이에요. 다른 닉네임으로 바꿔 주세요." }, 400);
  if (raw.length > MAX_HTML) return json({ error: "메시지가 너무 길어요." }, 400);

  const content = maskHtml(roughSanitize(raw), env); // 금칙어는 * 로 가려서 저장
  const len = textLength(content);
  if (len === 0) return json({ error: "메시지 내용을 입력해 주세요." }, 400);
  if (len > MAX_TEXT) return json({ error: `메시지는 ${MAX_TEXT}자까지 가능해요.` }, 400);

  // 도배 방지 (IP는 해시로만 저장)
  const now = Math.floor(Date.now() / 1000);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = toHex(await sha256("sy1000:" + ip));
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS post_log (ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL)"
  ).run();
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM post_log WHERE ip_hash = ? AND created_at > ?"
  )
    .bind(ipHash, now - RATE_WINDOW)
    .first();
  if ((recent?.n ?? 0) >= RATE_MAX) {
    return json({ error: "메시지를 너무 많이 보냈어요. 잠시 후 다시 시도해 주세요." }, 429);
  }

  const [row] = await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO messages (nickname, content, color) VALUES (?, ?, ?) RETURNING id, created_at"
    ).bind(nickname, content, color),
    env.DB.prepare("INSERT INTO post_log (ip_hash, created_at) VALUES (?, ?)").bind(ipHash, now),
    env.DB.prepare("DELETE FROM post_log WHERE created_at < ?").bind(now - 86400),
  ]);

  return json({ ok: true, id: row.results[0].id }, 201);
}

export async function onRequestDelete({ request, env }) {
  const auth = await requireRole(request, env, ["admin"]);
  if (auth instanceof Response) return auth;

  const id = parseInt(new URL(request.url).searchParams.get("id") || "", 10);
  if (!Number.isFinite(id)) return json({ error: "삭제할 메시지를 지정해 주세요." }, 400);

  const res = await env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
  if (!res.meta?.changes) return json({ error: "이미 삭제된 메시지예요." }, 404);
  return json({ ok: true });
}

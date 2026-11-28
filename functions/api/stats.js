// GET /api/stats → 모인 메시지 개수 (누구나 볼 수 있음)
import { json } from "../../lib/auth.js";

export async function onRequestGet({ env }) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS total FROM messages").first();
  return json({ total: row?.total ?? 0 });
}

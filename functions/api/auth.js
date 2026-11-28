// POST /api/auth  (헤더 X-Site-Password) → 비밀번호 확인 + 역할(admin/streamer)
import { json, requireRole } from "../../lib/auth.js";

export async function onRequestPost({ request, env }) {
  const auth = await requireRole(request, env);
  if (auth instanceof Response) return auth;
  const row = await env.DB.prepare("SELECT COUNT(*) AS total FROM messages").first();
  return json({ ok: true, role: auth.role, total: row?.total ?? 0 });
}

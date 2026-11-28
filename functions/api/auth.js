// 비밀번호 확인용. 실제 검사는 _middleware.js 에서 하고,
// 여기까지 왔다면 통과한 것이므로 OK와 메시지 개수만 돌려줍니다.
export async function onRequestPost({ env }) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS total FROM messages").first();
  return new Response(JSON.stringify({ ok: true, total: row?.total ?? 0 }), {
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

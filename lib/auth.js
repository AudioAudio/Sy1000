// 읽기용 비밀번호 검사 도우미
// ADMIN_PASSWORD    : 관리자(읽기 + 삭제)
// STREAMER_PASSWORD : 스트리머(읽기)
// 둘 다 Cloudflare 환경변수(Secret)로만 설정합니다. 코드/깃에는 들어가지 않아요.

// 스트리머는 이 시각부터 편지를 열 수 있어요 (그 전에는 관리자만).
// 바꾸고 싶으면 환경변수 STREAMER_OPEN_AT 에 같은 형식으로 넣으면 됩니다.
export const DEFAULT_STREAMER_OPEN_AT = "2026-12-14T00:00:00+09:00";

export function streamerOpenAt(env) {
  const t = Date.parse(env.STREAMER_OPEN_AT || DEFAULT_STREAMER_OPEN_AT);
  return Number.isFinite(t) ? t : Date.parse(DEFAULT_STREAMER_OPEN_AT);
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(buf);
}

export const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

// 통과하면 { role }, 실패하면 Response 를 돌려줍니다.
export async function requireRole(request, env, allowed = ["admin", "streamer"]) {
  if (!env.ADMIN_PASSWORD && !env.STREAMER_PASSWORD) {
    return json({ error: "서버에 비밀번호(ADMIN_PASSWORD / STREAMER_PASSWORD)가 설정되지 않았어요." }, 500);
  }

  let given = request.headers.get("X-Site-Password") || "";
  try {
    given = decodeURIComponent(given); // 한글 비밀번호 지원
  } catch {
    given = "";
  }

  let role = null;
  if (given) {
    if (env.ADMIN_PASSWORD && (await safeEqual(given, env.ADMIN_PASSWORD))) role = "admin";
    else if (env.STREAMER_PASSWORD && (await safeEqual(given, env.STREAMER_PASSWORD))) role = "streamer";
  }

  if (!role) {
    await new Promise((r) => setTimeout(r, 400)); // 무작위 대입 지연
    return json({ error: "비밀번호가 올바르지 않아요." }, 401);
  }
  if (!allowed.includes(role)) return json({ error: "권한이 없어요." }, 403);

  if (role === "streamer" && Date.now() < streamerOpenAt(env)) {
    const d = new Date(streamerOpenAt(env) + 9 * 3600 * 1000); // KST 표시
    const when = `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
    return json({ error: `편지함은 ${when}에 열려요! 조금만 기다려 주세요 🩵`, locked: true }, 403);
  }
  return { role };
}

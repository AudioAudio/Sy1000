// /api/* 로 들어오는 모든 요청에 비밀번호를 검사합니다.
// 비밀번호는 코드에 넣지 않고 Cloudflare 환경변수 SITE_PASSWORD 에 둡니다. (깃에 올라가도 안전)

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(buf);
}

// 길이/내용에 따라 응답 시간이 달라지지 않도록 해시끼리 비교
async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

export async function onRequest({ request, env, next }) {
  const expected = env.SITE_PASSWORD;
  if (!expected) {
    return json({ error: "서버에 SITE_PASSWORD가 설정되지 않았어요." }, 500);
  }

  let given = request.headers.get("X-Site-Password") || "";
  try {
    given = decodeURIComponent(given); // 한글 비밀번호 지원
  } catch {
    given = "";
  }

  if (!(await safeEqual(given, expected))) {
    // 무작위 대입을 조금이라도 늦추기 위한 지연
    await new Promise((r) => setTimeout(r, 400));
    return json({ error: "비밀번호가 올바르지 않아요." }, 401);
  }

  try {
    return await next();
  } catch (err) {
    return json({ error: "서버 오류가 발생했어요.", detail: String(err) }, 500);
  }
}

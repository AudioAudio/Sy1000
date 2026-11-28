// 금칙어 검사 / 가리기
import { BANNED_WORDS, ALLOWED_WORDS } from "./badwords.js";

// 글자 사이에 끼워 넣는 띄어쓰기·특수문자·숫자 등을 최대 3개까지 허용
const GAP = "[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z]{0,3}";
const escapeRe = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toPattern = (word) => [...word].map(escapeRe).join(GAP);

let cacheKey = null;
let cache = null;

function compile(env) {
  const extra = String(env?.BANNED_WORDS || "")
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);
  const key = extra.join(",");
  if (cache && cacheKey === key) return cache;

  const words = [...new Set([...BANNED_WORDS, ...extra])]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  cache = {
    banned: new RegExp(words.map(toPattern).join("|"), "gi"),
    allowed: ALLOWED_WORDS.length ? new RegExp(ALLOWED_WORDS.map(escapeRe).join("|"), "gi") : null,
  };
  cacheKey = key;
  return cache;
}

// 평문에서 가려야 할 글자 위치(true)를 표시
function markRanges(text, env) {
  const { banned, allowed } = compile(env);
  const marks = new Array(text.length).fill(false);
  const safe = new Array(text.length).fill(false);

  if (allowed) {
    allowed.lastIndex = 0;
    for (const m of text.matchAll(allowed)) {
      for (let i = m.index; i < m.index + m[0].length; i++) safe[i] = true;
    }
  }
  banned.lastIndex = 0;
  for (const m of text.matchAll(banned)) {
    let inSafe = true;
    for (let i = m.index; i < m.index + m[0].length; i++) if (!safe[i]) inSafe = false;
    if (inSafe) continue;
    for (let i = m.index; i < m.index + m[0].length; i++) {
      if (!/\s/.test(text[i])) marks[i] = true;
    }
  }
  return marks;
}

// 닉네임 등 평문에 금칙어가 있는지
export function hasBannedWord(text, env) {
  return markRanges(String(text), env).some(Boolean);
}

// 평문의 금칙어를 * 로 가리기
export function maskText(text, env) {
  const s = String(text);
  const marks = markRanges(s, env);
  return s.split("").map((c, i) => (marks[i] ? "*" : c)).join("");
}

// HTML 안의 글자만 검사해서 * 로 가리기 (태그는 그대로, 태그를 넘나드는 금칙어도 잡음)
export function maskHtml(html, env) {
  const tokens = []; // { type: "tag" | "char", value }
  const re = /<[^>]*>|&[a-zA-Z0-9#]+;|[\s\S]/g;
  for (const m of html.matchAll(re)) {
    const v = m[0];
    if (v[0] === "<" && v.length > 1) tokens.push({ type: "tag", value: v });
    else tokens.push({ type: "char", value: v });
  }

  const chars = tokens.filter((t) => t.type === "char");
  // 엔티티(&nbsp; 등)는 공백 한 칸으로 취급
  const plain = chars.map((t) => (t.value.length > 1 ? " " : t.value)).join("");
  const marks = markRanges(plain, env);
  if (!marks.some(Boolean)) return html;

  let k = 0;
  return tokens
    .map((t) => {
      if (t.type === "tag") return t.value;
      return marks[k++] ? "*" : t.value;
    })
    .join("");
}

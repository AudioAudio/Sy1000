# D+1000 방송 1000일 축하 메시지 페이지

시청자는 누구나 바로 축하 메시지를 남기고, 모인 메시지는 관리자·스트리머만 비밀번호로 열어 보는 페이지입니다.

| | 메시지 남기기 | 메시지 읽기 | 메시지 삭제 |
|---|---|---|---|
| 시청자 | ✅ (비밀번호 없음) | ❌ | ❌ |
| 스트리머 (`STREAMER_PASSWORD`) | ✅ | ✅ (2026-12-14 0시부터) | ❌ |
| 관리자 (`ADMIN_PASSWORD`) | ✅ | ✅ | ✅ |

스트리머 비밀번호는 1000일 기념일(2026-12-14 0시, 한국 시간)부터 열립니다. 그 전에는 관리자만 볼 수 있어요.
여는 시각을 바꾸려면 환경변수 `STREAMER_OPEN_AT` 에 `2026-12-14T00:00:00+09:00` 형식으로 넣으세요.

금칙어: 닉네임에 금칙어가 있으면 저장하지 않고, 메시지 속 금칙어는 `*` 로 가려서 저장합니다.
띄어쓰기·특수문자를 끼워 넣은 경우(`씨 발`, `씨.발`)와 서식 태그를 넘나드는 경우도 걸러요.
목록은 `lib/badwords.js` 에서 고치거나, 환경변수 `BANNED_WORDS` 에 쉼표로 구분해 추가할 수 있어요.

도배 방지: 같은 사람(IP)은 10분에 3개까지만 보낼 수 있고, 봇이 채우는 숨은 입력칸이 있습니다.
Cloudflare Pages + Pages Functions + D1 으로 동작합니다.

```
public/index.html            화면 (첫 화면 → 작성 / 비밀번호 → 읽기)
lib/auth.js                  비밀번호 검사 (관리자/스트리머)
lib/badwords.js              금칙어 목록
lib/filter.js                금칙어 검사·가리기
functions/api/auth.js        비밀번호 확인 + 역할
functions/api/stats.js       모인 메시지 개수 (공개)
functions/api/messages.js    저장(POST, 공개) / 목록(GET) / 삭제(DELETE, 관리자)
schema.sql                   D1 테이블
wrangler.toml                Pages + D1 설정
```

## 1. 이름과 날짜 바꾸기

`public/index.html` 아래쪽 `CONFIG` 부분만 고치면 됩니다.

```js
const CONFIG = {
  streamerName: "스트리머",   // 스트리머 이름
  startDate: "2024-03-05",    // 첫 방송 날짜 → 1000일째 날짜 자동 계산
  message: "함께해 주셔서 고마워요. 앞으로의 날들도 함께해요!",
};
```

## 2. D1 데이터베이스 만들기

```bash
npx wrangler login
npx wrangler d1 create d1000-messages
```

출력된 `database_id` 를 `wrangler.toml` 에 붙여 넣고 테이블을 만듭니다.

```bash
npx wrangler d1 execute d1000-messages --remote --file=./schema.sql
```

## 3. 깃허브에 올리고 Cloudflare Pages 연결

1. 이 폴더를 GitHub 저장소로 push
2. Cloudflare 대시보드 → Workers & Pages → Create → Pages → **Connect to Git** → 저장소 선택
3. 빌드 설정: Framework **None**, Build command **비움**, Output directory **`public`**
4. 배포 후 프로젝트 **Settings**
   - **Variables and Secrets** → 아래 두 개를 **Secret** 으로 추가
     - `ADMIN_PASSWORD` : 관리자 비밀번호 (읽기 + 삭제)
     - `STREAMER_PASSWORD` : 스트리머 비밀번호 (읽기)
   - D1 연결(`DB`)은 `wrangler.toml` 에 들어 있어서 따로 추가하지 않아도 됩니다.
5. **Deployments** 에서 다시 배포(Retry deployment) 하면 설정이 적용됩니다.

> 비밀번호는 코드가 아니라 Cloudflare 환경변수에만 있으므로 저장소가 공개여도 노출되지 않습니다.
> 비밀번호를 바꾸려면 값만 바꾸고 다시 배포하면 됩니다. 둘 중 하나만 설정해도 동작합니다.

## 로컬에서 테스트

```bash
cp .dev.vars.example .dev.vars      # 비밀번호 수정
npx wrangler d1 execute d1000-messages --local --file=./schema.sql
npx wrangler pages dev
```

http://localhost:8788 접속.

## 메시지 관리 (삭제 등)

관리자 비밀번호로 읽기 화면에 들어가면 카드마다 **삭제** 버튼이 보입니다. 그 밖의 작업은 명령어로 처리하세요.

```bash
# 최근 메시지 보기
npx wrangler d1 execute d1000-messages --remote --command="SELECT id, nickname, created_at FROM messages ORDER BY id DESC LIMIT 20"
# 특정 메시지 삭제
npx wrangler d1 execute d1000-messages --remote --command="DELETE FROM messages WHERE id = 12"
# 전체 백업
npx wrangler d1 export d1000-messages --remote --output=backup.sql
```

## 제한

- 닉네임 20자, 메시지 1000자(서식 제외)
- 에디터 서식: 굵게 / 기울임 / 밑줄 / 취소선 / 글자 크기 / 글자색 / 정렬 / 이모지, 편지지 색 6종
- 저장·표시할 때 허용된 서식 외의 HTML은 모두 제거됩니다 (스크립트 삽입 방지)

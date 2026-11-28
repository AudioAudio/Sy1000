# D+1000 방송 1000일 축하 메시지 페이지

시청자들이 비밀번호로 입장해서 축하 메시지를 남기고, 모두의 메시지를 모아 보는 페이지입니다.
Cloudflare Pages + Pages Functions + D1 으로 동작합니다.

```
public/index.html            화면 (비밀번호 → 메뉴 → 작성 / 읽기)
functions/api/_middleware.js 모든 /api 요청의 비밀번호 검사
functions/api/auth.js        비밀번호 확인 + 메시지 개수
functions/api/messages.js    메시지 목록(GET) / 저장(POST)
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
   - **Bindings** → D1 database 추가: 변수 이름 `DB`, 데이터베이스 `d1000-messages`
   - **Variables and Secrets** → `SITE_PASSWORD` 를 **Secret(암호화)** 으로 추가 (입장 비밀번호)
5. **Deployments** 에서 다시 배포(Retry deployment) 하면 설정이 적용됩니다.

> 비밀번호는 코드가 아니라 Cloudflare 환경변수에만 있으므로 저장소가 공개여도 노출되지 않습니다.
> 비밀번호를 바꾸려면 `SITE_PASSWORD` 값만 바꾸고 다시 배포하면 됩니다.

## 로컬에서 테스트

```bash
cp .dev.vars.example .dev.vars      # 비밀번호 수정
npx wrangler d1 execute d1000-messages --local --file=./schema.sql
npx wrangler pages dev
```

http://localhost:8788 접속.

## 메시지 관리 (삭제 등)

관리 화면은 없으니 필요하면 명령어로 처리하세요.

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

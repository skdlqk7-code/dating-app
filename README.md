# dear, 소개팅 앱 MVP

React Native + Expo SDK 58, Supabase Auth/Database/Storage/Realtime으로 만든 모바일 앱 MVP야.

## 실행

```sh
npm install
npx expo start
```

Supabase를 연결하지 않아도 데모 프로필로 탐색과 데모 매치를 볼 수 있어. 실제 계정, 사진 업로드, 기기 간 매치와 채팅을 쓰려면 아래 설정을 해줘.

## Supabase 연결

1. Supabase 프로젝트를 만들고 Project URL과 Publishable key를 복사해.
2. `.env.example`을 `.env.local`로 복사하고 값을 채워.
3. 새 Supabase 프로젝트라면 SQL Editor에서 `supabase/schema.sql`을 실행하고 이어서 `supabase/permissions.sql`을 실행해. 이미 스키마를 적용한 프로젝트는 `schema.sql`을 다시 실행하지 말고 `permissions.sql`과 `fix_swipe_matching.sql`을 실행해.
4. Supabase Auth의 이메일 확인을 끄고 앱을 다시 시작해. 가입 후 바로 로그인돼.

DB 스키마는 프로필 사진 두 장 이상, 상호 좋아요 매치 생성 함수, 매치 참여자만 읽고 쓰는 메시지, 매치당 사용자 한 번의 별점 평가를 포함해. 채팅은 Supabase Realtime Postgres Changes WebSocket 채널로 동작해. 별점은 양쪽 모두 평가를 제출한 뒤 프로필 평균에 반영돼.

## 화면

- 탐색: 좌우 스와이프 또는 버튼으로 좋아요/넘기기
- 매치: 상호 좋아요 목록
- 채팅: 매치 상대와 실시간 메시지
- 프로필: 사진 추가, 직업·자기소개 저장, 이메일 가입 후 바로 로그인, 계정 로그인
- 채팅 화면의 평가 버튼: 매치 상대 별점 제출

현재 데모 데이터와 데모 매치는 앱 미리보기를 위한 로컬 샘플이야. 실제 서비스 운영 전에는 본인 인증, 신고·차단, 위치 정보 처리, 성인 연령 확인, 이미지 검토와 운영 도구를 추가해야 해.

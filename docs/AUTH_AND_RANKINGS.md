# ZAPLY 회원 및 Rankings 기반

추천인 코드는 사이트 접근 권한이고 Google 로그인은 선택적인 회원 기능이다. 로그아웃은 Firebase 세션만 종료하며 추천인 접근 토큰은 유지한다.

Firebase Authentication은 UID만 회원 식별자로 사용한다. Google 이메일, 실명, 표시 이름, 사진, provider 정보는 ZAPLY 공개 프로필이나 UI에 저장·표시하지 않는다. 공개 프로필은 Cloudflare D1 `profiles` 테이블의 ZAPLY 닉네임만 사용한다.

닉네임은 Worker가 3~16자와 허용 문자를 검증하고 NFKC 정규화 후 영문을 소문자로 변환한다. `nickname_normalized` UNIQUE 제약이 동시 요청의 중복도 원자적으로 차단한다.

새 게임 랭킹은 `src/domain/rankings.js`의 `RankingDefinition` 개념(`id`, `gameId`, `title`, `metric`, `sortDirection`)에 맞춰 등록한다. 현재 registry는 의도적으로 비어 있으며 실제 기록, 점수, 가짜 leaderboard가 없다. 향후 ZAP Score는 게임별 상대 성과를 0~1000으로 정규화하고 가장 높은 최대 3개 Game Score의 평균을 사용하는 개념이며, 현재 계산 기능은 구현하지 않았다.

현재 구현되지 않은 기능은 실제 게임, 멀티플레이, 채팅, 기록 제출, MMR, ZAP Score 계산, 친구, 프로필 페이지다.

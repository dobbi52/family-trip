# 가족 여행

여행마다 계속 쓰는 가족 여행 일정 앱입니다. 주소: https://dobbi52.github.io/family-trip/

- 로그인이 없습니다. 앱 주소의 `#` 뒤 열두 글자가 열쇠이고, 모르면 열 수 없습니다. 이 저장소는 공개이므로 그 글자와 여행 내용은 여기에 적지 않습니다.
- 서버(Firestore, 프로젝트 `family-trip-29cf6`)에는 `sha256("family-trip:" + 열두 글자)`를 문서 주소로 씁니다: `spaces/{key}/items/{id}`. `type`이 `trip`이면 여행이고, 나머지는 `trip` 칸에 여행 id가 있습니다.
- 앱을 열면 진행 중이거나 가장 가까운 여행이 먼저 나옵니다. 새 여행에는 "다음 여행에도 넣기"인 준비물이 따라갑니다.
- 소스는 `src/`, 배포 파일은 `app.js`입니다. 고친 뒤 `npm install && npm run build`를 실행하고, `index.html`의 `?v=`와 `sw.js`의 버전을 함께 올립니다.
- `src/mem.js`는 시험용 저장소입니다. `--alias:BACK=./src/mem.js`로 묶으면 서버 없이 시험할 수 있습니다.
- 보안 규칙은 `firestore.rules`이며 Firebase 콘솔에 직접 붙여 넣습니다.
- 날씨는 Open-Meteo, 환율은 open.er-api.com에서 받습니다.

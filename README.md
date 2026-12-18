# 개역한글 키워드 주석

성경 66권 본문과 룻기 1–4장 주석 16개, 요한복음 20:11–18 주석 3개를 읽는 한국어 PWA입니다. 통합 검색과 권·장 목록에서 본문을 찾고, 주석에서 출처와 관련 구절을 확인합니다. 글자 크기 조절, 즐겨찾기, 이어 읽기를 지원합니다. 설치 없이 읽을 수 있으며 전체 본문 저장 뒤에는 오프라인에서도 이용할 수 있습니다.

## 로컬 확인

Node.js 24 이상, 외부 런타임 의존성 없음. `npm run check`로 데이터·단위 검증, `python3 -m http.server 8765 --bind 127.0.0.1`로 앱을 엽니다.

- `npm run split`: 원본 JSON에서 66권과 책 메타데이터 재생성
- `npm run pwa`: 앱 셸 자산과 내용 해시 기반 서비스 워커 버전 갱신. 런타임 파일 변경 뒤 실행하고 생성된 sw-assets.js를 커밋합니다.
- `npm run stage`: 새 `_site/`에 공개할 런타임 파일만 복사. 기존 폴더를 덮어쓰지 않습니다. PAGES_OUTPUT으로 새 경로 지정 가능.
- Playwright 개발 검증: `scripts/check-ui.cjs`, `check-pwa.cjs`, `check-settings.cjs`, `check-pages.cjs`. 기본은 Playwright Chromium, BROWSER_CHANNEL=chrome으로 로컬 Chrome 선택. PLAYWRIGHT_MODULE에 외부 임시 설치 모듈 경로 지정 가능. UI 캡처는 기본 새 임시 폴더로 저장됩니다.

## 공개 배포

GitHub Pages는 Actions 방식으로 설정했습니다. `main` 푸시 시 단위 검증→서비스 워커 자산 정합성 확인→런타임 선별→공개 배포합니다. main 외 브랜치의 수동 실행은 배포하지 않습니다. 저장소 하위 경로를 지원합니다. 공개 URL은 실제 첫 배포 성공 뒤 사용 가능합니다.

공개 빌드는 저장소의 `KRV_PERSONAL_STUDY_CONFIG`에 등록한 Firebase 웹 앱 설정을 사용합니다. Firebase Authentication에 Pages 호스트를 승인하고, 전용 프로젝트에 `firestore.rules`와 `firestore.indexes.json`을 적용합니다. 웹 앱 빌드는 공개 클라이언트 설정만 포함합니다.

PR은 M1→M2→M3→M4→M5→M6 순서로 의존합니다. CC 독립 검토 뒤 허 대표가 순서대로 병합합니다. 앞 PR 병합 후 다음 PR의 기준을 main으로 바꿉니다.

## 자료와 출처

성경전서 개역한글판 © 대한성서공회 1961. 전자본문 출처: thiagobodruk/bible ko_krv.json. 1961년 인쇄본과 전 구절을 대조한 자료가 아닙니다. 본문 문자열은 원본 그대로 보존합니다. `출처와_이용안내.txt`, `HANDOFF.md`를 참고하세요.

전달 원본 `handoff/`는 변경하지 않습니다. 글꼴 라이선스는 fonts/에 포함합니다. 사용자가 외부 AI에서 만든 그림이나 답변을 가져와 절이나 단어에 보관할 수 있습니다. Google 계정에 연결하면 본인 자료를 기기 간에 동기화합니다.

공개 해설 데이터는 키워드와 해설 항목에 각각 고정 ID를 둡니다. 순서나 제목을 바꿀 때 ID는 그대로 두고, 과거 순번과의 연결은 `lib/keyword-ids.js`에 보존합니다. 앱은 기존 기기 기록을 새 ID로 옮겨 `krv-reading-v2`에 저장하며, 원래의 `krv-reading-v1` 값은 유지합니다. 예전 순번 링크도 연결표를 따릅니다.

각 해설 항목은 본문 관찰·배경·해석·적용 중 중심 유형 하나와 확인할 구절, `data/commentary/sources.json`의 출처 ID, 검토 상태를 가집니다. 전달본 문장을 사용할 때는 전달본을 출처로 표시하고, 새로 정정한 두 문장은 개역한글 본문을 출처로 표시합니다. 두 정정안은 항목별 검토 대기 상태입니다. 검토 완료 또는 견해 차이를 기록할 때 검토자·날짜·근거를 넣고, 검토를 마친 배경 항목에는 확인한 별도 서지를 등록합니다.

전달본에서 정정한 문장은 `docs/commentary-corrections.json`에 항목 ID, 수정 전후 문장, 근거를 기록하고 PR에서 검토합니다. 데이터 검사는 `handoff/` 체크섬을 확인하고, 화면에 표시할 문장이 전달본 또는 기록된 정정과 정확히 일치하는지 검사합니다.

글꼴 최적화: 원본은 fonts/에 보존하고 현재 콘텐츠용 KRV Study Sans/Serif 파생 파일만 배포합니다. 텍스트를 추가하면 개발 환경에 fonttools·brotli를 설치하고 `python3 scripts/subset-fonts.py`, `npm run pwa`를 실행합니다.

# 개역한글 키워드 주석

M1: 본문 분할, 룻기 해설 이관 및 데이터 검증. 화면과 PWA는 이후 마일스톤에서 구현합니다.

## 확인

Node.js 24 이상. 외부 패키지 설치 없이 `npm run split`, `npm run check`를 실행합니다.
원본은 `개역한글_1961.json`, 권별 파일은 `data/bible/0.json`~`65.json`입니다. 원본의 객체 구조(name, abbrev, chapters)를 보존합니다.
해설은 `data/commentary/7/1.json`~`4.json`, 목록은 `data/commentary/index.json`입니다.
시제품과 전달 원본은 `handoff/`에 보존합니다. 상세 계획은 HANDOFF.md를 따릅니다.

성경전서 개역한글판 © 대한성서공회 1961
전자본문 출처: thiagobodruk/bible ko_krv.json. 1961년 인쇄본과 전 구절을 대조한 자료가 아닙니다.
출처와 이용 조건은 `출처와_이용안내.txt`를 참고하세요.

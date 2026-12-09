# 본문 연구 연결

프로젝트 루트에서 `python3 -m http.server 8811 --bind 127.0.0.1`을 실행한 뒤
`http://127.0.0.1:8811/features/verse-research/example.html`을 열면 요한복음 20:11–18 연구가 열립니다.
예제 메뉴에서 주석이 있는 룻기 1:16–18과 주석이 없는 룻기 2:1을 열 수 있습니다.

## 공통 화면

`features/verse-research/index.js`에서 `mountVerseResearch`를 가져오고
`features/verse-research/verse-research.css`를 연결합니다. 마운트 요소의 내용은 연구 패널이 맡습니다.

```js
const research = mountVerseResearch(researchRoot, {
  passage: { book: 42, chapter: 20, first: 11, last: 18 },
  loadJson: load,
  relatedLink: (passage) => researchHref(passage),
  onRelatedPassage: (passage) => navigateReading(researchHref(passage)),
  focus: true,
});
await research.ready;
```

- `book`은 `data/books.json`의 0 기준 인덱스입니다. `chapter`, `first`, `last`는 1 기준이며 끝 절을 포함합니다. 한 요청은 한 장을 대상으로 하고, 단일 절의 `last`는 생략할 수 있습니다.
- `loadJson(path, { signal })`은 선택 사항입니다. 공통 로더에 넘기는 경로는 `data/books.json`처럼 저장소 루트 기준입니다. 기본 로더는 모듈 위치를 기준으로 읽습니다.
- `readingLink(passage)`는 ‘장 본문에서 보기’ 주소를 반환합니다. 기본값 `readingHref`는 기존 `#b-42-20-v11-18` 형식을 사용합니다.
- `relatedLink(passage)`는 관련 구절 링크의 주소를 반환하며 기본값은 `readingLink`입니다. `onRelatedPassage(passage)`를 지정하면 일반 클릭과 키보드 활성화 시 콜백이 호출됩니다. 보조키 클릭이나 새 탭에서는 링크 주소를 그대로 사용합니다.
- `research.open(passage, { focus: true })`로 현재 패널에서 연구 범위를 바꿀 수 있습니다. `ready`와 `open()`은 데이터 모델을 반환하는 프로미스입니다. 입력·본문 오류, 교체되거나 종료된 요청은 `null`을 반환합니다. 라우트 종료 시 `research.destroy()`를 호출합니다. `focus`의 기본값은 `false`입니다.

## 주석과 연결 슬롯

- 선택 범위가 주석의 기존 `keyword.refs`와 겹치면 그 키워드와 해설 항목 전부를 표시합니다. 각 항목에 기록된 관련 구절은 링크로 제공하고, 그 구절에 키워드를 자동으로 배정하지는 않습니다.
- `slots.originalLanguage`, `slots.ai`, `slots.resources`에는 필요할 때만 `(host, { passage, bookName, verses, signal }) => void` 함수를 전달합니다. `verses`의 원소는 `{ chapter, verse, text }`입니다. 입력이 유효하면 주석 유무와 관계없이 슬롯을 마운트합니다. 슬롯이 비동기 작업을 할 때는 구절 변경 및 종료 시 전달되는 중단 신호를 따릅니다.
- 공개 화면에 붙일 때는 런타임 허용 목록과 서비스 워커 셸에 `index.js`, `data.js`, `verse-research.css`를 등록합니다. 예제와 테스트는 로컬 검증용입니다. 현재 저장소는 이 파일들의 공개 배포와 오프라인 셸 등록을 공통 통합 단계에서 처리합니다.

# 성경 시각 자료 색인

룻기와 요한복음 20:11–18 시범 본문에 연결한 항목 7개와 이미지 8개를 담았습니다. 식물, 가축, 들짐승, 날짐승, 지명 사진, 지도, 성전, 성막, 광야, 상징, 사건 미술 및 만화를 유형별로 찾을 수 있습니다. 가축·들짐승·날짐승·지도·성전·성막·광야·상징 자료는 후보 상태입니다.

## 본문과 갤러리 연결

```js
import {
  findVisuals, getVisualMediaUrl, visualLicenses, visualDepictions,
} from "./features/bible-visuals/index.js";

const reference = { book: 7, chapter: 2, first: 2, last: 3 };
const cards = findVisuals({ reference, tag: "이삭 줍기" }).map((entry) => ({
  title: entry.title,
  context: entry.context,
  depiction: visualDepictions[entry.depiction],
  ai: entry.ai,
  refs: entry.refs,
  review: entry.review,
  images: entry.media.map(({ file, alt, width, height, source, rights, changes }) => ({
    src: getVisualMediaUrl(file), alt, width, height, source, changes,
    license: visualLicenses[rights.license],
  })),
}));
```

- `book`은 `data/books.json`의 0 기준 권 인덱스입니다. 장과 절은 1 기준입니다. `{book, chapter}`는 장 전체를 조회합니다. 절 조회는 `first`와 `last`를 모두 넘기며, 한 절은 같은 값으로 지정합니다. 한 장 안에서 범위가 겹치면 일치합니다.
- `tag`는 유니코드 조합과 연속 공백, 영문 대소문자를 정리한 뒤 온전한 태그 이름으로 비교합니다. `category`에는 `visualCategories`의 키를 넘깁니다. 필터를 함께 넘기면 모두 일치해야 합니다. 인자를 생략하면 전체 목록을 반환합니다.
- `findVisuals`에는 출처 및 사용 조건을 기록한 이미지가 있습니다. `review.status: "pending"`은 장절 연결과 설명에 대한 편집 검토가 남았다는 뜻입니다. `findVisualCandidates`는 같은 필터를 쓰는 편집용 함수입니다. 후보의 `review.note`와 `sources`에 선정·공개 전 필요한 확인과 근거를 기록합니다.
- 사진, 복원, 삽화, 미술 작품 등 표현 방식은 `depiction`에 있습니다. AI 출처는 `ai`에 `none`, `generated`, `assisted`, `unknown` 중 한 값으로 기록합니다.
- 이미지마다 제공된 `alt`를 사용하고 출처의 작품명·제작자·크레딧, 이용 조건 또는 권리 상태 링크, 변경 내용을 인접한 위치에 표시합니다. 연속 삽화는 `media` 순서를 따릅니다. CC BY-SA로 받은 이미지를 변형해 제공하는 경우 같은 조건을 적용합니다. 티소 작품의 Public Domain Mark는 Commons 파일에 기록된 권리 상태 표기입니다.
- `getVisualMediaUrl`은 모듈 위치를 기준으로 경로를 계산하므로 GitHub Pages의 프로젝트 하위 경로에서도 동작합니다. 게시 단계에서 `features/bible-visuals/index.js`, `catalog.js`, `assets/*.jpg`를 기존 런타임 허용 목록에 추가해야 합니다. 모듈과 이미지의 서비스 워커 저장 정책은 화면 통합 단계에서 정합니다.

## 검증

`npm run check`가 `tests/bible-visuals.test.mjs`를 실행합니다. 실제 성경에서 장절의 유효성을 검증하고, 파일과 메타데이터의 대응, 원본 JPEG의 출처 체크섬, 조회 경계, 사용 조건과 후보 차단을 확인합니다. 웹 출처에 기록된 이용 조건과 실제 이미지의 내용은 자료를 등록할 때 확인했습니다.

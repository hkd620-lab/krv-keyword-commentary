# 원어 사전·색인

룻기 네 장과 요한복음 20:11–18에서 고른 표제어 18개를 제공한다. 각 본문 형태에 한글 유사 발음, 해당 절에서의 뜻과 근거 위치를 담았다. 한글 발음은 학습용 근사 표기다. 룻기의 카나프(H3671)와 나알(H5275)은 독립 편집 검토를 완료했고, 나머지 16개는 검토 대기 상태다.

언어 코드는 히브리어 `he`, 아람어 `arc`, 헬라어 `grc`다. 요한복음 20:16의 `Ραββουνι`는 SBLGNT의 실제 표기이고, 표제어 `ῥαββουνί`는 그 철자에 악센트와 기식을 붙인 검색 표기다. `language: "grc"`는 헬라어 본문의 표기임을 가리키고, `originLanguage: "arc"`는 호칭의 어원을 표시한다. 아람어 본문 형태를 추가할 때는 `arc`에 히브리 계열 정방형 문자를 사용한다.

## 화면 연결

저장소 루트의 화면 모듈에서 `./features/bible-lexicon/index.js`를 가져온다. 네트워크 요청 없이 모듈에 포함된 시범 자료를 조회한다.

```js
import {
  findByOriginal,
  findByPassage,
  findByPronunciation,
  getLexiconEntry,
  getLexiconSource,
  languages,
} from "./features/bible-lexicon/index.js";

const hits = findByPassage({ book: 42, chapter: 20, first: 16, last: 16 });
const rows = hits.flatMap(({ entry, occurrences }) =>
  occurrences.map(({ ref, form, pronunciation, meaning, evidence }) => ({
    id: entry.id,
    label: languages[entry.language],
    originLabel: languages[entry.originLanguage],
    lemma: entry.lemma,
    form,
    pronunciation,
    meaning,
    ref,
    review: entry.review,
    textEvidence: { ...evidence, source: getLexiconSource(evidence.sourceId) },
    lexiconEvidence: {
      ...entry.evidence,
      source: getLexiconSource(entry.evidence.sourceId),
    },
  })),
);

const bySpelling = findByOriginal("גאל", { language: "he" });
const byPronunciation = findByPronunciation("헤 세", { prefix: true });
const entry = getLexiconEntry("he-h2617");
```

- `findByPassage`는 요청 범위와 겹치는 본문 형태를 표제어별로 묶는다. 선택한 범위의 형태만 표시하려면 각 묶음의 `occurrences`를 사용한다. 장절 열기는 그 형태의 `ref`를 공통 이동 기능으로 넘긴다. `book`은 `data/books.json`의 0 기준 인덱스이고, `chapter`, `first`, `last`는 1 기준이며 두 끝 절을 모두 포함한다.
- `findByOriginal`은 표제어와 본문 형태를 조회한다. 검색할 때 음성·낭송 부호와 헬라어 대소문자 및 어말 시그마를 정규화한다. `findByPronunciation`은 표제어·본문 형태의 한글 발음과 별칭을 조회한다. 공백과 하이픈은 생략할 수 있고, `prefix: true`로 앞부분 검색을 켠다. 두 조회에는 본문 언어 필터를 함께 지정할 수 있다.
- 조회 결과에서 출처의 `title`, `url`, 근거의 `locator`를 함께 표시한다. 이용 조건에는 `license`, `licenseUrl`, `termsUrl`, `attribution`, `attributionUrl`이 있는 경우 해당 링크, 그리고 `adaptation`을 연결한다. 원어의 방향은 히브리어와 아람어의 경우 RTL, 헬라어는 LTR로 지정하고 기기 글꼴에서 문자와 결합 부호를 확인한다.
- 공개 화면에 연결할 때 Pages 배포 목록에 런타임 파일 `features/bible-lexicon/index.js`와 `features/bible-lexicon/catalog.js`를 추가한다. 오프라인 화면에서도 제공하려면 서비스 워커 자산 생성 목록에 같은 경로를 추가한 뒤 자산 목록을 재생성한다.

## 출처와 이용 조건

- 룻기 형태는 WLC 공개 도메인 본문에서 발췌했다. OSHB의 표제어·형태 자료는 CC BY 4.0이다. 낭송 부호와 분절 표시를 생략하고 룻기 장절에 연결했다. [룻기 원문과 형태 데이터](https://github.com/openscriptures/morphhb/blob/db6c5c9b46b8f39346f10915ddb1a70dcd429901/wlc/Ruth.xml) · [OSHB 이용 조건](https://github.com/openscriptures/morphhb/blob/db6c5c9b46b8f39346f10915ddb1a70dcd429901/LICENSE.md)
- 히브리어 표제어는 공개 도메인 Strong 사전의 Open Scriptures 전자 자료(CC BY 4.0)를 참조했다. [히브리어 사전](https://github.com/openscriptures/HebrewLexicon/blob/21c9add13bc727d3a951361778e97e3ff7afd1ce/HebrewStrong.xml) · [사전 이용 조건](https://github.com/openscriptures/HebrewLexicon/blob/21c9add13bc727d3a951361778e97e3ff7afd1ce/readme.md)
- 요한복음 형태는 SBLGNT © 2010 Society of Biblical Literature and Logos Bible Software의 공개 저장소판(CC BY 4.0)에서 발췌했다. 문장부호와 본문비평 표지를 생략하고 요한복음 장절에 연결했다. [요한복음 원문](https://github.com/Faithlife/SBLGNT/blob/1c804c41b98a92f4d3be04260d2e03e4cf7654fc/data/sblgnt/text/John.txt#L834-L841) · [SBLGNT 이용 조건](https://github.com/Faithlife/SBLGNT/blob/1c804c41b98a92f4d3be04260d2e03e4cf7654fc/README.md#license)
- 헬라어 표제어와 랍오니의 어원은 Tyndale House와 STEPBible.org의 TBESG(CC BY 4.0)를 참조했다. 자료에 실린 사전 정의 대신 한국어 문맥 뜻을 작성했다. [STEPBible Data](https://STEPBible.github.io/STEPBible-Data) · [STEPBible 이용 조건](https://www.stepbible.org/html/json/J_AppsJson/J_UserGuide/pages/copyrights-licences.html)

## 로컬 확인

`node --test tests/bible-lexicon.test.mjs`로 장절 범위, 출처·이용 조건 필드, 검토 상태와 원문·발음 색인을 검사한다. `validateLexicon(catalog, verseCounts)`의 `verseCounts[book][chapter - 1]`에는 저장소 본문의 장별 절 수를 전달한다.

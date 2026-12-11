export const languages = Object.freeze({
  he: "히브리어",
  arc: "아람어",
  grc: "헬라어",
});

const ccBy = "https://creativecommons.org/licenses/by/4.0/";
const oshb = "https://github.com/openscriptures/morphhb";
const oshbRevision = "db6c5c9b46b8f39346f10915ddb1a70dcd429901";
const oshl = "https://github.com/openscriptures/HebrewLexicon";
const oshlRevision = "21c9add13bc727d3a951361778e97e3ff7afd1ce";
const sblgnt = "https://github.com/Faithlife/SBLGNT";
const sblgntRevision = "1c804c41b98a92f4d3be04260d2e03e4cf7654fc";
const step = "https://github.com/STEPBible/STEPBible-Data";
const stepRevision = "5de0a47f35f0fc13dfe1430d104e5db8a4285f9c";

const sources = {
  "oshb-ruth": {
    kind: "text",
    title: "Open Scriptures Hebrew Bible (Westminster Leningrad Codex) · Ruth",
    url: `${oshb}/blob/${oshbRevision}/wlc/Ruth.xml`,
    termsUrl: `${oshb}/blob/${oshbRevision}/LICENSE.md`,
    license: "WLC 본문 퍼블릭 도메인 · OSHB 표제어·형태 정보 CC BY 4.0",
    licenseUrl: ccBy,
    attribution: `Original work of the Open Scriptures Hebrew Bible available at ${oshb}`,
    adaptation: "선정한 단어의 본문 형태를 발췌하고 낭송 악센트, 메테그, OSIS 분절 표지를 생략했습니다.",
  },
  "oshb-strong": {
    kind: "lexicon",
    title: "Open Scriptures Hebrew Lexicon · Strong’s Hebrew Dictionary",
    url: `${oshl}/blob/${oshlRevision}/HebrewStrong.xml`,
    termsUrl: `${oshl}/blob/${oshlRevision}/readme.md`,
    license: "원 사전 본문 퍼블릭 도메인 · 전자 자료 CC BY 4.0",
    licenseUrl: ccBy,
    attribution: "Open Scriptures Hebrew Bible Project",
    adaptation: "표제어를 참조해 문맥 뜻과 한글 유사 발음을 작성했습니다.",
  },
  "sblgnt-john": {
    kind: "text",
    title: "The Greek New Testament: SBL Edition · John",
    url: `${sblgnt}/blob/${sblgntRevision}/data/sblgnt/text/John.txt`,
    termsUrl: `${sblgnt}/blob/${sblgntRevision}/README.md#license`,
    license: "CC BY 4.0",
    licenseUrl: ccBy,
    attribution: "Michael W. Holmes (ed.), SBLGNT © 2010 Society of Biblical Literature and Logos Bible Software",
    adaptation: "선정한 단어의 본문 형태를 발췌하고 문장부호와 본문비평 표지를 생략했습니다.",
  },
  "step-tbesg": {
    kind: "lexicon",
    title: "STEPBible Data · Translators Brief lexicon of Extended Strongs for Greek",
    url: `${step}/blob/${stepRevision}/Lexicons/TBESG%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Greek%20-%20STEPBible.org%20CC%20BY.txt`,
    termsUrl: "https://www.stepbible.org/html/json/J_AppsJson/J_UserGuide/pages/copyrights-licences.html",
    license: "CC BY 4.0",
    licenseUrl: ccBy,
    attribution: "Tyndale House, Cambridge and STEPBible.org",
    attributionUrl: "https://STEPBible.github.io/STEPBible-Data",
    adaptation: "표제어와 어원을 참조해 문맥 뜻과 한글 유사 발음을 작성했습니다.",
  },
};

function occurrence(book, chapter, verse, form, pronunciation, meaning, evidence) {
  return { ref: { book, chapter, first: verse, last: verse }, form, pronunciation, meaning, evidence };
}

function ruth(chapter, verse, form, pronunciation, meaning) {
  return occurrence(7, chapter, verse, form, pronunciation, meaning, {
    sourceId: "oshb-ruth",
    locator: `Ruth ${chapter}:${verse}`,
  });
}

function john(verse, form, pronunciation, meaning) {
  return occurrence(42, 20, verse, form, pronunciation, meaning, {
    sourceId: "sblgnt-john",
    locator: `John 20:${verse}`,
  });
}

function term(language, sourceId, locator, lemma, pronunciation, gloss, occurrences, review = { status: "pending" }) {
  return {
    id: `${language}-${locator.toLowerCase()}`,
    language,
    lemma,
    pronunciation,
    gloss,
    evidence: { sourceId, locator },
    review,
    occurrences,
  };
}

const hebrew = term.bind(null, "he", "oshb-strong");
const greek = term.bind(null, "grc", "step-tbesg");
const ruthLexiconReview = { status: "reviewed", reviewer: "Claude Code (CC)", date: "2026-12-11" };

const entries = [
  hebrew("H7725", "שׁוּב", "슈브", "돌아가다, 돌아오다", [
    ruth(1, 6, "וַתָּשָׁב", "바타샤브", "나오미가 모압 지방에서 돌아가는 움직임을 나타냅니다."),
    ruth(1, 16, "לָשׁוּב", "라슈브", "룻이 나오미를 떠나 되돌아가라는 권유를 거절할 때 쓰입니다."),
  ]),
  hebrew("H2617", "חֶסֶד", "헤세드", "선대, 인애", [
    ruth(1, 8, "חֶסֶד", "헤세드", "나오미가 두 며느리에게서 받은 선대를 떠올리며 여호와께 그들을 선대해 달라고 빕니다."),
    ruth(2, 20, "חַסְדּוֹ", "하스도", "나오미가 산 자와 죽은 자에게 계속 베풀어진 은혜를 말합니다."),
    ruth(3, 10, "חַסְדֵּךְ", "하스데크", "보아스가 룻의 최근 행동을 이전보다 더 큰 인애라고 말합니다."),
  ]),
  hebrew("H1692", "דָּבַק", "다바크", "붙좇다, 가까이 머물다", [
    ruth(1, 14, "דָּבְקָה", "다브카", "오르바가 입맞추고 떠날 때 룻은 나오미 곁에 남습니다."),
    ruth(2, 8, "תִדְבָּקִין", "티드바킨", "보아스가 룻에게 자기 밭의 일꾼들 곁에 있으라고 말합니다."),
    ruth(2, 23, "וַתִּדְבַּק", "바티드바크", "룻이 보아스의 일꾼들 곁에서 추수를 마칠 때까지 이삭을 줍습니다."),
  ]),
  hebrew("H3950", "לָקַט", "라카트", "이삭을 줍다", [
    ruth(2, 3, "וַתְּלַקֵּט", "바텔라케트", "룻이 베는 사람들의 뒤를 따라 밭에 남은 이삭을 줍습니다."),
    ruth(2, 17, "וַתְּלַקֵּט", "바텔라케트", "룻이 저녁까지 밭에서 이삭을 모읍니다."),
    ruth(2, 17, "לִקֵּטָה", "리케타", "룻이 주워 모은 이삭을 떱니다."),
  ]),
  hebrew("H1350", "גָּאַל", "가알", "기업을 무르다", [
    ruth(2, 20, "מִגֹּאֲלֵנוּ", "미고알레누", "나오미가 보아스를 집안의 기업을 무를 수 있는 친족 중 한 사람으로 말합니다."),
    ruth(3, 9, "גֹאֵל", "고엘", "룻이 보아스에게 집안 기업을 무를 자격이 있는 친족으로서 보호를 청합니다."),
    ruth(3, 13, "יִגְאָלֵךְ", "이그올레크", "보아스가 더 가까운 친족에게 먼저 책임을 이행할 기회가 있다고 말합니다."),
    ruth(4, 1, "הַגֹּאֵל", "하고엘", "보아스가 성문에서 더 가까운 친족인 기업 무를 자를 만납니다."),
    ruth(4, 4, "גְּאָל", "게알", "보아스가 친족에게 밭을 무를 권리를 행사하라고 말합니다."),
  ]),
  hebrew("H7069", "קָנָה", "카나", "사다, 취하다", [
    ruth(4, 4, "קְנֵה", "케네", "보아스가 더 가까운 친족에게 밭을 사라고 제안합니다."),
    ruth(4, 9, "קָנִיתִי", "카니티", "보아스가 나오미에게서 그 집안의 소유를 샀다고 증인들 앞에서 밝힙니다."),
    ruth(4, 10, "קָנִיתִי", "카니티", "보아스가 룻을 아내로 맞아 말론의 이름을 잇겠다고 밝힙니다."),
  ]),
  hebrew("H3671", "כָּנָף", "카나프", "날개, 옷자락", [
    ruth(2, 12, "כְּנָפָיו", "크나파브", "보아스는 룻이 여호와의 날개 아래 보호를 받으러 왔다고 말합니다."),
    ruth(3, 9, "כְנָפֶךָ", "크나페카", "룻은 보아스에게 자기 위에 그의 옷자락을 펴 달라고 청합니다."),
  ], { ...ruthLexiconReview, note: "룻기 2:12와 3:9의 어형과 문맥을 OSHB 본문과 Strong 사전에 대조했습니다." }),
  hebrew("H5275", "נַעַל", "나알", "신, 신발", [
    ruth(4, 7, "נַעֲלוֹ", "나알로", "모든 것을 무르거나 교환하는 일을 확정할 때 자기 신을 벗어 상대에게 주던 관습을 설명합니다."),
    ruth(4, 8, "נַעֲלוֹ", "나알로", "더 가까운 친족이 보아스에게 사라고 말하고 자기 신을 벗습니다."),
  ], { ...ruthLexiconReview, note: "룻기 4:7과 4:8의 어형과 문맥을 OSHB 본문과 Strong 사전에 대조했습니다." }),
  greek("G3419", "μνημεῖον", "므네메이온", "무덤", [
    john(11, "μνημείῳ", "므네메이오", "마리아가 밖에 서 있던 예수의 무덤을 가리킵니다."),
    john(11, "μνημεῖον", "므네메이온", "마리아가 몸을 숙여 그 무덤 안을 들여다봅니다."),
  ]),
  greek("G2799", "κλαίω", "클라이오", "울다", [
    john(11, "κλαίουσα", "클라이우사", "마리아가 무덤 밖에 서서 울고 있습니다."),
    john(11, "ἔκλαιεν", "에클라이엔", "마리아가 울며 몸을 숙여 무덤을 들여다봅니다."),
    john(13, "κλαίεις", "클라이에이스", "천사들이 마리아에게 왜 우느냐고 묻습니다."),
    john(15, "κλαίεις", "클라이에이스", "예수께서 마리아에게 왜 우느냐고 묻습니다."),
  ]),
  greek("G2334", "θεωρέω", "테오레오", "보다", [
    john(12, "θεωρεῖ", "테오레이", "마리아가 무덤 안에 앉아 있는 두 천사를 봅니다."),
    john(14, "θεωρεῖ", "테오레이", "마리아가 서 있는 예수를 보고도 그가 예수임을 알아보지 못합니다."),
  ]),
  greek("G2962", "κύριος", "퀴리오스", "주, 상대를 높여 부르는 호칭", [
    john(13, "κύριόν", "퀴리온", "마리아가 무덤에서 옮겨진 것으로 여긴 예수를 자기 주라고 부릅니다."),
    john(15, "Κύριε", "퀴리에", "마리아가 동산지기로 여긴 상대에게 공손하게 말을 겁니다."),
    john(18, "κύριον", "퀴리온", "마리아가 제자들에게 주를 보았다고 전합니다."),
  ]),
  greek("G2212", "ζητέω", "제테오", "찾다", [
    john(15, "ζητεῖς", "제테이스", "예수께서 마리아에게 누구를 찾고 있느냐고 묻습니다."),
  ]),
  {
    ...greek("G4462", "ῥαββουνί", "랍오니", "선생님", [
      john(16, "Ραββουνι", "랍오니", "마리아가 자신을 부르는 예수를 알아보고 선생님이라고 부릅니다."),
    ]),
    originLanguage: "arc",
    pronunciationAliases: ["라부니"],
  },
  greek("G1320", "διδάσκαλος", "디다스칼로스", "선생, 가르치는 사람", [
    john(16, "Διδάσκαλε", "디다스칼레", "요한복음이 마리아가 부른 랍오니의 뜻을 헬라어로 풀이합니다."),
  ]),
  greek("G0680", "ἅπτω", "합토", "닿다, 붙들다", [
    john(17, "ἅπτου", "합투", "예수께서 마리아에게 자신을 만지거나 붙들지 말라고 이르십니다."),
  ]),
  greek("G0305", "ἀναβαίνω", "아나바이노", "올라가다", [
    john(17, "ἀναβέβηκα", "아나베베카", "예수께서 아직 아버지께로 올라가지 않았다고 말씀하십니다."),
    john(17, "Ἀναβαίνω", "아나바이노", "예수께서 아버지께로 올라간다는 소식을 형제들에게 전하라고 하십니다."),
  ]),
  greek("G3708", "ὁράω", "호라오", "보다", [
    john(18, "Ἑώρακα", "헤오라카", "마리아가 제자들에게 자신이 주를 보았다고 알립니다."),
  ]),
];

function freeze(value) {
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}

export const catalog = freeze({ entries, sources });

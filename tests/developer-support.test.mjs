import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { supportAccountDigits } from "../lib/developer-support.js";

test("계좌번호는 하이픈 없이 숫자만 복사한다", () => {
  assert.equal(supportAccountDigits("014076-02-146148"), "01407602146148");
});

test("개발자 후원 안내에 공통 안내문 필수 문구가 있다", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  for (const phrase of [
    "<summary>개발자 후원</summary>",
    "후원금은 무료 앱 개발 비용으로만 사용됩니다.",
    "후원 여부와 관계없이 앱을 무료로 이용하실 수 있으며, 후원에 따른 별도 혜택은 없습니다.",
    "기부금영수증은 발급해 드릴 수 없습니다.",
    "014076-02-146148",
    "허경대",
    "계좌번호 복사",
  ])
    assert.ok(html.includes(phrase), phrase);
  assert.doesNotMatch(html, /<details id="developer-support" open/);
});

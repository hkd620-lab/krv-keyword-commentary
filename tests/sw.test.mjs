import {test} from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';import{runInNewContext}from'node:vm';
test('new worker precache bypasses fresh HTTP cache for every versioned asset',async()=>{
 const listeners={};let requests,finished;
 const self={KRV_REVISION:'new',KRV_BIBLE_REVISION:'bible',KRV_ASSETS:['app.js','index.html','data/commentary/7/1.json'],registration:{scope:'https://example.test/krv/'},addEventListener:(name,fn)=>listeners[name]=fn};
 runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),{self,importScripts:()=>{},URL,Request,Response,caches:{open:async()=>({addAll:async r=>requests=r})}});
 listeners.install({waitUntil:p=>finished=p});await finished;
 assert.equal(requests.length,3);for(const r of requests){assert.equal(r.cache,'reload');assert.ok(r.url.startsWith(self.registration.scope));}
});

test("shared images and answers are queued locally under the installed app scope", async () => {
  const manifest = JSON.parse(await readFile(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  const scope = "https://example.test/krv/";
  const action = new URL(manifest.share_target.action, scope);
  const listeners = {};
  const inbox = new Map();
  const self = {
    KRV_REVISION: "test", KRV_BIBLE_REVISION: "bible",
    registration: { scope }, location: new URL(scope),
    addEventListener: (name, callback) => { listeners[name] = callback; },
  };
  runInNewContext(await readFile(new URL("../sw.js", import.meta.url), "utf8"), {
    self, importScripts: () => {}, URL, Request, Response, Blob, crypto,
    caches: { open: async () => ({
      keys: async () => [...inbox.keys()].map((url) => new Request(url)),
      put: async (url, response) => { inbox.set(url, response); },
      delete: async (request) => inbox.delete(request.url),
    }) },
  });

  async function submit(body) {
    const request = new Request(action, { method: manifest.share_target.method, body });
    let result;
    listeners.fetch({ request, respondWith: (response) => { result = response; } });
    return await result;
  }

  const imageField = manifest.share_target.params.files[0].name;
  const answerField = manifest.share_target.params.text;
  const imageBody = new FormData();
  imageBody.append(imageField, new Blob([new Uint8Array([1, 2, 3])], {type: "image/png"}), "example");
  imageBody.append(answerField, "https://gemini.google.com/share/example");
  const valid = await submit(imageBody);
  assert.equal(valid.status, 303);
  const target = new URL(valid.headers.get("location"));
  assert.equal(target.pathname, "/krv/");
  assert.match(target.hash, /^#shared-image-\d{13}-[a-f0-9-]{36}$/);
  const queued = inbox.get(scope + ".shared-image/" + target.hash.slice("#shared-image-".length));
  assert.equal(queued.headers.get("content-type"), "image/png");
  assert.deepEqual(new Uint8Array(await queued.arrayBuffer()), new Uint8Array([1, 2, 3]));

  const invalidBody = new FormData();
  invalidBody.append(imageField, new Blob(["<script>"], {type: "text/html"}), "example");
  const invalid = await submit(invalidBody);
  assert.equal(invalid.headers.get("location"), scope + "#shared-image-error");

  const answer = "마태복음 2장 2절의 별\n\n동방박사들이 왕을 찾아온 계기입니다.";
  const answerBody = new FormData();
  answerBody.append(answerField, `  ${answer}  `);
  const shared = await submit(answerBody);
  assert.equal(shared.status, 303);
  const answerRoute = new URL(shared.headers.get("location"));
  assert.equal(answerRoute.pathname, "/krv/");
  const answerId = /^#shared-answer-(\d{13}-[a-f0-9-]{36})$/.exec(answerRoute.hash);
  assert.ok(answerId);
  const text = inbox.get(scope + ".shared-answer/" + answerId[1]);
  assert.match(text.headers.get("content-type"), /^text\/plain/);
  assert.equal(await text.text(), answer);

  const chromeBody = new FormData();
  const source = "참고: https://example.test/reference";
  chromeBody.append(answerField, `"${answer}\n${source}"\n https://example.test/#:~:text=${encodeURIComponent(answer)}`);
  const chromeShare = await submit(chromeBody);
  const chromeId = new URL(chromeShare.headers.get("location")).hash.slice("#shared-answer-".length);
  assert.equal(await inbox.get(scope + ".shared-answer/" + chromeId).text(), `${answer}\n${source}`);

  for (const rejected of [" ", "https://chatgpt.com/share/example", "별".repeat(16001)]) {
    const body = new FormData();
    body.append(answerField, rejected);
    assert.equal((await submit(body)).headers.get("location"), scope + "#shared-answer-error");
  }
  const gemini = new FormData();
  gemini.append(answerField, "https://share.gemini.google/abc123de456f");
  const geminiShare = await submit(gemini);
  const geminiRoute = new URL(geminiShare.headers.get("location"));
  const geminiId = /^#shared-gemini-(\d{13}-[a-f0-9-]{36})$/.exec(geminiRoute.hash);
  assert.ok(geminiId);
  assert.equal(await inbox.get(scope + ".shared-gemini/" + geminiId[1]).text(), "https://share.gemini.google/abc123de456f");
  assert.equal(inbox.size, 4);
});

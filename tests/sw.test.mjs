import {test} from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';import{runInNewContext}from'node:vm';
test('new worker precache bypasses fresh HTTP cache for every versioned asset',async()=>{
 const listeners={};let requests,finished;
 const self={KRV_REVISION:'new',KRV_BIBLE_REVISION:'bible',KRV_ASSETS:['app.js','index.html','data/commentary/7/1.json'],registration:{scope:'https://example.test/krv/'},addEventListener:(name,fn)=>listeners[name]=fn};
 runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),{self,importScripts:()=>{},URL,Request,Response,caches:{open:async()=>({addAll:async r=>requests=r})}});
 listeners.install({waitUntil:p=>finished=p});await finished;
 assert.equal(requests.length,3);for(const r of requests){assert.equal(r.cache,'reload');assert.ok(r.url.startsWith(self.registration.scope));}
});

test("image shares are queued locally under the installed app scope", async () => {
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

  async function submit(file) {
    const body = new FormData();
    body.append(manifest.share_target.params.files[0].name, file, "example");
    const request = new Request(action, { method: manifest.share_target.method, body });
    let result;
    listeners.fetch({ request, respondWith: (response) => { result = response; } });
    return await result;
  }

  const valid = await submit(new Blob([new Uint8Array([1, 2, 3])], {type: "image/png"}));
  assert.equal(valid.status, 303);
  const target = new URL(valid.headers.get("location"));
  assert.equal(target.pathname, "/krv/");
  assert.match(target.hash, /^#shared-image-\d{13}-[a-f0-9-]{36}$/);
  const queued = inbox.get(scope + ".shared-image/" + target.hash.slice("#shared-image-".length));
  assert.equal(queued.headers.get("content-type"), "image/png");
  assert.deepEqual(new Uint8Array(await queued.arrayBuffer()), new Uint8Array([1, 2, 3]));

  const invalid = await submit(new Blob(["<script>"], {type: "text/html"}));
  assert.equal(invalid.headers.get("location"), scope + "#shared-image-error");
  assert.equal(inbox.size, 1);
});

import {test} from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';import{runInNewContext}from'node:vm';
test('new worker precache bypasses fresh HTTP cache for every versioned asset',async()=>{
 const listeners={};let requests,finished;
 const self={KRV_REVISION:'new',KRV_BIBLE_REVISION:'bible',KRV_ASSETS:['app.js','index.html','data/commentary/7/1.json'],registration:{scope:'https://example.test/krv/'},addEventListener:(name,fn)=>listeners[name]=fn};
 runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),{self,importScripts:()=>{},URL,Request,Response,caches:{open:async()=>({addAll:async r=>requests=r})}});
 listeners.install({waitUntil:p=>finished=p});await finished;
 assert.equal(requests.length,3);for(const r of requests){assert.equal(r.cache,'reload');assert.ok(r.url.startsWith(self.registration.scope));}
});

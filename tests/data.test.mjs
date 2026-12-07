import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateAll,validateCommentary} from '../scripts/validate-commentary.mjs';
const root=new URL('../',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
test('66 books, 1189 chapters, 31103 verses; every original string preserved',async()=>{
 const original=await read('개역한글_1961.json');
 assert.equal(original.length,66);
 assert.equal((await readdir(new URL('data/bible/',root))).length,66);
 let chapters=0,verses=0;
 for(const [i,b] of original.entries()){
  const split=await read(`data/bible/${i}.json`);assert.deepEqual(split,b);
  for(const [c,vs] of b.chapters.entries()) {chapters++;verses+=vs.length;for(const [v,s] of vs.entries()) assert.ok(Buffer.from(s).equals(Buffer.from(split.chapters[c][v])));}
 }
 assert.equal(chapters,1189);assert.equal(verses,31103);
});
test('original source checksums preserved',async()=>{
 const sums=await readFile(new URL('SHA256SUMS.txt',root),'utf8');
 for(const line of sums.trim().split('\n')){const [hash,path]=line.split(/  /);assert.equal(createHash('sha256').update(await readFile(new URL(path,root))).digest('hex'),hash);}
});
test('all commentary valid and transferred byte for byte',async()=>{
 await validateAll();
 for(let c=1;c<=4;c++) assert.deepEqual(await readFile(new URL(`data/commentary/7/${c}.json`,root)),await readFile(new URL(`handoff/commentary/7/${c}.json`,root)));
});
test('reject malformed refs, absent terms and invalid schema',async()=>{
 const bible=await read('개역한글_1961.json'),base=await read('data/commentary/7/1.json');
 for(const mutate of [d=>d.keywords[0].refs='1:0',d=>d.keywords[0].refs='1:999',d=>d.keywords[0].refs='1:5–1',d=>d.keywords[0].refs='bad',d=>d.keywords[0].term='없는검색어XYZ',d=>d.source='unknown',d=>d.keywords[0].facts=['one']]){const d=structuredClone(base);mutate(d);assert.throws(()=>validateCommentary(d,bible));}
});

test('book catalog metadata matches original without embedding verse text', async()=>{
 const original=await read('개역한글_1961.json');
 assert.deepEqual(await read('data/books.json'), original.map(b=>({name:b.name,chapters:b.chapters.length,verses:b.chapters.reduce((s,ch)=>s+ch.length,0)})));
});

test('UI review notices follow term and refs rather than position/title', async()=>{
 const {reviewNotice}=await import('../lib/learning-meta.js');
 const d=await read('data/commentary/7/1.json');
 assert.ok(reviewNotice(7,1,{...d.keywords[0],title:'바뀐 제목'}));
 assert.equal(reviewNotice(7,1,d.keywords[1]),'');
 assert.equal(reviewNotice(0,1,d.keywords[0]),'');
 assert.equal(reviewNotice(7,1,{...d.keywords[0],refs:'1:6'}),'');
});

test('PWA shell lists existing local assets and installable icons',async()=>{
 const {runInNewContext}=await import('node:vm');const scope={self:{}};
 runInNewContext(await readFile(new URL('sw-assets.js',root),'utf8'),scope);
 assert.ok(scope.self.KRV_REVISION);assert.ok(scope.self.KRV_BIBLE_REVISION);
 for(const path of scope.self.KRV_ASSETS)assert.ok((await readFile(new URL(path,root))).length);
 assert.equal(scope.self.KRV_ASSETS.some(p=>p.startsWith('data/bible/')),false);
 const manifest=await read('manifest.webmanifest');assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');
 for(const icon of manifest.icons){const bytes=await readFile(new URL(icon.src,root));const size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
});

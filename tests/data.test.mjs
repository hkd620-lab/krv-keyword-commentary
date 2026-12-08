import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateAll,validateCommentary} from '../scripts/validate-commentary.mjs';
import {legacyKeywordId} from '../lib/keyword-ids.js';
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
test('commentary schema preserves handoff bytes, displayed text and original keyword identity',async()=>{
 await validateAll();
 const hashes=[
   'f6a56dce9e4004d685cdde1e42cb08cd8a22f1430c3f681153d3817745d46e76',
   '14627ff0bbe4b0e800f343621fc858218306b4aa7dee5ecb3e3d1bd0e2a79a00',
   'a5fd842483ee1b4357a21848e9826d3056c6ecc21e08e62ab212cc7542733b65',
   '42f1b2890b5729fbb34aab88d3a5e35596915012d318d5926eaed6f4232c01cb',
 ];
 for(let c=1;c<=4;c++) {
   const original=await readFile(new URL(`handoff/commentary/7/${c}.json`,root));
   assert.equal(createHash('sha256').update(original).digest('hex'),hashes[c-1]);
   const display=await read(`data/commentary/7/${c}.json`);
   const handoff=JSON.parse(original);
   assert.equal(display.origin,handoff.source);
   for(const [position,word] of handoff.keywords.entries()){
     const {id,claims,...data}=display.keywords.find((w)=>w.id===legacyKeywordId(7,c,position));
     assert.deepEqual({...data,facts:claims.map((claim)=>claim.text)},word);
     assert.equal(new Set(claims.map((claim)=>claim.id)).size,word.facts.length);
   }
 }
});
test('reject unstable IDs, unsupported claims, missing review evidence and invalid references',async()=>{
 const [bible,base,sources]=await Promise.all([
   read('개역한글_1961.json'),read('data/commentary/7/1.json'),read('data/commentary/sources.json'),
 ]);
 const mutateClaim=fn=>d=>fn(d.keywords[0].claims[0],d);
 const invalid=[
   d=>d.keywords[0].refs='1:0',
   d=>d.keywords[0].refs='1:999',
   d=>d.keywords[0].refs='1:5–1',
   d=>d.keywords[0].term='없는검색어XYZ',
   d=>d.origin='unknown',
   d=>d.keywords[0].facts=['one'],
   d=>d.keywords[1].id=d.keywords[0].id,
   d=>d.keywords[0].id='9-1-moab',
   mutateClaim((c,d)=>d.keywords[0].claims.push(structuredClone(c))),
   mutateClaim(c=>c.refs[0].last=999),
   mutateClaim(c=>c.type='unknown'),
   mutateClaim(c=>c.sources=['unregistered']),
   mutateClaim(c=>c.review={status:'correction-needed'}),
   mutateClaim(c=>c.review={status:'reviewed'}),
   mutateClaim(c=>c.review={status:'reviewed',reviewer:'검토자',date:'2026-02-30'}),
   mutateClaim(c=>c.review={status:'reviewed',reviewer:'검토자',date:'2026-12-08'}),
 ];
 for(const mutate of invalid){
   const d=structuredClone(base);
   mutate(d);
   assert.throws(()=>validateCommentary(d,bible,sources));
 }
 assert.ok(validateCommentary({...base,keywords:[...base.keywords].reverse()},bible,sources));
 const reviewed=structuredClone(base);
 const background=reviewed.keywords[0].claims[0];
 background.review={status:'reviewed',reviewer:'테스트 검토자',date:'2026-12-08'};
 background.sources.push('fixture-bibliography');
 assert.ok(validateCommentary(reviewed,bible,{
   ...sources,
   'fixture-bibliography':{kind:'bibliography',title:'검증용 출처',citation:'테스트 자료'},
 }));
});

test('book catalog metadata matches original without embedding verse text', async()=>{
 const original=await read('개역한글_1961.json');
 assert.deepEqual(await read('data/books.json'), original.map(b=>({name:b.name,chapters:b.chapters.length,verses:b.chapters.reduce((s,ch)=>s+ch.length,0)})));
});

test('the two reported corrections remain attached to their claims, with no implied review', async()=>{
 const claims=[];
 for(let c=1;c<=4;c++)
   claims.push(...(await read(`data/commentary/7/${c}.json`)).keywords.flatMap(word=>word.claims));
 assert.equal(claims.length,48);
 assert.deepEqual(claims.filter(c=>c.review.status==='correction-needed').map(c=>c.id),
   ['7-1-moab-f3','7-4-witnesses-f3']);
 assert.equal(claims.filter(c=>c.review.status==='pending').length,46);
});

test('PWA shell lists existing local assets and installable icons',async()=>{
 const {runInNewContext}=await import('node:vm');const scope={self:{}};
 runInNewContext(await readFile(new URL('sw-assets.js',root),'utf8'),scope);
 assert.ok(scope.self.KRV_REVISION);assert.ok(scope.self.KRV_BIBLE_REVISION);
 assert.ok(scope.self.KRV_ASSETS.includes('data/commentary/sources.json'));
 for(const path of scope.self.KRV_ASSETS)assert.ok((await readFile(new URL(path,root))).length);
 assert.equal(scope.self.KRV_ASSETS.some(p=>p.startsWith('data/bible/')),false);
 const manifest=await read('manifest.webmanifest');assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');
 for(const icon of manifest.icons){const bytes=await readFile(new URL(icon.src,root));const size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
});

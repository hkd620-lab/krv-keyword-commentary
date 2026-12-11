import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateAll,validateCommentary} from '../scripts/validate-commentary.mjs';
import {legacyKeywordId} from '../lib/keyword-ids.js';
import {httpsSourceUrl} from '../lib/source-links.js';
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
test('commentary preserves handoff bytes and limits text changes to recorded corrections',async()=>{
 await validateAll();
 const records=await read('docs/commentary-corrections.json');
 const corrections=new Map();
 for(const record of records){
   assert.ok(!corrections.has(record.id));
   assert.notEqual(record.before,record.after);
   assert.ok(record.reason.trim());
   corrections.set(record.id,record);
 }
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
     const {facts,...unchanged}=word;
     assert.deepEqual(data,unchanged);
     assert.equal(claims.length,facts.length);
     for(const [i,text] of facts.entries()){
       const claimId=`${id}-f${i+1}`;
       const claim=claims.find((item)=>item.id===claimId);
       assert.ok(claim,`Missing claim ${claimId}`);
       const correction=corrections.get(claimId);
       if(!correction){
         assert.equal(claim.text,text,`Unrecorded change to ${claimId}`);
         continue;
       }
       assert.equal(correction.before,text);
       assert.equal(claim.text,correction.after);
       corrections.delete(claimId);
     }
   }
 }
 assert.equal(corrections.size,0,'Unused correction records');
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

test('commentary source links accept only absolute HTTPS URLs without credentials', () => {
 assert.equal(httpsSourceUrl('https://example.org/terms#use'), 'https://example.org/terms#use');
 for (const input of [null, 42, '', '/terms', '//example.org/terms', 'http://example.org',
   'javascript:void(0)', 'https://example.org@example.com/']) {
   assert.equal(httpsSourceUrl(input), null);
 }
});

test('the two corrections use biblical references and still await review', async()=>{
 const claims=[];
 for(let c=1;c<=4;c++)
   claims.push(...(await read(`data/commentary/7/${c}.json`)).keywords.flatMap(word=>word.claims));
 assert.equal(claims.length,48);
 for(const id of ['7-1-moab-f3','7-4-witnesses-f3']){
   const claim=claims.find(item=>item.id===id);
   assert.equal(claim.type,'observation');
   assert.deepEqual(claim.sources,['krv-1961']);
   assert.deepEqual(claim.review,{status:'pending'});
 }
 const bible=await read('개역한글_1961.json');
 const moabChapters=bible[7].chapters.flatMap((chapter,i)=>
   chapter.some(verse=>verse.includes('모압'))?[i+1]:[]);
 assert.deepEqual(moabChapters,[1,2,4]);
 assert.match(bible[7].chapters[1][9],/나는 이방 여인이어늘/);
 assert.match(bible[7].chapters[3][11],/다말이 유다에게 낳아준 베레스/);
 assert.match(bible[0].chapters[37][1],/가나안 사람 수아라 하는 자의 딸/);
 assert.match(bible[0].chapters[37][5],/그 이름은 다말/);
});

test('PWA shell lists existing local assets and installable icons',async()=>{
 const {runInNewContext}=await import('node:vm');const scope={self:{}};
 runInNewContext(await readFile(new URL('sw-assets.js',root),'utf8'),scope);
 assert.ok(scope.self.KRV_REVISION);assert.ok(scope.self.KRV_BIBLE_REVISION);
 assert.ok(scope.self.KRV_ASSETS.includes('data/commentary/sources.json'));
 assert.ok(scope.self.KRV_ASSETS.includes('data/commentary/42/20.json'));
 for(const path of scope.self.KRV_ASSETS)assert.ok((await readFile(new URL(path,root))).length);
 assert.equal(scope.self.KRV_ASSETS.some(p=>p.startsWith('data/bible/')),false);
 const manifest=await read('manifest.webmanifest');assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');
 for(const icon of manifest.icons){const bytes=await readFile(new URL(icon.src,root));const size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
});

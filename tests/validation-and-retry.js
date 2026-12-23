const assert=require('node:assert/strict'),v=require('../src/content/core/result-validator'),w=require('../src/content/core/workflow'),a=require('../src/content/api/client'),compat=require('../src/content/compat/zotero');
(async()=>{
let md=v.NOTE_SECTIONS.map(h=>'## '+h+'\n正文').join('\n');
let highlights=w.annotationsToRecords([{text:"test",annotationID:'1'},{text:"second",annotationID:'2'}],{documentId:'d'});
function note(markdown,ids,annotations=[]){return w.createNoteDraft({markdown,sources:[],annotations,selectedIds:ids,receivedIds:ids});}
assert.equal(note(md,['H1','H2'],highlights).status,"complete");
assert.equal(note(md,['H1','M1'],highlights).status,"draft");
assert.equal(note(md,['H1','H2'],highlights.slice(0,1)).status,"draft");
assert.equal(note(md+'\nH1',['H1']).status,"draft");
assert.equal(note(md.replace('正文','### 小标题\n#### 小标题2\n '),[]).status,'draft');
assert.equal(note(md.replace('正文','### 小标题\n#### 小标题2\n文字'),[]).status,'complete');
assert.equal(note(md.replace(/正文$/,'### 空节'),['H1'],highlights).status,'draft');
let fake={isPDFAttachment:()=>true,attachmentModificationTime:1000,attachmentHash:'123456'};
const first=await compat.attachmentVersionOf(fake);
fake.attachmentHash='7890';
assert.notEqual(await compat.attachmentVersionOf(fake),first);
assert.equal(await compat.attachmentVersionOf({...fake,get attachmentHash(){this.attachmentModificationTime++;return '1234'}}),null);
assert.equal(await compat.attachmentVersionOf({...fake,attachmentHash:null}),null);
for (const permit of [false,true]){
 let count=0,checks=0;
 let client=a.createClient(async()=>++count===1?new Response('stream parameter unsupported',{status:400}):Response.json({choices:[{message:{content:'ok'},finish_reason:'stop'}]}),{provider:'demo',baseUrl:'https://api.example.org/v1',model:'demo',apiKey:'audit-placeholder',authorizedOrigin:'https://api.example.org'});
 let r=client.complete({system:'test',user:'test'},{onProgress(){},beforeFallback:async()=>{checks++;return permit;}});
 if(permit)assert.equal((await r).text,'ok'); else await assert.rejects(r,/已停止重试/);
 assert.equal(checks,1);assert.equal(count,permit?2:1);
}
console.log('PASS note guards, revision checks, automatic retry and cancellation');
})().catch(e=>{console.error(e);process.exitCode=1});

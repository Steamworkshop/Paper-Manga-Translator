'use strict'
const assert=require('node:assert/strict')
const {classify,isRefusal}=require('./filtering.cjs')
const {group}=require('./groups.cjs')
const row=(message,box=[20,20,22,80],regionId=1)=>({message,box,regionId,confidence:.99})
const reason=(r,others=[])=>classify(r,[r,...others],1100,1500)
for(const t of ['はい','いや！','うん','いいえ','待って！','行け','来い','危ない','何？','えっと、今日は','ドア','ユキ','太郎','ダメ','あの子','あ、そうか','本当？','手','君','東京','私も','あ'.repeat(60)+'今日は','メッチャ♡'])assert(!reason(row(t)),t)
for(const t of ['あっ♡','うぅ…','はぁ…','わぁ','えっ！','…','ドキドキ','ザワザワ','ガタン','ドンッ','バンッ','パッ','スッ','ゴゴゴ','きゃっ','ふぅ','ハァハァ'])assert(reason(row(t)),t)
const big={...row('夢庭',[20,70,530,230]),confidence:.72}
assert(reason(big))
assert(reason(row('ゆめにわ',[40,318,120,18]),[big]))
assert(!reason(row('たのしい',[30,200,112,20])))
assert(!reason({...row('あっ'),zh:'啊'}))
assert(!reason(row('行け！',[70,200,180,120])))
const r=row('あっ'),d=row('大丈夫',[50,20,22,80],2)
assert.equal(group([r,d],1100,1500).length,2)
for(const t of ['无法提供该内容的翻译。','抱歉，我不能翻译此文本。','I cannot translate this content.','对不起，我无法提供此内容的翻译。'])assert(isRefusal(t),t)
for(const t of ['他无法翻译那份文件。','抱歉。','我不能走。','无法提供帮助。'])assert(!isRefusal(t),t)
console.log('PASS classifier')
async function integration(){
 const fs=require('fs'),os=require('os'),p=require('path'),sharp=require('sharp')
 const {page}=require('./batch.cjs')
 const root=fs.mkdtempSync(p.join(os.tmpdir(),'filter-test-'))
 const src=p.join(root,'new.png'),out=p.join(root,'result')
 try{
  const pixels=Buffer.alloc(400*300*3,97)
  await sharp(pixels,{raw:{width:400,height:300,channels:3}}).png().toFile(src)
  const r1=row('えっ',[20,50,36,120],1),r2={...row('たすけて',[200,50,36,120],2),zh:'无法提供该内容的翻译。'}
  fs.writeFileSync(src+'.ocr.json',JSON.stringify({regions:[r1,r2]}))
  const stages=[]
  const report=await page(src,out,s=>stages.push(s),out)
  assert(!stages.includes('本地翻译'))
  assert.equal(report.skipped.length,2)
  assert(report.issues.includes('疑似模型拒答，保留原文'))
  assert.deepEqual(await sharp(p.join(out,'new.png.zh.png')).removeAlpha().raw().toBuffer(),pixels)
  process.env.PAPER_FILTER='all'
  assert.equal(group([r],1100,1500)[0].skip,undefined)
  fs.writeFileSync(src+'.plan.json',JSON.stringify([{ids:[1],zh:'怎么了？',style:'white',box:[15,40,205,145],rects:[[15,40,205,145]]},{ids:[2],zh:r2.zh}]))
  const withManual=await page(src,out,()=>{},out)
  assert(withManual.layout[0].changed)
  assert.equal(withManual.skipped[0].reason,'疑似模型拒答')
  const raw=await sharp(p.join(out,'new.png.zh.png')).removeAlpha().raw().toBuffer()
  assert.equal(raw[(60*400+204)*3],97)
  assert.equal(raw[(60*400+18)*3],255)
  console.log('PASS refusal, exact pixels and manual override')
 }finally{
  delete process.env.PAPER_FILTER
  if(p.dirname(root)===os.tmpdir()&&p.basename(root).startsWith('filter-test-'))fs.rmSync(root,{recursive:true,force:true})
 }
}
integration().catch(e=>{console.error(e);process.exitCode=1})

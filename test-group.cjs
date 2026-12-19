'use strict'
const assert=require('node:assert/strict'),{group}=require('./groups.cjs')
const row=(id,box,zh='')=>({regionId:id,box,zh,message:'大丈夫'})
assert.deepEqual(group([row(1,[4,20,20,80]),row(2,[34,20,21,85]),row(3,[117,22,21,80])]).map(x=>x.ids),[[2,1],[3]])
assert.deepEqual(group([row(1,[4,20,20,80]),row(2,[34,20,21,85],'译')]).map(x=>x.ids),[[1],[2]])
assert.deepEqual(group([row(1,[4,20,120,22]),row(2,[4,51,105,22])])[0].ids,[1,2])
assert.equal(group([row(1,[2,4,30,30]),row(2,[36,4,30,30])]).length,2)
console.log('groups pass')
const fs=require('fs'),sharp=require('sharp'),os=require('os'),path=require('path')
const {page}=require('./batch.cjs')
async function integration(){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'typeset-group-'))
 try{
  const file=path.join(tmp,'空白.png'),work=path.join(tmp,'work'),out=path.join(tmp,'out')
  await sharp({create:{width:185,height:95,channels:4,background:'#aaaaff80'}}).png().toFile(file)
  const log=[],report=await page(file,out,s=>log.push(s),work)
  assert.equal(report.layout.length,0)
  assert(report.issues.length)
  assert.equal(log[0],'文字识别')
  assert.equal(log.at(-1),'导出成品')
  assert.deepEqual(fs.readdirSync(out),['空白.png.zh.png'])
  assert(!fs.existsSync(path.join(tmp,'空白.ocr.json')))
  const result=path.join(out,'空白.png.zh.png')
  assert.deepEqual(await sharp(result).raw().toBuffer(),await sharp(file).raw().toBuffer())
  fs.writeFileSync(path.join(tmp,'空白.ocr.json'),JSON.stringify({regions:[row('tiny',[0,0,2,3],'文字太长')]}))
  const tiny=await page(file,out,()=>{},work)
  assert(tiny.issues.includes('排版空间不足，保留原文'))
  assert.deepEqual(await sharp(result).raw().toBuffer(),await sharp(file).raw().toBuffer())
  await sharp(file).jpeg().toFile(path.join(tmp,'空白.jpg'))
  const duplicate=await page(file,out,()=>{},work)
  assert(duplicate.issues.some(v=>v.includes('同名图片')))
  assert.equal(duplicate.layout.length,0)
  fs.copyFileSync(path.join(tmp,'空白.ocr.json'),file+'.ocr.json')
  const explicit=await page(file,out,()=>{},work)
  assert.equal(explicit.layout.length,1)
  console.log('blank, manual, tiny, work, transparency, duplicate pass')
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
integration().catch(e=>{console.error(e);process.exitCode=1})

if(process.argv.includes('--model')){
 const {execFileSync}=require('node:child_process')
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'typeset-cli-'))
 try{
  const f=path.join(temp,'01.png')
  fs.copyFileSync('验收样本/01.png',f)
  execFileSync(process.execPath,['batch.cjs',f],{stdio:'inherit',timeout:75000,env:{...process.env,PAPER_CPU:'1',TYPESET_URL:'',TYPESET_KEY:''}})
  const data=JSON.parse(fs.readFileSync(path.join(temp,'output','01.png.report.json')))
  assert(data.layout.length>0)
  assert(data.layout.some(b=>/[\u4e00-\u9fff]/.test(b.zh)&&b.changed>0))
  console.log('local model + CLI passed',data.layout.map(b=>b.zh))
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
}

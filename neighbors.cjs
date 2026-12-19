'use strict'
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const {group}=require('./groups.cjs')
const cache=new Map()
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
function sidecars(file,issues=new Set()){
 const stem=file.slice(0,file.lastIndexOf('.'))
 const ambiguous=fs.readdirSync(path.dirname(file)).filter(f=>/\.(webp|png|jpe?g)$/i.test(f)&&path.parse(f).name.toLowerCase()===path.parse(file).name.toLowerCase()).length>1
 function sidecar(suffix){
  if(fs.existsSync(file+suffix))return file+suffix
  if(fs.existsSync(stem+suffix)){
   if(ambiguous)issues.add('同名图片，已忽略未指定扩展名的校对文件')
   else return stem+suffix
  }
  return null
 }
 return {manualOCR:sidecar('.ocr.json'),manualPlan:sidecar('.plan.json'),ambiguous}
}
// Hold only recent raw OCR in memory. All edits/translations stay outside this cache.
function scanPage(file,target,manualOCR,revision){
 if(manualOCR)return read(manualOCR)
 const key=revision&&file+'|'+revision
 if(key&&cache.has(key)){
  fs.writeFileSync(target,cache.get(key))
 }else{
  execFileSync(process.env.PAPER_PYTHON||'py',[...(process.env.PAPER_PYTHON?[]:['-3.11']),path.join(__dirname,'scan.py'),'--output',target,path.resolve(file)],{windowsHide:true,timeout:180000,env:{...process.env,PYTHONUTF8:'1'}})
 }
 const scan=read(target)
 if(key){
  cache.set(key,JSON.stringify(scan))
  if(cache.size>5)cache.delete(cache.keys().next().value)
 }
 return scan
}
async function adjacent(item,fingerprint){
 const s=item.settings,result={}
 if(s?.context!=='book')return result
 for(const [key,file] of [['before',item.previous],['after',item.next]]){
  const limit=Math.min(8,Math.floor(s[key]||0))
  if(!file||limit<=0||path.dirname(file)!==path.dirname(item.file)||file===item.file)continue
  try{
   if(!fs.lstatSync(file).isFile())continue
   result[key]={file,limit,revision:await fingerprint(file)}
  }catch{ /* Missing or inaccessible references cannot block the present page. */ }
 }
 return result
}
function layoutLines(layout,ref){
 return layout.flatMap(b=>{
  if(b.skip)return []
  const rows=(b.ids||[]).map(id=>ref.get(String(id)))
  if(rows.some(r=>!r||r.confidence<.45))return []
  const text=(b.ja||rows.map(r=>r.message).join('')).trim()
  return text?text.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean):[]
 })
}
async function collect(adj,temp,stage){
 const beforeAfter={before:[],after:[],unavailable:[]}
 for(const [key,{file,revision,limit}] of Object.entries(adj)){
  stage(key==='before'?'读取上一页上下文':'读取下一页上下文')
  try{
   const {manualPlan,manualOCR}=sidecars(file)
   const plan=manualPlan?read(manualPlan):null
   let lines
   if(plan&&plan.every(b=>b.skip||b.ja?.trim())){
    lines=layoutLines(plan.map(b=>({...b,ids:[]})),new Map())
   }else{
    const scan=scanPage(file,path.join(temp,'neighbor-'+key+'.json'),manualOCR,revision)
    const ref=new Map(scan.regions.map(r=>[String(r.regionId),r]))
    lines=layoutLines(plan||group(scan.regions,scan.width,scan.height),ref)
   }
   beforeAfter[key]=key==='before'?lines.slice(-limit):lines.slice(0,limit)
  }catch{beforeAfter.unavailable.push(key)}
 }
 return beforeAfter
}
module.exports={sidecars,scanPage,adjacent,collect}

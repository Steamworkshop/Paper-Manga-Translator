'use strict'
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline')
const {isRefusal}=require('./filtering.cjs')
const key=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ')
const signature=r=>JSON.stringify([key(r.ja),key(r.zh)])
function check(row){
 for(const field of ['ja','zh'])if(typeof row[field]!=='string'||!row[field].trim()||row[field].length>800)throw Error('原文和译文均需填写，最多 800 字')
 if(isRefusal(row.zh))throw Error('译文疑似模型拒答，请校正')
}
class Memory{
 constructor(dir,send=()=>{}){
  this.file=path.join(dir,'translation-memory.json')
  this.send=send
  this.progress=null
  this.child=null
  this.data={version:1,revision:'empty',items:[]}
  if(fs.existsSync(this.file)){
   try{
    const d=JSON.parse(fs.readFileSync(this.file,'utf8'))
    if(d.version!==1||!Array.isArray(d.items)||!d.revision||d.items.some(i=>typeof i.ja!=='string'||typeof i.zh!=='string'||!i.id))throw Error()
    this.data=d
   }catch{this.error='翻译记忆库读取失败，已禁止写入，请检查 '+this.file}
  }
 }
 ref(){return this.data.items.length?{file:this.file,revision:this.data.revision}:null}
 commit(items){
  if(this.error)throw Error(this.error)
  const data={version:1,revision:randomUUID(),items}
  fs.writeFileSync(this.file+'.tmp',JSON.stringify(data),{flush:true})
  fs.renameSync(this.file+'.tmp',this.file)
  this.data=data
 }
 list({filter,query,offset,limit}={}){
  if(this.error)throw Error(this.error)
  const q=key(String(query||'')).toLowerCase()
  const all=this.data.items
  const approved=all.reduce((n,r)=>n+Number(r.approved),0)
  const matches=all.filter(r=>(filter==='approved'?r.approved:filter==='pending'?!r.approved:true)&&(!q||key(r.ja+' '+r.zh+' '+r.source).toLowerCase().includes(q)))
  const start=Math.max(0,offset|0)
  return {items:matches.slice(start,start+Math.min(200,Math.max(1,limit|0||25))),total:matches.length,approved,pending:all.length-approved,running:!!this.child,progress:this.progress}
 }
 edit(action,d){
  if(this.child)throw Error('请等待导入结束')
  const rows=this.data.items,old=rows.find(x=>x.id===d.id)
  if((d.id||action==='delete')&&!old)throw Error('记录已不存在')
  if(action==='delete'){this.commit(rows.filter(x=>x!==old));return {}}
  const item={...old,id:old?.id||randomUUID(),ja:d.ja??old?.ja,zh:d.zh??old?.zh,approved:!!d.approved,source:old?.source||'手动录入',score:old?.score??1,verified:true}
  check(item)
  item.ja=item.ja.trim();item.zh=item.zh.trim()
  const sig=signature(item)
  if(rows.some(r=>r!==old&&signature(r)===sig))throw Error('该句对已存在')
  this.commit(old?rows.map(r=>r===old?item:r):[item,...rows])
  return {}
 }
 merge(pairs){
  const existing=new Map(this.data.items.map(r=>[signature(r),r]))
  const accepted=[],seen=new Set(this.data.items.filter(i=>i.approved).map(i=>key(i.ja)))
  let duplicates=0,invalid=0
  for(const d of pairs){
   try{check(d)}catch{invalid++;continue}
   const sig=signature(d)
   if(existing.has(sig)){duplicates++;continue}
   const item={id:randomUUID(),ja:d.ja.trim(),zh:d.zh.trim(),approved:d.approved===true&&!seen.has(key(d.ja)),verified:false,source:String(d.source||'双语导入').slice(0,500),score:Math.max(0,Math.min(1,Number(d.score)||0))}
   existing.set(sig,item);accepted.push(item)
   if(item.approved)seen.add(key(item.ja))
  }
  if(accepted.length)this.commit([...accepted,...this.data.items])
  return {added:accepted.length,approved:accepted.filter(i=>i.approved).length,duplicates,invalid}
 }
 notify(s){this.progress=s;this.send(s)}
 start(ja,zh){
  if(this.error)throw Error(this.error)
  if(this.child)throw Error('正在导入')
  if(!ja||!zh)throw Error('请选择两个文件夹')
  ja=fs.realpathSync.native(ja);zh=fs.realpathSync.native(zh)
  if(!path.relative(ja,zh)||[path.relative(ja,zh),path.relative(zh,ja)].some(r=>!path.isAbsolute(r)&&!r.startsWith('..'+path.sep)&&r!=='..'))throw Error('请分别选择两个互不嵌套的文件夹')
  const py=process.env.PAPER_PYTHON||'',direct=fs.existsSync(py)
  const child=this.child=spawn(direct?py:'py',[...(direct?[]:['-3.11']),'-X','utf8','-u',path.join(__dirname,'corpus.py'),ja,zh],{cwd:__dirname,windowsHide:true,stdio:['ignore','pipe','pipe']})
  this.cancelled=false
  const pairs=[]
  let error='',log='',done
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity})
  lines.on('line',line=>{
   if(this.cancelled)return
   try{
    const e=JSON.parse(line)
    if(e.type==='progress')this.notify(e)
    else if(e.type==='pair')pairs.push(e)
    else if(e.type==='done')done=e
    else if(e.type==='error')error=e.message
   }catch{error='导入进程输出异常，请检查识别环境'}
  })
  child.stderr.setEncoding('utf8')
  child.stderr.on('data',s=>log=(log+s).slice(-600))
  child.on('error',e=>error=e.message)
  child.once('close',code=>{
   this.child=null
   if(this.cancelled)return this.notify({type:'cancel',message:'导入已取消，记忆库未改动'})
   try{
    if(code!==0||!done||error)throw Error(error||log||'未能完成导入')
    const stats=this.merge(pairs)
    this.notify({...done,...stats,type:'done',message:'匹配 '+done.pages+' 页 · 新增 '+stats.added+' 条（采用 '+stats.approved+'，待复核 '+(stats.added-stats.approved)+'） · 重复 '+stats.duplicates+' · 未匹配日文 '+(done.unmatched||0)+' 页 · 多余中文 '+(done.extra||0)+' 页'+(done.errors?' · 读取异常 '+done.errors:'')+(stats.invalid?' · 无效 '+stats.invalid:'')})
   }catch(e){this.notify({type:'error',message:e.message})}
  })
  this.notify({type:'progress',done:0,total:0,message:'正在读取两套图片…'})
  return {running:true}
 }
 cancel(){if(this.child){this.cancelled=true;this.child.kill()}return {}}
}
module.exports={Memory}

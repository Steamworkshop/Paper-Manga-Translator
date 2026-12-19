const fs=require('node:fs/promises'),p=require('node:path'),crypto=require('node:crypto'),{page}=require('./batch.cjs')
const settings=require('./model-options.cjs').select(process.env.PAPER_MODEL,process.env.PAPER_FILTER)
const {adjacent,collect}=require('./neighbors.cjs')
const hash=async file=>crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex')
async function fingerprint(file){
 let stem=file.slice(0,file.lastIndexOf('.'))
 let arr=await Promise.all([file,stem+'.plan.json',stem+'.ocr.json',file+'.plan.json',file+'.ocr.json'].map(a=>hash(a).catch(e=>{if(a!==file&&e.code==='ENOENT')return '-';throw e})))
 arr.push((await fs.readdir(p.dirname(file))).filter(a=>p.parse(a).name.toLowerCase()===p.basename(stem).toLowerCase()&&/\.(png|jpe?g|webp)$/i.test(a)).length);return crypto.createHash('sha256').update('offline-v3:'+settings.sha+':'+settings.filter+':'+arr.join('/')).digest('hex')
}
async function inputs(i){
 const revision=await fingerprint(i.file)
 const adj=await adjacent(i,fingerprint)
 const rev=crypto.createHash('sha256').update(JSON.stringify(['context-v4',settings.model,revision,i.settings,adj,i.memory?.revision,i.history])).digest('hex')
 return {revision,adj,rev}
}
async function handle(i){
 const {file,result,id}=i
 const {revision,adj,rev}=await inputs(i)
 const work=p.join(i.dest,'.paper-cache',id,rev)
 await fs.mkdir(work,{recursive:true})
 const record=p.join(work,'success.json')
 if(process.platform==='win32'){
  const dir=p.dirname(p.dirname(work))
  if(globalThis.lastHidden!==dir){
   globalThis.lastHidden=dir
   for(const folder of [dir,p.join(i.dest,'.paper-output')]){
    try{require('node:child_process').execFileSync(p.join(process.env.SystemRoot,'System32','attrib.exe'),['+H',folder],{windowsHide:true})}catch{}
   }
  }
 }
 if(!i.force){
  try{const a=JSON.parse(await fs.readFile(record,'utf8'));if(!a.context?.unavailable?.length&&a.hash===await hash(result))return {cached:true,issues:a.issues,pairs:a.pairs}}catch{}
 }
 const stamp=Date.now().toString()
 const temp=p.join(work,stamp)
 await fs.mkdir(temp,{recursive:true})
 const stage=stage=>process.send({id,stage,device:globalThis.paperDevice})
 const nearby=await collect(adj,temp,stage)
 const report=await page(file,temp,stage,temp,{settings:i.settings,memory:i.memory,history:i.history,revision,...nearby})
 if((await inputs(i)).rev!==rev)throw Error('处理时源文件有变化，请重试')
 await fs.mkdir(p.dirname(result),{recursive:true})
 const built=p.join(temp,p.basename(file)+'.zh.png')
 const digest=await hash(built)
 await fs.rename(built,result)
 await fs.unlink(p.join(temp,p.basename(file)+'.clean.png')).catch(()=>{})
 const issues=report.issues||[]
 const pairs=report.layout.filter(b=>!b.skip&&!b.translationWarning&&b.zh&&b.ja).slice(-8).map(({ja,zh})=>({ja,zh}))
 await fs.writeFile(record,JSON.stringify({hash:digest,issues,pairs,stamp,context:report.context,model:settings.model,filter:settings.filter}))
 return {issues,pairs}
}
process.on('message',async i=>{
 try{const r=await handle(i);process.send({id:i.id,...r,device:globalThis.paperDevice})}
 catch(e){process.send({id:i.id,error:/unsupported image|corrupt|bad image|invalid image/i.test(e.message)?'图片损坏或格式不受支持':String(e.message||e).slice(0,800)})}
})
process.on('disconnect',()=>process.exit(0))

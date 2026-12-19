const fs=require('node:fs/promises'),p=require('node:path'),crypto=require('node:crypto')
const {fork}=require('node:child_process')
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const marker='.paper-output'
const supported=/\.(png|jpe?g|webp)$/i
const collator=new Intl.Collator('zh',{numeric:true})
async function exists(f){try{await fs.access(f);return true}catch{return false}}
async function output(root){
 let base=root+' · 简中'
 for(let i=0;i<100;i++){
  const dir=base+(i?' '+i:'')
  try{await fs.mkdir(dir);await fs.writeFile(p.join(dir,marker),'Paper offline 1');return dir}
  catch(e){if(e.code!=='EEXIST')throw e}
  if(!(await fs.lstat(dir)).isSymbolicLink()&&await exists(p.join(dir,marker)))return dir
 }
 throw Error('无法创建输出目录')
}
async function* walk(dir){
 if(await exists(p.join(dir,marker)))return
 const list=await fs.readdir(dir,{withFileTypes:true})
 for(let f of list.sort((a,b)=>collator.compare(a.name,b.name))){
  let full=p.join(dir,f.name)
  if(f.isSymbolicLink())continue
  if(f.isDirectory()){if(!['.paper-cache','node_modules','.git'].includes(f.name)&&!(f.name==='output'&&(await fs.readdir(full)).some(n=>n.endsWith('.report.json'))))yield* walk(full)}
  else if(f.isFile()&&supported.test(f.name)&&!(/\.(zh|clean)\.png$/i.test(f.name)&&await exists(full.replace(/\.(zh|clean)\.png$/i,'.report.json'))))yield full
 }
}
const {select}=require('./model-options.cjs')
class Queue{
 configure(model,filter){
  if(this.busy)throw Error('请等当前队列结束再切换设置')
  const settings=select(model,filter)
  if(this.model!==settings.model)for(const item of this.items)item.pairs=[]
  this.model=settings.model
  this.filter=settings.filter
  this.device='本地推理'
  this.notify()
 }
 constructor(change){this.settings=require('./prompt-settings.cjs').normalize();this.model='qwen4';this.filter='body';this.change=change;this.items=[];this.phase='idle';this.device='本地推理';this.notice='';this.reset();this.chain=Promise.resolve()}
 reset(){this.spent=0;this.startTime=0;this.samples=[]}
 get busy(){return ['running','pausing','stopping','paused'].includes(this.phase)}
 state(){
  let now=Date.now(),elapsed=this.spent+(this.startTime?now-this.startTime:0)
  const left=this.items.filter(i=>i.status==='queued').length
  const avg=this.samples.reduce((a,b)=>a+b,0)/this.samples.length
  let eta=this.samples.length&&this.busy?Math.round(left*avg+(this.current?Math.max(1000,avg-(now-this.current.started)):0)):null
  return {model:this.model,filter:this.filter,phase:this.phase,notice:this.notice,elapsed,eta,device:this.device,items:this.items.map(({id,name,relative,status,stage,issues,error,ms,cached,started})=>({id,name,relative,status,stage,issues,error,ms:status==='running'?now-started:ms,cached}))}
 }
 notify(){this.change(this.state())}
 add(paths){const job=this.chain.then(()=>this.load(paths));this.chain=job.catch(e=>{this.notice=e.message;this.notify()});return job}
 async load(paths){
  if(!paths.length)return
  let n=0;this.notice='正在查找图片…';this.notify()
  for(const raw of paths){
   try{
    const dir=(await fs.lstat(raw)).isDirectory(),root=dir?raw:p.dirname(raw)
    if((await fs.lstat(raw)).isSymbolicLink()||await exists(p.join(root,marker)))continue
    let dest
    for await (const file of dir?walk(root):[raw]){
     if(!supported.test(file))continue
     const id=hash(file.toLowerCase()),old=this.items.find(i=>i.id===id)
     if(old&&['queued','running'].includes(old.status))continue
     dest??=await output(root)
     const relative=p.relative(root,file),result=p.join(dest,relative+'.zh.png')
     const obj={id,file,relative,result,dest,name:p.basename(file),status:'queued',ms:0,stage:'等待处理',issues:[],error:'',cached:false}
     if(old)Object.assign(old,obj);else this.items.push(obj)
     n++
    }
   }catch(e){this.notice=e.message}
  }
  if(this.notice.startsWith('正在查找'))this.notice=n?'':'没有可加入的新图片'
  if(n&&!this.busy)this.run()
  this.notify()
 }
 control(action,id){
  if(action==='clear'&&!this.busy){this.items=[];this.phase='idle';this.notice='';this.reset()}
  if(action==='pause'&&this.phase==='running')this.phase='pausing'
  if(action==='resume'&&this.phase==='paused')this.run(true)
  if(action==='stop'&&this.busy){this.phase='stopping';if(!this.current)this.finish('stopped')}
  if(action==='retry'||action==='retryFailed'){
   for(const i of this.items)if((action==='retry'?i.id===id:['failed','stopped'].includes(i.status))&&!['queued','running'].includes(i.status)){
    Object.assign(i,{force:true,status:'queued',stage:'等待重试',cached:false,issues:[],error:'',ms:0})
   }
   if(!this.busy&&this.items.some(i=>i.status==='queued'))this.run()
  }
  this.notify()
 }
 run(resume=false){
  if(!resume)this.reset()
  this.phase='running';this.startTime=Date.now();this.next()
 }
 finish(phase){
  if(this.startTime)this.spent+=Date.now()-this.startTime
  this.startTime=0;this.phase=phase
  if(phase==='stopped')for(let i of this.items)if(i.status==='queued'){i.status='stopped';i.stage='已停止'}
  if(phase!=='paused')this.close()
  this.notify()
 }
 close(){const w=this.worker;this.worker=null;if(w)w.kill()}
 next(){
  if(this.current)return
  if(this.phase==='stopping')return this.finish('stopped')
  let i=this.items.find(i=>i.status==='queued')
  if(!i)return this.finish('done')
  if(this.phase==='pausing')return this.finish('paused')
  i.result=p.join(i.dest,i.relative+(this.model==='qwen4x'?'.强势.zh.png':'.zh.png'))
  this.current=i;Object.assign(i,{status:'running',stage:'检查文件',started:Date.now()})
  this.notify()
  if(!this.worker){
   const env={...process.env,PAPER_MODEL:this.model,PAPER_FILTER:this.filter,PYTHONUTF8:'1'};delete env.ELECTRON_RUN_AS_NODE
   let w=this.worker=fork(p.join(__dirname,'worker.cjs'),[],{cwd:__dirname,execPath:process.env.PAPER_NODE||'node.exe',windowsHide:true,env,stdio:['ignore','ignore','ignore','ipc']})
   w.on('message',m=>{
    if(w!==this.worker||this.current?.id!==m.id)return
    if(m.device)this.device=m.device
    if(m.stage){this.current.stage=m.stage;this.notify()}else this.complete(m)
   })
   const broken=e=>{if(w===this.worker){this.worker=null;if(this.current)this.complete({error:'处理进程退出 '+e})}}
   w.on('error',e=>broken(e.message));w.on('exit',broken)
  }
  const group=this.settings.context==='book'?this.items.filter(t=>p.dirname(t.file)===p.dirname(i.file)).sort((a,b)=>collator.compare(a.name,b.name)):[]
  const index=group.indexOf(i)
  const prior=group[index-1]
  const history=this.settings.bilingual&&this.settings.before&&prior&&['done','review'].includes(prior.status)?prior.pairs?.slice(-this.settings.before):[]
  this.worker.send({...i,memory:this.settings.useMemory?this.memory?.():null,history:history||[],settings:this.settings,previous:group[index-1]?.file||null,next:group[index+1]?.file||null})
 }
 complete(m){
  const i=this.current;this.current=null
  const status=m.error?'failed':m.issues?.length?'review':'done'
  Object.assign(i,{pairs:m.pairs||[],force:false,status,stage:({failed:'处理失败',review:'待检查',done:'已完成'})[status],issues:m.issues||[],error:m.error||'',cached:!!m.cached,ms:Date.now()-i.started})
  if(!m.cached&&!m.error)this.samples=this.samples.concat(i.ms).slice(-15)
  this.notify();setImmediate(()=>{if(this.busy&&this.phase!=='paused')this.next()})
 }
}
module.exports={Queue}

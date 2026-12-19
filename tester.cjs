const {fork}=require('node:child_process')
class Tester{
 close(reason='试译已停止'){
  clearTimeout(this.timer)
  const w=this.worker
  this.worker=null
  if(this.pending){this.pending.reject(new Error(reason));this.pending=null}
  if(w)w.kill()
 }
 async test(model,payload){
  if(this.pending)throw Error('正在试译，请稍候')
  if(this.model!==model)this.close()
  clearTimeout(this.timer)
  const start=Date.now()
  if(!this.worker){
   const env={...process.env,PAPER_MODEL:model,PAPER_FILTER:'body'}
   delete env.ELECTRON_RUN_AS_NODE
   const w=fork(__filename,[],{cwd:__dirname,execPath:process.env.PAPER_NODE||'node.exe',env,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']})
   this.worker=w;this.model=model
   w.on('exit',()=>{if(this.worker===w)this.close('试译进程退出，请重试')})
   w.on('error',e=>{if(this.worker===w)this.close(e.message)})
   w.on('message',r=>{
    if(this.worker!==w||!this.pending)return
    if(r.error){this.close(r.error);return}
    const {resolve,started}=this.pending
    this.pending=null
    clearTimeout(this.timer)
    this.timer=setTimeout(()=>this.close(),120000)
    resolve({...r,ms:Date.now()-started})
   })
  }
  return new Promise((resolve,reject)=>{
   this.pending={resolve,reject,started:start}
   this.timer=setTimeout(()=>this.close('试译超时，请缩短输入重试'),120000)
   this.worker.send(payload)
  })
 }
}
module.exports={Tester}
if(require.main===module&&process.send){
 process.on('disconnect',()=>process.exit())
 process.on('message',async payload=>{
  try{const t=await import('./translate.mjs');process.send(await t.testTranslation(payload))}
  catch(e){process.send({error:String(e.message||e).slice(0,600)})}
 })
}

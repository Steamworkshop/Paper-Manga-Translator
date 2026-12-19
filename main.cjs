const {app,BrowserWindow,dialog,ipcMain,shell,session,Menu}=require('electron')
const p=require('node:path'),fs=require('node:fs/promises')
const {Queue}=require('./queue.cjs')
app.setName('纸上 · 离线漫画翻译')
app.setPath('userData',p.join(app.getPath('appData'),process.argv.includes('--paper-check')? ('PaperCommunity-QA') :'PaperCommunity'))
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-sync')
const inputPaths=args=>args.slice(2).filter(f=>p.isAbsolute(f)&&!f.startsWith('--'))
const testing=process.argv.includes('--paper-check')
let win,closing=false
const prompts=require('./prompt-settings.cjs')
const versions=require('./qwen-profiles.cjs')
let {profiles}=versions.restore()
const tester=new (require('./tester.cjs').Tester)()
function update(s){if(s.phase==='running')tester.close();if(win&&!win.isDestroyed())win.webContents.send('paper:tick',s)}
const q=new Queue(update)
const memory=new (require('./memory.cjs').Memory)(app.getPath('userData'),event=>{
 if(win&&!win.isDestroyed())win.webContents.send('paper:memoryProgress',event)
})
if(memory.error)q.notice=memory.error
q.memory=()=>memory.ref()
const folders={}
const config=p.join(app.getPath('userData'),'translation.json')
const disk=require('node:fs')
if(!testing&&disk.existsSync(config)){
 try{const a=versions.restore(JSON.parse(disk.readFileSync(config,'utf8')));profiles=a.profiles;q.settings=profiles[a.model];q.configure(a.model,a.filter)}
 catch{q.notice='设置读取失败，已恢复默认选项'}
}
const handle=(name,fn)=>ipcMain.handle('paper:'+name,async(evt,...args)=>{
 if(evt.sender!==win.webContents||evt.senderFrame!==win.webContents.mainFrame)throw Error('非法窗口')
 return fn(...args)
})
function persist(settings=q.settings){
 const next={...profiles,[q.model]:settings}
 disk.writeFileSync(config+'.tmp',JSON.stringify({model:q.model,filter:q.filter,settings,profiles:next},null,2))
 disk.renameSync(config+'.tmp',config)
 profiles=next
}
handle('memory',async(action,data={})=>{
 if(action==='list')return memory.list(data)
 if(action==='cancel')return memory.cancel()
 if(q.busy)throw Error('队列结束后再更改记忆库')
 if(action==='pick'){
  if(!['ja','zh'].includes(data.side))throw Error('未知语言')
  const r=await dialog.showOpenDialog(win,{title:data.side==='ja'?'选择日文原版':'选择人工汉化版',properties:['openDirectory']})
  if(r.canceled)return ''
  return folders[data.side]=r.filePaths[0]
 }
 if(action==='import'){
  tester.close()
  if(!folders.ja||!folders.zh||data.ja!==folders.ja||data.zh!==folders.zh)throw Error('请重新选择两个文件夹')
  return memory.start(data.ja,data.zh)
 }
 if(['save','delete'].includes(action))return memory.edit(action,data)
 throw Error('未知操作')
})
handle('settings',()=>({settings:q.settings,presets:prompts.presets,defaults:versions.base(q.model)}))
handle('saveSettings',data=>{
 if(q.busy)throw Error('队列结束后再修改设置')
 const settings=prompts.normalize(data)
 persist(settings)
 q.settings=settings
 q.notify()
 return q.settings
})
handle('testTranslation',data=>{
 if(q.busy||memory.child)throw Error('请等待翻译队列或记忆导入结束后再试译')
 const settings=prompts.normalize(data.settings)
 const examples=prompts.toneExamples(data.toneExamples??'')
 return tester.test(q.model,{memory:memory.ref(),compare:data.compare===true,settings,examples,text:prompts.str(data.text,'测试原文',800,true),before:prompts.str(data.before??'','前文',800),after:prompts.str(data.after??'','后文',800)})
})
handle('state',()=>q.state())
handle('drop',paths=>{if(memory.child)throw Error('记忆库导入完成后再加入翻译队列');return q.add(paths)})
handle('pick',async kind=>{
 if(memory.child)throw Error('记忆库导入完成后再加入翻译队列')
 const result=await dialog.showOpenDialog(win,kind==='folder'?{properties:['openDirectory','multiSelections']}:{properties:['openFile','multiSelections'],filters:[{name:'漫画图片',extensions:['jpg','jpeg','webp','png']}]})
 if(!result.canceled)await q.add(result.filePaths)
})
handle('preview',async(id,kind)=>{
 const i=q.items.find(a=>a.id===id)
 if(!i||kind==='result'&&!['done','review'].includes(i.status))return null
 const file=kind==='result'?i.result:i.file
 const mime=p.extname(file).slice(1).toLowerCase().replace(/^jpg$/,'jpeg')
 try{return 'data:image/'+mime+';base64,'+(await fs.readFile(file)).toString('base64')}catch{return null}
})
handle('action',async(action,id)=>{
 if(action==='model'||action==='filter'){
  const before=[q.model,q.filter]
  const saved=q.settings
  if(action==='model'&&!q.busy&&Object.hasOwn(profiles,id))q.settings=profiles[id]
  q.configure(action==='model'?id:q.model,action==='filter'?id:q.filter)
  try{
   persist()
   if(action==='model')tester.close()
  }catch(e){q.settings=saved;q.configure(...before);throw e}
  return
 }
 const i=q.items.find(a=>a.id===id)||q.items.at(-1)
 if(action==='open'&&i){let err=await shell.openPath(i.dest);if(err)throw Error(err);return}
 if(action==='reveal'&&i){shell.showItemInFolder(['done','review'].includes(i.status)?i.result:i.file);return}
 if(memory.child&&action.startsWith('retry'))throw Error('记忆库导入完成后再重新翻译')
 q.control(action,id)
})
if(!app.requestSingleInstanceLock()){app.quit()}
else{
 app.on('second-instance',(_,args)=>{if(win){win.restore();win.focus();if(!memory.child)q.add(inputPaths(args)).catch(()=>{})}})
 app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null)
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(d,cb)=>cb({cancel:true}))
  session.defaultSession.setPermissionRequestHandler((w,permission,cb)=>cb(false))
  win=new BrowserWindow({width:1220,height:790,minWidth:860,minHeight:580,backgroundColor:'#f6f5f0',show:!testing,webPreferences:{offscreen:testing,backgroundThrottling:false,preload:p.join(__dirname,'preload.cjs'),sandbox:true,nodeIntegration:false,contextIsolation:true}})
  if(testing)win.webContents.on('console-message',(details)=>require('fs').appendFileSync('smoke-log.txt',details.message+' '+details.lineNumber+'\n'));win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.on('close',e=>{
   if(!testing&&(q.busy||memory.child)&&!closing){
    e.preventDefault()
    const r=dialog.showMessageBoxSync(win,{message:'仍有页面在处理',detail:memory.child?'未完成的记忆导入将取消。':'退出后可重新导入同一目录，已完成的页面会保留。',buttons:['继续处理','退出'],cancelId:0})
    if(r===1){closing=true;win.close()}
   }
  })
  win.on('closed',()=>{memory.cancel();tester.close();q.close();app.quit()})
  await win.loadFile(p.join(__dirname,'desktop.html'))
  setInterval(()=>{if(q.busy)q.notify()},1000).unref()
  if(testing && process.env.PAPER_PREVIEW){
    await new Promise(resolve=>setTimeout(resolve,800))
    await fs.writeFile('preview.png',(await win.webContents.capturePage()).toPNG())
  }
  if(testing)app.exit(await win.webContents.executeJavaScript('document.body.innerText.length > 30') ? 0 : 1);else await q.add(inputPaths(process.argv))
 }).catch(async e=>{if(testing)await fs.writeFile('smoke-error.txt',e.stack);else dialog.showErrorBox('启动失败',e.message);app.exit(1)})
}

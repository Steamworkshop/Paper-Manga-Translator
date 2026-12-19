const fs=require('node:fs'),p=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto')
const rt=p.resolve('.runtime'),cache=p.join(rt,'cache'),models=p.resolve('models'),env=process.env
const python=p.join(rt,'python','python.exe'),electron=p.join(rt,'electron','electron.exe')
const check=process.argv.includes('--check'),repair=process.argv.includes('--repair')
env.PAPER_NODE=process.execPath
env.PAPER_PYTHON=python
env.PAPER_MODELS=models
env.Path=p.dirname(process.execPath)+';'+env.Path
env.PYTHONUTF8='1'
const run=(exe,...args)=>cp.execFileSync(exe,args,{stdio:'inherit',windowsHide:true})
async function hash(file){
 const h=crypto.createHash('sha256')
 for await(const data of fs.createReadStream(file))h.update(data)
 return h.digest('hex')
}
async function get(dir,{name,url,sha}){
 const file=p.join(dir,name),part=file+'.part'
 console.log('检查 / 下载',name)
 const ok=async f=>fs.existsSync(f)&&await hash(f)===sha.toLowerCase()
 if(await ok(file))return file
 if(fs.existsSync(file))throw Error('校验失败，请先移走 '+file)
 if(!await ok(part)){
  const args=['-fL','--proto','=https','--proto-redir','=https','--retry','3','--connect-timeout','25','--speed-time','180','--speed-limit','128','-o',part,url]
  try{run('curl.exe','-C','-',...args)}
  catch(e){if(![33,36].includes(e.status))throw e;run('curl.exe',...args)}
  if(!await ok(part))throw Error('校验失败，请移走 '+part+' 后重试')
 }
 fs.renameSync(part,file)
 return file
}
async function unpack(name,url,sha){
 const zip=await get(cache,{name:name+'.zip',url,sha})
 const dir=p.join(rt,name)
 fs.mkdirSync(dir,{recursive:true})
 run('tar.exe','-xf',zip,'-C',dir)
}
async function main(){
 for(const dir of [models,cache])fs.mkdirSync(dir,{recursive:true})
 const entries=require('./models.json'),stamp=p.join(rt,'ready.json')
 const id=(await Promise.all(['setup.cjs','package-lock.json','package.json','wheels.json','models.json','models.sha256','install_wheels.py'].map(hash))).join('-')
 const files=[electron,python,'node_modules/sharp/package.json',...entries.map(m=>p.join(models,m.name))]
 let ready=false
 if(fs.existsSync(stamp)){
  const saved=JSON.parse(fs.readFileSync(stamp))
  ready=saved.id===id&&files.every((f,i)=>fs.statSync(f,{throwIfNoEntry:false})?.size===saved.sizes[i])
 }
 const marker=p.join(rt,'deps.txt')
 const depsOK=fs.existsSync(marker)&&fs.readFileSync(marker,'utf8')===id&&files.slice(0,3).every(f=>fs.existsSync(f))
 if(!depsOK||repair){
  console.log('首次安装需联网，建议预留 10 GB。只获取依赖和模型，不上传图片。')
  await unpack('python','https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip','009D6BF7E3B2DDCA3D784FA09F90FE54336D5B60F0E0F305C37F400BF83CFD3B')
  await unpack('electron','https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip','995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3')
  for(const w of require('./wheels.json'))await get(cache,w)
  fs.writeFileSync(p.join(rt,'python','python311._pth'),['python311.zip','.','Lib/site-packages','import site',''].join('\n'))
  run(python,'install_wheels.py')
  console.log('安装 Electron 界面与推理依赖')
  run(process.execPath,p.join(p.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),'ci','--ignore-scripts','--include=optional','--no-audit','--no-fund')
  fs.writeFileSync(marker,id)
 }
 if(!ready||repair||check||!depsOK){
  for(const m of entries)await get(models,m)
  run(python,'check_models.py')
  run(process.execPath,'verify-runtime.mjs')
  fs.writeFileSync(stamp,JSON.stringify({id,sizes:files.map(f=>fs.statSync(f).size)}))
 }
 if(check){run(electron,'.','--paper-check');console.log('纸上自检通过');return}
 const app=cp.spawn(electron,['.'],{detached:true,stdio:'ignore'})
 app.unref()
}
main().catch(e=>{console.error(e.message,'\n请检查网络、磁盘空间和文件权限，关闭纸上后重新双击。');process.exitCode=1})

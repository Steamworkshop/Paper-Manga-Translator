const fs=require('fs'),path=require('path'),ort=require('onnxruntime-node'),sharp=require('sharp'),{createCanvas}=require('@napi-rs/canvas')
const {sidecars,scanPage}=require('./neighbors.cjs')
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),write=(p,obj)=>fs.writeFileSync(p,JSON.stringify(obj,null,2))
const pool={}
async function run(model,args){
 const s=pool[model]??=await ort.InferenceSession.create(path.join(process.env.PAPER_MODELS||path.join(__dirname,'models'),model+'-ONNX.onnx'),{intraOpNumThreads:4})
 return (await s.run(args))[s.outputNames[0]].data
}
function bounds(rects){
 let x=Math.min(...rects.map(a=>a[0])),y=Math.min(...rects.map(a=>a[1]))
 return [x,y,Math.max(...rects.map(a=>a[0]+a[2]))-x,Math.max(...rects.map(a=>a[1]+a[3]))-y]
}
async function clean(pixels,W,H,rects,pad=12,dilate=2,style=""){
 const [x,y,w,h]=bounds(rects)
 if(w>600||h>600){
  let j=w>h?0:1,mid=([x,y][j]+Math.floor([w,h][j]/2)),parts=[[],[]]
  for(let r of rects){
   if(r[j]<mid){let q=r.slice();q[j+2]=Math.min(q[j+2],mid-q[j]);parts[0].push(q)}
   if(r[j]+r[j+2]>mid){let q=r.slice();q[j+2]-=Math.max(0,mid-q[j]);q[j]=Math.max(mid,q[j]);parts[1].push(q)}
  }
  let n=0;for(let a of parts)if(a.length)n+=await clean(pixels,W,H,a,pad,dilate,style);return n
 }
 const A=Math.ceil((w+128)/64)*64,B=Math.ceil((h+128)/64)*64,X=x-Math.floor((A-w)/2),Y=y-Math.floor((B-h)/2),N=A*B
 let data=new Float32Array(4*N),mask=new Float32Array(N),limit=new Uint8Array(N)
 for(let i=0;i<N;i++){
  let j=3*(Math.max(0,Math.min(H-1,Y+Math.floor(i/A)))*W+Math.min(W-1,Math.max(0,X+i%A)))
  for(let k=0;k<3;k++)data[k*N+i]=pixels[j+k]/255
 }
 for(let [l,t,r,b] of rects)for(let j=t-pad;j<t+b+pad;j++)for(let i=l-pad;i<l+r+pad;i++){
  let id=(j-Y)*A+i-X;limit[id]=1
  if(i>=l&&i<l+r&&j>=t&&j<t+b)data[3*N+id]=1
 }
 const tensor=(a,n)=>new ort.Tensor('float32',a,[1,n,B,A])
 if(style==='white'){
  let count=0
  for(let [l,t,r,b] of rects)for(let j=t;j<t+b;j++)for(let i=l;i<l+r;i++){
   const offset=3*(j*W+i);pixels.fill(255,offset,offset+3);count++
  }
  return count
 }
 const scores=await run('LGTextMask',{input:tensor(data,4)})
 for(let i=0;i<N;i++)if(limit[i]&&scores[i]>.36)
  for(let v=-dilate;v<=dilate;v++)for(let u=-dilate;u<=dilate;u++)if(u*u+v*v<=dilate*dilate+1)mask[i+v*A+u]=1
 if(style==='light')for(let i=0;i<N;i++)if(data[3*N+i]&&Math.min(data[i],data[i+N],data[i+2*N])>.715)
  for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++)mask[i+v*A+u]=1
 if(!mask.includes(1))return 0
 const rgb=await run('LGLaMa',{image:tensor(data.subarray(0,3*N),3),mask:tensor(mask,1)})
 let count=0
 for(let i=0;i<N;i++)if(mask[i]){
  let xx=X+i%A,yy=Y+Math.floor(i/A)
  if(xx<0||yy<0||xx>=W||yy>=H)continue
  for(let k=0;k<3;k++){
   let value=rgb[k*N+i];if(!Number.isFinite(value))throw Error('修复失败')
   pixels[3*(yy*W+xx)+k]=Math.max(0,Math.min(255,Math.round(value*255)))
  }
  count++
 }
 return count
}
function draw(g,b){
 let [x,y,w,h]=b.box,V=b.vertical??h>w,s=b.size||Math.min(42,Math.max(w,h)),rows
 for(;s>0;s--){
  let n=Math.max(1,Math.floor((V?h:w)/(s*1.08)));rows=[]
  for(let str of b.zh.split('\n')){let line=Array.from(str);while(line.length)rows.push(line.splice(0,n))}
  if((rows.length-1)*s*1.28+s<=(V?w:h)&&s<=(V?h:w))break
 }
 if(s<5)throw Error('排版区域太小 '+b.ids)
 g.save();g.translate(x+w/2,y+h/2);g.rotate((b.angle||0)*Math.PI/180)
 g.textAlign='center';g.textBaseline='middle';g.lineJoin='round'
 g.fillStyle=b.color||'#151317';g.strokeStyle=b.stroke||'white';g.lineWidth=b.outline||0.01
 rows.forEach((line,i)=>line.forEach((c,j)=>{
  let a=(i-(rows.length-1)/2)*s*1.28,d=(j-((V?Math.max(...rows.map(t=>t.length)):line.length)-1)/2)*s*1.08
  if(V&&'。，、'.includes(c)){
   g.save();g.translate(-a+s*.16,d-s*.18);g.beginPath()
   if(c==='。'){g.arc(0,0,s*.105,0,Math.PI*2);g.arc(0,0,s*.044,0,Math.PI*2,true)}
   else {g.arc(0,0,s*.081,0,Math.PI*2);g.moveTo(s*.08,0);g.lineTo(-s*.04,s*.19);g.lineTo(-s*.06,0);g.closePath()}
   if(b.outline){g.lineWidth=b.outline;g.stroke()}
   g.fill('evenodd');g.restore();return
  }
  if(V)c=({'…':'︙','！':'︕','？':'︖','。':'︒','，':'︐','、':'︑'})[c]||c
  g.font='bold '+s+'px "'+(c==='♡'?'Segoe UI Symbol':b.font||'Microsoft YaHei')+'", "Microsoft YaHei"'
  if(b.outline)g.strokeText(c,V?-a:d,V?d:a)
  g.fillText(c,V?-a:d,V?d:a)
 }))
 g.restore();return s
}
function joinLG(book,scan,page){
 const pages=book.pages??[book],p=pages.find(p=>p.pageId===page)||(!page&&pages.length===1?pages[0]:null)
 if(!p)throw Error('找不到唯一的 pageId')
 let rec=scan.pages?.find(a=>a.pageId===p.pageId)?.records??scan.records??scan
 if(!Array.isArray(rec))throw Error('需要带区域编号的 records')
 return {...p,regions:p.regions.map(r=>{
  let matches=rec.filter(m=>(m.pageId==null||m.pageId===p.pageId)&&m.regionId===r.regionId)
  if(matches.length!==1||!r.box)throw Error('区域无法唯一匹配 '+r.regionId)
  let m=matches[0];return {...r,message:m.message,zh:m.zh||m.translation}
 })}
}
const {isRefusal}=require('./filtering.cjs')
const {group,style}=require('./groups.cjs')
function validate(q,W,H){
 if(!Array.isArray(q)||q.length!==4||!q.every(Number.isInteger)||q[0]<0||q[1]<0||q[2]<=0||q[3]<=0||q[0]+q[2]>W||q[1]+q[3]>H)throw Error('区域越界 '+q)
}
let localTranslator
async function page(file,out,stage=()=>{},work=null,options={}){
 options={...options,settings:require('./prompt-settings.cjs').normalize(options.settings)}
 const stem=file.slice(0,file.lastIndexOf('.')),name=path.basename(file)
 fs.mkdirSync(out,{recursive:true})
 if(work)fs.mkdirSync(work,{recursive:true})
 const id=path.join(work||out,name)
 const issues=new Set()
 const {ambiguous,manualOCR,manualPlan}=sidecars(file,issues)
 const fallback=work?id:(ambiguous?file:stem)
 stage('文字识别')
 const source=await fs.promises.readFile(file)
 const meta=await sharp(source).metadata()
 if(meta.pages>1)throw Error('仅支持静态图片')
 const {data,info}=await sharp(source).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true}),{width:W,height:H}=info
 const scan=scanPage(file,fallback+'.ocr.json',manualOCR,options.revision)
 if(scan.width&&scan.width!==W||scan.height&&scan.height!==H)throw Error('尺寸不匹配')
 const ref=new Map(scan.regions.map(r=>[String(r.regionId),r]))
 if(ref.size!==scan.regions.length)throw Error('重复的区域编号')
 for(const r of scan.regions)validate(r.box,W,H)
 const layout=manualPlan?read(manualPlan):group(scan.regions,W,H)
 const used=new Set()
 if(!layout.length||layout.every(b=>b.skipReason==='标点或符号'))issues.add('未识别到文字，保留原图')
 for(const b of layout){
  const rows=b.ids.map(k=>{
   const key=String(k)
   if(used.has(key)||!ref.has(key))throw Error('无效区域 '+key)
   used.add(key)
   return ref.get(key)
  })
  b.ja=rows.map(r=>r.message).join('')
  b.rects??=rows.map(r=>r.box)
  b.box??=bounds(b.rects)
  for(const q of [...b.rects,b.box])validate(q,W,H)
  if(!manualPlan)style(b,data,W)
  if(b.size!=null&&(!Number.isFinite(b.size)||b.size<1||b.size>1024))throw Error('字号无效')
  if(b.pad!=null&&(!Number.isInteger(b.pad)||b.pad<0||b.pad>48))throw Error('消字范围无效')
  if(b.dilate!=null&&(!Number.isInteger(b.dilate)||b.dilate<0||b.dilate>12))throw Error('笔画宽度无效')
  if(!b.skip&&!b.zh?.trim()){
   if(rows.some(r=>r.confidence<.8))issues.add('部分文字识别置信度偏低')
   if(!b.ja.trim()||rows.some(r=>r.confidence<.45)){
    b.skipReason='识别不可靠';issues.add('识别不可靠，保留原文')
    b.skip=true
   }
  }
 }
 if(!manualPlan)write((fallback)+'.plan.json',layout)
 const missing=layout.filter(b=>!b.skip&&!b.zh?.trim())
 if(missing.length){
  stage('本地翻译')
  localTranslator??=await import('./translate.mjs')
  await localTranslator.translate(missing,{...options,rows:layout.filter(b=>!b.skip)})

 }
 for(const b of layout){
  if(b.translationWarning)issues.add(b.translationWarning)
  if(!b.skip&&isRefusal(b.zh)){
   b.skip=true;b.skipReason='疑似模型拒答'
   issues.add('疑似模型拒答，保留原文')
  }
  if(['疑似艺术字','疑似装饰标题'].includes(b.skipReason))issues.add('疑似装饰文字，保留原文')
 }
 if(missing.length)write(id+'.translated.json',layout)
 // Inpainting can expand beyond the detected strokes. Restore protected pixels last.
 const keep=layout.filter(b=>b.skip).flatMap(b=>b.rects).map(([x,y,w,h])=>{
  const copy=Buffer.alloc(w*h*3)
  for(let j=0;j<h;j++){
   const pos=((y+j)*W+x)*3
   data.copy(copy,j*w*3,pos,pos+w*3)
  }
  return {x,y,w,h,copy}
 })
 const layer=createCanvas(W,H),g=layer.getContext('2d')
 let index=0
 for(const b of layout){
  index++
  if(b.skip)continue
  if(!b.zh?.trim()){b.skipReason='缺少译文';issues.add('缺少译文，保留原文');b.skip=true;continue}
  if(/[ぁ-ゖァ-ヺ]/.test(b.zh))issues.add('译文疑似残留日文')
  stage('消字与嵌字 '+index+'/'+layout.length)
  // Prepare glyphs first so an impossible fit never removes the original.
  const [x,y,w,h]=b.box
  const border=Math.ceil(Math.min(64,Math.max(w,h)*.2))
  const buf=createCanvas(w+border*2,h+border*2),ctx=buf.getContext('2d')
  ctx.translate(border-x,border-y)
  try{ b.actualSize=draw(ctx,b) }
  catch(error){
   if(!error.message.startsWith('排版区域太小'))throw error
   b.skipReason='排版空间不足';issues.add('排版空间不足，保留原文');b.skip=true;continue
  }
  if(b.actualSize<12||b.actualSize<(b.size||0)*.6)issues.add('部分文字排版过密')
  b.changed=await clean(data,W,H,b.rects,b.pad??12,b.dilate??2,b.style)
  if(!b.changed){b.skipReason='未能分离笔画';issues.add('未能分离笔画，保留原文');b.skip=true;continue}
  g.drawImage(buf,x-border,y-border)
 }
 for(const {x,y,w,h,copy} of keep){
  for(let j=0;j<h;j++)copy.copy(data,((y+j)*W+x)*3,j*w*3,(j+1)*w*3)
  g.clearRect(x,y,w,h)
 }
 stage('导出成品')
 const raw={width:W,height:H,channels:3}
 const alpha=meta.hasAlpha?await sharp(source).extractChannel('alpha').raw().toBuffer():null
 const base=()=>alpha?sharp(data,{raw}).joinChannel(alpha,{raw:{width:W,height:H,channels:1}}):sharp(data,{raw})
 // Keep long Windows paths out of libvips. Node handles all filesystem I/O.
 const cleanPng=await base().png().toBuffer()
 if(!work)await fs.promises.writeFile(id+'.clean.png',cleanPng)
 const target=path.join(out,name+'.zh.png')
 const rendered=layout.some(b=>b.changed)
  ?await sharp(cleanPng).composite([{input:layer.toBuffer('image/png')}]).png().toBuffer()
  :await sharp(source).png().toBuffer()
 await fs.promises.writeFile(target,rendered)
 const omitted=[...ref.keys()].filter(k=>!used.has(k))
 if(omitted.length)issues.add('有未排版区域')
 const skipped=layout.filter(b=>b.skip).map(b=>({ids:b.ids,reason:b.skipReason||'未处理'}))
 const context={mode:options.settings?.context||'single',before:options.before?.length||0,after:options.after?.length||0,unavailable:options.unavailable||[]}
 const report={name,W,H,settings:options.settings,context,model:process.env.PAPER_MODEL||'qwen4',filter:process.env.PAPER_FILTER||'body',omitted,skipped,layout,issues:[...issues]}
 write(id+'.report.json',report)
 return report
}
async function main(){
 const [source,extra,target,pid]=process.argv.slice(2)
 if(source==='--import'){let [book,scan,output,id]=process.argv.slice(3);write(output,joinLG(read(book),read(scan),id));return}
 const dir=fs.statSync(source).isDirectory(),out=extra||path.join(dir?source:path.dirname(source),'output')
 fs.mkdirSync(out,{recursive:true})
 const files=dir?fs.readdirSync(source).filter(s=>/\.(webp|jpg|jpeg|png)$/i.test(s)).sort().map(n=>path.join(source,n)):[source]


 if(!files.length)throw Error('未找到支持的图片')
 for(let f of files)try{await page(f,out)}catch(e){console.error(f,e.message);process.exitCode=1}
}
async function dispose(){
 for(const s of Object.values(pool))await s.release()
 await localTranslator?.dispose()
}
module.exports={page,joinLG,dispose}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 try{await dispose()}catch(e){console.error(e.message);process.exitCode=1}
 process.exit(process.exitCode||0)
})

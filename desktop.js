(()=>{
'use strict'
const paper=window.paper
const $=id=>document.getElementById(id)
const all=s=>[...document.querySelectorAll(s)]
const phases={running:'处理中',idle:'准备就绪',pausing:'即将暂停',paused:'已暂停',stopping:'正在停止',stopped:'已停止',done:'处理结束'}
const status={queued:'等待中',running:'处理中',done:'已完成',review:'待检查',failed:'失败',stopped:'已停止'}
const view={filter:'all',id:null,rows:new Map(),follow:true}
const finished=item=>['done','review','failed'].includes(item.status)
const output=item=>item&&['done','review'].includes(item.status)
const pad=n=>String(n).padStart(2,'0')
function duration(ms){
 if(ms==null||!Number.isFinite(ms))return '估算中'
 const secs=Math.floor(Math.max(0,ms)/1000)
 return (secs>=3600?pad(Math.floor(secs/3600))+':':'')+pad(Math.floor(secs/60)%60)+':'+pad(secs%60)
}
function say(id,msg){let el=$(id);if(el.textContent!==msg)el.textContent=msg}
let state,toastTimer
function toast(msg){
 say('toast',msg);$('toast').hidden=false
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4600)
}
async function safely(fn){try{await fn()}catch(e){toast(e.message||String(e))}}
function request(op,id){
 return safely(async()=>{
  if(op==='retry'||op==='retryFailed')invalidateResult()
  if(op==='clear'){view.id=null;view.follow=true;view.filter='all'}
  await paper.action(op,id)
 })
}
function fresh(){
 view.filter='all';view.follow=true
 if(state)render(state)
}
all('[data-pick]').forEach(btn=>btn.onclick=()=>safely(async()=>{fresh();await paper.pick(btn.dataset.pick)}))
all('[data-action]').forEach(btn=>btn.onclick=()=>request(btn.dataset.action,['open','reveal','retry'].includes(btn.dataset.action)?view.id:undefined))
$('pause').onclick=()=>request(['paused','stopped'].includes(state.phase)?'resume':'pause')
all('[data-filter]').forEach(btn=>btn.onclick=()=>{
 view.filter=btn.dataset.filter;view.follow=view.filter==='all';view.id=null
 $('list').scrollTop=0;render(state)
})
let dragDepth=0
function exitDrag(){dragDepth=0;$('drag').hidden=true}
window.addEventListener('dragenter',e=>{e.preventDefault();if(e.dataTransfer.types.includes('Files')){dragDepth++;$('drag').hidden=false}})
window.addEventListener('dragleave',e=>{e.preventDefault();if(--dragDepth<=0)exitDrag()})
window.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'})
window.addEventListener('dragend',exitDrag)
window.addEventListener('drop',e=>{
 e.preventDefault();exitDrag();if($('settingsDialog').open)return;const files=Array.from(e.dataTransfer.files)
 if(files.length)safely(async()=>{fresh();await paper.drop(files)})
})
const buttons=all('[data-view]')
const slotFor=kind=>buttons.find(b=>b.dataset.view===kind)
function invalidateResult(){slotFor('result').key=null}
function display(btn,item){
 const kind=btn.dataset.view,original=kind==='original'
 const image=btn.querySelector('img'),note=btn.querySelector('span')
 let show=item&&(original||output(item))
 const key=show?JSON.stringify([item.id,original?0:item.ms]):null
 if(btn.key===key&&show)return
 btn.key=key
 const token=btn.token=Symbol()
 image.hidden=true;image.removeAttribute('src');note.hidden=false
 if(!show){
  note.textContent=!item?'请选择页面':item.status==='failed'?'此页未能生成译图':item.status==='stopped'?'已停止':item.status==='running'?'正在生成译图…':'等待处理'
  return
 }
 note.textContent='读取中…'
 function fail(){if(btn.token===token){note.textContent='无法读取预览';image.hidden=true;note.hidden=false}}
 safely(async()=>{
  try{
   let data=await paper.preview(item.id,kind)
   if(btn.token!==token)return
   if(!data)return fail()
   image.src=data;await image.decode()
   if(btn.token!==token)return
   image.hidden=false;note.hidden=true
  }catch{fail()}
 })
}
function details(item){
 say('page',item?.name||'页面对照')
 $('page').title=item?.relative||''
 $('retry').disabled=!item||(!finished(item)&&item.status!=='stopped')||['pausing','stopping'].includes(state.phase)
 $('reveal').disabled=!output(item)
 const msg=item?[item.error,...(item.issues||[])].filter(Boolean).join('　·　'):''
 $('issues').hidden=!msg;say('issues',msg)
 for(let btn of buttons)display(btn,item)
}
function createRow(id){
 let row=document.createElement('button')
 row.className='row'
 let index=document.createElement('em'),label=document.createElement('span'),title=document.createElement('span'),duration=document.createElement('small'),tag=document.createElement('i')
 label.append(title,duration);row.append(index,label,tag)
 row.onclick=()=>{view.follow=false;view.id=id;render(state)}
 return row
}
function list(items,current){
 const old=view.id,selected=items.find(t=>t.id===view.id)
 const focus=view.follow&&current&&view.filter==='all'?current:selected||items[0]
 view.id=focus?.id??null
 let bucket=$('list'),changed=bucket.children.length!==items.length
 for(const [i,item] of items.entries()){
  let row=view.rows.get(item.id)
  if(!row){row=createRow(item.id);view.rows.set(item.id,row)}
  if(bucket.children[i]!==row)changed=true
  const on=item.id===view.id
  if(row.classList.contains('on')!==on)row.classList.toggle('on',on)
  let key=[item.status,item.stage,item.name,item.cached,item.ms,i].join('|')
  if(row.key===key)continue
  row.key=key;row.dataset.status=item.status;row.title=item.relative||item.name
  row.children[0].textContent=String(state.items.indexOf(item)+1).padStart(2,'0')
  row.children[1].firstChild.textContent=item.name
  row.children[1].lastChild.textContent=item.cached?'沿用已有成品':item.ms?duration(item.ms):item.relative===item.name?'排队中':item.relative
  row.children[2].textContent=item.status==='running'?item.stage||'处理中':status[item.status]
 }
 if(!items.length){
  if(bucket.firstChild?.className!=='empty'){
   const label=document.createElement('div');label.className='empty';bucket.replaceChildren(label)
  }
  bucket.firstChild.textContent=view.filter==='failed'?'暂无失败页':'暂无待检查页'
 }else if(changed)bucket.replaceChildren(...items.map(t=>view.rows.get(t.id)))
 if(old!==view.id&&focus)view.rows.get(focus.id).scrollIntoView({block:'nearest'})
 details(focus)
}
const settings=['model','filter']
let saving=false
function showSettings(s){
 const busy=['running','pausing','stopping','paused'].includes(s.phase)
 $('openMemory').disabled=$('openSettings').disabled=saving||busy
 for(const key of settings){
  const el=$(key)
  if(!saving&&el.value!==s[key])el.value=s[key]
  el.disabled=saving||busy
 }
 const scope=s.model==='qwen4x'?'强势版另存为 .强势.zh.png。':'保真版保存为 .zh.png。'
 const hint=busy?'任务结束后可改设置。':s.items.length?'更改后点「重新处理」或重新导入。':'导入前可选择，设置自动保存。'
 say('optionsHint',saving?'正在保存设置…':scope+hint)
}
for(const key of settings)$(key).onchange=()=>safely(async()=>{
 if(saving||!state)return
 const value=$(key).value
 saving=true
 showSettings(state)
 try{
  await paper.action(key,value)
  if(!['running','pausing','stopping','paused'].includes(state.phase))render(await paper.state())
 }finally{
  saving=false
  showSettings(state)
 }
})
function render(s){
 showSettings(s)
 state=s
 const items=s.items,any=items.length>0
 $('start').hidden=any;$('tools').hidden=$('desk').hidden=!any
 say('device',s.device||'');say('notice',s.notice||'');$('notice').hidden=!s.notice
 if(!any){view.rows.clear();view.id=null;view.filter='all';view.follow=true;$('list').replaceChildren();details(null);return}
 const done=items.filter(finished).length,phase=s.phase
 const working=['running','pausing','stopping','paused'].includes(phase)
 let current=items.find(t=>t.status==='running')
 say('phase',phases[phase]||'');say('progressText',done+' / '+items.length)
 $('progress').max=items.length;$('progress').value=done
 $('progress').classList.toggle('finished',phase==='done')
 say('stage',['pausing','stopping'].includes(phase)?'当前页完成后生效':current?.stage||'')
 say('elapsed',duration(s.elapsed));say('eta',phase==='done'?'00:00':phase==='stopped'?'—':duration(s.eta))
 $('pause').hidden=!working
 $('pause').disabled=['pausing','stopping'].includes(phase)
 say('pause',['paused','stopped'].includes(phase)?'继续':'暂停')
 $('stop').hidden=!working;$('stop').disabled=phase==='stopping'
 $('clear').disabled=working
 $('retryFailed').disabled=!items.some(t=>['failed','stopped'].includes(t.status))||['pausing','stopping'].includes(phase)
 say('retryFailed',items.some(t=>t.status==='stopped')?'重试失败和停止页':'重试失败页')
 const groups={all:items,review:items.filter(t=>t.status==='review'),failed:items.filter(t=>t.status==='failed')}
 for(let btn of all('[data-filter]')){
  btn.classList.toggle('on',btn.dataset.filter===view.filter)
  const amount=String(groups[btn.dataset.filter].length)
  if(btn.firstElementChild.textContent!==amount)btn.firstElementChild.textContent=amount
 }
 list(groups[view.filter],current)
}
let zoomKind
const dialog=$('zoom'),large=dialog.querySelector('img')
function zoom(kind){
 const img=slotFor(kind).querySelector('img')
 if(img.hidden)return
 zoomKind=kind;large.src=img.src;view.follow=false
 $('toggle').disabled=buttons.some(b=>b.querySelector('img').hidden)
 say('toggle',kind==='original'?'查看译图':'查看原图')
 if(!dialog.open)dialog.showModal()
}
for(let b of buttons)b.onclick=()=>zoom(b.dataset.view)
$('toggle').onclick=()=>zoom(zoomKind==='original'?'result':'original')
$('close').onclick=()=>dialog.close()
function full(on){large.classList.toggle('full',on);say('scale',on?'适应窗口':'原始大小')}
large.onclick=$('scale').onclick=()=>full(!large.classList.contains('full'))
dialog.onclose=()=>{large.removeAttribute('src');full(false)}
paper.onState(render)
safely(async()=>{let data=await paper.state();if(!state)render(data)})


})();

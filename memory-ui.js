(()=>{
'use strict'
const $=id=>document.getElementById(id),api=window.paper,dlg=$('memoryDialog'),edit=$('memEditDialog')
const dirs={},limit=40
let filter='all',offset=0,running=false,selected,request=0,searchTimer,confirming=false
function status(message,error=false){$('memStatus').textContent=message;$('memStatus').classList.toggle('error',error)}
function controls(active){
 running=active
 for(const id of ['memPickJa','memPickZh','memAdd'])$(id).disabled=running
 $('memImport').hidden=running;$('memImport').disabled=!(dirs.ja&&dirs.zh)
 $('memCancel').hidden=!running;$('memProgress').hidden=!running
 for(const button of $('memRows').querySelectorAll('button'))button.disabled=running
}
function progress(e){
 controls(e.type==='progress')
 if(e.total){$('memProgress').max=e.total;$('memProgress').value=e.done||0}else $('memProgress').removeAttribute('value')
 status(e.message||'',e.type==='error')
}
function tag(name,cls,text){
 const el=document.createElement(name);el.className=cls;el.textContent=text;return el
}
function row(r){
 const el=tag('div','mem-grid',''),actions=tag('div','mem-actions',''),meta=tag('div','mem-meta','')
 const file=tag('span','',r.source)
 file.title=r.source
 meta.append(file,tag('b',r.approved?'ok':'',Math.round(100*r.score)+'% · '+(r.approved?(r.verified?'已核对':'自动参考'):'待复核')))
 const button=tag('button','mem-edit','编辑')
 button.onclick=()=>openEditor(r)
 actions.append(button)
 if(!r.verified||!r.approved){
  const use=tag('button','mem-approve',r.approved?'确认':'采用')
  use.onclick=async()=>{try{use.disabled=true;await api.memory('save',{...r,approved:true});await refresh()}catch(e){status(e.message,true);use.disabled=false}}
  actions.append(use)
 }
 el.append(tag('div','mem-copy',r.ja),tag('div','mem-copy',r.zh),meta,actions)
 return el
}
async function refresh(){
 const n=++request
 try{
  const s=await api.memory('list',{query:$('memSearch').value,filter,offset,limit})
  if(n!==request)return
  if(offset&&offset>=s.total){offset=Math.max(0,offset-limit);return refresh()}
  $('memRows').replaceChildren(...(s.items.length?s.items.map(row):[tag('div','mem-empty','没有匹配的译例。选择两个文件夹提取，或手动添加。')]))
  $('memPrev').disabled=!offset;$('memNext').disabled=offset+limit>=s.total
  $('memPage').textContent=(1+offset/limit)+' / '+Math.max(1,Math.ceil(s.total/limit))
  $('memCount').textContent='共 '+s.total+' 条 · 库内已采用 '+s.approved+' · 待复核 '+s.pending
  if(s.progress&&s.running)progress(s.progress)
  controls(s.running)
 }catch(e){status(e.message,true)}
}
api.onMemory(e=>{progress(e);if(!running){offset=0;refresh()}})
$('openMemory').onclick=()=>{dlg.showModal();refresh()}
$('memClose').onclick=()=>dlg.close()
for(const evt of ['dragenter','dragover','drop'])window.addEventListener(evt,e=>{if(dlg.open){e.preventDefault();e.stopImmediatePropagation()}},true)
for(const side of ['ja','zh']){
 const btn=$(side==='ja'?'memPickJa':'memPickZh')
 btn.onclick=async()=>{try{
  const folder=await api.memory('pick',{side})
  if(folder){dirs[side]=folder;btn.title=folder;btn.querySelector('span').textContent=folder.split(/[\\/]/).pop()||folder;controls(false)}
 }catch(e){status(e.message,true)}}
}
$('memImport').onclick=async()=>{try{controls(true);await api.memory('import',dirs)}catch(e){controls(false);status(e.message,true)}}
$('memCancel').onclick=()=>api.memory('cancel')
$('memNext').onclick=()=>{offset+=limit;refresh()}
$('memPrev').onclick=()=>{offset=Math.max(0,offset-limit);refresh()}
$('memSearch').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{offset=0;refresh()},180)}
const tabs=dlg.querySelectorAll('[data-mem-filter]')
for(const btn of tabs)btn.onclick=()=>{filter=btn.dataset.memFilter;offset=0;for(const b of tabs)b.setAttribute('aria-pressed',String(b===btn));refresh()}
function openEditor(r){
 selected=r;confirming=false
 $('memDelete').hidden=!r;$('memDelete').textContent='删除'
 $('memJa').value=r?.ja||'';$('memZh').value=r?.zh||''
 $('memJa').maxLength=$('memZh').maxLength=800
 $('memUse').checked=r?.approved??true
 $('memEditTitle').textContent=r?'编辑译例':'手动添加'
 $('memOrigin').textContent=(r?.source||'手动录入')+' · 核对后，同一句且译法唯一时直接采用。'
 $('memError').hidden=true;edit.showModal()
}
$('memAdd').onclick=()=>openEditor()
$('memBack').onclick=$('memEditClose').onclick=()=>edit.close()
async function save(action){
 try{
  await api.memory(action,{id:selected?.id,ja:$('memJa').value,zh:$('memZh').value,approved:$('memUse').checked})
  edit.close();await refresh()
 }catch(e){$('memError').textContent=e.message;$('memError').hidden=false}
}
$('memSave').onclick=()=>save('save')
$('memDelete').onclick=()=>{if(confirming)return save('delete');confirming=true;$('memDelete').textContent='再次点击确认删除'}
})()

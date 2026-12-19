(()=>{
'use strict'
const $=id=>document.getElementById(id),api=window.paper,dlg=$('settingsDialog')
const fields=['bilingual','useMemory','style','systemPrompt','userPrompt','context','notes','slangTerms','before','after','temperature','topP','topK','repeatPenalty','maxTokens']
const tabs=[...dlg.querySelectorAll('.st-tabs button')]
const message='保存后，重新处理或导入页面即可应用。'
let presets,defaults,busy=false
function msg(text=message,error=false){
 $('saveHint').textContent=text
 $('saveHint').classList.toggle('error',error)
}
function tab(button){
 for(const t of tabs){
  t.setAttribute('aria-pressed',String(t===button))
  $(t.getAttribute('aria-controls')).hidden=t!==button
 }
 dlg.querySelector('.st-left').scrollTop=0
}
tabs.forEach(t=>t.onclick=()=>tab(t))
function describe(){
 const ctx=$('context').value
 $('styleHelp').textContent={
 fierce:'冲突对白更犀利，普通对白沿用保真口语。下方提示词仅用于识别出的冲突句。',
 slang:'偏爱俚语和大白话。可在「上下文」里编辑俚语词库。',
 comic:'说话自然简短，粗话和亲密表达保留原有尺度。',
 tone:'先还原意思和礼貌程度，再写得像中文对白；原文没有的粗口不添加。',
 contextual:'把邻近对白与待译句分开：看懂了再译，不把上下文一并写进气泡。',
 adaptive:'优先看懂人物与语境。平常照常说，原文在骂、调情或本来直白时才保留对应强度。',
 impact:'短句、反问和停顿保留原作的攻击感与暧昧；不新增情节或改变意愿。建议先逐句试译。',
 natural:'按中文表达习惯重组句子，保留原意。',
 literal:'尽量保留原句信息和结构。',
 custom:'使用下面的自定义提示词。'
 }[$('style').value]
 $('contextHelp').textContent={
 single:'每句单独翻译，不向模型提供其他对白。',
 page:'在模型容量内参考同一页的其他对白。',
 book:'参考同页对白，并从同一文件夹的相邻页提取原文，可能增加处理时间。'
 }[ctx]
 $('slangBox').hidden=$('style').value!=='slang'
 $('toneTrialBox').hidden=false
 $('bookLimits').hidden=ctx!=='book'
 $('testContext').hidden=ctx==='single'
 $('bilingual').closest('label').hidden=ctx==='single'
 $('singleTip').hidden=ctx!=='single'
}
function fill(data){
 for(const key of fields){const el=$(key);if(el.type==='checkbox')el.checked=data[key];else el.value=data[key]??''}
 describe()
}
function draft(){
 const data={}
 for(const key of fields){
  const el=$(key)
  if(el.type==='checkbox'){data[key]=el.checked;continue}
  if(el.type==='number'&&el.closest('#bookLimits[hidden]')){data[key]=el.checkValidity()?el.valueAsNumber:defaults[key];continue}
  if(!el.checkValidity()||(key==='userPrompt'&&!el.value.trim())){
   tab(tabs.find(t=>$(t.getAttribute('aria-controls')).contains(el)))
   el.focus();el.reportValidity();msg('请检查输入内容和参数范围。',true)
   return
  }
  data[key]=el.type==='number'?el.valueAsNumber:el.value
 }
 return data
}
function lock(on){
 busy=on
 for(const el of dlg.querySelectorAll('button:not(.st-tabs button),input,select,textarea'))el.disabled=on
}
function resetTest(){
 $('testSource').hidden=$('testBaseline').hidden=$('testWarning').hidden=$('sentPrompt').hidden=true
 $('sentPrompt').open=false
 $('testResult').classList.remove('translated')
 $('testResult').textContent='译文将在这里显示'
 $('testTiming').textContent=''
}
$('openSettings').onclick=async()=>{
 try{
  const data=await api.settings()
  presets=data.presets;defaults=data.defaults
  $('modelBadge').textContent=$('model').selectedOptions[0].textContent
  fill(data.settings);$('toneExamples').value='';$('toneTrialBox').open=false;msg();tab(tabs[0]);resetTest()
  dlg.showModal()
  dlg.querySelector('.st-test').scrollTop=0
 }catch(e){window.alert('无法读取设置。'+e.message)}
}
$('style').onchange=()=>{
 const preset=presets[$('style').value]
 if(preset){
  $('userPrompt').value=preset.userPrompt
  $('systemPrompt').value=preset.systemPrompt
 }
 describe()
}
for(const key of ['systemPrompt','userPrompt'])$(key).oninput=()=>{if(!['slang','tone','fierce'].includes($('style').value))$('style').value='custom';describe()}
$('context').onchange=describe
$('resetSettings').onclick=()=>{fill(defaults);resetTest();msg('已恢复默认草稿，保存后生效。')}
$('cancelSettings').onclick=$('discardSettings').onclick=()=>dlg.close()
dlg.oncancel=e=>{if(busy)e.preventDefault()}
dlg.addEventListener('input',()=>{resetTest();msg()})
$('saveSettings').onclick=async()=>{
 const data=draft()
 if(!data||busy)return
 lock(true)
 try{await api.saveSettings(data);dlg.close()}
 catch(e){msg(e.message,true)}
 finally{lock(false)}
}
function fillContextSample(before,after){
 if(busy||!presets?.contextual)return
 $('toneExamples').value='';$('style').value='contextual';$('style').onchange()
 $('context').value='page';$('testText').value='もういいよ。'
 $('testBefore').value=before;$('testAfter').value=after
 describe();resetTest();msg('已填入示例；点「试译」即可，不会保存设置。')
}
$('sampleAllow').onclick=()=>fillContextSample('对方：まだ部屋に入っちゃだめ？','对方：じゃあ、入るね。')
$('sampleApology').onclick=()=>fillContextSample('对方：さっきのこと、本当にごめん。もう一度謝るよ。','对方：うん、悪かったな。これ以上は謝らないよ。')
$('testTranslation').onclick=async()=>{
 if(busy)return
 const settings=draft()
 if(!settings)return
 const text=$('testText').value.trim()
 if(!text){$('testText').focus();msg('请输入要试译的日文。',true);return}
 const single=settings.context==='single'
 const before=single?'':$('testBefore').value.trim(),after=single?'':$('testAfter').value.trim()
 lock(true);resetTest();msg()
 $('testResult').textContent='正在试译…'
 $('testResult').scrollIntoView({block:'nearest'})
 try{
  const result=await api.testTranslation({settings,text,before,after,compare:$('compareMemory').checked,toneExamples:$('toneExamples').value})
  $('testResult').classList.add('translated')
  $('testResult').textContent=result.text
  $('testSource').hidden=false
  $('testSource').textContent=result.info
  $('testBaseline').hidden=!result.baseline
  $('baselineText').textContent=result.baseline?.text||result.baseline?.warning||''
  $('testTiming').textContent=[result.device,(result.ms/1000).toFixed(2)+' 秒',result.exampleCount?'本次参考 '+result.exampleCount+' 条译例':''].filter(Boolean).join(' · ')
  $('testWarning').hidden=!result.warning
  $('testWarning').textContent=result.warning||''
  $('promptPreview').textContent=typeof result.prompt==='string'?result.prompt:JSON.stringify(result.prompt,null,2)
  $('sentPrompt').hidden=!result.prompt
  $('sentPrompt').scrollIntoView({block:'nearest'})
 }catch(e){
  $('testResult').textContent='试译失败。'+e.message
 }finally{lock(false)}
}
dlg.onkeydown=e=>{
 if(e.ctrlKey&&e.key==='Enter'&&!e.isComposing){e.preventDefault();$('testTranslation').click()}
}
})()

import options from './model-options.cjs'
import {getLlama,LlamaChatSession,QwenChatWrapper} from 'node-llama-cpp'
import fs from 'node:fs'
const {model: modelId,modelPath,size,file}=options.select(process.env.PAPER_MODEL,process.env.PAPER_FILTER)
let engine
async function load(){
 if(fs.statSync(modelPath,{throwIfNoEntry:false})?.size!==size)throw Error('缺少或损坏的本地翻译模型 '+file)
 const errors=[]
 for(const gpu of process.env.PAPER_CPU==='1'?[false]:['vulkan',false]){
  try{
   const llama=await getLlama({gpu,build:'never',skipDownload:true,progressLogs:false})
   const model=await llama.loadModel({modelPath,gpuLayers:gpu?'max':0})
   const context=await model.createContext({contextSize:4096,sequences:1,batchSize:256,threads:6})
   const seq=context.getSequence()
   return {llama,model,context,seq,device:llama.gpu?'GPU · '+llama.gpu:'CPU'}
  }catch(e){errors.push(e.message)}
 }
 throw Error(errors.join(' / '))
}
import opts from './prompt-settings.cjs'
import filtering from './filtering.cjs'
import bilingual from './bilingual.cjs'
import profiles from './qwen-profiles.cjs'
async function evaluate(ja,s,ctx){
 s=profiles.forLine(s,ja)
 const {direct,examples}=bilingual.references(ja,s,ctx)
 if(direct)return {text:direct.zh,device:'本地记忆库',model:modelId,exampleCount:0,problem:'',warning:'',info:'采用已核对的同句译文 · '+direct.source,prompt:direct.ja+' → '+direct.zh,mode:'direct'}
 engine??=load()
 const {seq,device,model}=await engine
 globalThis.paperDevice=device
 const measure=text=>model.tokenize(text).length
 const paired=examples.map(x=>({...x,user:opts.compose(x.ja,{...s,context:'single',notes:'',slangTerms:''},{before:[],after:[]}).user}))
 const budget=4096-s.maxTokens-150-measure(s.systemPrompt)
 const tokens=x=>measure(x.user)+measure(x.zh)+32
 while(paired.length&&paired.reduce((n,x)=>n+tokens(x),0)+measure(opts.compose(ja,s,{before:[],after:[]},measure,10000).user)>budget)paired.shift()
 const {user,cropped}=opts.compose(ja,s,ctx,measure,budget-paired.reduce((n,x)=>n+tokens(x),0))
 await seq.clearHistory()
 let disposed=false
 const chat=new LlamaChatSession({contextSequence:seq,autoDisposeSequence:false,systemPrompt:s.systemPrompt,chatWrapper:new QwenChatWrapper({variation:'3.5',thoughts:'discourage'})})
 try{
  if(!s.systemPrompt)chat.setChatHistory([])
  if(paired.length)chat.setChatHistory([...chat.getChatHistory(),...paired.flatMap(x=>[{type:'user',text:x.user},{type:'model',response:[x.zh]}])])
  const result=await chat.promptWithMeta(user,{temperature:s.temperature,topP:s.topP,topK:s.topK,maxTokens:s.maxTokens,repeatPenalty:{lastTokens:32,penalty:s.repeatPenalty}})
  const text=result.responseText.trim().replace(/^<target>|<\/target>$/g,'').trim()
  const problem=result.stopReason==='maxTokens'?'达到输出上限，译文可能被截断':!text||text.length>Math.max(60,ja.length*4)||/(?:前文|后文)（不翻译）/.test(text)||opts.contextLeak(s,text)?'译文为空、过长或复述了上下文':''
  const over=bilingual.tooStrong(ja,text,s)
  if((over||problem)&&!ctx.retry){
   chat.dispose({disposeSequence:false})
   disposed=true
   const clean={...s,useMemory:false,bilingual:false,notes:'',slangTerms:''}
   if(over)clean.systemPrompt+=' 这句没有明确骂人的词，请用原句本来的力度，不加中文粗口或侮辱性称呼。'
   const r=await evaluate(ja,clean,{...ctx,examples:[],retry:true,before:[],after:[]})
   return {...r,info:(over?'疑似额外粗口':'输出异常')+'，已单句重译 · '+r.info}
  }
  const warning=[problem,over?'疑似额外粗口，请复核':'',cropped?'上下文已裁剪，优先保留近邻对白':'',filtering.isRefusal(text)?'疑似拒答，嵌字时会保留原文':'',/[ぁ-ゖァ-ヺ]/.test(text)?'可能残留日文':''].filter(Boolean).join(' · ')
  const info=paired.map(x=>x.kind+(x.score!=null?' '+Math.round(x.score*100)+'%':'')+' · '+x.ja+' → '+x.zh+(x.source?'（'+x.source+'）':'')).join('\n')||'本次未引用双语译例'
  const prompt=['系统提示词\n'+(s.systemPrompt||'（无）'),...paired.map(x=>'参考原文\n'+x.user+'\n参考译文\n'+x.zh),'用户消息\n'+user].join('\n\n')
  return {text,device,model:modelId,exampleCount:paired.length,problem,warning,info,prompt,mode:paired.length?'reference':'model'}
 }finally{if(!disposed)chat.dispose({disposeSequence:false})}
}
export async function testTranslation({text,before='',after='',settings,examples=[],memory,compare=false}){
 const s=opts.normalize(settings??profiles.base(modelId))
 const lines=v=>opts.str(v,'上下文',800).split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 const ctx={before:lines(before),after:lines(after),manual:true}
 const ja=opts.str(text,'测试原文',800,true)
 const r=await evaluate(ja,s,{...ctx,examples,memory})
 if(compare)r.baseline=r.mode==='model'&&!examples.length&&!memory?{text:r.text,warning:r.warning}:await evaluate(ja,{...s,useMemory:false,bilingual:false},ctx)
 return r
}
export async function translate(rows,options={}){
 const s=opts.normalize(options.settings??profiles.base(modelId))
 const memo=new Map(),all=options.rows||rows
 for(const row of rows){
  const ja=row.ja.trim()
  if(!ja||!/[\p{L}]/u.test(ja)){row.zh=ja;continue}
  const ctx=opts.neighbors(row,{...options,rows:all},s)
  const history=s.bilingual&&s.context!=='single'?[...(s.context==='book'?options.history||[]:[]),...all.slice(0,Math.max(0,all.indexOf(row))).filter(x=>x.zh&&!x.skip&&!x.translationWarning&&!filtering.isRefusal(x.zh))].slice(-2).map(({ja,zh})=>({ja,zh})):[]
  const key=JSON.stringify([ja,ctx,history])
  if(!memo.has(key))memo.set(key,await evaluate(ja,s,{...ctx,history,memory:options.memory}))
  const {text,problem,warning,mode,exampleCount}=memo.get(key)
  if(warning)row.translationWarning=warning
  row.zh=problem?'':text
  row.translationMode=mode;row.exampleCount=exampleCount
 }
}
export async function dispose(){if(engine){const e=await engine;await e.context.dispose();await e.model.dispose();await e.llama.dispose();engine=null}}

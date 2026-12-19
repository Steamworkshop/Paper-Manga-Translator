'use strict'
const fs=require('node:fs')
const {createIndex}=require('./retrieval.cjs')
const {isRefusal}=require('./filtering.cjs')
let active
function lookup(ref,ja){
 if(!ref)return []
 if(active?.revision!==ref.revision||active.file!==ref.file){
  const doc=JSON.parse(fs.readFileSync(ref.file,'utf8'))
  if(doc.revision!==ref.revision)throw Error('记忆库已更新，请重试')
  active={...ref,index:createIndex(doc.items.filter(r=>r.approved))}
 }
 return active.index.find(ja,2)
}
const strongJa=/くそ|クソ|糞|てめ|テメ|野郎|死ね|死んじま|殺す|畜生|チクショ|クズ|カス|ボケ|うるせ[ぇえ]|ふざけんな|バカ|馬鹿|ばか|アホ|阿呆|くたば|黙れ|失せろ|出て行け|出てけ|消えろ/
const strongZh=/他妈|他娘|老子|狗日|妈的|操你|死开|去死|傻[逼比]|混[蛋账]|滚蛋|王八蛋|婊子|你丫|蠢货|贱人|操了|草泥|放屁|屁事|闭嘴|给我滚|滚回来|你他妈|老娘|爷爷我/
const balanced=s=>['tone','adaptive'].includes(s.style)
function tooStrong(ja,zh,s){return balanced(s)&&strongZh.test(zh)&&!strongJa.test(ja)}
function references(ja,s,ctx){
 const hits=s.useMemory?lookup(ctx.memory,ja):[]
 const exact=hits.find(x=>x.exact&&x.verified&&x.ja===ja)
 if(exact)return {direct:exact,examples:[]}
 const samples=[],seen=new Set()
 function add(x,kind){
  if(!x?.ja||!x.zh||x.skip||x.translationWarning||isRefusal(x.zh)||seen.has(x.ja)||x.ja.length+x.zh.length>420||/[\u3041-\u3096\u30A1-\u30FA]/u.test(x.zh)||tooStrong(ja,x.zh,s))return
  if(kind==='历史'&&x.ja===ja)return
  seen.add(x.ja)
  samples.push({ja:x.ja,zh:x.zh,kind,source:x.source||'',score:x.score})
 }
 for(const x of (ctx.examples||[]).slice().reverse())add(x,'手填')
 for(const x of hits)add(x,x.exact?'同句参考':'相似译例')
 if(s.bilingual&&s.context!=='single')for(const x of (ctx.history||[]).slice(-2).reverse())add(x,'历史')
 return {examples:samples.slice(0,3).reverse()}
}
module.exports={lookup,references,tooStrong}

'use strict'
const {isRefusal}=require('./filtering.cjs')

// Exact hits keep punctuation and script: もういい and もういい？ are different.
// Script folding and removal of colloquial tails are for examples ONLY.
const key=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').replace(/(?<=[ぁ-ヿ\p{Script=Han}]) (?=[ぁ-ヿ\p{Script=Han}])/gu,'')
const fold=s=>s.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
const han=/\p{Script=Han}/u
const generic=/^(?:あいつ|おまえ|あなた|わたし|あたし|こいつ|こんな|そんな|あんな|それは|これが|だって|それで|ですか|ですけど|なんだ|なんで|だった|でした|だけど|だから|っていう|ている|ていた|てるの|ください|してる|している|していた|じゃない|じゃねえ|じゃねぇ|いない|ません|ないで|なかった|がない|ってる|のこと|ことが|本当に|今日は|明日は|お前は|お前が|私の|君は|俺は|僕は)$/u
function describe(raw){
 const s=fold(raw).replace(/[^\p{L}\p{N}ー]/gu,'')
 const question=raw.includes('?')||/(?:ですか|ますか|のか|だろうか|かな)$/.test(s)
 const negative=/(?:ない|なかった|ません|なくて|なくな|ね[えぇ]|せず|せぬ|いけぬ|だめ|駄目|禁止|嫌だ|やめて|[うくぐすつぬぶむるん]な(?:よ|って|ってば)?$)/u.test(s)
 const core=s.replace(/(?:んだよね|んだよ|んだぞ|んだな|んですか|ですか|ですよね|ですよ|ですね|よね|だよ|だね|だぞ|だぜ|だろう|だろ|かよ|よな|よ|ね|ぞ|ぜ|わ)$/u,'')
 return {core:core.length>=2?core:s,question,negative,digits:s.match(/\d+/g)?.join(',')||''}
}
function grams(s){
 const keys=new Set()
 for(let i=0;i<s.length-1;i++)keys.add(s.slice(i,i+2))
 return keys
}
function match(a,b){
 if(a.negative!==b.negative||a.digits!==b.digits)return 0
 const q=a.question===b.question
 if(a.core===b.core)return q ? .97 : 0
 let x=a.core,y=b.core
 if(x.length>y.length)[x,y]=[y,x]
 if(x.length<3||y.length>4*x.length)return 0
 // Longest shared phrase, not just unordered character counts. Reject
 // overlap consisting solely of a pronoun, a common suffix, or particles.
 let best=0
 for(let i=0;i+2<x.length;i++){
  const start=x.slice(i,i+3)
  for(let j=y.indexOf(start);j>=0;j=y.indexOf(start,j+1)){
   if(i>0&&j>0&&x[i-1]===y[j-1])continue
   let n=3
   while(i+n<x.length&&x[i+n]===y[j+n])n++
   const phrase=x.slice(i,i+n)
   if(generic.test(phrase))continue
   const content=phrase.replace(/^(?:(?:あいつ|おまえ|あなた|わたし|あたし|あの人|こいつ|お前|本当|今日|明日|俺|私|僕|君)[がはのにをも、]?|また|でも|これ|それ|ここ|そこ)+/u,'').replace(/(?:でしょうか|ですか|ですけど|じゃない|じゃねえ|じゃねぇ|だった|でした|ている|ってる|ないで|なかった|ません|てください|ください|してる|している|していた|ていた|ませんか|だけど|だから)$/u,'')
   if(content.length<2||generic.test(content)||(!han.test(content)&&content.length<4&&!(content.length>=3&&n>=6&&phrase===x)))continue
   const strong=han.test(phrase)
   if(n<4&&!strong)continue
   if(!q&&n<5)continue
   const coverage=n/x.length,shared=2*n/(x.length+y.length)
   if(shared<.40||coverage<.5||n===3&&shared<.65)continue
   const score=.42*coverage+.4*shared+.18*Math.min(1,n/6)-(q ? 0 : .10)
   best=Math.max(score,best)
  }
 }
 return best>=.58?Math.min(best,.95):0
}

function createIndex(entries=[]){
 const unique=new Map()
 for(const row of entries){
  if(!row||row.approved===false||typeof row.ja!=='string'||typeof row.zh!=='string')continue
  const ja=row.ja.trim(),zh=row.zh.trim()
  if(!ja||!zh||!/\p{L}/u.test(ja)||!/\p{L}/u.test(zh)||isRefusal(zh))continue
  const k=key(ja)
  if(k===key(zh)&&/[ぁ-ゖァ-ヺ]/u.test(k))continue
  // Conflicted entries must not be picked based on import order.
  if(!unique.has(k))unique.set(k,{ja,zh,source:row.source??'',...(row.verified?{verified:true}:{})})
  else if(unique.get(k)&&key(unique.get(k).zh)!==key(zh))unique.set(k,null)
 }
 const postings=new Map(),docs=[]
 for(const [k,row] of unique){
  if(!row||k.length>512)continue
  const d=describe(k)
  if(d.core.length<2)continue
  const id=docs.push({row,d})-1
  for(const g of grams(d.core)){
   if(!postings.has(g))postings.set(g,[])
   postings.get(g).push(id)
  }
 }
 return {find(ja,limit=2){
  if(typeof ja!=='string'||!Number.isFinite(limit)||limit<1)return []
  const k=key(ja)
  if(!k)return []
  if(unique.has(k)){
   const row=unique.get(k)
   return row?[{...row,score:1,exact:true}]:[]
  }
  if(k.length>512)return []
  const query=describe(k),votes=new Map()
  for(const g of grams(query.core)){
   for(const id of postings.get(g)||[])votes.set(id,(votes.get(id)||0)+1)
  }
  const hits=[]
  for(const [id,count] of votes){
   const {row,d}=docs[id]
   if(count<2&&query.core!==d.core)continue
   const score=match(query,d)
   if(score)hits.push({...row,score:Math.round(score*1000)/1000,exact:false})
  }
  hits.sort((a,b)=>b.score-a.score||a.ja.length-b.ja.length)
  const seen=new Set(),out=[]
  for(const hit of hits){
   const target=key(hit.zh)
   if(seen.has(target))continue
   seen.add(target);out.push(hit)
   if(out.length>=Math.floor(limit))break
  }
  return out
 }}
}
module.exports={createIndex}

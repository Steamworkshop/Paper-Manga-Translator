'use strict'
// Match whole utterances only. Avoid a blanket "short" or "katakana" rule.
const interjection=/^(?:(?:あ[あぁ]*|え[えぇ]*|お[おぉ]*|う[うぅ]+|わ[あぁ]+|は[あぁ]+|ふ[ぅう]+|きゃ[あぁ]*|ん+|ひゃ[あぁ]*|ひ[いぃ]+|ひっ|ふぉ)[っッ]*|[ぁぃぅぇぉっ]+)$/u
const sound=/^(?:(?:どき|ばく|ざわ|わく|ぴか|がた|ぐる|ごく|ぱち|ぶる|きら|とん|ばん|かた|どん|はぁ){2,}|[ござだばがずどぱき]{3,}|どん|ばんっ|がたん|がちゃん|ばたん|どかん|どき|どさ|がしゃん|どーん|ばーん|ぴんぽん|ぱっ|すっ|さっ|しゅっ|ぎゅっ|ぐっ|びくっ|ぽんっ|ざっ|かちっ|どくん|ごくっ|びしっ|ばしっ|ぶんっ|ずきっ|ばさっ|ぐさっ)っ*$/u

function isRuby(row,rows){
 const [x,y,w,h]=row.box
 return rows.some(r=>{
  if(row===r||!/[\p{Script=Han}]/u.test(r.message))return false
  const [l,t,a,b]=r.box
  if(Math.min(w,h)>Math.min(a,b)*.55)return false
  // Vertical ruby on the right, horizontal ruby over or below a base string.
  if(h>w)return b>=a&&Math.abs(x-l-a)<=Math.max(w*2,a*.25)&&y+h/2>=t&&y+h/2<=t+b
  return a>=b&&Math.min(Math.abs(y+h-t),Math.abs(y-t-b))<=Math.max(h*2,b*.25)&&x+w/2>=l&&x+w/2<=l+a
 })
}
function classify(row,rows,W,H){
 if(row.zh?.trim())return
 const raw=String(row.message||'').normalize('NFKC').trim()
 const t=raw.replace(/[\p{P}\p{S}\s\uFE0F]/gu,'')
 if(!t)return '标点或符号'
 const kana=t.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
 if(interjection.test(kana.replace(/ー/g,''))||/^(?:うっ|んっ|あはは+|ふふ+|へへ+|おっふ|ははは+)$/.test(kana))return '独立语气声'
 if(sound.test(kana)||/^(?:ッ?[ァ-ヶ]{1,3}ッ)$/.test(t)&&/[♡♥♪]/u.test(raw))return '拟声词'
 if(/^[ぁ-ゖァ-ヺー]+$/u.test(t)&&isRuby(row,rows))return '注音'
 const [,y,w,h]=row.box
 const size=Math.min(w,h),edge=Math.min(W,H)
 if(size>=Math.max(48,edge*.06)&&row.confidence<.85&&Array.from(t).length<=6)return '疑似艺术字'
 if((y<H*.18||y+h>H*.86)&&size>Math.max(64,edge*.12)&&!/[ぁ-ゖ！？?!。]/u.test(raw))return '疑似装饰标题'
 if((y<H*.06||y+h>H*.9)&&size<edge*.03&&/^[A-Za-z0-9_@.-]{4,}$/.test(raw))return '页边署名或标识'
}
function isRefusal(text){
 const s=String(text||'').normalize('NFKC').trim()
 return /^(?:(?:非常|很)?(?:抱歉|对不起|不好意思|很遗憾)[,。!\s]*)?(?:我|本模型|系统)?(?:暂时|目前)?(?:无法|不能|不便|拒绝|不能够|不支持).{0,26}(?:翻译|译文|翻譯|譯文)/u.test(s)
  ||/^(?:(?:i(?:'m| am) )?sorry[,\s.]+)?(?:i |we )?(?:cannot|can['’]t|unable to|am unable to|won't).{0,32}translat/i.test(s)
}
module.exports={classify,isRefusal}

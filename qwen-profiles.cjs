'use strict'
const {normalize,presets,defaults}=require('./prompt-settings.cjs')
const {select}=require('./model-options.cjs')
const confrontation=/(?:てめ[えぇ]|テメ[エェ]|貴様|クソ|くそ|糞|カス|馬鹿|バカ|ざけんな|ふざけるな|調子に乗るな|調子乗んな|ナメんな|なめんな|舐めんな|野郎|黙れ|うるせ[ぇえ]|失せろ|消えろ|出て[行い]?け|死ね|くたばれ|殺すぞ|ぶっ殺|ぶん殴|ぶっ飛ば|タダじゃ|ただじゃ済|許さね|許さん|いい加減にしろ|ケンカを?売|喧嘩を?売|何様|知ったこっちゃ|口だけは|覚悟しろ|覚えてろ|やが[れっる]|じゃね[ぇえ]ぞ|ざまあ|抵抗すれば殺す)/
const hardTerms=[
 'ふざけんな → 少他妈扯淡','クソ野郎 → 狗东西','黙れ → 给我闭嘴','失せろ → 滚远点',
 'なめんな → 别他妈小瞧我','調子に乗るな → 别给我得瑟','ケンカ売 → 找碴','喧嘩を売 → 找碴',
 '覚えてろ → 给我等着','何様 → 当自己是老几','口だけは → 就会耍嘴皮子','いい加減にしろ → 你有完没完'
]
function base(model,original=defaults){
 select(model)
 const s=normalize(original)
 if(model==='qwen4')return s
 const replace=new Set(hardTerms.map(line=>line.split(' → ')[0]))
 const other=s.notes.split('\n').filter(line=>!replace.has(line.split('→')[0].trim()))
 for(const term of hardTerms)if([...other,term].join('\n').length<=600)other.push(term)
 return normalize({...s,style:'fierce',...presets.fierce,notes:other.join('\n')})
}
function forLine(s,ja){
 if(s.style!=='fierce'||confrontation.test(ja))return s
 return {...s,style:'tone',...presets.tone,notes:s.notes.split('\n').filter(l=>!hardTerms.includes(l)).join('\n')}
}
function restore(doc={}){
 const model=doc.model==='qwen4x'?'qwen4x':'qwen4'
 const standard=normalize(model==='qwen4'?doc.settings:doc.profiles?.qwen4)
 const strong=(model==='qwen4x'?doc.settings:doc.profiles?.qwen4x)??base('qwen4x',standard)
 return {model,filter:doc.filter==='all'?'all':'body',profiles:{qwen4:standard,qwen4x:normalize(strong)}}
}
module.exports={base,forLine,restore}

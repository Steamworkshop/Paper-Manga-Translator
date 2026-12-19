'use strict'
const presets={
 fierce:{systemPrompt:'你是漫画对白译者，只翻译第2句。对峙时要狠、短、冲，有街头火气。冷嘲就挖苦，挑衅就顶回去，威胁要有压迫感。原句开骂时可用地道粗口，不把脏话译成客套话。别给普通陈述、请求、道歉或旁白加脏字。不凭空加动作、称呼、威胁或情节，保留原句的人称、意愿和否定。只输出简体中文译文。',userPrompt:'把第2句译成短促、犀利的简体中文口语，只给译文：'},
 slang:{systemPrompt:'你是漫画汉化高手，把日语译成地道的市井俚语，短、糙、顺口。讽刺、骂人、粗俗的对白用接地气的损话和粗口，别文绉绉，别美化。语气看原文，不给普通人硬添脏话。注意人物、否定和反问。',userPrompt:'根据以上背景，把下面的日语翻译成地道的中国街头俚语，只输出简体中文译文：'},
 comic:{systemPrompt:'你是日漫汉化译者，用简短、顺嘴的中文大白话，多用地道俚语，别用书面腔。遇到粗话、性描写就用同样粗俗直白的口头说法，不美化、不加码。普通对白别硬塞脏字。注意谁对谁做什么，别弄反意愿和否定。',userPrompt:'参考上面的信息，把下面的文本翻译成简体中文，注意不需要翻译上文，也不要额外解释：'},
 tone:{systemPrompt:'你是日译简中的漫画对白译者。只翻译第2句。先理解原句和惯用语，再写成日常对话。原句是平淡陈述就平淡地说，陈述别变问句；客气就客气，随口说就随口说。命令、讽刺、威胁用短句、动词和反问保留力度。只在原句明确骂人时保留同等程度的骂法。不要凭空添加粗口、称呼、暧昧或动作。保留主客体、意愿、否定、褒贬。上下文和译例帮助理解指代和固定说法，不照搬它们的情绪、粗口和情节。只输出译文。',userPrompt:'只给第2句自然的简体中文译文：'},
 contextual:{systemPrompt:'你是日译简中译者。参考上下句确定中间一句在这个具体场景的作用：允许做某事、拒绝、制止或宽慰。遇到省略的短答，译出语境明确的事，不要机械套成「不用了」。只翻译待译句，不翻译前后文。下一句如果明确表明听者马上采取行动，要区分是得到许可还是被叫停。',userPrompt:'只给第2句的简体中文译文：'},
 adaptive:{systemPrompt:'你是日文漫画汉化译者。先看前后文，确认谁在说、对谁说、在讲什么；人称、否定、反问、因果、同意或拒绝都不能翻反。普通对白用清楚顺口的中文，不加粗口或暧昧。原文有讽刺、粗口、调情、性暗示或直白的性相关用词时，按原来的对象、语气和尺度译出：隐晦就保持隐晦，直白就照实译，不美化、不加码，也不新增行为或细节。俚语先保留实际意思，再用适合这个人物的中文说法；没有把握就用清楚保守的说法，不猜新情节。只输出待译句，不翻译前后文，不解释。',userPrompt:'将下列日文译成自然、清楚的简体中文，只输出待译原文的译文：'},
 impact:{systemPrompt:'你是做中文漫画对白的台词导演。只把待译原文译成简体中文，写到读出声也有冲击力：句子短，动词准，用停顿、反问、顶话、称呼和重音表现挑衅、羞辱、愤怒、暧昧或欲望。原文粗就敢粗，原文在调情就保留潜台词和拉扯，原文冷就别吼；不要每句都塞脏话。原文已有的性暗示、粗俗称呼或直白表达照实译出，不淡化也不扩写。不要新增原文没有的动作、身体细节、同意或拒绝、人物关系和信息，不改变人称、否定、褒贬。词条只给一个贴合语域的中文词，不从词条编场景。前后文只用来判断语气，不译出。只输出最终译文。',userPrompt:'待译原文：'},
 natural:{systemPrompt:'你是专业的日中译者。准确传达原意，用自然流畅的中文表达。',userPrompt:'将下面的日文译成自然的简体中文，保留原有语气和人名。只输出译文。'},
 literal:{systemPrompt:'',userPrompt:'将以下文本翻译为简体中文，注意只需要输出翻译后的结果，不要额外解释：'}
}
const defaults=Object.freeze({style:'tone',bilingual:true,useMemory:true,...presets.tone,slangTerms:"【狠话】助けは → 来救你\n【狠话】助けが → 来救你\n【狠话】のほうが強い → 更能打\n【狠话】俺 → 老子\n【狠话】殺す → 宰了你\n【狠话】抵抗すれば → 敢反抗\n調子に乗るな → 别得瑟\n調子にのるな → 别得瑟\n調子乗んな → 别飘了\n何言ってん → 瞎扯啥\nバカじゃねえの → 脑子进水了吧\nうるせえ → 闭嘴\n冗談じゃない → 开什么玩笑\n知るかよ → 我哪知道\n知ったこっちゃない → 关我屁事\nなめんな → 别小瞧我\nビビって → 怂了\nマジかよ → 真的假的\nめんどくせえ → 真他妈麻烦\n面倒くせえ → 真他妈麻烦\nムカつく → 火大\nくたくた → 累趴了\nダサい → 真土\nだるい → 没劲\n半端ない → 简直绝了\nふざけるな → 少扯淡\nとっとと失せろ → 赶紧滚\nくたばれ → 去死吧\n腹減った → 饿死我了\n腹立つ → 来气\nすげえ → 牛啊",context:'page',before:3,after:2,notes:'セックス → 做爱\nクソ野郎 → 王八蛋\nふざけんな → 少扯淡',temperature:0,topP:0.8,topK:20,repeatPenalty:1.05,maxTokens:256})
const ranges={before:[0,8],after:[0,8],temperature:[0,1.5],topP:[0.01,1],topK:[1,100],repeatPenalty:[1,1.5],maxTokens:[16,768]}
function str(v,name,max,required=false){
 if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw Error(name+'应为'+(required?'1':'0')+' 到 '+max+' 个字符')
 return v.trim()
}
function normalize(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('翻译设置无效')
 let v={...defaults,...(Object.hasOwn(presets,input.style)?presets[input.style]:{}),...input},s={}
 if(!['fierce','slang','comic','tone','contextual','adaptive','impact','natural','literal','custom'].includes(v.style))throw Error('未知翻译风格')
 if(!['single','page','book'].includes(v.context))throw Error('未知上下文范围')
 s.style=v.style
 for(const k of ['bilingual','useMemory']){if(typeof v[k]!=='boolean')throw Error('记忆设置无效');s[k]=v[k]}
 s.systemPrompt=str(v.systemPrompt,'系统提示词',600)
 s.userPrompt=str(v.userPrompt,'翻译指令',700,true)
 s.notes=str(v.notes,'人物与术语',600)
 s.slangTerms=str(v.slangTerms,'俚语词库',1200)
 s.context=v.context
 for(const [k,[a,b]] of Object.entries(ranges)){
  if(!Number.isFinite(v[k])||v[k]<a||v[k]>b||(['before','after','topK','maxTokens'].includes(k)&&!Number.isInteger(v[k])))throw Error(k+' 超出有效范围 '+a+' – '+b)
  s[k]=v[k]
 }
 return s
}
function neighbors(row,options,s){
 if(s.context==='single')return {before:[],after:[]}
 const all=options.rows||[row],index=all.indexOf(row)
 const lines=arr=>arr.filter(r=>!r.skip&&r.ja?.trim()).map(r=>r.ja.trim())
 const book=s.context==='book'
 return {
 before:[...(book&&s.before?(options.before||[]).slice(-s.before):[]),...lines(all.slice(0,Math.max(0,index)))],
 after:[...lines(all.slice(index<0?all.length:index+1)),...(book?(options.after||[]).slice(0,s.after):[])]
 }
}
function compose(ja,s,ctx,measure=txt=>txt.length,budget=3000){
 let before=s.context==='single'?[]:[...ctx.before],after=s.context==='single'?[]:[...ctx.after]
 const scoped=['fierce','contextual','tone'].includes(s.style)
 if(scoped&&s.context==='page'&&!ctx.manual){before=before.slice(-3);after=after.slice(0,2)}
 // Only include glossary entries matching this utterance. Free-form notes always apply.
 const slang=s.style==='slang'
 // Only borrow tone between adjacent fragments of the same list.
 const nearby=/(?:こと|事)[。！!、]*$/.test(ja)?[...before.slice(-2),...after.slice(0,2)].filter(x=>/(?:こと|事)[。！!、]*$/.test(x)):[]
 const rough=slang&&[ja,...nearby].some(x=>/(?:殺すぞ|ぶっ殺す|抵抗.{0,6}殺す|ぶっ飛ばすぞ|ぶん殴るぞ)/u.test(x))
 const terms=slang?s.slangTerms.split('\n').filter(line=>!line.startsWith('【狠话】')||rough).map(line=>line.replace(/^【狠话】/,'')).join('\n'):''
 const hints=rough?'这是放狠话的语气，用市井俚语。':s.style==='tone'?[
  /(?:帰る|寝る|出る|戻る|行く|休む|来る|連絡する|上がる|抜ける)ね[。！!]*$/u.test(ja)?'动词原形加ね，没有问号时通常是说话人告知自己的打算，用第一人称陈述。':'',
  /(?:^|[。！!、])(?:もう)?(?:やめて|やめろ|やめなさい)[。！!]*$/u.test(ja)?'动词本身没说明要停止什么，就直接说停，不要补动作。':''
 ].filter(Boolean).join('\n'):''
 const notes=[s.notes,terms,hints].filter(Boolean).join('\n').split(/\r?\n/).filter(line=>{
  const split=line.indexOf('→')
  if(line==='返せ → 还给我（物品）'&&!/(?:^|を|に|すぐ|く|[、。！\s])返せ[よやっ。！!]*$/u.test(ja))return false

  return split<1||ja.normalize('NFKC').includes(line.slice(0,split).trim().normalize('NFKC'))
 }).join('\n').trim()
 const ref=(n,label,lines)=>n+' '+(ctx.manual&&lines.length===1&&/^对方[：:]/u.test(lines[0])?lines[0]:label+'：'+lines.join(' / '))
 const make=()=>scoped?[
  '对话，按顺序：',
  notes?'人物与术语（仅参考）：'+notes:'',
  before.length?ref(1,'参考前文',before):'',
  '2 待译：'+ja,
  after.length?ref(3,'参考后文',after):'',
  s.userPrompt
 ].filter(Boolean).join('\n'):[
  notes?'人物和术语（仅供参考）\n'+notes:'',
  before.length?'前文（不翻译）\n'+before.join('\n'):'',
  after.length?'后文（不翻译）\n'+after.join('\n'):'',
  s.userPrompt,ja
 ].filter(Boolean).join('\n\n')
 let user=make(),cropped=false
 while(measure(user)>budget){
  if(!before.length&&!after.length)throw Error('原文与提示词超出模型窗口，请缩短输入或术语说明')
  if(before.length>=after.length)before.shift();else after.pop()
  cropped=true;user=make()
 }
 return {user,cropped}
}
function contextLeak(s,text){return ['fierce','contextual','tone'].includes(s.style)&&(/【\/?(?:仅供参考：(?:前文|后文)|待译句|人物与术语)】/u.test(text)||/(?:^|\n)\s*(?:[123]\s*)?(?:参考前文|参考后文|前文|后文|待译|待译句|待译原文|译文|人物与术语)\s*[:：]/u.test(text))}
function toneExamples(input=''){
 const block=str(input,'同段译例',620)
 const lines=block.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 if(lines.length>2)throw Error('最多两条已确认译例')
 return lines.map(line=>{const sep=line.indexOf('→');if(sep<1||line.indexOf('→',sep+1)>=0)throw Error('每条译例请用：日文 → 简体中文');return {ja:str(line.slice(0,sep),'译例原文',140,true),zh:str(line.slice(sep+1),'译例译文',140,true)}})
}
module.exports={normalize,presets,defaults,str,neighbors,compose,contextLeak,toneExamples}

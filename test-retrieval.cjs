'use strict'
const assert=require('node:assert/strict')
const {createIndex}=require('./retrieval.cjs')
const pair=(ja,zh,source='第 1 页')=>({ja,zh,source})
const samples=[
 pair('また人のせいにする気？','又想甩锅？'),
 pair('あいつ、また上司にゴマすってるよ。','那家伙又在拍领导马屁了。'),
 pair('焼肉を食べるよ。','吃烤肉去。'),
 pair('もういい？','好了吗？'),
 pair('ゴミを捨てる','扔垃圾'),
 pair('遊びに行く？','去玩吗？'),pair('遊びに行く？','出去玩？'),
 pair('ケンカ売ってんのか？','找碴啊？'),pair('ケンカ売ってんのか？','找碴啊？'),
 pair('駅まで送るよ。','无法提供该内容的翻译。'),
 {...pair('花火を見よう','去看烟花吧'),approved:false},
 pair('会議は12時です','十二点开会'),pair('図書館は静かです','图书馆很安静'),
 pair('こんにちは','こんにちは'),pair('！？','啥'),null,{}
]
const index=createIndex(samples)
const find=(...args)=>index.find(...args)
assert.deepEqual(find('ｹﾝｶ売ってんのか?'),[{...samples[7],score:1,exact:true}])
assert.equal(find('また人のせいにする気？')[0].source,'第 1 页')
assert.equal(find('あいつ、すぐ人のせいにするんだよ。')[0].zh,'又想甩锅？')
assert.equal(find('焼肉を食べるぞ！')[0].exact,false)
assert.equal(find('ごみを捨てる')[0].exact,false)
for(const text of ['もういい','遊びに行く？','焼肉を食べるなよ！','焼肉を食べる？','あいつ、また来た。','あいつ、また来たんだよ。','会議は13時です','駅まで送るよ。','花火を見よう','こんにちは','！？','','図書館はうるさいです',null]){
 assert.deepEqual(find(text),[],text)
}
assert.deepEqual(find('もういい？',0),[])
assert.deepEqual(find('もういい？',-4),[])
assert.equal(find('もういい？')[0].exact,true)
assert.equal(createIndex([pair('海に行くよ','去海边'),pair('海に行くね','去海边')]).find('海に行くぞ').length,1)
const many=createIndex(Array.from({length:20000},(_,i)=>pair('今日は第'+i+'回の会議です','第'+i+'次会议')))
assert.equal(many.find('今日は第18791回の会議ですよ')[0].zh,'第18791次会议')
console.log('PASS retrieval exact, near, conflicts, polarity, generic overlap, approval and 20k index')

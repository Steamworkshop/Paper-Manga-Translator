const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),p=require('node:path')
const {Memory}=require('./memory.cjs'),{references,tooStrong}=require('./bilingual.cjs')
const {defaults:s}=require('./prompt-settings.cjs')
const root=fs.mkdtempSync(p.join(os.tmpdir(),'paper-bilingual-'))
const memory=new Memory(root)
const r={ja:'手を貸して。',zh:'帮个忙。',approved:true,score:.95,source:'demo'}
assert.equal(memory.merge([r,r]).added,1)
const ctx=()=>({memory:memory.ref()})
assert(!references(r.ja,s,ctx()).direct)
const raw=memory.list().items[0]
memory.edit('save',raw)
assert.equal(references(r.ja,s,ctx()).direct.zh,r.zh)
assert(!references(r.ja,{...s,useMemory:false},ctx()).direct)
assert.equal(new Memory(root).list().approved,1)
memory.edit('save',{...r,zh:'搭把手。'})
assert.equal(references(r.ja,s,ctx()).examples.length,0)
assert(!references(r.ja,s,ctx()).direct)
memory.edit('delete',{id:memory.list().items[0].id})
assert(references(r.ja,s,ctx()).direct)
memory.edit('save',{...raw,approved:false})
assert.equal(references(r.ja,s,ctx()).examples.length,0)
assert(tooStrong('今日はいい天気ですね。','今天天气真他妈好',s))
assert(!tooStrong('ふざけんな、クソ野郎！','别扯淡，王八蛋！',s))
assert.equal(references('こんにちは',s,{history:[{ja:'クソ野郎！',zh:'王八蛋！'}]}).examples.length,0)
assert.equal(references('こんにちは',s,{history:[r]}).examples.length,1)
assert.equal(references('こんにちは',{...s,bilingual:false},{history:[r]}).examples.length,0)
assert.equal(references('こんにちは',{...s,context:'single'},{history:[r]}).examples.length,0)
console.log('PASS approve, duplicates, conflict, unapprove, context switches and register checks')
async function run(){
 const {Queue}=require('./queue.cjs')
 const q=new Queue(()=>{})
 const folder=p.join(root,'sample')
 fs.mkdirSync(folder)
 for(let n=1;n<=2;n++){
  const file=p.join(folder,n+'.png')
  const canvas=require('@napi-rs/canvas').createCanvas(920,630)
  const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,920,630)
  g.fillStyle='black';g.font='42px "Meiryo"';g.fillText(n===1?r.ja:'大丈夫ですか？',187,224)
  fs.writeFileSync(file,canvas.toBuffer('image/png'))
  fs.writeFileSync(file+'.ocr.json',JSON.stringify({width:920,height:630,regions:[{regionId:'t',box:[180,180,320,55],confidence:1,message:n===1?r.ja:'大丈夫ですか？'}]}))
 }
 memory.edit('save',raw)
 q.memory=()=>memory.ref();q.configure('qwen4','all');q.settings={...s,context:'book'}
 async function execute(){
  await q.add([folder])
  for(let k=0;q.busy&&k<1400;k++)await new Promise(resolve=>setTimeout(resolve,100))
  assert.equal(q.phase,'done')
  for(const i of q.items)assert(!i.error,i.error)
 }
 try{
  await execute()
  assert.equal(q.items[0].pairs[0].zh,r.zh)
  const item=q.items[1],cache=p.join(item.dest,'.paper-cache',item.id)
  const report=fs.readdirSync(cache,{recursive:true}).find(f=>f.endsWith('.report.json'))
  const layout=JSON.parse(fs.readFileSync(p.join(cache,report),'utf8')).layout
  assert.equal(layout[0].exampleCount,1)
  await execute();assert(q.items.every(i=>i.cached))
  memory.edit('save',{...raw,zh:'搭把手。'})
  await execute();assert(q.items.every(i=>!i.cached))
  assert.equal(q.items[0].pairs[0].zh,'搭把手。')
  console.log('PASS batch verified exact, previous bilingual context, cache hit and edit invalidation')
 }finally{q.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

'use strict'
// Group only parallel lines with similar widths, a narrow gap and aligned starts.
const {classify}=require('./filtering.cjs')
function group(rows,W,H){
 const groups=[]
 for(const row of rows){
  const [x,y,w,h]=row.box,v=h>w
  const [pos,start,size,len]=v?[x,y,w,h]:[y,x,h,w]
  const skipReason=process.env.PAPER_FILTER==='all'?undefined:classify(row,rows,W,H)
  const fixed=!!skipReason||!!row.zh||len<1.5*size
  let match
  if(!fixed)match=groups.find(g=>{
   if(g.fixed||g.v!==v||g.members.length>=6)return false
   const min=Math.min(g.size,size)
   if(Math.abs(start-g.start)>.95*min||Math.max(size,g.size)>1.55*min)return false
   const gap=Math.max(g.left-pos-size,pos-g.right)
   return gap>=-.22*min&&gap<1.1*min
  })
  if(!match){
   match={fixed,skipReason,v,start,size,left:pos,right:pos+size,members:[]}
   groups.push(match)
  }
  match.left=Math.min(pos,match.left)
  match.right=Math.max(pos+size,match.right)
  match.members.push({row,pos})
 }
 return groups.map(({members,v,size,skipReason})=>{
  members.sort((a,b)=>v?b.pos-a.pos:a.pos-b.pos)
  return {...(skipReason?{skip:true,skipReason}:{}),ids:members.map(m=>m.row.regionId),zh:members[0].row.zh||'',vertical:v,size:Math.min(54,Math.max(8,size))}
 })
}
function style(b,data,W){
 const [x,y,w,h]=b.box
 let total=0,count=0,white=0
 const step=Math.max(1,Math.floor(Math.sqrt(w*h/7500)))
 for(let j=y;j<y+h;j+=step)for(let i=x;i<x+w;i+=step){
  let k=3*(j*W+i),value=(data[k]+data[k+1]+data[k+2])/3
  total+=value;white+=value>=244;count++
 }
 if(total/count<112){b.color='#ffffff';b.stroke='#231f20'}
 if(white/count<.55)b.outline=Math.max(1,Math.round(b.size*.12))
 b.pad=Math.min(12,Math.ceil(b.size*.34))
 b.dilate=b.size>24?2:1
}
module.exports={group,style}

const path=require('node:path')
const qwen=Object.freeze({file:'Qwen3.5-4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf',size:2707513696,sha:'79e28ecacf84e75b6056cf4059636d435aa9eb67795780f7b7dbc7d32a962741'})
const models=Object.freeze({qwen4:qwen,qwen4x:qwen})
function select(model='qwen4',filter='body'){
 if(!Object.hasOwn(models,model)||!['body','all'].includes(filter))throw Error('模型或文字范围无效')
 const spec=models[model]
 return {model,filter,...spec,modelPath:path.join(process.env.PAPER_MODELS||path.join(__dirname,'models'),spec.file)}
}
module.exports={models,select}

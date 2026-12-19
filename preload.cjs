const {contextBridge,ipcRenderer,webUtils}=require('electron')
const call=(method,...args)=>ipcRenderer.invoke('paper:'+method,...args)
contextBridge.exposeInMainWorld('paper',{
 memory:(action,data={})=>call('memory',action,data),
 onMemory:cb=>{const listener=(_,s)=>cb(s);ipcRenderer.on('paper:memoryProgress',listener);return ()=>ipcRenderer.removeListener('paper:memoryProgress',listener)},
 settings:()=>call('settings'),
 saveSettings:settings=>call('saveSettings',settings),
 testTranslation:payload=>call('testTranslation',payload),
 pick:kind=>call('pick',kind),
 drop:files=>call('drop',Array.from(files,f=>webUtils.getPathForFile(f)).filter(Boolean)),
 action:(act,id)=>call('action',act,id),
 onState:cb=>{const listener=(_,s)=>cb(s);ipcRenderer.on('paper:tick',listener);return ()=>ipcRenderer.removeListener('paper:tick',listener)},
 state:()=>call('state'),
 preview:(id,kind)=>call('preview',id,kind)
})

from pathlib import Path
import sys,cv2,numpy as np,onnxruntime as rt,json
import os
root=Path(os.environ.get('PAPER_MODELS') or Path(__file__).parent/'models')
def session(n):
 o=rt.SessionOptions();o.intra_op_num_threads=4
 return rt.InferenceSession(str(root/n),o,providers=['CPUExecutionProvider'])
det=session('manga_det.onnx')
rec=session('manga_rec.onnx')
chars=['']+(root/'ppocrv6_dict.txt').read_text(encoding='utf8').splitlines()+[' ']
def recognize(img):
 h,w=img.shape[:2]
 if h>1.55*w:img=cv2.rotate(img,cv2.ROTATE_90_COUNTERCLOCKWISE)
 h,w=img.shape[:2]
 inp=cv2.resize(img,(min(1500,max(32,round(w*48/h))),48)).astype('f')/127.5-1
 out=rec.run(None,{'x':inp.transpose(2,0,1)[None]})[0][0]
 ids=out.argmax(axis=1); take=[i for i,k in enumerate(ids) if k and k<len(chars) and (not i or k!=ids[i-1])]
 return ''.join(chars[ids[i]] for i in take),round(float(out.max(axis=1)[take].mean()),3) if take else 0
def scan(path):
 im=cv2.imdecode(np.fromfile(path,np.uint8),1)
 H,W=im.shape[:2];scale=min(1.5,1920/max(H,W));w,h=[max(32,round(v*scale/32)*32) for v in (W,H)]
 a=cv2.resize(im,(w,h)).astype('f')/255
 a=(a-np.array([.485,.456,.406],'f'))/np.array([.229,.224,.225],'f')
 pred=det.run(None,{'x':a.transpose(2,0,1)[None]})[0].squeeze()
 rows=[]
 for contour in cv2.findContours((pred>.3).astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)[0]:
  x,y,u,v=cv2.boundingRect(contour)
  if min(u,v)<4 or pred[y:y+v,x:x+u].mean()<.38:continue
  pad=1.35*cv2.contourArea(contour)/max(1,cv2.arcLength(contour,True))
  l,t=max(0,round((x-pad)*W/w)),max(0,round((y-pad)*H/h))
  r,b=min(W,round((x+u+pad)*W/w)),min(H,round((y+v+pad)*H/h))
  text,score=recognize(im[t:b,l:r])
  if text:rows.append(dict(box=[l,t,r-l,b-t],message=text,confidence=score))
 rows.sort(key=lambda r:(r['box'][1]//400,-r['box'][0]))
 for i,r in enumerate(rows):r['regionId']=str(i+1)
 return dict(width=W,height=H,pageId=path.name,regions=rows)
if __name__=='__main__':
 args=sys.argv[1:]
 target=Path(args[1]) if args[0:1]==['--output'] else None
 for arg in (args[2:] if target else args):
  path=Path(arg)
  data=scan(path)
  (target or path.with_suffix('.ocr.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
  print(len(data['regions']))

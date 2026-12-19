"""Read-only, offline parallel comic page miner for Paper. stdout is JSONL."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import cv2
import json
import numpy as np
import os
import re
import sys
import unicodedata

EXT = {'.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tiff', '.tif'}
KANA = re.compile(r'[ぁ-ゖァ-ヺ]')
HAN = re.compile(r'[一-鿿㐀-䶿]')


def emit(kind, **fields):
    print(json.dumps(dict(type=kind, **fields), ensure_ascii=False, allow_nan=False), flush=True)


def images(folder):
    files = []
    if not folder.is_dir():
        raise ValueError(f'无法打开文件夹 {folder.name}')
    for root, dirs, names in os.walk(folder):
        # Do not follow symlinks, junctions or generated caches.
        def ordinary(p):
            try:
                return not p.is_symlink() and not (getattr(p.stat(), 'st_file_attributes', 0) & 1024)
            except OSError:
                return False
        dirs[:] = [d for d in dirs if not d.startswith('.') and ordinary(Path(root, d))]
        for name in names:
            p = Path(root, name)
            if p.suffix.lower() in EXT and not name.startswith('.') and ordinary(p):
                files.append(p)
    if not files:
        raise ValueError(f'{folder.name} 中没有支持的图片')
    return sorted(files, key=lambda p: [int(x) if x.isdecimal() else x
                  for x in re.split(r'(\d+)', str(p).casefold())])


def gray(path):
    im = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_GRAYSCALE)
    if im is None or min(im.shape) < 32:
        raise ValueError('图像不可读或尺寸太小')
    return im


def thumb(path):
    a = gray(path)
    small = cv2.resize(a, (32, 40), interpolation=cv2.INTER_AREA).astype(np.float32)
    small -= small.mean()
    # Entirely blank pages are not reliable alignment anchors.
    if small.std() < 2:
        return None
    return (small / np.linalg.norm(small)).ravel(), a.shape[1]/a.shape[0]


def coarse(pages, targets):
    """Cosine retrieval with bounded memory. Check candidates against all books, not just filenames."""
    if not pages or not targets:
        return
    cols = list(targets)
    mat = np.stack([targets[x][0] for x in cols])
    aspects = np.log([targets[x][1] for x in cols])
    keys = list(pages)
    for i in range(0, len(keys), 48):
        part = keys[i:i+48]
        scores = np.stack([pages[x][0] for x in part]) @ mat.T
        for p, row in zip(part, scores):
            row[np.abs(aspects - np.log(pages[p][1])) > .24] = -1
            top = np.argpartition(-row, min(2, len(cols)-1))[:3]
            yield p, sorted(((float(row[j]), cols[j]) for j in top if row[j] > .30), reverse=True)


def raster(path):
    return cv2.resize(gray(path), (512, 672), interpolation=cv2.INTER_AREA)


def register(a, b, sim):
    """Robust affine fit on artwork, excluding changed lettering via feature outlier rejection."""
    unit = np.eye(2, 3)
    if sim > .975:
        return min(1., sim), unit
    extract = cv2.ORB_create(nfeatures=1150, fastThreshold=12)
    ka, da = extract.detectAndCompute(a, None)
    kb, db = extract.detectAndCompute(b, None)
    if da is not None and db is not None and len(db) >= 2:
        nn = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(da, db, k=2)
        good = [i for i, j in nn if i.distance < .72*j.distance]
        if len(good) >= 14:
            src = np.float32([ka[i.queryIdx].pt for i in good])
            dst = np.float32([kb[i.trainIdx].pt for i in good])
            M, inliers = cv2.estimateAffine2D(src, dst, ransacReprojThreshold=3.)
            if M is not None and inliers.sum() >= 12 and inliers.mean() > .53:
                M[:, 2] /= [512,672]
                M[0,1] *= 672/512
                M[1,0] *= 512/672
                span = np.ptp(src[inliers.ravel()>0], axis=0)
                if (min(span)>105 and np.max(np.abs(M-unit)) < .24 and
                        max(abs(M[0,1]),abs(M[1,0])) < .08):
                    # Compare registered images in shared area only.
                    pixel = M * np.array([[1,512/672,512],[672/512,1,672]])
                    aligned = cv2.warpAffine(a.astype('f'), pixel, (512,672), borderValue=-1)
                    mask = aligned >= 0
                    e = np.abs(aligned[mask]-b[mask])
                    same = float(np.mean(e < 36))
                    if same > .67:
                        return min(.999, .55*same+.35+.1*min(inliers.sum()/130,1.)), M
    # Sparse artwork: usable when near-identical, otherwise require human review.
    return max(0., sim - .04), unit


def match_pages(jp, cn):
    candidates = []
    for p, top in coarse(jp, cn):
        a = None
        for rank, (sim,q) in enumerate(top):
            if rank and sim < top[0][0]-.10 and top[0][0] > .82:
                break
            if a is None:
                a = raster(p)
            score, transform = register(a, raster(q), sim)
            if score >= .76:
                candidates.append((float(score), p, q, transform))
    used = set()
    result = {}
    alternatives = {}
    for score,p,q,M in candidates:
        for path in (p,q):
            alternatives.setdefault(path,[]).append(score)
    for score,p,q,M in sorted(candidates, key=lambda x:-x[0]):
        if p in result or q in used:
            continue
        ambiguous = any(sum(s > score-.035 for s in alternatives[path])>1 for path in (p,q))
        result[p] = (q, score, M, ambiguous)
        used.add(q)
    return result


def normalized(data, transform=None):
    rows = []
    for obj in data['regions']:
        s = obj['message'].strip()
        if not s:
            continue
        x,y,w,h = obj['box']
        W,H = data['width'],data['height']
        rect = np.array([[x/W,y/H],[(x+w)/W,(y+h)/H]])
        if transform is not None:
            rect = rect@transform[:,:2].T+transform[:,2]
        x1,y1,x2,y2 = rect.ravel()
        if x2>x1 and y2>y1:
            rows.append((np.array([x1,y1,x2,y2]), h>w*1.35, s, obj['confidence']))
    return rows


def related(a,b,parallel):
    # Connect stacked lines on each side, then connect overlapping original and target regions.
    r,v,*_=a
    t,w,*_=b
    inter = np.minimum(r[2:],t[2:])-np.maximum(r[:2],t[:2])
    lo = np.minimum(r[2:]-r[:2],t[2:]-t[:2])
    if parallel:
        axis = int(not v)
        return (w==v and inter[1-axis] >= lo[1-axis]*.55 and
                -inter[axis] <= min(.021,.6*lo[axis]))
    return bool((inter>0).all() and np.prod(inter) > .12*min(np.prod(r[2:]-r[:2]),np.prod(t[2:]-t[:2])))


def combine(rows):
    vertical = sum(int(r[1]) for r in rows) > len(rows)/2
    rows.sort(key=lambda r:-r[0][0] if vertical else r[0][1])
    boxes = np.stack([r[0] for r in rows])
    return (''.join(r[2] for r in rows), np.r_[boxes[:,:2].min(0),boxes[:,2:].max(0)],
            min(float(r[3]) for r in rows), len(set(r[1] for r in rows))==1)


def filtered(s):
    return ''.join(k for k in unicodedata.normalize('NFKC', s) if k.isalnum())


def pairs(left,right,score,M,ambiguous):
    jp,cn=normalized(left,M),normalized(right)
    allrows = jp+cn
    parents=list(range(len(allrows)))
    def root(k):
        while parents[k]!=k:
            k=parents[k]
        return k
    for i,a in enumerate(allrows):
        for j in range(i):
            if related(a,allrows[j],(i<len(jp))==(j<len(jp))):
                parents[root(j)]=root(i)
    groups={}
    for i,row in enumerate(allrows):
        groups.setdefault(root(i),([],[]))[int(i>=len(jp))].append(row)
    for a,b in groups.values():
        if not a or not b:
            continue
        ja,r,x,u = combine(a)
        zh,t,y,v = combine(b)
        s,z=filtered(ja),filtered(zh)
        if (s==z or not HAN.search(z) or not (HAN.search(s) or KANA.search(s))
                or min(len(s),len(z))<2 or max(len(ja),len(zh))>300):
            continue
        d=np.abs(r[:2]+r[2:]-t[:2]-t[2:])/2
        scale=np.maximum(r[2:]-r[:2],t[2:]-t[:2])
        fit=max(0.,1.-float(np.linalg.norm(d/scale)))
        quality=float(min(1.,score*.26+fit*.30+min(x,y)*.44))
        # Never silently include uncertain OCR, mixed language or complex merges.
        reliable=(not ambiguous and score>=.87 and min(x,y)>=.79 and u and v
                  and fit>.68 and quality>=.84 and KANA.search(s) and not KANA.search(z)
                  and max(len(a),len(b))<=4 and .27<=len(z)/len(s)<=2.2
                  and len(s)>=3 and len(set(s))>=3 and max(d)<.055)
        yield dict(ja=ja,zh=zh,score=round(quality,3),approved=bool(reliable))


def extract(ja_dir,zh_dir):
    ja, zh = Path(ja_dir).resolve(), Path(zh_dir).resolve()
    if ja==zh or ja in zh.parents or zh in ja.parents:
        raise ValueError('请分别选择两个互不包含的原版和汉化文件夹')
    j,c=images(ja),images(zh)
    total=2*len(j)+len(c)
    done=errors=count=approved=pages=0
    def progress(msg):
        emit('progress',done=done,total=total,message=msg)
    jp,cn={},{}
    for files,out,side in [(j,jp,'日文'),(c,cn,'汉化')]:
        for p in files:
            try:
                desc=thumb(p)
                if desc is not None:
                    out[p]=desc
            except (OSError,ValueError,cv2.error):
                errors+=1
            done+=1
            progress(f'分析{side}版 {p.name}')
    progress('按画面和版式配对，校正缩放与裁边')
    mapping=match_pages(jp,cn)
    if mapping:
        from scan import scan
    for p in j:
        if p in mapping:
            q,score,M,ambiguous=mapping[p]
            source=f'{p.name} ↔ {q.name}'
            progress('识别对白 '+source)
            try:
                records=list(pairs(scan(p),scan(q),score,M,ambiguous))
            except Exception as exc:
                errors+=1
                print(f'{source} {exc}',file=sys.stderr,flush=True)
            else:
                pages+=1
                for item in records:
                    emit('pair',**item,source=source)
                    count+=1
                    approved+=int(item['approved'])
        done+=1
        progress(f'已匹配 {pages} 页，提取 {count} 组对白')
    emit('done',pages=pages,unmatched=len(j)-pages,extra=len(c)-pages,
         errors=errors,pairs=count,approved=approved)


if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    try:
        extract(*sys.argv[1:])
    except Exception as exc:
        print(str(exc),file=sys.stderr)
        sys.exit(1)

import json,numpy as np,parselmouth,sys,os
from multiprocessing import Pool
T=dict(Hijaz=[0,110,380,500,700,800,1000],Kurd=[0,100,300,500,700,800,1000],Bayati=[0,145,300,500,700,800,1000],Nahawand=[0,200,300,500,700,800,1000],Rast=[0,200,345,500,700,900,1045],Ajam=[0,200,400,500,700,900,1100],Saba=[0,145,300,400,700,800,1000],Sikah=[0,145,345,500,700,845,1045])
def contour(f):
    s=parselmouth.Sound(f); p=s.to_pitch_ac(time_step=.01,pitch_floor=70,pitch_ceiling=620,very_accurate=False,octave_jump_cost=.6,voicing_threshold=.4)
    h=p.selected_array['frequency']; c=np.where(h>0,1200*np.log2(np.maximum(h,1)/110),np.nan); return c,p.xs()
def holds(c,mn=16,w=32):
    out=[];i=0;n=len(c)
    while i<n:
        if np.isnan(c[i]): i+=1; continue
        j=i;lo=hi=c[i]
        while j+1<n and not np.isnan(c[j+1]) and max(hi,c[j+1])-min(lo,c[j+1])<=2*w: j+=1; lo=min(lo,c[j]);hi=max(hi,c[j])
        if j-i+1>=mn: out.append((i,j+1,float(np.median(c[i:j+1])))); i=j+1
        else: i+=1
    return out
def phr(c):
    v=~np.isnan(c); out=[];st=None;gap=0
    for i,x in enumerate(v):
        if x:
            if st is None: st=i
            last=i;gap=0
        elif st is not None:
            gap+=1
            if gap>40:
                if last-st>80: out.append((st,last+1))
                st=None
    if st is not None and last-st>80: out.append((st,last+1))
    return out
def score(H,F):
    # H [(pitch,weight)] F [(pitch,weight)]
    p=np.array([h[0] for h in H]);w=np.minimum(np.array([h[1] for h in H]),150.);w/=w.sum()
    q=np.array([f[0] for f in F]);v=np.array([f[1] for f in F],float);v/=v.sum(); R={}
    for m,t in T.items():
        t=np.array(t+[1200]);b=(-1,0)
        for k in range(0,1200,10):
            d=np.abs(((p-k)%1200)[:,None]-t).min(1); a=(w*np.exp(-(d/38)**2)).sum()
            e=((q-k+600)%1200)-600; f=(v*np.exp(-(e/45)**2)).sum()
            s=a+.5*f
            if s>b[0]: b=(s,k)
        R[m]=(round(float(b[0]),3),b[1])
    return R
def one(c):
    f=f"/tmp/src/a/{c['id']}.wav"
    try:
        x,_=contour(f); np.save(f"/tmp/src/p/{c['id']}.npy",x); H=holds(x);P=phr(x)
        F=[]
        for a,b in P:
            q=[h for h in H if a<=h[0]<b and h[1]>b-60]
            if q: F.append((q[-1][2],min(q[-1][1]-q[-1][0],150)))
        if len(H)<6 or not F: return dict(c,bad=1)
        R=score([(h[2],h[1]-h[0]) for h in H],F); o=sorted(R,key=lambda m:-R[m][0])
        return dict(c,best=o[0],second=o[1],own=R[c['maqam']],rank=o.index(c['maqam'])+1,margin=round(R[c['maqam']][0]-max(R[m][0] for m in R if m!=c['maqam']),3),phr=len(P),scores=R)
    except Exception as e: return dict(c,bad=str(e))
if __name__=='__main__':
    C=[c for c in json.load(open('cat2.json')) if c['sec']>3]
    with Pool(2) as p: r=p.map(one,C,chunksize=4)
    json.dump(r,open('meas.json','w'),ensure_ascii=False)
    for m in T:
        q=[c for c in r if c['maqam']==m and 'best' in c]; print(m,len(q),'first',sum(c['rank']==1 for c in q),'top2',sum(c['rank']<=2 for c in q))
        for c in sorted(q,key=lambda c:-(c['margin']+c['own'][0]*.3))[:9]: print('  ',c['id'],c['site'][:4],round(c['sec']),'s own',c['own'],'margin',c['margin'],'2nd',c['second'] if c['rank']==1 else c['best'],'|',c['label'][:60])

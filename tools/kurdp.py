import json,numpy as np
from meas import holds,T
from games2 import breaths
from simple import merged
from build_data import fold
from pick import C,who
t=np.array(T['Kurd']+[1200]);out=[]
for i,c in C.items():
    if c['maqam']!='Kurd' or c['rank']>2: continue
    x=np.load(f'p/{i}.npy');k0=c['own'][1]
    for a,b in breaths(i,x):
        L=(b-a)/100
        if not 1.8<=L<=9.5 or a<20 or b/100>c['sec']-.5 or(c['site']=='mazameer' and a<510): continue
        y=x.copy();y[a:b]=fold(x[a:b]);hh=[h for h in holds(y,12,30) if a<=h[0]<b]
        if len(hh)<2: continue
        p=np.array([h[2] for h in hh]);w=np.array([h[1]-h[0] for h in hh],float);w/=w.sum()
        z=max(((float((w*np.exp(-(np.abs(((p-k)%1200)[:,None]-t).min(1)/36)**2)).sum())-abs(k-k0)/600,k) for k in range(k0-60,k0+61,10)))
        k=z[1]+1200*round((np.median(p)-250-z[1])/1200);M=merged(y,a,b,k)
        if len(M)<1: continue
        out.append(dict(id=i,a=a/100,b=b/100,L=round(L,1),lv=[round(h[2]) for h in M],du=[round((h[1]-h[0])/100,2) for h in M],cov=round(sum(h[1]-h[0] for h in M)/(b-a),2),home=float(k),fit=round(z[0],2),who=who(c)))
json.dump(out,open('kurdp.json','w'))
dos=[p for p in out if 'Dos' in p['who']];print(len(out),len(dos))
for p in sorted(dos,key=lambda p:(p['id'],p['a'])):
    if p['fit']>.6 and len(p['lv'])<=8: print(p['id'],p['a'],p['b'],p['lv'],p['du'],p['cov'],p['fit'])
print('others');
n=lambda v,t:abs(v-t)<=45
for p in out:
    if p in dos or p['fit']<.65: continue
    if (len(p['lv'])<=5 and any(n(v,95) for v in p['lv']) and any(n(v,0) for v in p['lv'])): print(p['id'],p['who'],p['a'],p['b'],p['lv'],p['du'],p['cov'],p['fit'])

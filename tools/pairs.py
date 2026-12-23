import json,numpy as np
from games2 import breaths,few
from pick import who,C
o=[]
for i,c in (C.items() if __name__=="__main__" else []):
    w0=who(c)
    if w0 in('KEY','?') or c['rank']>2 or c['own'][0]<1.0: continue
    x=np.load(f'p/{i}.npy');P=breaths(i,x)
    for (a,b),(p,q) in zip(P,P[1:]):
        L=(q-a)/100
        if a<20 or q/100>c['sec']-.5 or L>13 or min(b-a,q-p)<180 or p-b>200: continue
        u,v=x[a:b],x[p:q];u,v=u[~np.isnan(u)],v[~np.isnan(v)]
        if min(len(u),len(v))<120: continue
        d=np.median(v)-np.median(u);hi,lo=(v,u) if d>0 else (u,v);sep=np.percentile(hi,30)-np.percentile(lo,70)
        if not 150<=abs(d)<=1000: continue
        o.append(dict(id=i,m=c['maqam'],who=w0,a=a/100,b=q/100,cut=round((b+p)/200,2),d=round(d),sep=round(sep),L=round(L,1)))
R={}
for s in(1,-1):
    q=[u for u in o if u['d']*s>0];R[s]=few(sorted([u for u in q if u['sep']>90],key=lambda u:-(min(u['sep'],500)-14*u['L']+(60 if 'Dossari' in u['who'] else 0))),16);print(s,len(q),len(R[s]));[print('  ',u['id'],u['who'][:18],u['a'],u['cut'],u['b'],u['d'],u['sep'],u['L']) for u in R[s]]
json.dump({('up' if k>0 else 'down'):v for k,v in R.items()},open('pairs.json','w'),ensure_ascii=False)

import json,numpy as np,soundfile as sf
from meas import holds
from pick import who,C
def breaths(i,x):
    # phrases by loudness: a pause is where the sound falls well below the reciter's level
    y,sr=sf.read(f'a/{i}.wav',dtype='float32');n=sr//100;e=np.sqrt(np.convolve(y[:len(y)//n*n]**2,np.ones(n)/n,'valid')[::n]+1e-10);e=np.convolve(20*np.log10(e),np.ones(5)/5,'same')
    hi=np.percentile(e,85);lo=np.percentile(e,3);th=lo+max(6,(hi-lo)*.42);v=e>th;P=[];st=None;g=0;last=0
    for k,q in enumerate(v):
        if q:
            if st is None:st=k
            last=k;g=0
        elif st is not None:
            g+=1
            if g>32:
                if last-st>90:P.append((max(0,st-5),last+8))
                st=None
    return P
UD=[];HM=[]
if __name__!="__main__": C={}
for i,c in C.items():
    w0=who(c)
    if w0 in('KEY','?') or c['rank']>1 or c['own'][0]<1.0: continue
    x=np.load(f'p/{i}.npy');P=breaths(i,x);H=holds(x,14,34);k=c['own'][1];Q=[[h for h in H if a<=h[0]<b] for a,b in P]
    for (a,b),hh in zip(P,Q):
        L=(b-a)/100
        if a<20 or b/100>c['sec']-.5 or not 1.8<=L<=7 or len(hh)<2: continue
        A=next((h for h in hh if h[1]-h[0]>=20),None);Z=next((h for h in hh[::-1] if h[1]-h[0]>=40),None)
        if not A or not Z or A[0]-a>130 or b-Z[1]>70: continue
        d=Z[2]-A[2]
        if not 180<=abs(d)<=900: continue
        s=[h[2] for h in hh];over=max(0,max(s)-max(A[2],Z[2]))+max(0,min(A[2],Z[2])-min(s))
        if over>260: continue
        UD.append(dict(id=i,m=c['maqam'],who=w0,a=a/100,b=b/100,d=round(d),over=round(over),L=round(L,1),last=(Z[1]-Z[0])/100))
    for j in range(len(P)):
        for n in(1,2,3):
            if j+n>=len(P):break
            a,b=P[j][0],P[j+n][1];L=(b-a)/100
            if not 6<=L<=17 or a<20 or b/100>c['sec']-.5: continue
            z=[h for h in Q[j+n] if h[1]>b-70 and h[1]-h[0]>=55]
            if not z: continue
            z=z[-1];f=lambda p:((p-k+600)%1200)-600
            hs=[h for q in Q[j:j+n+1] for h in q if h is not z];e=f(z[2]);on=sum(h[1]-h[0] for h in hs if abs(f(h[2]))<45)/max(1,sum(h[1]-h[0] for h in hs))
            t='home' if abs(e)<30 else 'away' if 230<abs(e)<=590 else None
            if t and on>=.1: HM.append(dict(id=i,m=c['maqam'],who=w0,a=a/100,b=b/100,t=t,e=round(e),on=round(on,2),L=round(L,1),last=(z[1]-z[0])/100,k=k))
def few(q,n,per=2):
    o=[]
    for r in q:
        if sum(s['id']==r['id'] for s in o)<per and not any(s['id']==r['id'] and s['a']<r['b'] and r['a']<s['b'] for s in o): o.append(r)
    return o[:n]
U={};
for s in(1,-1):
    U[s]=few(sorted([u for u in UD if u['d']*s>0],key=lambda u:u['over']-.3*abs(u['d'])+12*u['L']),16);print('dir',s,len([u for u in UD if u['d']*s>0]),len(U[s]));[print('  ',u['id'],u['who'][:20],u['a'],u['b'],u['d'],'over',u['over'],u['L'],u['last']) for u in U[s]]
for t in('home','away'):
    U[t]=few(sorted([h for h in HM if h['t']==t],key=lambda h:-(min(h['on'],.4)+.12*min(2.5,h['last'])-.01*h['L'])),14);print(t,len([h for h in HM if h['t']==t]));[print('  ',u['id'],u['m'],u['who'][:20],u['a'],u['b'],u['e'],'on',u['on'],u['L'],u['last']) for u in U[t]]
if __name__=="__main__": json.dump({str(k):v for k,v in U.items()},open('games2.json','w'),ensure_ascii=False)

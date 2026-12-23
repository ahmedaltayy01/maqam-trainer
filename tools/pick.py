import json,numpy as np
from meas import holds,T
C={c['id']:c for c in json.load(open('all.json'))}
def phr(x,g):
    v=~np.isnan(x);out=[];st=None;gap=0;last=0
    for i,y in enumerate(v):
        if y:
            if st is None:st=i
            last=i;gap=0
        elif st is not None:
            gap+=1
            if gap>g:
                if last-st>70:out.append((st,last+1))
                st=None
    if st is not None and last-st>70:out.append((st,last+1))
    return out
WHO={'Sa3d_Al-Qamdi':"Sa'd al-Ghamdi",'Mishari_Al-Afasy':'Mishari al-Afasy','Al-3ajmi':'Ahmad al-Ajmi','Hisham':'Hisham Abd al-Bari','Kanakri':'al-Kanakri','Sherzaad':'Sherzad','Faris':'Faris Abbad','Al-Qtami':'Nasser al-Qatami','Al-Mo3aiqli':'Maher al-Muaiqly','3adel':'Adel Rayyan'}
def who(c):
    if c['site']=='yaldosry': return 'Yasser al-Dossari'
    if c['site']=='mazameer': return next((v for k,v in WHO.items() if k in c['label']),c['label'])
    return c['label'].split(' - ')[-1] if ' - ' in c['label'] else ('KEY' if 'مفتاح' in c['label'] else '?')
def go():
    R=[]
    for i,c in C.items():
        if c['rank']>2 or c['own'][0]<1.05: continue
        w0=who(c)
        if w0 in('KEY','?'): continue
        x=np.load(f'p/{i}.npy');P=phr(x,40)
        for g in(28,20,14):
            if np.median([b-a for a,b in P])>900: P=phr(x,g)
        H=holds(x,12,30);k0=c['own'][1]
        for a0 in range(len(P)):
            for b0 in range(a0,min(a0+5,len(P))):
                a,b=P[a0][0],P[b0][1];L=(b-a)/100
                if L>19:break
                if L<7.5 or b/100>c['sec']-.8 or a<30: continue
                hh=[h for h in H if a<=h[0]<b]
                if len(hh)<8: continue
                p=np.array([h[2] for h in hh]);w=np.minimum([h[1]-h[0] for h in hh],100).astype(float);w/=w.sum();z={}
                last=[h for h in hh if h[1]>b-80]
                if not last: continue
                end=last[-1][2]
                for m,t in T.items():
                    t=np.array(t+[1200]);z[m]=max((float((w*np.exp(-(np.abs(((p-k)%1200)[:,None]-t).min(1)/36)**2)).sum()),k) for k in(range(k0-50,k0+51,10) if m==c['maqam'] else range(int(end)-50,int(end)+51,10)))
                fit,k=z[c['maqam']];e=abs((end-k+600)%1200-600)
                if e>50: continue
                mg=fit-max(z[m][0] for m in z if m!=c['maqam']);r=(p-k+80)%1200-80;t=T[c['maqam']]
                d=[float(w[np.abs(r-t[q])<42].sum()) for q in(1,2)]
                R.append(dict(id=i,m=c['maqam'],who=w0,url=c['url'],a=a/100,b=b/100,fit=round(fit,3),mg=round(mg,3),d2=round(d[0],2),d3=round(d[1],2),home=k,sc=mg*1.6+fit*.8+min(d[0],.2)+min(d[1],.2)-.004*abs(L-12)+(.12 if w0=='Yasser al-Dossari' else 0)))
    out={}
    for m in T:
        q=sorted([r for r in R if r['m']==m and r['fit']>.7 and r['d2']>.06 and r['d3']>.06 and r['mg']>(.0 if m in('Kurd','Bayati') else .03)],key=lambda r:-r['sc']);o=[]
        for r in q:
            if any(s['id']==r['id'] and s['a']<r['b'] and r['a']<s['b'] for s in o) or sum(s['id']==r['id'] for s in o)>=2 or sum(s['who']==r['who'] for s in o)>=3: continue
            o.append(r)
            if len(o)>=8: break
        out[m]=o;print(m,len(q),len(o));[print('  ',r['id'],r['who'][:24],r['a'],r['b'],round(r['b']-r['a'],1),r['fit'],r['mg'],r['d2'],r['d3']) for r in o]
    json.dump(out,open('pick.json','w'),ensure_ascii=False)
if __name__=="__main__": go()

import re,html,json,glob,concurrent.futures as cf,subprocess,os
C=[]
M={'hijaz':'Hijaz','bayat':'Bayati','saba':'Saba','nahawand':'Nahawand','rast':'Rast','siga':'Sikah','ajam':'Ajam','kurd':'Kurd'}
for k,m in M.items():
    t=open(f'q_{k}.html',encoding='utf-8',errors='ignore').read()
    for p in re.findall(r'<p[^>]*>(?:(?!</p>).)*?\.mp3(?:(?!</p>).)*</p>',t,re.S):
        u=re.search(r'href="([^"]+\.mp3)"',p); 
        if u: C.append(dict(maqam=m,site='qoranway',url=u[1],label=re.sub(r'\s+',' ',re.sub('<[^>]+>','',html.unescape(p))).strip()))
N={'maqam_alnahawnd':'Nahawand','maqam_alkard':'Kurd','maqam_aleujam':'Ajam','maqam-alsaba':'Saba','maqam_alsayka':'Sikah','maqam_alrist':'Rast','maqam_alhijaz':'Hijaz','maqam_albayat':'Bayati'}
for k,m in N.items():
    t=open(f'm_{k}.html',encoding='utf-8',errors='ignore').read()
    for u in dict.fromkeys(re.findall(r'https?://www\.mazameer\.com/Sounds/[^"\'\s<>()&]+\.mp3',t)):
        s=u.split('/Maqamat/')[1]; C.append(dict(maqam=m,site='mazameer',url=u.replace('http:','https:'),label=s))
def head(c):
    r=subprocess.run(['curl','-sIL','-m','25','-A','Mozilla/5.0','-H','Origin: https://ahmedaltayy01.github.io','-H','Range: bytes=0-9',c['url'].replace(' ','%20')],capture_output=True,text=True,errors='ignore').stdout.lower()
    c['code']=re.findall(r'http/\S+ (\d+)',r)[-1:] ; c['cors']='access-control-allow-origin' in r; g=re.search(r'content-range: bytes 0-9/(\d+)',r) or re.search(r'content-length: (\d+)',r); c['size']=int(g[1]) if g else 0; c['range']='content-range' in r; return c
with cf.ThreadPoolExecutor(8) as x: C=list(x.map(head,C))
json.dump(C,open('cat.json','w'),ensure_ascii=False,indent=0)
import collections
for s in('qoranway','mazameer'):
    for m in M.values():
        q=[c for c in C if c['site']==s and c['maqam']==m]; ok=[c for c in q if c['code'] in(['206'],['200'])]; print(s,m,len(q),'work',len(ok),'cors',sum(c['cors'] for c in ok),'range',sum(c['range'] for c in ok),'MB',round(sum(c['size'] for c in ok)/1e6))
print([c for c in C if c['site']=='qoranway' and c['maqam']=='Hijaz'][:6])

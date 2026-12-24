import json,torch,torchaudio,numpy as np,soundfile as sf,re
from torchaudio.pipelines import MMS_FA as B
U={v['verse_key']:v['text_uthmani'].split() for v in json.load(open('uth.json'))['verses']}
L=[('hold','bay055',0.0,5.1,None,"a'uudhu billahi mina shshaytaani rrajiim"),('slide','nah092',95.3,100.05,('7:55',0,3),"ud'uu rabbakum tadarru'aa"),('down','bay267',5.55,12.6,('1:1',0,4),"bismi llahi rrahmaani rrahiim"),
('hijaz1','hij012',38.5,45.35,('3:8',-3,None),"innaka anta lwahhaab"),('hijaz2','hij022',95.9,104.9,('23:87',-3,None),"qul afalaa tattaquun"),('hijaz3','hij032',81.25,90.6,('4:69',-3,None),"wahasuna ulaa'ika rafiiqaa"),('hijaz4','hij249',34.25,38.45,('10:27',None,None),"maa lahum mina llahi min 'aasim")]
K=[('kurd1','dos634',53.5,58.85,('6:5',0,5),"faqad kadhdhabuu bilhaqqi lammaa jaa'ahum"),('kurd2','dos634',40.05,43.5,('6:3',-3,None),"waya'lamu maa taksibuun"),('kurd3','dos657',96.6,102.9,('11:55',-5,None),"fakiiduunii jamii'an thumma laa tundhiruun"),('kurd4','dos634',24.25,31.95,('6:2',-7,None),"wa'ajalun musamman 'indahu - thumma antum tamtaruun")]
import sys,os
if 'kurd' in sys.argv: L=K
old=json.load(open('words.json')) if os.path.exists('words.json') else {}
m=B.get_model(with_star=False).eval();D=B.get_dict(star=None);out={}
for n,i,a,b,ref,rom in L:
    y,sr=sf.read(f'a/{i}.wav',dtype='float32');y=torch.from_numpy(y[int(a*sr):int(b*sr)]).unsqueeze(0);y=torchaudio.functional.resample(y,sr,16000)
    if ref is None: w='أَعُوذُ بِٱللَّهِ مِنَ ٱلشَّيْطَـٰنِ ٱلرَّجِيمِ'.split()
    else:
        t=U[ref[0]];
        if n=='hijaz4':
            j=next(k for k in range(len(t)) if 'عَاص' in t[k]);w=t[j-5:j+1]
        else: w=t[ref[1]:ref[2]]
        w=[z for z in w if not re.fullmatch('[\u06d6-\u06ed]+',z)]
    W=[z for z in rom.split() if z!='-']
    with torch.inference_mode(): e,_=m(y)
    tok=[[D[c] for c in q if c in D] for q in W];al,s=torchaudio.functional.forced_align(e,torch.tensor([sum(tok,[])]),blank=0);sp=torchaudio.functional.merge_tokens(al[0],s[0].exp());r=y.shape[1]/e.shape[1]/16000;k=0;T=[]
    for q in tok: z=sp[k:k+len(q)];k+=len(q);T.append((round(z[0].start*r,2),round(z[-1].end*r,2),round(float(np.mean([v.score for v in z])),2)))
    print(n,len(w),len(W),w,T,'len',round(b-a,2)); out[n]=dict(id=i,a=a,b=b,ref=ref[0] if ref else None,words=w,t=T)
json.dump({**old,**out},open('words.json','w'),ensure_ascii=False)

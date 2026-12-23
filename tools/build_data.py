import json,subprocess,os,re,numpy as np,soundfile as sf
from pick import C,who
from meas import holds,T
import match_fn as MF
EN={'محمد صديق المنشاوي':'Muhammad Siddiq al-Minshawi','أحمد نعينع':"Ahmad Nu'ayna'",'أبو العينين':"Abu al-Aynayn Shu'aysha'",'أبو العينين شعيشع':"Abu al-Aynayn Shu'aysha'",'عبد الباسط عبد الصمد':'Abd al-Basit Abd al-Samad','محمد الليثي':'Muhammad al-Laythi','الشحات محمد أنور':'al-Shahhat Muhammad Anwar','حمدي الزامل':'Hamdi al-Zamil','محمد رفعت':"Muhammad Rif'at",'سعيد عبد الصمد الزناتي':"Sa'id al-Zanati",'محمد عمران':'Muhammad Imran','محمد بدر حسين':'Muhammad Badr Husayn','عبد الفتاح الطاروطي':'Abd al-Fattah al-Taruti','محمود علي البنا':'Mahmud Ali al-Banna',"al-Kanakri":'al-Kanakri','محمد العربي القباني':'Muhammad al-Arabi al-Qabbani','مصطفى إسماعيل':"Mustafa Isma'il",'Sherzad':'Sherzad'}
S=json.load(open('surahs.json'))
def W(i): w=who(C[i]); return EN.get(w,w)
MQ=dict(Hijaz=[('hij249',56.71,69.78),('hij249',39.04,55.86),('hij253',5.39,20.7),('hij253',89.97,99.14),('dos7',16.39,32.83),('hij032',81.32,90.57),('hij022',95.9,104.86)],
Ajam=[('aja216',90.22,98.99),('aja216',24.77,37.8),('aja217',65.82,73.8),('aja215',22.53,39.82),('aja218',84.33,93.62),('aja220',89.08,99.01),('aja222',46.78,56.09),('aja223',89.68,97.32)],
Nahawand=[('nah200',68.42,83.19),('nah202',69.61,84.17),('nah097',103.22,117.84),('nah097',75.65,92.31),('nah101',16.36,32.51),('nah104',1.09,17.4),('dos610',26.35,40.01),('dos611',87.57,103.16)],
Saba=[('sab228',42.62,58.08),('sab229',67.43,76.99),('sab229',51.48,67.04),('sab070',.3,14.83),('sab080',25.63,39.95),('sab232',29.66,44.31)],
Rast=[('ras245',36.4,52.08),('ras245',80.76,93.66),('ras138',33.45,52.27),('ras247',20.38,27.21),('ras243',86.7,97.58),('ras133',50.32,65.24)],
Sikah=[('sik239',14.96,28.28),('sik239',76.71,93.1),('sik235',5.37,21.62),('sik235',43.96,57.75),('sik161',13.29,22.61),('sik167',30.23,46.62),('sik153',60.48,71.28)],
Bayati=[('bay261',81.16,97.01),('bay259',79.38,95.68),('bay259',28.26,37.7),('bay047',48.95,66.36),('bay053',74.7,90.89),('bay054',81.4,91.96)],
Kurd=[('dos657',49.61,66.98),('dos634',40.16,58.74),('dos698',69.05,80.51),('kur212',15.01,28.24),('kur214',131.45,147.56),('kur194',80.64,96.7)])

def clean(x):
    x=x.copy();n=len(x)
    from numpy.lib.stride_tricks import sliding_window_view as sw
    p=np.pad(x,60,constant_values=np.nan);import warnings;warnings.simplefilter('ignore');m=np.nanmedian(sw(p,121),1);x[np.abs(x-m)>650]=np.nan
    q=np.nanmedian(sw(np.pad(x,3,constant_values=np.nan),7),1);q[np.isnan(x)]=np.nan
    return q
def fold(x):
    g=np.nanmedian(x)
    for d in(1200,-1200): z=np.abs(x-g)>820;w=np.abs(x+d-g)<620;x=np.where(z&w,x+d,x)
    return x
def line(i,a,b,home,step=6):
    x=clean(fold(np.load(f'p/{i}.npy')[int(a*100):int(b*100)].copy()))-home;o=[]
    for k in range(0,len(x),step):
        z=x[k:k+step];o.append(None if np.isnan(z).mean()>.6 else int(round(np.nanmedian(z)/5)*5))
    return o
def octave(i,a,b,k,mode):
    x=np.load(f'p/{i}.npy').copy();x[int(a*100):int(b*100)]=fold(x[int(a*100):int(b*100)]);H=[h for h in holds(x,14,34) if a*100<=h[0]<b*100+5];f=lambda p:((p-k+600)%1200)-600
    near=[(h[2],h[1]-h[0]) for h in H if abs(f(h[2]))<55]
    if mode=='last' and near: v=near[-1][0]
    elif near:
        s={}
        for p,w in near:s[round((p-k)/1200)]=s.get(round((p-k)/1200),0)+w
        v=k+1200*max(s,key=s.get)
    else: v=np.nanmedian(x[int(a*100):int(b*100)])-300
    v=k+1200*round((v-k)/1200);y=x[int(a*100):int(b*100)];g=np.nanpercentile(y,8)-v
    return v+1200*round(g/1200) if g>800 else v
import hashlib
if __name__=='__main__':
    from faster_whisper import WhisperModel
    M=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=2);cache=json.load(open('trc.json')) if os.path.exists('trc.json') else {}
    def ref(i,a,b):
        k=f'{i}-{a}-{b}'
        if k not in cache:
            subprocess.run(['ffmpeg','-v','quiet','-y','-ss',str(max(0,a-.15)),'-to',str(b+.25),'-i',f'a/{i}.wav','-ar','16000','seg.wav']);y,_=sf.read('seg.wav',dtype='float32');s,_=M.transcribe(y,language='ar',beam_size=2,condition_on_previous_text=False);cache[k]=' '.join(q.text.strip() for q in s);json.dump(cache,open('trc.json','w'),ensure_ascii=False)
        r=MF.match(cache[k],C[i]['label'] if C[i]['site']=='qoranway' else '');return r
    urls=[];out=[]
    def u(i):
        z=C[i]['url']
        if z not in urls: urls.append(z)
        return urls.index(z)
    def item(i,a,b,home,**k):
        r=ref(i,a,b) or ([1,6,7] if i=='dos7' else [1,1,1] if i=='bay267' else None);d=dict(u=u(i),who=W(i),at=round(a,2),len=round(b-a+.15,2),ref=r,line=line(i,a,b,home),**k);print(d['who'],i,a,b,r,k);return d
    E=dict(maqam=[],move=[],home=[])
    for m,v in MQ.items():
        for i,a,b in v: E['maqam'].append(item(i,a,b,octave(i,a,b,C[i]['own'][1],'last'),m=m))
    MV=dict(up=[('dos611',49.33,55.68,60.48),('dos645',63.39,69.78,74.37),('dos657',24.77,27.08,34.59),('dos657',96.67,103.33,108.44),('sik239',56.97,62.44,66.65),('sab232',68.28,72.61,78.96),('nah122',1.83,7.68,15.16),('nah117',20.31,25.49,31.43),('nah202',46.0,51.97,59.62),('nah199',69.62,75.19,82.79),('nah204',64.0,68.02,76.83)],
    down=[('dos801',.74,9.62,14.1),('dos698',.7,9.36,13.78),('aja215',40.32,44.6,51.14),('bay268',44.12,49.58,56.25),('sik158',35.7,38.93,44.9),('sik239',62.74,66.83,70.77),('sik239',51.77,56.8,62.14),('aja177',10.81,17.35,23.4),('dos611',56.02,60.69,68.25),('bay047',27.73,30.36,34.71),('ras133',17.19,20.23,28.32)])
    HM=dict(home=[('dos698',30.29,36.69),('dos610',7.75,15.73),('sik239',56.97,70.77),('dos657',.31,14.11),('sik153',3.48,13.5),('sab229',5.3,15.15),('bay267',5.55,12.6),('bay259',28.26,37.7),('sik161',13.29,22.61)],
    away=[('bay260',43.79,54.39),('sik239',56.97,66.65),('sik239',43.66,56.64),('dos657',9.59,20.53),('dos634',24.32,33.7),('sab229',10.62,25.32),('dos610',11.23,26.06),('ras245',12.64,28.38)])
    for s,v in MV.items():
        for i,a,c0,b in v:
            x=np.load(f"p/{i}.npy");p,q=np.nanmedian(x[int(a*100):int(c0*100)]),np.nanmedian(x[int(c0*100):int(b*100)]);assert (q>p)==(s=='up'),(i,a)
            E['move'].append(item(i,a,b,float(p),ans=s,cut=round(c0-a,2),size=int(abs(q-p))))
    for t,v in HM.items():
        for i,a,b in v: E['home'].append(item(i,a,b,octave(i,a,b,C[i]['own'][1],'most' if t=='away' else 'last'),ans=t))
    json.dump(dict(urls=urls,**E),open('ear.json','w'),ensure_ascii=False);print({k:len(v) for k,v in E.items()},len(urls),os.path.getsize('ear.json'))

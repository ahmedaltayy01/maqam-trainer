import json,numpy as np
from build_data import clean,fold,W
from meas import holds
from pick import C
w=json.load(open('words.json'))
INFO=dict(hold=('lab','Hold one level','Keep the sound level through the whole phrase.','A\'udhu billah',None),
 slide=('lab','Rise, then hold','Climb once, then stay up there.','al-A\'raf 55',None),
 down=('lab','Come down to home','Start high, then land gently and stay.','the basmala',None),
 hijaz1=('hijaz','The small step','Hijaz begins by barely leaving home, then coming back.','Al Imran 8',80),
 hijaz2=('hijaz','The leap','A small step, then the wide jump that makes it Hijaz.','al-Mu\'minun 87',None),
 hijaz3=('hijaz','All the way up','Home, up to the top step, and down again.','al-Nisa 69',None),
 hijaz4=('hijaz','Return home','From the top, down through the leap and the small step.','Yunus 27',None),
 kurd1=('kurd','Walk down to home','Two calm steps down, and the last one is the close step that leans on home.','al-An\'am 5',80),
 kurd2=('kurd','Stop just above home','Jump to the top, come down, and rest on the close step without going home.','al-An\'am 3',80),
 kurd3=('kurd','Up, then all the way home','A small climb first, then down past every step to home.','Hud 55',None),
 kurd4=('kurd','Rise from below','Come up from under home, stay on the close step, then lean back onto home.','al-An\'am 2',80))
homes=dict(hold=None,slide=None,down=None)
P={(p['id'],p['a']):p for p in json.load(open('kurdp.json'))+json.load(open('phr2.json'))}
HK=dict(hold=('bay055',0.0),slide=('nah092',95.35),down=('bay267',5.67),hijaz1=('hij012',38.59),hijaz2=('hij022',96.14),hijaz3=('hij032',81.32),hijaz4=('hij249',34.33),kurd1=('dos634',53.58),kurd2=('dos634',40.16),kurd3=('dos657',96.67),kurd4=('dos634',24.32))
def nm(c,mode):
    if mode=='lab': return 'home' if abs(c)<70 else 'the top' if c>250 else 'the way up' if c>0 else 'the low part'
    if mode=='kurd': return min([(-400,'the lowest part'),(-200,'the step below home'),(0,'home'),(95,'the close step'),(300,'the second step'),(500,'the top step'),(720,'the high part')],key=lambda n:abs(n[0]-c))[1]
    return min([(-190,'the step below home'),(0,'home'),(110,'the small step'),(380,'the leap'),(490,'the top step'),(700,'the high part')],key=lambda n:abs(n[0]-c))[1]
L=[]
for k,(mode,title,hint,src,least) in INFO.items():
    q=w[k];home=P[HK[k]]['home']+(300 if k=='slide' else 0)   # the slide is heard from the level he starts on
    a,b=q['a'],q['b'];x=clean(fold(np.load(f"p/{q['id']}.npy")[int(a*100):int(b*100)].copy()))-home
    ok=np.where(~np.isnan(x))[0];s,e=ok[0]/100,ok[-1]/100;s=max(0,s-.06);at=a+s
    e=min(e,s+4.66) if k=='hold' else e;g=np.arange(s,e+.001,.04);ln=np.interp(g,ok/100,x[ok]);H=[]
    q5=np.pad(ln,3,'edge');ln=np.array([np.median(q5[i:i+7]) if abs(ln[i]-np.median(q5[i:i+7]))>120 else ln[i] for i in range(len(ln))])   # single stray readings
    if mode=='kurd':   # a dip or jump shorter than about a third of a second is a consonant closing, not a step of the melody
        q9=np.pad(ln,6,'edge');md=np.array([np.median(q9[i:i+13]) for i in range(len(ln))]);gd=np.abs(ln-md)<85;gd[0]=gd[-1]=True;ln=np.interp(np.arange(len(ln)),np.where(gd)[0],ln[gd])
    for h in holds(x,16,34):
        if h[0]/100<e-.1: H.append([h[0]/100,h[1]/100,h[2]])
    if k=='hold': gd=np.abs(ln)<90;ln=np.interp(np.arange(len(ln)),np.where(gd)[0],ln[gd])   # the dips where he closes a consonant are not melody
    if k=='hijaz4': z=int(np.argmax(ln[:14]));ln[:z]=ln[z]
    else:   # the voice sliding into its first sound is not part of the melody
        z=int(max(0,H[0][0]-s)/.04)+1
        if z*.04<.4: ln[:z]=ln[z]
    for h in H: h[1]=min(h[1],e)
    m=[]
    for h in H:
        if m and abs(m[-1][2]-h[2])<40 and h[0]-m[-1][1]<.25: z=m[-1];t0,t1=z[1]-z[0],h[1]-h[0];z[2]=(z[2]*t0+h[2]*t1)/(t0+t1);z[1]=h[1]
        else: m.append(list(h))
    m=[[h[0]-s,h[1]-s,h[2]] for h in m]
    T=[max(0,t[0]-s) for t in q['t']];word=lambda t:max([i for i,z in enumerate(T) if t>=z-.05] or [0])
    d=dict(id=k,mode=mode,title=title,hint=hint,who=W(q['id']),src=src,audio=C[q['id']]['url'],home=round(110*2**(home/1200),1),at=round(at,2),words=[[z,round(t,2)] for z,t in zip(q['words'],T)],line=[int(round(v)) for v in ln],holds=[{'from':round(max(0,h[0]),2),'to':round(h[1],2),'c':int(round(h[2])),'name':nm(h[2],mode),'word':word((h[0]+h[1])/2)} for h in m])
    if least:d['least']=least
    L.append(d);print(k,at,round(e-s,2),d['home'],T)
js="""// The voice exercises: short, complete phrases by real reciters, chosen because each one makes a single clear movement.
// Measurements only (word times, and the pitch line every 0.04 seconds relative to that reciter's home, never shown to the
// learner). The audio is not stored here; the page plays it from the site that publishes it. Text: Quran.com Uthmani script.
// The first phrase is the isti'adha, which is not an ayah.
(function (root) {
  const LESSONS = [
%s
  ];
  if (typeof module !== 'undefined') module.exports = LESSONS; else root.LESSONS = LESSONS;
})(this);
"""%',\n'.join('    '+json.dumps(d,ensure_ascii=False,separators=(',',':')) for d in L)
open('/home/claude/maqam-trainer/data.js','w').write(js);print(len(js))

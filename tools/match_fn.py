import json,re,difflib,collections
I=json.load(open('iml.json'))['verses'];S=json.load(open('surahs.json')) if __import__('os').path.exists('surahs.json') else []
def n(s):
    s=re.sub('[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]','',s);s=re.sub('[إأآٱ]','ا',s).replace('ى','ي').replace('ة','ه').replace('ؤ','و').replace('ئ','ي').replace('ء','');return re.sub('[^\u0621-\u064a ]','',s)
W=[];K=[]
for v in I:
    for w in n(v['text_imlaei']).split():W.append(w);K.append(v['verse_key'])
idx=collections.defaultdict(list)
for i,w in enumerate(W): idx[w[:3]].append(i)
def match(txt,label=''):
    q=n(txt).split()
    if len(q)<2:return None
    want=None
    if ' - ' in label:
        l=n(label.split(' - ')[0]).replace('ال','',1).strip()
        want=[s['id'] for s in S if n(s['name_arabic']).replace('ال','',1).strip()==l or n(s['name_arabic'])==n(label.split(' - ')[0]).strip()]
    def run(ok):
        c=collections.Counter()
        for a,w in enumerate(q):
            for i in idx.get(w[:3],[]):
                if ok(K[min(max(0,i),len(K)-1)]): c[(i-a)//3]+=1.0/(1+len(idx[w[:3]])/200)
        best=(0,0,0);Q=''.join(q)
        for b,_ in c.most_common(60):
            for st in range(max(0,b*3-3),b*3+6):
                for L in range(max(1,len(q)-3),len(q)+5):
                    z=difflib.SequenceMatcher(None,Q,''.join(W[st:st+L]),autojunk=False)
                    if z.real_quick_ratio()<best[0] or z.quick_ratio()<best[0]:continue
                    x=z.ratio()
                    if x>best[0]:best=(x,st,L)
        return best
    if want:
        b=run(lambda k:int(k.split(':')[0]) in want)
        if b[0]>.6:return f(b)
    b=run(lambda k:True);return f(b) if b[0]>=.82 else None
def f(b):
    a,z=K[b[1]],K[min(len(K)-1,b[1]+b[2]-1)];s,x=a.split(':');t,y=z.split(':');return [int(s),int(x),int(y) if s==t else int(x)]

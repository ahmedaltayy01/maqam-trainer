import json,re
E=json.load(open('ear.json'));S={c['id']:c['name_simple'] for c in json.load(open('surahs.json'))}
FIX={"Ali 'Imran":"Al 'Imran",'al-Fatihah':'al-Fatiha','al-Baqarah':'al-Baqara',"al-Ma'idah":"al-Ma'ida",'al-Tawbah':'al-Tawba','al-Anbya':'al-Anbiya',"al-Waqi'ah":"al-Waqi'a",'al-Ghashiyah':'al-Ghashiya','al-Humazah':'al-Humaza'}
def nm(x):
    x=re.sub(r"^A[ndrstz]h?-",'al-',re.sub(r'^Al-','al-',re.sub(r"^A(sh|dh|th)-",'al-',x)));return FIX.get(x,x)
UR=E['urls']
def one(d,i,k):
    o=dict(id=f"{k[0]}{i+1}",u=d['u'],who=d['who'],at=d['at'],len=d['len'])
    if d['ref']: a,x,y=d['ref'];o['src']=nm(S[a])+' '+(str(x) if x==y else f'{x} to {y}')
    for q in('m','ans','cut','size'):
        if q in d:o[q]=d[q]
    o['line']=d['line'];return o
old=open('/home/claude/maqam-trainer/ear_data.js').read();head=old[:old.index('    urls: ')]
js=head+'    urls: '+json.dumps(UR)+',\n'+',\n'.join('    %s: [\n%s\n    ]'%(k,',\n'.join('      '+json.dumps(one(d,i,k),ensure_ascii=False,separators=(',',':')) for i,d in enumerate(E[k]))) for k in('maqam','move','home'))+"\n  };\n  if (typeof module !== 'undefined') module.exports = EAR; else root.EAR = EAR;\n})(this);\n"
open('/home/claude/maqam-trainer/ear_data.js','w').write(js);print(len(js))

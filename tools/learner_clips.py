# a real vowel, re-pitched to follow each step lesson the way a decent beginner would: lower, slower, a bit small, a bit shaky, sliding between steps
import parselmouth,numpy as np,json,subprocess
from parselmouth.praat import call
x=np.fromfile('/tmp/rec/h7.raw',dtype='<f4').astype(float); SR=48000
L=json.loads(subprocess.run(['node','-e','const C=require("/home/claude/maqam-trainer/coach.js"),L=require("/home/claude/maqam-trainer/data.js");console.log(JSON.stringify(L.map(l=>({id:l.id,d:C.duration(l),c:Array.from({length:Math.ceil(C.duration(l)/.02)+1},(_,i)=>C.heightAt(l,i*.02))}))))'],capture_output=True,text=True).stdout)
rng=np.random.default_rng(4)
def make(l,out,size=.82,key=125,slow=1.2,wob=14,bad=False):
    need=l['d']*slow; seg=x[int(2.8*SR):int(4.3*SR)]; q=int(.05*SR); w=np.linspace(0,1,q); z=seg.copy()
    while len(z)<need*SR/2.0: z=np.concatenate([z[:-q],z[-q:]*(1-w)+seg[:q]*w,seg[q:]])
    a,b=0,len(z)/SR; s=parselmouth.Sound(z,SR); m=call(s,'To Manipulation',.01,75,500); st=need/(b-a)
    d=call('Create DurationTier','d',0,b-a); call(d,'Add point',0,min(st,20)); call([m,d],'Replace duration tier')
    pt=call(m,'Extract pitch tier'); call(pt,'Remove points between',0,b-a); n=0; ts=np.arange(0,b-a,.01/st*2)
    k=np.array(l['c']); k=np.convolve(np.pad(k,8,'edge'),np.ones(9)/9,'same')[8:-8]
    for t in ts:
        u=t*st; n=.96*n+rng.normal(0,2.2); c=np.interp(u/slow,np.arange(len(k))*.02,k)*(size if not bad else 0.1)+wob*np.sin(2*np.pi*4.6*u)+n
        if u<.12: c-=120*(1-u/.12)
        call(pt,'Add point',float(t),float(key*2**(c/1200)))
    call([m,pt],'Replace pitch tier'); r=call(m,'Get resynthesis (overlap-add)').values[0]; r=r/np.abs(r).max()*.5; e=np.ones(len(r)); q=int(.06*SR); e[:q]=np.linspace(0,1,q); e[-q:]=np.linspace(1,0,q); (r*e).astype('<f4').tofile(out)
for l in L: make(l,f"/tmp/S_{l['id']}.raw"); make(l,f"/tmp/B_{l['id']}.raw",bad=True); print(l['id'],l['d'])

# al-Fatiha screen. The "learner" is a synthetic voice that follows the measured line of ayah 2, lower and slower, with a leap that is too small.
# RECITER=path to a local copy of the recitation, used only for this test and never stored in the repository.
import subprocess, os, sys, json
from playwright.sync_api import sync_playwright
subprocess.run(['node','-e','''
const fs=require("fs"),C=require("./coach.js"),F=require("./fatiha.js"),SR=48000,H=120,p=F.pieces[0],home=4.5,gap=7.5,slow=1.15,dur=C.duration(p)*slow,N=Math.floor((home+gap+dur+3)*SR),b=Buffer.alloc(44+N*2);let ph=0;
for(let i=0;i<N;i++){const t=i/SR;let c=null;if(t<home)c=0;else if(t>=home+gap&&t<home+gap+dur){const u=C.heightAt(p,(t-home-gap)/slow);c=180+(u>200?u-130:u);}let v=0;if(c!==null){ph+=6.283185*H*2**(c/1200)/SR;for(let h=1;h<16;h++)v+=Math.sin(ph*h)/h;}b.writeInt16LE(Math.round(v*3000+(Math.random()-.5)*60),44+i*2);}
b.write("RIFF",0);b.writeUInt32LE(36+N*2,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(SR,24);b.writeUInt32LE(SR*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(N*2,40);fs.writeFileSync("/tmp/fat.wav",b);'''],check=True)
rec=os.environ.get('RECITER')
def audio(route):
    if not rec: return route.abort()
    d=open(rec,'rb').read(); h=route.request.headers.get('range')
    if h:
        a,_,z=h.replace('bytes=','').partition('-'); a=int(a or 0); z=int(z) if z else len(d)-1
        return route.fulfill(status=206,body=d[a:z+1],headers={'content-type':'audio/mpeg','accept-ranges':'bytes','content-range':f'bytes {a}-{z}/{len(d)}'})
    route.fulfill(status=200,body=d,headers={'content-type':'audio/mpeg','accept-ranges':'bytes'})
from lead import lead; lead('/tmp/fat.wav')
with sync_playwright() as p:
    br=p.chromium.launch(channel=None,args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/tmp/fat.wav'])
    for name,w,h in [('phone',390,844),('pc',1280,800)]:
        g=br.new_context(viewport={'width':w,'height':h},device_scale_factor=1.5,permissions=['microphone']).new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q))); g.route('**/media.altilawat.com/**',audio)
        g.goto('file:///home/claude/maqam-trainer/index.html'); g.click('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=20000)
        g.click('[data-mode=fatiha]'); g.click('#listen'); g.wait_for_timeout(2600); g.screenshot(path=f'/tmp/f-{name}-listen.png'); print(name,'heading',g.inner_text('#head'),'| lit',g.evaluate("[...document.querySelectorAll('#ayah .on')].map(s=>s.textContent)"))
        g.wait_for_function("document.getElementById('head').textContent.startsWith('Now recite')||document.getElementById('head').textContent.startsWith('The recitation')",timeout=15000)
        if g.inner_text('#head').startswith('The rec'): g.wait_for_timeout(4500)
        g.click('#turn'); g.wait_for_function('__trainer.result',timeout=30000); g.wait_for_timeout(500); g.screenshot(path=f'/tmp/f-{name}-coach.png'); print(json.dumps(g.evaluate('__trainer.result'),ensure_ascii=False)[:420]); print('errors',e,'sideways',g.evaluate('document.documentElement.scrollWidth>innerWidth'))
    br.close()

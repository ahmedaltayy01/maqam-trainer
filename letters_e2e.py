# aa faa aa qaa seen, spoken by a quiet made up voice, through the real page.
import numpy as np, wave
from playwright.sync_api import sync_playwright
rng=np.random.default_rng(3); SR=48000; N=int(11.2*SR); T=np.arange(N)/SR
voiced=[(0,4.6),(5.3,6.1),(6.5,7.3),(7.45,8.3),(8.8,9.6)]; airy=[(6.1,6.5),(8.3,8.8),(9.6,10.4)]
env=lambda segs:np.convolve(sum(((T>=a)&(T<b)).astype(float) for a,b in segs),np.ones(960)/960,'same')
c=np.where(T<5.3,0,np.where(T<7.4,200,350)); ph=np.cumsum(2*np.pi*120*2**(c/1200)/SR)
v=sum(np.sin(ph*h)/h for h in range(1,20))*env(voiced)*0.006
n=rng.standard_normal(N+1); hiss=np.diff(n)*env(airy)*0.0012; room=rng.standard_normal(N)*0.00006
x=v+hiss+room
w=wave.open('/tmp/let.wav','wb'); w.setparams((1,2,SR,0,'NONE','')); w.writeframes((x*32767).clip(-32000,32000).astype('<i2').tobytes()); w.close()
from lead import lead; lead('/tmp/let.wav')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/tmp/let.wav%noloop'])
    g=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,permissions=['microphone']).new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q)))
    g.goto('file:///home/claude/maqam-trainer/index.html'); g.click('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=20000)
    seen=set()
    for _ in range(74): seen.add(g.inner_text('#live')); g.wait_for_timeout(90)
    g.screenshot(path='/tmp/let.png',clip={'x':0,'y':140,'width':390,'height':520}); print('words',seen,'errors',e); b.close()

# The rising voice that made the line jump, played through the real page.
import numpy as np, wave
from playwright.sync_api import sync_playwright
SR=48000; steps=[0,270,480,750,1030,1400]; T=np.arange(int(10.8*SR))/SR; c=np.zeros(len(T)); v=np.ones(len(T)); thin=np.zeros(len(T),bool); rough=thin.copy()
for i,s in enumerate(steps):
    a=5+i*0.9; m=T>=a; prev=steps[i-1] if i else 0; c[m]=prev+(s-prev)*np.clip((T[m]-a)/0.07,0,1); w=(T>=a)&(T<a+0.09)
    if i%2: thin|=w
    elif i: rough|=w
v[T>10.4]=0
ph=np.cumsum(2*np.pi*110*2**(c/1200)/SR); x=sum(np.sin(ph*h)/h*np.where(thin&(h%2==1),0.12,1) for h in range(1,17)); x*=np.where(rough,1+0.75*np.sin(ph/2),1)*v
x+= (np.random.rand(len(T))-0.5)*0.4
w=wave.open('/tmp/scale.wav','wb'); w.setparams((1,2,SR,0,'NONE','')); w.writeframes((x*5000).clip(-32000,32000).astype('<i2').tobytes()); w.close()
from lead import lead; lead('/tmp/scale.wav')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/tmp/scale.wav%noloop'])
    g=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,permissions=['microphone']).new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q)))
    g.goto('file:///home/claude/maqam-trainer/index.html'); g.click('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=20000); g.wait_for_timeout(7000); g.screenshot(path='/tmp/scale.png'); print('errors',e); b.close()

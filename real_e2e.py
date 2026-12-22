# A real human recitation as the microphone, with room noise: fan hum, uneven hiss, and clicks. VOICE=path to a 48k mono float file (never stored here).
import numpy as np, wave, os, json, sys
from playwright.sync_api import sync_playwright
SR=48000; rng=np.random.default_rng(5); v=np.fromfile(os.environ['VOICE'],dtype='<f4'); v=v/np.abs(v).max()
clip=v[int(.0*SR):int(4.6*SR)]; hum=v[int(3.0*SR):int(4.4*SR)]; hum=np.tile(np.r_[hum,hum[::-1]],3)[:int(5*SR)]
GAP=9; EARLY=[hum*.9,np.zeros(int(1.2*SR))] if os.environ.get('EARLY') else [np.zeros(int(2.5*SR))]
x=np.concatenate(EARLY+[hum*.9,np.zeros(GAP*SR),clip,np.zeros(6*SR)])*float(os.environ.get('GAIN','.08'))
T=np.arange(len(x))/SR; noise=float(os.environ.get('NOISE','.0008'))
fan=np.sin(2*np.pi*100*T)+.6*np.sin(2*np.pi*200*T)+.3*np.sin(2*np.pi*300*T); w=rng.standard_normal(len(x)); k=np.arange(0,T[-1]+1,.4); slow=np.interp(T,k,rng.uniform(.5,3,len(k)))
x=x+noise*(fan*.6+w*slow); f=wave.open('/tmp/real.wav','wb'); f.setparams((1,2,SR,0,'NONE','')); f.writeframes((x*32767).clip(-32000,32000).astype('<i2').tobytes()); f.close()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/tmp/real.wav'])
    g=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1.5,permissions=['microphone']).new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q))); g.route('**/media.altilawat.com/**',lambda r:r.abort())
    g.goto('file:///home/claude/maqam-trainer/index.html'); g.click('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=25000); print('home',round(g.evaluate('__trainer.store.home'),1))
    g.wait_for_timeout(4500); words=[]
    for _ in range(20): words.append(g.inner_text('#live')); g.wait_for_timeout(80)
    print('label while nobody speaks:',{k:words.count(k) for k in set(words)}); g.screenshot(path='/tmp/real-quiet.png')
    g.click('[data-mode=fatiha]'); g.click('#turn')
    try: g.wait_for_function('__trainer.result',timeout=25000)
    except Exception: print('NEVER FINISHED')
    g.wait_for_timeout(300); g.screenshot(path='/tmp/real-coach.png'); r=g.evaluate('__trainer.result'); print(json.dumps({k:r.get(k) for k in ['ok','head','score','errs','seconds','shake','facts']},ensure_ascii=False) if r else None,'errors',e); b.close()

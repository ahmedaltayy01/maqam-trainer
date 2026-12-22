# Full audit: every lesson and button, in Chrome's and Safari's engines, with a real voice and room noise as the microphone.
# CLIPS = folder with the voice clips (48k mono float .raw), RECITER = local copy of the recitation. Neither is stored here.
import os, sys, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
CLIPS=os.environ['CLIPS']; REC=os.environ.get('RECITER'); PORT=int(os.environ.get('PORT','8124')); SHOT=os.environ.get('SHOTS','/tmp/audit')
os.makedirs(SHOT,exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
    def translate_path(s,p):
        p=p.split('?')[0]; return os.path.join(CLIPS,p[7:]) if p.startswith('/clips/') else super().translate_path(p)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',PORT),functools.partial(H,directory=os.path.dirname(os.path.abspath(__file__)))); threading.Thread(target=srv.serve_forever,daemon=True).start()
MOCK='''(()=>{const M=window.MediaDevices?MediaDevices.prototype:(navigator.mediaDevices||(Object.defineProperty(navigator,'mediaDevices',{value:{}}),navigator.mediaDevices));
M.getUserMedia=async()=>{const c=window.__c=new (window.AudioContext||webkitAudioContext)({sampleRate:48000});await c.resume();const d=window.__d=c.createMediaStreamDestination(),n=c.createBuffer(1,96000,48000),x=n.getChannelData(0);for(let i=0;i<96000;i++)x[i]=NOISE*((Math.random()-.5)*2+Math.sin(i*2*Math.PI*100/48000)*.6);const s=window.__n=c.createBufferSource();s.buffer=n;s.loop=true;s.connect(d);s.start();window.__mics=(window.__mics||0)+1;return d.stream;};
window.__play=async(name)=>{const b=await(await fetch('/clips/'+name)).arrayBuffer(),f=new Float32Array(b),u=__c.createBuffer(1,f.length,48000);u.copyToChannel?u.copyToChannel(f,0):u.getChannelData(0).set(f);const s=window.__s=__c.createBufferSource(),g=__c.createGain();g.gain.value=GAIN;s.buffer=u;s.connect(g);g.connect(__d);s.start();return f.length/48000;};})()'''.replace('NOISE',os.environ.get('NOISE','0.0006')).replace('GAIN',os.environ.get('GAIN','0.15'))
def audio(route):
    if not REC: return route.abort()
    d=open(REC,'rb').read(); h=route.request.headers.get('range')
    if h:
        a,_,z=h.replace('bytes=','').partition('-'); a=int(a or 0); z=int(z) if z else len(d)-1
        return route.fulfill(status=206,body=d[a:z+1],headers={'content-type':'audio/mpeg','accept-ranges':'bytes','content-range':f'bytes {a}-{z}/{len(d)}'})
    route.fulfill(status=200,body=d,headers={'content-type':'audio/mpeg','accept-ranges':'bytes'})
bad=[]
def check(ok,m):
    if not ok: bad.append(m)
    print(('  ok   ' if ok else '  FAIL ')+m)
def run(engine,name,w,h,touch):
    print('==',name); b=engine.launch(args=['--autoplay-policy=no-user-gesture-required'] if name.startswith('Chrome') else [])
    x=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if touch else 1,has_touch=touch); g=x.new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q))); g.add_init_script(MOCK); g.route('**/media.altilawat.com/**',audio)
    if os.environ.get('SLOW') and name.startswith(('Chrome','Desktop')): x.new_cdp_session(g).send('Emulation.setCPUThrottlingRate',{'rate':int(os.environ['SLOW'])})
    U=f'http://127.0.0.1:{PORT}/index.html'; g.goto(U); g.click('#findHome'); g.wait_for_timeout(1500); g.evaluate("__play('S_hold.raw')"); g.wait_for_selector('#app:not([hidden])',timeout=15000)
    check(abs(g.evaluate('__trainer.store.home')-125)<4,'finds home from a real hum: %.0f'%g.evaluate('__trainer.store.home')); g.wait_for_timeout(2500)
    words=[g.inner_text('#live')]
    for _ in range(15): words.append(g.inner_text('#live')); g.wait_for_timeout(70)
    check(set(words)=={'Quiet'},'chart stays blank when nobody speaks '+str(set(words)))
    if name=='Chrome phone': g.evaluate("__play('S_hijaz3.raw')"); g.wait_for_timeout(5200); g.screenshot(path=f'{SHOT}/free.png'); g.wait_for_timeout(2500)
    def attempt(clip):
        g.click('#turn'); g.wait_for_timeout(500); d=g.evaluate(f"__play('{clip}')"); (clip in('S_hijaz3.raw','L_rough.raw')) and (g.wait_for_timeout(2900 if clip[0]=='L' else 3600),g.screenshot(path=f'{SHOT}/turn-{clip[0]}.png')); g.wait_for_function("__trainer.busy===''",timeout=int(d*1000)+9000); g.wait_for_timeout(250); return g.evaluate('__trainer.result&&{ok:__trainer.result.ok,passed:__trainer.result.passed,score:__trainer.result.score,head:__trainer.result.head,moves:__trainer.result.moves}')
    for mode in ['lab','hijaz']:
        g.click(f'[data-mode={mode}]'); n=g.locator('#lessons button').count()
        for i in range(1 if mode=='lab' else 0,n):
            g.locator('#lessons button').nth(i).click(); t=g.inner_text('#title'); ident={'Hold home steady':'hold','Slide up, then hold':'slide','Come down to home':'down','The small step':'hijaz1','The leap':'hijaz2','All the way up':'hijaz3','Return home':'hijaz4'}[t]
            g.click('#listen'); g.wait_for_timeout(700); li=g.evaluate('__trainer.busy'); 
            if ident=='hijaz3' and name=='Chrome phone': g.wait_for_timeout(1500); g.screenshot(path=f'{SHOT}/listen.png')
            r=attempt(f'S_{ident}.raw'); check(li=='listen' and r and r['ok'] and r['passed'],f'{t}: fair try passes, {r and r["score"]}, {r and r["head"]}')
            g.screenshot(path=f'{SHOT}/{name.split()[0]}-{ident}.png')
            if ident in('hijaz2','slide'): r=attempt(f'B_{ident}.raw'); check(r and r['ok'] and not r['passed'],f'{t}: flat try is sent back, {r and r["score"]}, {r and r["head"]}'); g.screenshot(path=f'{SHOT}/{name.split()[0]}-{ident}-flat.png')
    g.click('[data-mode=fatiha]'); g.click('#listen'); g.wait_for_function("document.querySelector('#ayah .on')",timeout=8000); check(True,'al-Dossari plays and the words light up'); g.wait_for_timeout(1800); g.screenshot(path=f'{SHOT}/{name.split()[0]}-reciter.png')
    g.wait_for_function("document.getElementById('head').textContent.startsWith('Now recite')",timeout=15000); check(True,'he stops at the end of the ayah')
    for c,want in [('L_same.raw',True),('L_lowslow.raw',True),('L_rough.raw',True),('L_flat.raw',False),('L_upside.raw',False)]:
        r=attempt(c); check(r and r['ok'] and r['passed']==want,f'ayah 2 {c[2:-4]}: {r and r["score"]}, {r and r["head"]}'); g.screenshot(path=f'{SHOT}/{name.split()[0]}-{c[:-4]}.png')
    g.click('#slow'); g.click('#listen'); g.wait_for_timeout(900); check(g.evaluate('__trainer.busy')=='listen','Slower works'); g.click('#hide'); check(g.inner_text('#hide')=='Show line','Hide line works'); g.click('#slow')
    r=attempt('L_same.raw'); check(r['passed'],'works with the line hidden'); g.click('#hide')
    if g.evaluate("typeof MediaRecorder")!='undefined': check(not g.evaluate("document.getElementById('replay').disabled"),'Hear my last try is ready'); g.click('#replay')
    for i in range(1,8): g.locator('#lessons button').nth(i).click(); g.click('#listen'); g.wait_for_timeout(500); assert g.evaluate('__trainer.busy')=='listen',i
    check(True,'all eight pieces of al-Fatiha start')
    g.click('#turn'); g.wait_for_timeout(300); g.click('#turn'); g.wait_for_timeout(200); check('could not hear' in g.inner_text('#head'),'a silent turn is explained')
    m=g.evaluate('__mics'); g.evaluate("__n.stop()"); g.wait_for_timeout(2500); check(g.evaluate('__mics')>m,'a dead microphone is restarted'); r=attempt('L_same.raw'); g.locator('#lessons button').nth(0).click(); r=attempt('L_same.raw'); check(r['ok'] and r['passed'],'and it still works afterwards')
    n=g.evaluate('__trainer.store.log.length'); g.reload(); check(g.inner_text('#startTitle')=='Welcome back' and g.evaluate('__trainer.store.log.length')==n,f'progress is kept after reopening, {n} tries'); g.click('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=6000)
    check(not g.evaluate('document.documentElement.scrollWidth>innerWidth'),'nothing runs off the side'); check(not e,'no errors in the page '+str(e[:3])); b.close()
with sync_playwright() as p:
    only=os.environ.get('ONLY','')
    if only in('','c'): run(p.chromium,'Chrome phone',390,844,True)
    if only in('','s'): run(p.webkit,'Safari phone',393,852,True)
    if only in('','d'): run(p.chromium,'Desktop',1280,800,False)
print('AUDIT:', 'ALL PASS' if not bad else f'{len(bad)} FAILED: '+'; '.join(bad)); sys.exit(bool(bad))

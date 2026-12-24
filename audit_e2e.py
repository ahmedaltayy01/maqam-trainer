# Full audit: every lesson and button, in Chrome's and Safari's engines, with a real voice and room noise as the microphone.
# CLIPS = folder with the voice clips (48k mono float .raw), MAP = json of recitation address to local copy. Neither is stored here.
import os, sys, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
CLIPS=os.environ['CLIPS']; MAP=json.load(open(os.environ['MAP'])); PORT=int(os.environ.get('PORT','8124')); SHOT=os.environ.get('SHOTS','/tmp/audit')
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
    if BLOCK or route.request.url not in MAP: return route.abort()
    d=open(MAP[route.request.url],'rb').read(); h=route.request.headers.get('range')
    if h:
        a,_,z=h.replace('bytes=','').partition('-'); a=int(a or 0); z=int(z) if z else len(d)-1
        return route.fulfill(status=206,body=d[a:z+1],headers={'content-type':'audio/mpeg','accept-ranges':'bytes','content-range':f'bytes {a}-{z}/{len(d)}'})
    route.fulfill(status=200,body=d,headers={'content-type':'audio/mpeg','accept-ranges':'bytes'})
bad=[]; BLOCK=[]
def check(ok,m):
    if not ok: bad.append(m)
    print(('  ok   ' if ok else '  FAIL ')+m)
def run(engine,name,w,h,touch):
    print('==',name); b=engine.launch(args=['--autoplay-policy=no-user-gesture-required'] if name.startswith('Chrome') else [])
    x=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if touch else 1,has_touch=touch); g=x.new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q))); g.add_init_script(MOCK); g.route('**/*.mp3',audio)
    if os.environ.get('SLOW') and name.startswith(('Chrome','Desktop')): x.new_cdp_session(g).send('Emulation.setCPUThrottlingRate',{'rate':int(os.environ['SLOW'])})
    U=f'http://127.0.0.1:{PORT}/index.html'; g.goto(U); g.click('#findHome'); g.wait_for_timeout(1500); g.evaluate("__play('S_hold.raw')"); g.wait_for_selector('#app:not([hidden])',timeout=15000)
    check(abs(g.evaluate('__trainer.store.home')-125)<4,'finds home from a real hum: %.0f'%g.evaluate('__trainer.store.home')); g.wait_for_timeout(300)
    check(g.is_visible('#today') and g.evaluate("__trainer.store.plan.steps.map(s=>s.id).join(' ')")=='move hold hijaz1 fatiha1 which' and g.locator('#parts li').count()==5,'opens on the plan for today'); check(g.evaluate("__d.stream.getTracks().every(t=>t.readyState==='ended')"),'the microphone is off on Today'); g.screenshot(path=f'{SHOT}/{name.split()[0]}-today.png')
    m1=g.evaluate('__mics'); g.click('[data-mode=lab]'); g.wait_for_function(f'__mics>{m1}',timeout=6000); g.wait_for_timeout(4500)
    words=[g.inner_text('#live')]
    for _ in range(15): words.append(g.inner_text('#live')); g.wait_for_timeout(70)
    check(set(words)=={'Quiet'},'chart stays blank when nobody speaks '+str(set(words)))
    if name=='Chrome phone': g.evaluate("__play('S_hijaz3.raw')"); g.wait_for_timeout(5200); g.screenshot(path=f'{SHOT}/free.png'); g.wait_for_timeout(2500)
    def attempt(clip):
        g.click('#turn'); g.wait_for_timeout(500); d=g.evaluate(f"__play('{clip}')"); (clip in('S_hijaz3.raw','L_rough.raw')) and (g.wait_for_timeout(2900 if clip[0]=='L' else 3600),g.screenshot(path=f'{SHOT}/turn-{clip[0]}.png')); g.wait_for_function("__trainer.busy===''",timeout=int(d*1000)+9000); g.wait_for_timeout(250); return g.evaluate('__trainer.result&&{ok:__trainer.result.ok,passed:__trainer.result.passed,score:__trainer.result.score,head:__trainer.result.head,moves:__trainer.result.moves}')
    for mode in ['lab','Hijaz','Kurd']:
        g.click('[data-mode=lab]') if mode=='lab' else (g.click('[data-mode=maqam]'),g.click(f'#maqams >> text="{mode}"')); n=g.locator('#lessons button').count()
        for i in range(1 if mode=='lab' else 0,n):
            g.locator('#lessons button').nth(i).click(); t=g.inner_text('#title'); ident={'Hold one level':'hold','Rise, then hold':'slide','Come down to home':'down','The small step':'hijaz1','The leap':'hijaz2','All the way up':'hijaz3','Return home':'hijaz4','Walk down to home':'kurd1','Stop just above home':'kurd2','Up, then all the way home':'kurd3','Rise from below':'kurd4'}[t]
            if touch: check(g.evaluate("(()=>{const r=document.getElementById('turn').getBoundingClientRect();return r.top>0&&r.bottom<=innerHeight})()"),f'{t}: Your turn is in reach without scrolling')
            g.click('#listen'); g.wait_for_function("Reciter.time()>0.8",timeout=15000); li=g.evaluate("[__trainer.busy,!!document.querySelector('#ayah .on')]"); clear=lambda i:g.evaluate("i=>document.getElementById(i).getBoundingClientRect().bottom<=document.getElementById('controls').getBoundingClientRect().top",i); seen=not touch or clear('chart')
            if ident=='hijaz4': g.wait_for_timeout(1500); g.screenshot(path=f'{SHOT}/{name.split()[0]}-listen.png'); g.wait_for_function("document.getElementById('head').textContent.startsWith('Now recite')",timeout=15000)
            r=attempt(f'S_{ident}.raw'); check(li==['listen',True] and r and r['ok'] and r['passed'],f'{t}: plays, fair try passes, {r and r["score"]}, {r and r["head"]}')
            g.wait_for_timeout(500); check(seen and (not touch or clear('body')),f'{t}: line and advice are not behind the buttons'); g.screenshot(path=f'{SHOT}/{name.split()[0]}-{ident}.png')
            if ident in('hijaz2','slide','kurd1','kurd4'): r=attempt(f'B_{ident}.raw'); check(r and r['ok'] and not r['passed'],f'{t}: flat try is sent back, {r and r["score"]}, {r and r["head"]}'); g.screenshot(path=f'{SHOT}/{name.split()[0]}-{ident}-flat.png')
    # Ear training
    m0=g.evaluate('__mics'); g.click('[data-mode=ear]'); g.wait_for_timeout(300); check(g.evaluate("__d.stream.getTracks().every(t=>t.readyState==='ended')"),'the microphone is off on the ear pages')
    def go(sel='#earControls .primary'):
        g.click(sel); g.wait_for_function("['asking','meeting'].includes(Ear.now.state)",timeout=15000)
    for k,game in enumerate(['move','home']):
        g.locator('#lessons button').nth(k).click(); go(); g.wait_for_function('Reciter.time()>0.5'); seen=[]
        for z in range(4):
            q=g.evaluate("({a:Ear.now.q.ans,id:Ear.now.q.id,other:Ear.now.options.map(o=>o[0]).find(o=>o!==Ear.now.q.ans)})"); seen.append(q['id']); g.click(f"[data-answer={q['a'] if z%2==0 else q['other']}]"); h=g.inner_text('#earHead')
            check(h.startswith('Right' if z%2==0 else 'Not this time') and g.locator('#earAnswers .yes').count()==1 and g.locator('#earAnswers .no').count()==z%2,f'{game}: {h}')
            if z==1: g.click('#earControls button:nth-child(2)'); g.wait_for_function("Ear.now.state==='answered'&&Reciter.time()>0.5",timeout=15000)
            if z<3: go()
        check(len(set(seen))==4,f'{game}: no repeats')
    g.locator('#lessons button').nth(2).click()
    for m in g.evaluate('Ear.ORDER'): g.click(f'#earAnswers >> text="{m}"'); g.wait_for_function(f"Ear.now.state==='meeting'&&Ear.now.shown.m==='{m}'&&Reciter.time()>0.3",timeout=15000)
    w=[]
    for _ in range(3): g.click('#earAnswers >> text="Hijaz"'); g.wait_for_function("Ear.now.state==='meeting'&&Reciter.time()>0.2",timeout=15000); w.append(g.evaluate('Ear.now.shown.who'))
    check(len(set(w))>1,'all eight maqamat play, and pressing again changes the reciter'); g.wait_for_timeout(2500); g.screenshot(path=f'{SHOT}/{name.split()[0]}-meet.png')
    g.locator('#lessons button').nth(3).click(); go(); a1=g.inner_text('#earHead'); go(); a2=g.inner_text('#earHead'); check([a1,a2]==['This is Hijaz','This is Ajam'],'the first two maqamat are introduced by name'); go()
    q=g.evaluate("({m:Ear.now.q.m,other:Ear.now.options.map(o=>o[0]).find(o=>o!==Ear.now.q.m)})"); g.click(f"[data-answer={q['other']}]"); check(g.inner_text('#earHead')==f"This is {q['m']}, not {q['other']}",'a wrong answer is named: '+g.inner_text('#earHead')); g.screenshot(path=f'{SHOT}/{name.split()[0]}-which.png')
    g.click(f'#earControls >> text="Hear {q["other"]}"'); g.wait_for_function(f"Ear.now.shown.m==='{q['other']}'&&Ear.now.state==='answered'&&Reciter.time()>0.3",timeout=15000); check(True,'the two can be compared')
    for z in range(12):
        go()
        if g.evaluate("Ear.now.state")=='meeting': break
        g.click(f"[data-answer={g.evaluate('Ear.now.q.m')}]")
    check(g.inner_text('#earHead')=='This is Saba' and g.evaluate('__trainer.store.earLevel')==3,f'a third maqam joins after enough right answers ({z})'); go(); check(g.evaluate('Ear.now.options.length')==3,'and is then one of the answers')
    BLOCK.append(1); g.click('#earControls >> text="Skip"'); g.wait_for_function("document.getElementById('earHead').textContent.includes('did not load')||Ear.now.state==='asking'",timeout=20000); lost=g.inner_text('#earHead'); BLOCK.clear(); 
    if 'did not' in lost: g.click('#earControls >> text="Skip"'); g.wait_for_function("Ear.now.state==='asking'",timeout=20000)
    check(True,'a recitation that does not load: '+lost)
    check(g.evaluate('__trainer.store.ear.length')>=16,'answers are saved')
    g.click('[data-mode=fatiha]'); g.locator('#lessons button').nth(0).click(); g.wait_for_function(f'__mics>{m0}',timeout=5000); check(True,'the microphone comes back for the voice'); g.click('#listen'); g.wait_for_function("document.querySelector('#ayah .on')",timeout=8000); check(True,'al-Dossari plays and the words light up'); g.wait_for_timeout(1800); g.screenshot(path=f'{SHOT}/{name.split()[0]}-reciter.png')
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
    n=g.evaluate('__trainer.store.log.length'); g.reload(); g.click('#earFirst'); g.wait_for_timeout(200); check(g.is_visible('#ear') and g.evaluate('__trainer.store.ear.length')>=16,'the ear pages open without a microphone, with the answers kept'); g.reload(); check(g.inner_text('#startTitle')=='Welcome back' and g.evaluate('__trainer.store.log.length')==n,f'progress is kept after reopening, {n} tries'); g.click('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=6000)
    # The plan, picked up where the free practice left it: four of five answers, one of two holds, one of three small steps
    part=lambda: g.inner_text('#partName')+', '+g.inner_text('#partCount')
    check([x.split('\n')[-1] for x in g.locator('#parts li').all_inner_texts()]==['4 of 5','1 of 2','1 of 3','Done','Done'] and g.inner_text('#todayGo')=='Continue','free practice counts towards the plan: '+str([x.split('\n')[-1] for x in g.locator('#parts li').all_inner_texts()])); g.screenshot(path=f'{SHOT}/{name.split()[0]}-today2.png')
    g.click('#todayGo'); p1=part(); go(); g.wait_for_function('Reciter.time()>0.3'); g.click('#earAnswers button:first-child'); check(p1=='Part 1 of 5, 4 of 5 answers' and part()=='Part 1 of 5 done, 5 of 5 answers' and g.inner_text('#partNext')=='Next part' and not g.is_visible('#lessons'),'the bar leads through the parts: '+part())
    m2=g.evaluate('window.__mics||0'); g.click('#partNext'); g.wait_for_function(f'(window.__mics||0)>{m2}',timeout=6000); check(part()=='Part 2 of 5, 1 of 2 tries' and g.inner_text('#title')=='Hold one level','then on to the voice'); g.wait_for_timeout(500); r=attempt('S_hold.raw'); check(r and r['passed'] and part()=='Part 2 of 5 done, 2 of 2 tries','a try is counted'); g.screenshot(path=f'{SHOT}/{name.split()[0]}-part.png')
    g.click('#partNext'); p3=part(); g.click('#partNext'); check(p3=='Part 3 of 5, 1 of 3 tries' and g.inner_text('#todayTitle')=='Done for today' and not g.is_visible('#part'),'skipping the last open part ends the plan: '+g.inner_text('#todayHint')); g.screenshot(path=f'{SHOT}/{name.split()[0]}-done.png')
    g.click('#todayGo'); check(g.inner_text('#partName')=='Part 1 of 5','another round starts'); g.click('[data-mode=maqam]'); check(not g.is_visible('#part') and g.is_visible('#lessons'),'leaving the plan brings the menus back')
    g.evaluate("(()=>{const k='maqam-trainer-v1',s=JSON.parse(localStorage.getItem(k));s.plan.day='2020-01-01';localStorage.setItem(k,JSON.stringify(s))})()"); g.reload(); g.click('#findHome'); g.wait_for_timeout(300); check(g.locator('#parts .done').count()==0 and g.inner_text('#todayGo')=='Start','a new day brings a new plan')
    check(not g.evaluate('document.documentElement.scrollWidth>innerWidth'),'nothing runs off the side'); check(not e,'no errors in the page '+str(e[:3])); b.close()
with sync_playwright() as p:
    only=os.environ.get('ONLY','')
    if only in('','c'): run(p.chromium,'Chrome phone',390,664,True)
    if only in('','s'): run(p.webkit,'Safari phone',393,659,True)
    if only in('','d'): run(p.chromium,'Desktop',1280,800,False)
print('AUDIT:', 'ALL PASS' if not bad else f'{len(bad)} FAILED: '+'; '.join(bad)); sys.exit(bool(bad))

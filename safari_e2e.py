# The page in WebKit, the engine Safari uses. Its test build has no fake microphone, so a made up voice stands in for one.
import os,json
from playwright.sync_api import sync_playwright
MOCK='''if(!navigator.mediaDevices)Object.defineProperty(navigator,'mediaDevices',{value:{}});
(window.MediaDevices?MediaDevices.prototype:navigator.mediaDevices).getUserMedia=async()=>{const c=window.__c||(window.__c=new (window.AudioContext||webkitAudioContext)());await c.resume();const o=c.createOscillator(),g=c.createGain(),d=c.createMediaStreamDestination();o.type='sawtooth';o.frequency.value=130;g.gain.setValueAtTime(window.__mics?.05:0,c.currentTime);g.gain.setValueAtTime(.05,c.currentTime+2);o.connect(g);g.connect(d);o.start();window.__o=o;window.__g=g;window.__mics=(window.__mics||0)+1;return d.stream;};'''
with sync_playwright() as p:
    b=p.webkit.launch(); g=b.new_context(viewport={'width':393,'height':852},device_scale_factor=2,is_mobile=True,has_touch=True).new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q))); g.on('console',lambda m:m.type=='error' and e.append(m.text)); g.add_init_script(MOCK)
    g.route('**/media.altilawat.com/**',lambda r:r.abort())
    g.goto('http://127.0.0.1:8123/index.html'); g.tap('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=20000); print('home',g.evaluate('__trainer.store.home'))
    g.tap('[data-mode=hijaz]'); g.tap('#turn'); g.wait_for_timeout(2500); g.evaluate("__g.gain.cancelScheduledValues(0);__g.gain.value=0"); g.wait_for_function('__trainer.result',timeout=15000); print(json.dumps(g.evaluate('__trainer.result'))[:120],'replay',g.evaluate("!document.getElementById('replay').disabled"))
    # leaving for another app: the system pauses sound and ends the microphone
    g.evaluate("(async()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))})()"); g.wait_for_timeout(300)
    g.tap('[data-mode=fatiha]'); g.tap('#listen'); g.wait_for_timeout(1500); print('listen',g.inner_text('#head')); g.screenshot(path='/tmp/safari.png')
    g.reload(); print('returning',g.inner_text('#startTitle')); g.tap('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=5000)
    print('errors',e,'sideways',g.evaluate('document.documentElement.scrollWidth>innerWidth')); b.close()

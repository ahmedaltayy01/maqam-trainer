# Runs the real page in Chrome with a made up singer as the microphone.
import subprocess, sys, json
from playwright.sync_api import sync_playwright
subprocess.run(['node', '-e', '''
const fs=require("fs"),C=require("./coach.js"),L=require("./data.js"),SR=48000,H=130,l=L.find(x=>x.id==="hijaz2");
const dur=C.duration(l),gap=1.5,home=4.5,N=Math.floor((home+gap+dur+gap)*SR),b=Buffer.alloc(44+N*2);let ph=0;
for(let i=0;i<N;i++){const t=i/SR;let c=null;if(t<home)c=0;else if(t>=home+gap&&t<home+gap+dur){const u=C.heightAt(l,t-home-gap);c=u>110?110+(u-110)*0.55:u;}
 let v=0;if(c!==null){ph+=2*Math.PI*H*2**(c/1200)/SR;for(let h=1;h<15;h++)v+=Math.sin(ph*h)/h;}b.writeInt16LE(Math.max(-32000,Math.min(32000,v*6000+(Math.random()-.5)*300)),44+i*2);}
b.write("RIFF",0);b.writeUInt32LE(36+N*2,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(SR,24);b.writeUInt32LE(SR*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(N*2,40);fs.writeFileSync("/tmp/mic.wav",b);
'''], check=True)
target = sys.argv[1]
from lead import lead; lead('/tmp/mic.wav')
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=/tmp/mic.wav', '--autoplay-policy=no-user-gesture-required'])
    for name, w, h in [('phone', 390, 844), ('pc', 1280, 800)]:
        pg = br.new_context(viewport={'width': w, 'height': h}, permissions=['microphone']).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(target); pg.click('#findHome'); pg.wait_for_selector('#app:not([hidden])', timeout=15000)
        home = pg.evaluate('__trainer.store.home'); pg.wait_for_timeout(300)
        pg.screenshot(path=f'/tmp/{name}-free.png')
        pg.click('[data-mode=hijaz]'); pg.click('#lessons button:nth-child(2)')
        # wait for the hum to end so the attempt starts at the melody
        pg.wait_for_function("document.getElementById('live').textContent==='Quiet'", timeout=20000)
        pg.click('#turn'); pg.wait_for_function('__trainer.result', timeout=20000); pg.wait_for_timeout(400)
        print(name, 'home', round(home, 1), json.dumps(pg.evaluate('__trainer.result'))); print('errors', errs, 'saved', pg.evaluate('__trainer.store.log.length'), 'sideways scroll', pg.evaluate('document.documentElement.scrollWidth>innerWidth'))
        print('replay ready', pg.evaluate("!document.getElementById('replay').disabled"))
        pg.screenshot(path=f'/tmp/{name}-coach.png')
        pg.click('#listen'); pg.wait_for_timeout(1500); pg.screenshot(path=f'/tmp/{name}-listen.png')
    br.close()

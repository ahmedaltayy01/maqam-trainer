# A quiet, raspy voice holding sounds, played through the real page, plus the sample recorder.
import subprocess
from playwright.sync_api import sync_playwright
subprocess.run(['node','-e','''
const fs=require("fs"),SR=48000,N=16*SR,b=Buffer.alloc(44+N*2);let ph=0,k=0,j=1,a=1;
for(let i=0;i<N;i++){const t=i/SR,on=t<4.5||(t>5&&t<8)||(t>8.5&&t<11.5)||t>12,hz=t<8?120:t<12?160:140;ph+=hz*j/SR;if(ph>=1){ph--;k++;j=1+.03*(Math.random()-.5);a=1+.3*(Math.random()-.5);}
let v=0;if(on)for(let h=1;h<20;h++)v+=Math.sin(6.2832*ph*h)/h*(k%2?.6:1)*a;b.writeInt16LE(Math.round((v+(Math.random()-.5)*(on?1.2:.1))*70),44+i*2);}
b.write("RIFF",0);b.writeUInt32LE(36+N*2,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(SR,24);b.writeUInt32LE(SR*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(N*2,40);fs.writeFileSync("/tmp/hold.wav",b);'''],check=True)
from lead import lead; lead('/tmp/hold.wav')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/tmp/hold.wav'])
    g=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,permissions=['microphone'],accept_downloads=True).new_page(); e=[]; g.on('pageerror',lambda q:e.append(str(q)))
    g.goto('file:///home/claude/maqam-trainer/index.html'); g.click('#findHome'); g.wait_for_selector('#app:not([hidden])',timeout=20000); g.wait_for_timeout(8200); g.screenshot(path='/tmp/hold.png')
    g.evaluate("navigator.canShare=undefined"); g.click('#sample'); g.wait_for_function("document.getElementById('sample').textContent.startsWith('Save')",timeout=20000)
    with g.expect_download() as d: g.click('#sample')
    d.value.save_as('/tmp/'+d.value.suggested_filename); print(d.value.suggested_filename,'errors',e); b.close()

# Makes one file that opens straight from a PC, for testing before the site is online.
import re
h=open('index.html').read()
h=re.sub(r'<link rel="manifest"[^>]*>\n','',h)
h=re.sub(r'<link rel="stylesheet" href="style.css[^>]*>',lambda m:'<style>\n'+open('style.css').read()+'</style>',h)
h=re.sub(r'<script src="(\w+\.js)\?v=\d+"></script>',lambda m:'<script>\n'+open(m[1]).read()+'</script>',h)
open('../maqam-trainer-hijaz.html','w').write(h)

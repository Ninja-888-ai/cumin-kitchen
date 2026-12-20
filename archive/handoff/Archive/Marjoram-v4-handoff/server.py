"""Loopback-only recipe reader and static preview, Python 3.9+."""
import os
import http.client,ipaddress,json,socket,ssl,re,sys,webbrowser
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from html.parser import HTMLParser
from html import unescape
from urllib.parse import urlsplit,urljoin
from pathlib import Path
ROOT=Path(__file__).parent
class Scripts(HTMLParser):
 def __init__(self):
  super().__init__();self.on=False;self.blocks=[]
 def handle_starttag(self,t,a):
  if t=='script' and 'ld+json' in str(dict(a).get('type')).lower(): self.on=True
 def handle_endtag(self,t):
  if t=='script':self.on=False
 def handle_data(self,d):
  if self.on:self.blocks.append(d)
def many(x):return x if isinstance(x,list) else [x]
def lines(x):
 for v in many(x):
  if isinstance(v,str):yield text(v)
  elif isinstance(v,dict):yield from lines(v.get('itemListElement') or v.get('text') or v.get('name'))
def text(x):return unescape(re.sub('<[^>]+>','',str(x or ''))).strip()
def find(x):
 if isinstance(x,dict):
  if any(str(t).split('/')[-1]=='Recipe' for t in many(x.get('@type'))):yield x
  x=list(x.values())
 if isinstance(x,list):
  for item in x:yield from find(item)
def extract(html,url):
 parser=Scripts();parser.feed(html)
 for block in parser.blocks:
  try:obj=json.loads(block)
  except ValueError:continue
  for r in find(obj):
   if not r.get('recipeIngredient'):continue
   duration=r.get('totalTime') or r.get('cookTime') or r.get('prepTime')
   m=re.fullmatch(r'PT(?:(\d+)H)?(?:(\d+)M)?',str(duration))
   y=text(many(r.get('recipeYield') or [''])[0])
   image=many(r.get('image') or [''])[0]
   if isinstance(image,dict):image=image.get('url')
   return dict(name=text(r.get('name')),source=url,yieldText=y,servings=int(re.match(r'^\d+',y)[0]) if re.fullmatch(r'\d+(?: servings?)?',y,re.I) else None,minutes=int(m[1] or 0)*60+int(m[2] or 0) if m else None,ingredients=list(lines(r['recipeIngredient'])),steps='\n'.join(lines(r.get('recipeInstructions'))),tags=', '.join(lines(r.get('recipeCategory'))),image=urljoin(url,str(image)) if image else '')
 raise ValueError('No readable Recipe markup. Paste ingredients and steps manually.')
def fetch(url):
 for _ in range(5):
  u=urlsplit(url)
  if u.scheme not in ('http','https') or not u.hostname or u.username is not None or u.port not in (None,443 if u.scheme=='https' else 80):raise ValueError('Use a public HTTP or HTTPS recipe link.')
  port=u.port or (443 if u.scheme=='https' else 80)
  ip=socket.getaddrinfo(u.hostname,port,type=socket.SOCK_STREAM)[0][4][0]
  a=ipaddress.ip_address(ip)
  if not a.is_global or a.is_multicast or a.is_reserved:raise ValueError('Only public sites can be read.')
  c=(http.client.HTTPSConnection if u.scheme=='https' else http.client.HTTPConnection)(u.hostname,port,timeout=10)
  c._create_connection=lambda addr,*args,**kw:socket.create_connection((ip,port),timeout=10)
  proxy=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
  if proxy and u.scheme=='https':
   dest=urlsplit(proxy)
   if dest.scheme!='http' or not dest.hostname:raise ValueError('Unsupported HTTPS proxy.')
   c=http.client.HTTPSConnection(dest.hostname,dest.port or 80,timeout=10)
   c.set_tunnel(u.hostname,443)
  try:
   c.request('GET',(u.path or '/')+('?' + u.query if u.query else ''),headers={'User-Agent':'MarjoramRecipeReader/1.0','Accept':'text/html'})
   res=c.getresponse()
   if res.status in (301,302,303,307,308):
    url=urljoin(url,res.getheader('Location'));continue
   if res.status!=200:raise ValueError('The site returned HTTP '+str(res.status))
   raw=res.read(4000001)
   if len(raw)>4000000:raise ValueError('Page too large.')
   return extract(raw.decode('utf8','replace'),url)
  finally:c.close()
 raise ValueError('Too many redirects.')
class Handler(BaseHTTPRequestHandler):
 def valid(self):
  host=self.headers.get('Host')
  return host in ('localhost:8765','127.0.0.1:8765') and self.headers.get('Origin','http://'+host)=='http://'+host
 def do_GET(self):
  path=self.path.split('?')[0]
  if path=='/':path='/index.html'
  if not self.valid() or not re.fullmatch(r'/(index.html|app.js|foods.js|style.css|photos/\d+.jpg)',path) or not (ROOT/path[1:]).is_file():return self.send_error(404)
  self.reply((ROOT/path[1:]).read_bytes(),{'html':'text/html','css':'text/css','js':'application/javascript','jpg':'image/jpeg'}[path.split('.')[-1]])
 def reply(self,b,t):
  self.send_response(200);self.send_header('Content-Type',t);self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
 def do_POST(self):
  if not self.valid() or self.path!='/import' or self.headers.get('Content-Type')!='application/json':return self.send_error(403)
  try:d=fetch(json.loads(self.rfile.read(min(8192,max(0,int(self.headers['Content-Length'])))))['url'])
  except Exception as e:d={'error':str(e) if type(e)==ValueError else 'Could not read this site. Check the link or paste the recipe.'}
  self.reply(json.dumps(d).encode(),'application/json')
if __name__=='__main__':
 server=ThreadingHTTPServer(('127.0.0.1',8765),Handler)
 print('http://127.0.0.1:8765',flush=True)
 if '--open' in sys.argv:webbrowser.open('http://127.0.0.1:8765')
 server.serve_forever()


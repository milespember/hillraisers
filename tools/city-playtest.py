"""Exercise a fresh production build and retain logs and frames outside the project."""
import http.server, os, subprocess, sys, tempfile, threading
from pathlib import Path
from functools import partial
root=Path(__file__).resolve().parents[1]
cases=('city-drive','environment','scenery','clearance','courses','hills','hill-ride','parkway','crew-map','opening','night','impact','road-guide','gate-fit','backout','wheelie')
selected=sys.argv[1:] or list(cases)
available=cases+('previews','radio','music-start','devices','map-ui','patrols','survival','pursuit-live','menus','titles','flyover','trick','crew-offers','crew-life','intercom','banter','drive-ui','escape','crew-sideshow','helmet','meetup','ring-ride','series-ride','bridge','crew-recovery','formation')
if not set(selected)<=set(available): raise SystemExit('Valid tests: '+', '.join(available))
build=Path(os.environ.get('BAY_BUILD',root/'dist')).resolve()
if not (build/'index.html').exists(): raise SystemExit('Build first')
out=Path(tempfile.mkdtemp(prefix='hill-raisers-check-'))
print('Screenshots and logs:',out,flush=True)
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map={'.js':'text/javascript','.bin':'application/octet-stream','.woff2':'font/woff2'}
    def log_message(self,*args): pass
class Preview(http.server.ThreadingHTTPServer):
    request_queue_size=128
    def handle_error(self,*args):
        if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionResetError)):
            super().handle_error(*args)
with Preview(('127.0.0.1',0),partial(Handler,directory=str(build))) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    env=dict(os.environ,GAME_URL='http://127.0.0.1:%d/'%server.server_port)
    env.pop('BASELINE',None)
    failures=[]
    for case in selected:
        file=out/(case+'.log')
        print('Running',case,flush=True)
        with file.open('w') as log:
            rc=subprocess.call(['node',root/(case+'-test.cjs')],cwd=out,env=env,stdout=log,stderr=subprocess.STDOUT)
        if not file.stat().st_size: rc=1
        if rc: failures.append(case)
        print(case,'FAILED' if rc else 'OK',file.read_text()[-650:],flush=True)
    server.shutdown()
    if failures: raise SystemExit('Failed: '+', '.join(failures))

"""Serve only the compiled game on this Mac. No build tools or internet required."""
import functools
import http.server
import os
from pathlib import Path
import sys
import subprocess
import webbrowser
import http.client

ROOT = Path(__file__).resolve().parent / 'Game'
HOST = '127.0.0.1'
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js':'text/javascript', '.bin':'application/octet-stream', '.woff2':'font/woff2', '.webp':'image/webp'}
    def log_message(self, *args):
        pass
    def end_headers(self):
        self.send_header('X-Hill-Raisers', 'SF-1')
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def list_directory(self, path):
        self.send_error(404)
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
            super().handle_error(request, client_address)
def launch(url):
    print('Hill Raisers SF    '+url, flush=True)
    if '--no-open' in sys.argv:
        return
    if sys.platform == 'darwin' and Path('/Applications/Google Chrome.app').exists():
        if subprocess.run(['open','-a','Google Chrome',url]).returncode == 0:
            return
    webbrowser.open(url)
def main():
    if not (ROOT / 'index.html').exists():
        raise SystemExit('Keep the launcher and the Game folder together.')
    for port in range(8642,8653):
        url = f'http://{HOST}:{port}/'
        try:
            httpd = Server((HOST,port), functools.partial(Handler,directory=str(ROOT)))
        except OSError:
            conn = http.client.HTTPConnection(HOST, port, timeout=.6)
            try:
                conn.request('HEAD','/')
                if conn.getresponse().getheader('X-Hill-Raisers') == 'SF-1':
                    launch(url)
                    return
            except (OSError,http.client.HTTPException):
                pass
            finally:
                conn.close()
            continue
        with httpd:
            launch(url)
            print('Leave this window open while riding. Press Control-C here to stop.', flush=True)
            try:
                httpd.serve_forever()
            except KeyboardInterrupt:
                pass
        return
    raise SystemExit('All local game ports are busy.')
if __name__=='__main__':
    main()

#!/usr/bin/env python3
"""Local preview server for PUPIL that never lets the browser reuse stale files.

`python3 -m http.server` sends no caching headers, so browsers keep old JavaScript
modules after files change (old and new code then mix). This server marks every
response `no-store`, so a normal reload always shows the current site.

Usage: python3 serve.py [port]      (default 5173) -> http://localhost:5173
"""
import http.server, os, sys

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Expires', '0')
        super().end_headers()

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print(f'PUPIL → http://localhost:{port}  (no-cache)')
    http.server.ThreadingHTTPServer(('', port), NoCacheHandler).serve_forever()

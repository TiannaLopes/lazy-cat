#!/usr/bin/env python3
"""Local dev server for Lazy Fat Cat. Serves the web/ folder at http://localhost:8080."""

import functools
import http.server
import os
import socketserver

PORT = int(os.environ.get("PORT", "8080"))
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")

Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
socketserver.TCPServer.allow_reuse_address = True

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    print(f"Serving Lazy Fat Cat at http://localhost:{PORT}")
    httpd.serve_forever()

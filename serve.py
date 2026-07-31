#!/usr/bin/env python3
"""Simple local dev server for Lazy Cat."""

import http.server
import socketserver

PORT = 8080

Handler = http.server.SimpleHTTPRequestHandler

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    print(f"Serving Lazy Cat at http://localhost:{PORT}")
    httpd.serve_forever()

#!/usr/bin/env python3
"""Tiny local dev server for learning-tracker.

Usage:
    py serve.py            # http://localhost:8767/

Defaults to port 8767. Set LT_PORT env to override.
"""

import http.server
import os
import socketserver
import sys
import webbrowser
from pathlib import Path


def main() -> None:
    port = int(os.environ.get("LT_PORT", "8767"))
    root = Path(__file__).parent.resolve()
    os.chdir(root)

    handler = http.server.SimpleHTTPRequestHandler
    handler.extensions_map.update({
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".svg": "image/svg+xml",
        ".json": "application/json",
    })

    class Quiet(handler):
        def log_message(self, fmt, *args):
            sys.stderr.write("[serve] " + fmt % args + "\n")

    with socketserver.TCPServer(("", port), Quiet) as httpd:
        url = f"http://localhost:{port}/app/index.html"
        print(f"Learning Tracker dev server: {url}")
        print("Press Ctrl+C to stop.")
        try:
            webbrowser.open(url)
        except Exception:
            pass
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nbye.")


if __name__ == "__main__":
    main()

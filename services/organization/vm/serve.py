#!/usr/bin/env python3
"""Serves a folder over HTTPS on localhost, as an organization's web server would."""
import functools
import ssl
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

folder, certificate, key = sys.argv[1:4]
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(certificate, key)
server = ThreadingHTTPServer(("127.0.0.1", 8443), functools.partial(SimpleHTTPRequestHandler, directory=folder))
server.socket = context.wrap_socket(server.socket, server_side=True)
server.serve_forever()

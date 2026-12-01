#!/usr/bin/env python3
"""A container registry for installer checks that counts what it serves and can drop off the network."""
import argparse
import hashlib
import json
import re
import shutil
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

CHUNK = 1 << 16
MANIFEST = re.compile(r"^/v2/(.+)/manifests/([^/]+)$")
BLOB = re.compile(r"^/v2/(.+)/blobs/(sha256:[0-9a-f]{64})$")
UPLOADS = re.compile(r"^/v2/(.+)/blobs/uploads/$")
UPLOAD = re.compile(r"^/v2/(.+)/blobs/uploads/([0-9a-f-]+)$")
TAGS = re.compile(r"^/v2/(.+)/tags/list$")


class Store:
    def __init__(self, root: Path, counter: Path, stall_after: int | None, rate: int | None):
        self.root = root
        self.counter = counter
        self.stall_after = stall_after
        self.rate = rate
        self.served = 0
        self.lock = threading.Lock()
        (root / "blobs").mkdir(parents=True, exist_ok=True)
        (root / "uploads").mkdir(exist_ok=True)
        (root / "tags").mkdir(exist_ok=True)

    def blob(self, digest: str) -> Path:
        return self.root / "blobs" / digest.replace(":", "-")

    def tag(self, name: str, tag: str) -> Path:
        return self.root / "tags" / name.replace("/", "_") / tag

    def resolve(self, name: str, reference: str) -> str | None:
        if reference.startswith("sha256:"):
            return reference if self.blob(reference).exists() else None
        tag = self.tag(name, reference)
        return tag.read_text() if tag.exists() else None

    def stalled(self) -> bool:
        return self.stall_after is not None and self.served >= self.stall_after

    def count(self, sent: int):
        with self.lock:
            self.served += sent
            self.counter.write_text(str(self.served))


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    store: Store

    def log_message(self, format, *args):
        print("registry: " + format % args, flush=True)

    def stall_if_cut(self):
        while self.store.stalled():
            time.sleep(3600)

    def reply(self, status: int, headers: dict[str, str] | None = None, body: bytes = b""):
        self.send_response(status)
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def path_only(self) -> str:
        return self.path.split("?", 1)[0]

    def query(self) -> dict[str, str]:
        _, _, query = self.path.partition("?")
        return dict(pair.split("=", 1) for pair in query.split("&") if "=" in pair)

    def do_GET(self):
        self.stall_if_cut()
        path = self.path_only()
        if path == "/v2/":
            return self.reply(200, {"Docker-Distribution-API-Version": "registry/2.0"})
        if match := MANIFEST.match(path):
            return self.manifest(*match.groups())
        if match := BLOB.match(path):
            return self.send_blob(match.group(2))
        if match := TAGS.match(path):
            folder = self.store.tag(match.group(1), "x").parent
            tags = sorted(entry.name for entry in folder.iterdir()) if folder.exists() else []
            return self.reply(200, {"Content-Type": "application/json"}, json.dumps({"name": match.group(1), "tags": tags}).encode())
        self.reply(404)

    do_HEAD = do_GET

    def manifest(self, name: str, reference: str):
        digest = self.store.resolve(name, reference)
        if digest is None:
            return self.reply(404)
        body = self.store.blob(digest).read_bytes()
        media = json.loads(body).get("mediaType", "application/vnd.oci.image.manifest.v1+json")
        self.reply(200, {"Content-Type": media, "Docker-Content-Digest": digest}, body)

    def send_blob(self, digest: str):
        blob = self.store.blob(digest)
        if not blob.exists():
            return self.reply(404)
        size = blob.stat().st_size
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(size))
        self.send_header("Docker-Content-Digest", digest)
        self.end_headers()
        if self.command == "HEAD":
            return
        started = time.monotonic()
        sent = 0
        with blob.open("rb") as source:
            while chunk := source.read(CHUNK):
                self.stall_if_cut()
                self.wfile.write(chunk)
                sent += len(chunk)
                self.store.count(len(chunk))
                if self.store.rate:
                    ahead = sent / self.store.rate - (time.monotonic() - started)
                    if ahead > 0:
                        time.sleep(ahead)

    def do_POST(self):
        match = UPLOADS.match(self.path_only())
        if not match:
            return self.reply(404)
        upload = str(uuid.uuid4())
        (self.store.root / "uploads" / upload).write_bytes(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        self.reply(202, {"Location": f"/v2/{match.group(1)}/blobs/uploads/{upload}", "Range": "0-0", "Docker-Upload-UUID": upload})

    def receive(self, into: Path):
        with into.open("ab") as target:
            if self.headers.get("Transfer-Encoding") == "chunked":
                while (size := int(self.rfile.readline().strip(), 16)) > 0:
                    target.write(self.rfile.read(size))
                    self.rfile.readline()
                self.rfile.readline()
            else:
                remaining = int(self.headers.get("Content-Length", 0))
                while remaining:
                    chunk = self.rfile.read(min(CHUNK, remaining))
                    target.write(chunk)
                    remaining -= len(chunk)

    def do_PATCH(self):
        match = UPLOAD.match(self.path_only())
        if not match:
            return self.reply(404)
        upload = self.store.root / "uploads" / match.group(2)
        self.receive(upload)
        self.reply(202, {"Location": self.path_only(), "Range": f"0-{max(upload.stat().st_size - 1, 0)}"})

    def do_PUT(self):
        path = self.path_only()
        if match := UPLOAD.match(path):
            upload = self.store.root / "uploads" / match.group(2)
            self.receive(upload)
            digest = self.query()["digest"].replace("%3A", ":")
            if "sha256:" + hashlib.sha256(upload.read_bytes()).hexdigest() != digest:
                upload.unlink()
                return self.reply(400)
            shutil.move(upload, self.store.blob(digest))
            return self.reply(201, {"Location": f"/v2/{match.group(1)}/blobs/{digest}", "Docker-Content-Digest": digest})
        if match := MANIFEST.match(path):
            name, reference = match.groups()
            body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            digest = "sha256:" + hashlib.sha256(body).hexdigest()
            self.store.blob(digest).write_bytes(body)
            if not reference.startswith("sha256:"):
                tag = self.store.tag(name, reference)
                tag.parent.mkdir(parents=True, exist_ok=True)
                tag.write_text(digest)
            return self.reply(201, {"Location": f"/v2/{name}/manifests/{digest}", "Docker-Content-Digest": digest})
        self.reply(404)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="folder that holds the registry's blobs and tags")
    parser.add_argument("--port", type=int, default=5000)
    parser.add_argument("--counter", type=Path, help="file that keeps the number of bytes served (default ROOT/served-PORT)")
    parser.add_argument("--stall-after", type=int, help="stop answering, like a dropped network, after serving this many bytes")
    parser.add_argument("--rate", type=int, help="serve layers at most this many bytes per second")
    arguments = parser.parse_args()
    counter = arguments.counter or arguments.root / f"served-{arguments.port}"
    Handler.store = Store(arguments.root, counter, arguments.stall_after, arguments.rate)
    server = ThreadingHTTPServer(("0.0.0.0", arguments.port), Handler)
    server.daemon_threads = True
    print(f"registry: serving {arguments.root} on port {arguments.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()

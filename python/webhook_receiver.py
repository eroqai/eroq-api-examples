#!/usr/bin/env python3
"""Receive eroq webhooks and verify their signature. Standard library only.

    export EROQ_WEBHOOK_SECRET=whsec_...      # printed once by `python webhooks.py subscribe <url>`
    python webhook_receiver.py --port 8787    # put it behind a public https URL (a reverse proxy or a tunnel)

Every delivery is a POST of {"id": "evt_...", "type": "...", "created": <unix>, "data": {...}}
with the header `eroq-signature: t=<unix>,v1=<hex>`, where v1 = HMAC-SHA256(secret, "<t>.<raw body>").
Rebuild that string from the RAW body, compare in constant time, refuse timestamps older
than 5 minutes. eroq makes one attempt with a 10-second budget: answer 2xx at once and
do the work after.

A video.generation.succeeded event carries the job `id`, `model`, `content_type`,
`result_url` (signed for 7 days) and `library_id`; a .failed event carries `error.code`
(the credits are already refunded).

Docs: https://eroq.ai/docs/webhooks
"""

import argparse
import hashlib
import hmac
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOLERANCE_SECONDS = 300


def verify(raw_body: bytes, header: str, secret: str, now: float | None = None) -> bool:
    """True when `eroq-signature` matches the raw body and is less than 5 minutes old."""
    parts = dict(item.split("=", 1) for item in header.split(",") if "=" in item)
    try:
        timestamp = int(parts["t"])
        received = parts["v1"]
    except (KeyError, ValueError):
        return False
    if abs((now or time.time()) - timestamp) > TOLERANCE_SECONDS:
        return False
    expected = hmac.new(secret.encode(), f"{timestamp}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, received)


def handle(event: dict) -> None:
    """Your work goes here. It runs after the 200 is sent."""
    kind, data = event.get("type"), event.get("data", {})
    if kind in ("video.generation.succeeded", "image.generation.succeeded", "music.generation.succeeded"):
        if data.get("result_url"):
            print(f"[{kind}] {data.get('id')} on {data.get('model')}: {data['result_url']}")
        else:
            print(f"[{kind}] {data.get('id')} on {data.get('model')}: private render, nothing stored")
    elif kind and kind.endswith(".failed"):
        print(f"[{kind}] {data.get('id')}: {data.get('error', {}).get('code')} (credits refunded)")
    else:
        print(f"[{kind}] {json.dumps(data)[:300]}")


class Receiver(BaseHTTPRequestHandler):
    secret = ""

    def do_POST(self) -> None:  # noqa: N802 (http.server naming)
        raw = self.rfile.read(int(self.headers.get("Content-Length", "0")))
        if not verify(raw, self.headers.get("eroq-signature", ""), self.secret):
            self.send_response(401)
            self.end_headers()
            return
        self.send_response(200)
        self.end_headers()
        event = json.loads(raw)
        threading.Thread(target=handle, args=(event,), daemon=True).start()

    def log_message(self, *args) -> None:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Receive and verify eroq webhooks.")
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    Receiver.secret = os.environ.get("EROQ_WEBHOOK_SECRET", "")
    if not Receiver.secret:
        sys.exit("Set EROQ_WEBHOOK_SECRET (the whsec_... secret printed when you subscribed).")
    print(f"listening on http://0.0.0.0:{args.port} - expose it over https and subscribe that URL")
    ThreadingHTTPServer(("0.0.0.0", args.port), Receiver).serve_forever()


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Manage eroq webhook endpoints: subscribe, list, delete. Free.

    export EROQ_API_KEY=eroq_sk_...
    python webhooks.py subscribe https://your-server.example.com/eroq-webhook
    python webhooks.py list
    python webhooks.py delete <webhook id>

`subscribe` prints the signing secret ONCE: keep it (webhook_receiver.py reads
it from EROQ_WEBHOOK_SECRET). Endpoints must be https and public. Managing them
takes the webhooks:manage role (owners and admins by default).

Events: image.generation.succeeded / .failed, video.generation.succeeded / .failed,
music.generation.succeeded / .failed, flow.run.succeeded / .failed / .waiting.

Docs: https://eroq.ai/docs/webhooks
"""

import argparse
import os
import sys

import requests

API = os.environ.get("EROQ_API_URL", "https://eroq.ai").rstrip("/") + "/v1"
DEFAULT_EVENTS = ["video.generation.succeeded", "video.generation.failed"]


def call(method: str, path: str, **kwargs) -> dict:
    key = os.environ.get("EROQ_API_KEY")
    if not key:
        sys.exit("Set EROQ_API_KEY first (create a key at https://eroq.ai/dashboard/keys).")
    res = requests.request(method, API + path, headers={"Authorization": f"Bearer {key}"}, timeout=30, **kwargs)
    body = res.json()
    if res.status_code >= 400:
        error = body.get("error", {})
        sys.exit(f"HTTP {res.status_code} {error.get('code')}: {error.get('message')}")
    return body


def main() -> None:
    parser = argparse.ArgumentParser(description="Manage eroq webhook endpoints.")
    commands = parser.add_subparsers(dest="command", required=True)
    subscribe = commands.add_parser("subscribe", help="subscribe an https endpoint")
    subscribe.add_argument("url")
    subscribe.add_argument("--events", nargs="+", default=DEFAULT_EVENTS)
    commands.add_parser("list", help="the workspace's endpoints (never their secrets)")
    delete = commands.add_parser("delete", help="unsubscribe an endpoint")
    delete.add_argument("id")
    args = parser.parse_args()

    if args.command == "subscribe":
        hook = call("POST", "/webhooks", json={"url": args.url, "events": args.events})
        print(f"subscribed {hook['id']} -> {hook['url']}")
        print(f"events: {', '.join(hook['events'])}")
        print(f"signing secret (shown once, store it): {hook['secret']}")
        print(f"\nthen: EROQ_WEBHOOK_SECRET={hook['secret']} python webhook_receiver.py")
    elif args.command == "list":
        hooks = call("GET", "/webhooks").get("webhooks", [])
        if not hooks:
            print("no webhook endpoints yet")
        for hook in hooks:
            print(f"{hook['id']}  {hook['url']}  {', '.join(hook['events'])}  "
                  f"enabled={hook['enabled']} last_status={hook.get('lastStatus')}")
    else:
        result = call("DELETE", f"/webhooks/{args.id}")
        print("deleted" if result.get("deleted", True) else "already gone")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Roleplay chat with streaming on eroq's OpenAI-compatible endpoint.

    export EROQ_API_KEY=eroq_sk_...
    python chat_stream.py "The reactor is making that noise again."
    python chat_stream.py --model eroq-rp-plus --interactive

POST /v1/chat/completions takes the OpenAI shape (model + messages) and, with
"stream": true, answers server-sent events: `data: {chunk}` lines, a final
`chat.completion.usage` event with the meter, then `data: [DONE]`. If the engine
fails before any text streamed, an `error` event arrives and the call is refunded.
Credits are flat per reply, never per token.

Models: eroq-rp-plus (the flagship roleplay model) and eroq-rp-mini (fast, cheap,
in character). The API is stateless: send the history you want the model to see.
`context` carries the persona and the scene outside the transcript.

Docs: https://eroq.ai/docs/chat  ·  https://eroq.ai/docs/streaming
"""

import argparse
import json
import os
import sys

import requests

API = os.environ.get("EROQ_API_URL", "https://eroq.ai").rstrip("/") + "/v1"
PERSONA = "Mira: sardonic starship mechanic, dry humor, hates small talk. Scene: engine bay, mid-shift."


def stream_reply(session: requests.Session, body: dict) -> str:
    """Send one turn with stream: true, print the reply as it arrives, return it."""
    reply = []
    usage_shown = False
    with session.post(API + "/chat/completions", json={**body, "stream": True}, stream=True, timeout=(10, 300)) as res:
        if res.status_code >= 400:
            error = res.json().get("error", {})
            sys.exit(f"HTTP {res.status_code} {error.get('code')}: {error.get('message')}")
        res.encoding = "utf-8"
        for line in res.iter_lines(decode_unicode=True):
            if not line or not line.startswith("data:"):
                continue
            data = line[5:].strip()
            if data == "[DONE]":
                break
            event = json.loads(data)
            if "error" in event:
                print(f"\n[{event['error'].get('code')}] {event['error'].get('message')}", file=sys.stderr)
                break
            if event.get("object") == "chat.completion.usage":
                usage = event["usage"]
                print(flush=True)
                print(f"[{usage['credits_spent']} credits, {usage['credits_remaining']} left]", file=sys.stderr)
                usage_shown = True
                continue
            delta = event["choices"][0].get("delta", {})
            text = delta.get("content") or ""
            reply.append(text)
            print(text, end="", flush=True)
    if not usage_shown:
        print()
    return "".join(reply)


def main() -> None:
    parser = argparse.ArgumentParser(description="Streaming roleplay chat with eroq.")
    parser.add_argument("message", nargs="?", default="The reactor is making that noise again.")
    parser.add_argument("--model", default="eroq-rp-mini", choices=["eroq-rp-mini", "eroq-rp-plus"])
    parser.add_argument("--context", default=PERSONA, help="persona and scene, kept out of the transcript")
    parser.add_argument("--interactive", "-i", action="store_true", help="keep talking (empty line to quit)")
    parser.add_argument("--private", action="store_true", help="private mode: the conversation is not written anywhere on eroq's side")
    args = parser.parse_args()

    key = os.environ.get("EROQ_API_KEY")
    if not key:
        sys.exit("Set EROQ_API_KEY first (create a key at https://eroq.ai/dashboard/keys).")
    session = requests.Session()
    session.headers["Authorization"] = f"Bearer {key}"

    messages = [{"role": "user", "content": args.message}]
    while True:
        body = {"model": args.model, "context": args.context, "messages": messages}
        if args.private:
            body["private"] = True
        reply = stream_reply(session, body)
        if not args.interactive:
            break
        messages.append({"role": "assistant", "content": reply})
        try:
            turn = input("you> ").strip()
        except EOFError:
            break
        if not turn:
            break
        messages.append({"role": "user", "content": turn})


if __name__ == "__main__":
    main()

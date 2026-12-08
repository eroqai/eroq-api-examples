#!/usr/bin/env python3
"""Generate an image with the eroq API, poll the job, save the file.

    export EROQ_API_KEY=eroq_sk_...
    python images.py "portrait of a starship mechanic, warm hangar light, 35mm"
    python images.py "a lighthouse in a storm, oil painting" --model eroq-one --aspect 16:9 --batch 2
    python images.py "a quiet street at dawn" --private

Image generation is asynchronous: POST /v1/images/generations answers 202 with
one job per take, then GET /v1/images/generations/{id} (free) walks
processing -> succeeded | failed. A failed take refunds itself.

Docs: https://eroq.ai/docs/images  ·  https://eroq.ai/docs/image-status
"""

import argparse
import base64
import os
import sys
import time

import requests

API = os.environ.get("EROQ_API_URL", "https://eroq.ai").rstrip("/") + "/v1"
EXTENSIONS = {"image/webp": ".webp", "image/png": ".png", "image/jpeg": ".jpg"}


def client() -> requests.Session:
    key = os.environ.get("EROQ_API_KEY")
    if not key:
        sys.exit("Set EROQ_API_KEY first (create a key at https://eroq.ai/dashboard/keys).")
    session = requests.Session()
    session.headers["Authorization"] = f"Bearer {key}"
    return session


def call(session: requests.Session, method: str, path: str, **kwargs) -> dict:
    """One API call. Waits out a 429 (Retry-After) and stops on an error answer."""
    while True:
        res = session.request(method, API + path, timeout=60, **kwargs)
        if res.status_code == 429:
            wait = float(res.headers.get("Retry-After", "5"))
            print(f"rate limited, retrying in {wait:g}s", file=sys.stderr)
            time.sleep(wait)
            continue
        body = res.json()
        if res.status_code >= 400:
            error = body.get("error", {})
            sys.exit(f"HTTP {res.status_code} {error.get('code')}: {error.get('message')}")
        return body


def wait_for(session: requests.Session, job_id: str, every: float = 3, timeout: float = 600) -> list:
    """Poll one job until it lands. Returns its `data` items."""
    deadline = time.monotonic() + timeout
    last_phase = None
    while time.monotonic() < deadline:
        job = call(session, "GET", f"/images/generations/{job_id}")
        if job["status"] == "succeeded":
            print(f"{job_id}: done in {job.get('generation_ms', 0) / 1000:.1f}s")
            return job.get("data", [])
        if job["status"] == "failed":
            error = job.get("error", {})
            print(f"{job_id}: failed ({error.get('code')}): {error.get('message')} - credits refunded", file=sys.stderr)
            return []
        if job.get("phase") != last_phase:
            last_phase = job.get("phase")
            print(f"{job_id}: {last_phase or job['status']}")
        time.sleep(every)
    print(f"{job_id}: still processing after {timeout:.0f}s - poll it again later (job ids live 24 hours)", file=sys.stderr)
    return []


def save(item: dict, stem: str) -> str:
    """Write one `data` item to disk: a signed URL (download it) or inline base64 (private renders)."""
    path = stem + EXTENSIONS.get(item.get("content_type", ""), ".webp")
    if "b64_json" in item:
        with open(path, "wb") as out:
            out.write(base64.b64decode(item["b64_json"]))
    else:
        # Signed URLs expire after 30 minutes: download now, or poll the job again for a fresh one
        with requests.get(item["url"], stream=True, timeout=120) as res:
            res.raise_for_status()
            with open(path, "wb") as out:
                for chunk in res.iter_content(chunk_size=1 << 16):
                    out.write(chunk)
    return path


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate an image with eroq.")
    parser.add_argument("prompt")
    parser.add_argument("--model", default="eroq-uncensored", help="an image id from GET /v1/models")
    parser.add_argument("--aspect", default="1:1", choices=["1:1", "3:4", "4:3", "9:16", "16:9"])
    parser.add_argument("--batch", type=int, default=1, choices=[1, 2, 3, 4], help="takes per call")
    parser.add_argument("--private", action="store_true", help="private mode: the render is returned once and never stored")
    parser.add_argument("--out", default="image", help="output file name, without extension")
    args = parser.parse_args()

    session = client()
    body = {"model": args.model, "prompt": args.prompt, "aspect": args.aspect, "batch": args.batch}
    if args.private:
        body["private"] = True

    started = call(session, "POST", "/images/generations", json=body)
    usage = started.get("usage", {})
    print(f"{started['model']}: {usage.get('credits_spent')} credits spent, {usage.get('credits_remaining')} left")

    if started.get("data"):
        # A private render on a hosted engine comes back inline, in this very answer
        items = started["data"]
    else:
        items = []
        for job in started.get("jobs", []):
            items += wait_for(session, job["id"])

    for index, item in enumerate(items):
        stem = args.out if len(items) == 1 else f"{args.out}-{index + 1}"
        print("saved", save(item, stem))
    if not items:
        sys.exit(1)


if __name__ == "__main__":
    main()

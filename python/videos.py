#!/usr/bin/env python3
"""Generate a video clip with the eroq API, poll the job, save the MP4.

    export EROQ_API_KEY=eroq_sk_...
    python videos.py "slow dolly-in on a neon-lit alley in the rain"
    python videos.py "a red kite over the dunes at sunset" --model seedance-2-0-mini --seconds 5 --resolution 480p
    python videos.py "waves on black sand, drone shot" --private

Video is asynchronous: POST /v1/videos/generations answers 202 with a job id,
then GET /v1/videos/generations/{id} (free) walks processing -> succeeded | failed.
Renders take one to five minutes (longer for long takes). A render that fails,
or never completes, refunds itself: you only pay for a delivered clip.

Prefer to be told? Subscribe a webhook to video.generation.succeeded / .failed
(see webhooks.py and webhook_receiver.py). eroq finishes a job when it is read,
so keep this poll (or a slower one) running: the event fires as the job lands.

Docs: https://eroq.ai/docs/video  ·  https://eroq.ai/docs/video-status  ·  https://eroq.ai/docs/webhooks
"""

import argparse
import os
import sys
import time

import requests

API = os.environ.get("EROQ_API_URL", "https://eroq.ai").rstrip("/") + "/v1"
EXTENSIONS = {"video/mp4": ".mp4", "video/webm": ".webm"}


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
            wait = float(res.headers.get("Retry-After", "10"))
            print(f"rate limited, retrying in {wait:g}s", file=sys.stderr)
            time.sleep(wait)
            continue
        body = res.json()
        if res.status_code >= 400:
            error = body.get("error", {})
            sys.exit(f"HTTP {res.status_code} {error.get('code')}: {error.get('message')}")
        return body


def wait_for(session: requests.Session, job_id: str, every: float = 5, timeout: float = 1800) -> dict:
    """Poll the job until it lands; returns the final job."""
    deadline = time.monotonic() + timeout
    last_phase = None
    while time.monotonic() < deadline:
        job = call(session, "GET", f"/videos/generations/{job_id}")
        if job["status"] in ("succeeded", "failed"):
            return job
        if job.get("phase") != last_phase:
            last_phase = job.get("phase")
            print(f"{job_id}: {last_phase or job['status']}")
        time.sleep(every)
    sys.exit(f"{job_id}: still processing after {timeout:.0f}s - poll it again later (job ids live 24 hours)")


def download(url: str, path: str) -> None:
    with requests.get(url, stream=True, timeout=300) as res:
        res.raise_for_status()
        with open(path, "wb") as out:
            for chunk in res.iter_content(chunk_size=1 << 20):
                out.write(chunk)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a video clip with eroq.")
    parser.add_argument("prompt")
    parser.add_argument("--model", default="eroq-motion-one", help="a video id from GET /v1/models")
    parser.add_argument("--seconds", type=int, default=5, help="clip length; your plan caps it and the engine snaps it")
    parser.add_argument("--resolution", default="480p", help="480p, 720p, 768p, 1080p, 2K or 4K, as the engine serves")
    parser.add_argument("--aspect", default="9:16", choices=["16:9", "9:16", "1:1", "21:9", "4:3", "3:4"])
    parser.add_argument("--image", help="URL of a first frame (image-to-video, on engines that take one)")
    parser.add_argument("--private", action="store_true", help="private mode: never saved to your library; the file is deleted 30 minutes after upload")
    parser.add_argument("--out", default="clip", help="output file name, without extension")
    args = parser.parse_args()

    session = client()
    body = {
        "model": args.model,
        "prompt": args.prompt,
        "seconds": args.seconds,
        "resolution": args.resolution,
        "aspect": args.aspect,
    }
    if args.image:
        body["references"] = [args.image]
    if args.private:
        body["private"] = True

    started = call(session, "POST", "/videos/generations", json=body)
    usage = started.get("usage", {})
    print(f"{started['model']}, {started.get('duration')}: {usage.get('credits_spent')} credits spent, "
          f"{usage.get('credits_remaining')} left - job {started['id']}")

    job = wait_for(session, started["id"])
    if job["status"] == "failed":
        error = job.get("error", {})
        sys.exit(f"failed ({error.get('code')}): {error.get('message')} - credits refunded")

    if not job.get("data"):
        sys.exit("succeeded, but the file is no longer served (a private clip is deleted 30 minutes after upload)")
    item = job["data"][0]
    path = args.out + EXTENSIONS.get(item.get("content_type", ""), ".mp4")
    download(item["url"], path)
    print(f"saved {path} (rendered in {job.get('generation_ms', 0) / 1000:.0f}s)")
    if item.get("library_id"):
        print(f"in your library as {item['library_id']}")


if __name__ == "__main__":
    main()

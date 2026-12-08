#!/usr/bin/env bash
# Generate a video clip, poll the job until it lands, download the MP4. Needs curl and jq.
#   export EROQ_API_KEY=eroq_sk_...
#   ./videos.sh "slow dolly-in on a neon-lit alley in the rain" [model] [seconds] [resolution]
#
# POST /v1/videos/generations answers 202 with a job id; GET /v1/videos/generations/{id}
# is free and walks processing -> succeeded | failed. A render that fails refunds itself.
# Docs: https://eroq.ai/docs/video
set -euo pipefail
: "${EROQ_API_KEY:?Set EROQ_API_KEY (create a key at https://eroq.ai/dashboard/keys)}"
API="${EROQ_API_URL:-https://eroq.ai}/v1"
PROMPT="${1:-slow dolly-in on a neon-lit alley in the rain}"
MODEL="${2:-eroq-motion-one}"
CLIP_SECONDS="${3:-5}"
RESOLUTION="${4:-480p}"
AUTH="Authorization: Bearer $EROQ_API_KEY"

body=$(jq -n --arg model "$MODEL" --arg prompt "$PROMPT" --argjson seconds "$CLIP_SECONDS" \
  --arg resolution "$RESOLUTION" '{model: $model, prompt: $prompt, seconds: $seconds, resolution: $resolution, aspect: "9:16"}')
started=$(curl -sS "$API/videos/generations" -H "$AUTH" -H "Content-Type: application/json" -d "$body")
if jq -e '.error' <<<"$started" >/dev/null; then jq '.error' <<<"$started"; exit 1; fi
jq -r '"\(.model), \(.duration): \(.usage.credits_spent) credits spent, \(.usage.credits_remaining) left"' <<<"$started"
job=$(jq -r '.id' <<<"$started")

while :; do
  sleep 5
  state=$(curl -sS "$API/videos/generations/$job" -H "$AUTH")
  status=$(jq -r '.status' <<<"$state")
  case "$status" in
    succeeded)
      curl -sS -o clip.mp4 "$(jq -r '.data[0].url' <<<"$state")"
      echo "saved clip.mp4"
      break ;;
    failed)
      jq '.error' <<<"$state"; exit 1 ;;
    *)
      echo "$job: $(jq -r '.phase // .status' <<<"$state")" ;;
  esac
done

#!/usr/bin/env bash
# Generate an image, poll the job until it lands, download the file. Needs curl and jq.
#   export EROQ_API_KEY=eroq_sk_...
#   ./images.sh "portrait of a starship mechanic, warm hangar light, 35mm" [model] [aspect]
#
# POST /v1/images/generations answers 202 with one job per take; GET /v1/images/generations/{id}
# is free and walks processing -> succeeded | failed (a failed take refunds itself).
# Docs: https://eroq.ai/docs/images
set -euo pipefail
: "${EROQ_API_KEY:?Set EROQ_API_KEY (create a key at https://eroq.ai/dashboard/keys)}"
API="${EROQ_API_URL:-https://eroq.ai}/v1"
PROMPT="${1:-portrait of a starship mechanic, warm hangar light, 35mm}"
MODEL="${2:-eroq-uncensored}"
ASPECT="${3:-1:1}"
AUTH="Authorization: Bearer $EROQ_API_KEY"

body=$(jq -n --arg model "$MODEL" --arg prompt "$PROMPT" --arg aspect "$ASPECT" \
  '{model: $model, prompt: $prompt, aspect: $aspect}')
started=$(curl -sS "$API/images/generations" -H "$AUTH" -H "Content-Type: application/json" -d "$body")
if jq -e '.error' <<<"$started" >/dev/null; then jq '.error' <<<"$started"; exit 1; fi
jq -r '"\(.model): \(.usage.credits_spent) credits spent, \(.usage.credits_remaining) left"' <<<"$started"
job=$(jq -r '.jobs[0].id' <<<"$started")

while :; do
  sleep 3
  state=$(curl -sS "$API/images/generations/$job" -H "$AUTH")
  status=$(jq -r '.status' <<<"$state")
  case "$status" in
    succeeded)
      url=$(jq -r '.data[0].url' <<<"$state")
      curl -sS -o image.webp "$url"   # signed URL, valid 30 minutes
      echo "saved image.webp"
      break ;;
    failed)
      jq '.error' <<<"$state"; exit 1 ;;
    *)
      echo "$job: $(jq -r '.phase // .status' <<<"$state")" ;;
  esac
done

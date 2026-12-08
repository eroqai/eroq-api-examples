#!/usr/bin/env bash
# Streaming roleplay chat on the OpenAI-compatible endpoint. Needs curl and jq.
#   export EROQ_API_KEY=eroq_sk_...
#   ./chat-stream.sh "The reactor is making that noise again." [eroq-rp-mini|eroq-rp-plus]
#
# "stream": true answers server-sent events: `data: {chunk}` lines, a final
# chat.completion.usage event with the meter, then `data: [DONE]`.
# Docs: https://eroq.ai/docs/chat · https://eroq.ai/docs/streaming
set -euo pipefail
: "${EROQ_API_KEY:?Set EROQ_API_KEY (create a key at https://eroq.ai/dashboard/keys)}"
API="${EROQ_API_URL:-https://eroq.ai}/v1"
MESSAGE="${1:-The reactor is making that noise again.}"
MODEL="${2:-eroq-rp-mini}"

body=$(jq -n --arg model "$MODEL" --arg message "$MESSAGE" '{
  model: $model,
  stream: true,
  context: "Mira: sardonic starship mechanic, dry humor, hates small talk. Scene: engine bay, mid-shift.",
  messages: [{role: "user", content: $message}]
}')

# --fail-with-body: an HTTP error (401, 402, 429…) still prints its JSON, and the script exits non-zero
curl -sS -N --fail-with-body "$API/chat/completions" \
  -H "Authorization: Bearer $EROQ_API_KEY" \
  -H "Content-Type: application/json" \
  -d "$body" |
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  case "$line" in
    "data: [DONE]") break ;;
    data:*)
      event="${line#data: }"
      if jq -e '.error' <<<"$event" >/dev/null; then
        echo; jq -c '.error' <<<"$event" >&2
      elif jq -e '.object == "chat.completion.usage"' <<<"$event" >/dev/null; then
        echo; jq -r '"[\(.usage.credits_spent) credits, \(.usage.credits_remaining) left]"' <<<"$event" >&2
      else
        printf '%s' "$(jq -j '.choices[0].delta.content // ""' <<<"$event")"
      fi ;;
    "{"*) jq -c '.error' <<<"$line" >&2 ;;   # an HTTP error answers plain JSON
  esac
done

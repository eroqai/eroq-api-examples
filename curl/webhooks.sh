#!/usr/bin/env bash
# Manage webhook endpoints (free). Needs curl and jq.
#   export EROQ_API_KEY=eroq_sk_...
#   ./webhooks.sh subscribe https://your-server.example.com/eroq-webhook
#   ./webhooks.sh list
#   ./webhooks.sh delete <webhook id>
#
# `subscribe` answers the signing secret ONCE (whsec_...): store it, your receiver needs it.
# Every delivery carries `eroq-signature: t=<unix>,v1=<hex>`, v1 = HMAC-SHA256(secret, "<t>.<raw body>").
# Receivers that verify it: ../python/webhook_receiver.py, ../node/webhook-receiver.mjs
# Docs: https://eroq.ai/docs/webhooks
set -euo pipefail
: "${EROQ_API_KEY:?Set EROQ_API_KEY (create a key at https://eroq.ai/dashboard/keys)}"
API="${EROQ_API_URL:-https://eroq.ai}/v1"
AUTH="Authorization: Bearer $EROQ_API_KEY"

case "${1:-}" in
  subscribe)
    body=$(jq -n --arg url "${2:?an https URL}" \
      '{url: $url, events: ["video.generation.succeeded", "video.generation.failed"]}')
    curl -sS "$API/webhooks" -H "$AUTH" -H "Content-Type: application/json" -d "$body" | jq . ;;
  list)
    curl -sS "$API/webhooks" -H "$AUTH" | jq . ;;
  delete)
    curl -sS -X DELETE "$API/webhooks/${2:?a webhook id}" -H "$AUTH" | jq . ;;
  *)
    echo "usage: $0 subscribe <https url> | list | delete <id>" >&2; exit 1 ;;
esac

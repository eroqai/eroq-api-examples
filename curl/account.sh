#!/usr/bin/env bash
# Check your key and balance (free). Also: the public model list, no key needed.
#   export EROQ_API_KEY=eroq_sk_...   (https://eroq.ai/dashboard/keys)
#   ./account.sh
set -euo pipefail
: "${EROQ_API_KEY:?Set EROQ_API_KEY (create a key at https://eroq.ai/dashboard/keys)}"
API="${EROQ_API_URL:-https://eroq.ai}/v1"

# Balance, 30-day usage and the workspace of this key
curl -sS "$API/account" -H "Authorization: Bearer $EROQ_API_KEY"
echo

# Every model with its kind and price line (public)
curl -sS "$API/models" | jq -r '.data[] | "\(.id)\t\(.kind)"'

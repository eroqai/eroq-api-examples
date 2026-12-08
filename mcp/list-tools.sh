#!/usr/bin/env bash
# Ask the remote MCP server which tools your key gets (free: it lists, it runs nothing).
#   export EROQ_API_KEY=eroq_sk_...
#   ./list-tools.sh
# The server speaks MCP over Streamable HTTP at https://eroq.ai/mcp, statelessly, with your key as a Bearer header.
set -euo pipefail
: "${EROQ_API_KEY:?Set EROQ_API_KEY (create a key at https://eroq.ai/dashboard/keys)}"
MCP_URL="${EROQ_API_URL:-https://eroq.ai}/mcp"

curl -sS "$MCP_URL" \
  -H "Authorization: Bearer $EROQ_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}' |
  jq -r '.result.tools[] | "\(.name)\t\(.description | split(". ")[0])"'

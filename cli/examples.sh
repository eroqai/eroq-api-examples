#!/usr/bin/env bash
# The eroq CLI (@eroq/cli, Node 18 or later, zero dependencies) reads EROQ_API_KEY from the environment.
#   export EROQ_API_KEY=eroq_sk_...
#   ./examples.sh            # free commands only
#   ./examples.sh --render   # also renders an image, a clip, a voice line and a song (spends credits)
set -euo pipefail
: "${EROQ_API_KEY:?Set EROQ_API_KEY (create a key at https://eroq.ai/dashboard/keys)}"
eroq() { npx -y @eroq/cli "$@"; }

# Free
eroq account                       # balance, plan, workspace
eroq models                        # models and credit prices
eroq voices                        # speech voices: the catalog and your clones
eroq install cursor                # prints the MCP connect snippet (claude-code | cursor | codex | chatgpt | claude)

if [[ "${1:-}" == "--render" ]]; then
  # Each of these spends credits; a failed render refunds itself
  eroq image "portrait of a starship mechanic, warm hangar light, 35mm" --aspect 3:4 -o mechanic.webp
  eroq video "slow dolly-in on a neon-lit alley in the rain" -s 5 --aspect 9:16 -o alley.mp4
  eroq speech "That noise is the reactor missing its coolant flush." -o line.mp3
  eroq music "a melancholy synth-pop song about leaving a small town" -s 60 -o song.mp3
fi

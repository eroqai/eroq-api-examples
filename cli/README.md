# The eroq CLI

[`@eroq/cli`](https://www.npmjs.com/package/@eroq/cli) drives the same API from a terminal: images, clips, speech, songs, and a local MCP server for coding agents. Node 18 or later, no dependencies.

```bash
npm install -g @eroq/cli          # or run any command with: npx -y @eroq/cli …
export EROQ_API_KEY=eroq_sk_...   # or: eroq login (stores it in ~/.config/eroq/config.json, chmod 600)
```

`EROQ_API_KEY` wins over a stored key. `EROQ_API_URL` changes the API base (default `https://eroq.ai`).

## Free commands

```bash
eroq account          # balance, plan, workspace
eroq models           # models and their credit prices
eroq voices           # speech voices: the catalog and your clones
eroq enhance "a cat on a roof"     # an engine-grade prompt: no credits (rewriting a draft needs a paid plan)
eroq install cursor   # the MCP connect snippet: claude-code | cursor | codex | chatgpt | claude
```

## Renders (spend credits; a failed render refunds itself)

```bash
eroq image "portrait of a starship mechanic, warm hangar light, 35mm" --aspect 3:4 -o mechanic.webp
eroq image "a lighthouse in a storm" -m eroq-one --ref https://example.com/reference.jpg
eroq video "slow dolly-in on a neon-lit alley in the rain" -s 5 --aspect 9:16 -o alley.mp4
eroq speech "That noise is the reactor missing its coolant flush." -o line.mp3
eroq music "a melancholy synth-pop song about leaving a small town" -s 60 -o song.mp3
```

| Command | Flags |
| --- | --- |
| `eroq image "prompt"` | `-m model` · `--aspect 16:9` · `--negative "…"` · `--ref url` · `-o file` |
| `eroq video "prompt"` | `-m model` · `-s seconds` · `--aspect 16:9` · `--shot id` · `--ref url` · `-o file` |
| `eroq speech "text"` | `-v voice` · `-m model` · `--speed 1` · `--expressiveness 0.5` · `-o file` |
| `eroq music "idea"` | `--style "…"` · `--lyrics "…"` · `--title "…"` · `--instrumental` · `-s 30–240` · `-n takes` · `-o file` |

[`examples.sh`](examples.sh) runs the free commands, and the renders with `--render`.

## As an MCP server

`eroq mcp` runs a stdio MCP server with the same tools as the remote one at `https://eroq.ai/mcp`, saving media as files in the working directory. See [`../mcp`](../mcp) for Claude Desktop, Cursor and Claude Code.

```bash
claude mcp add eroq --env EROQ_API_KEY=$EROQ_API_KEY -- npx -y @eroq/cli mcp
```

Docs: [eroq.ai/docs/mcp](https://eroq.ai/docs/mcp)

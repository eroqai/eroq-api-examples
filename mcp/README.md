# eroq as an MCP server (Claude Desktop, Cursor, Claude Code)

eroq is a remote MCP server at **`https://eroq.ai/mcp`** (Streamable HTTP, stateless). Connect it and the assistant can make images, clips, speech and songs from the chat, on your eroq credits.

Two ways to authenticate:

- **OAuth, no key**: apps that support it (Claude, Cursor, Claude Code, ChatGPT, VS Code) open an eroq consent page; you sign in and click Allow. The app gets its own revocable key, listed as `<App> (connected)` under your API keys.
- **An API key**: send `Authorization: Bearer eroq_sk_…` to `https://eroq.ai/mcp`, or run the local server from the CLI (`npx -y @eroq/cli mcp`, key in `EROQ_API_KEY`), which also saves media as files in the working directory.

Check what your key gets, for free:

```bash
export EROQ_API_KEY=eroq_sk_...
./list-tools.sh
```

## Claude Desktop

**Option A, remote, no key.** In Claude, add a custom connector with the URL `https://eroq.ai/mcp` (Settings → Connectors → Add custom connector), or open [this link](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=eroq&connectorUrl=https%3A%2F%2Feroq.ai%2Fmcp), which fills it in. Click Add, then Connect, sign in to eroq and Allow. In a chat, switch eroq on from the tools menu.

**Option B, local, with a key.** Needs Node 18 or later. Put [`claude_desktop_config.json`](claude_desktop_config.json) in Claude Desktop's config file, with your key:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "eroq": {
      "command": "npx",
      "args": ["-y", "@eroq/cli", "mcp"],
      "env": { "EROQ_API_KEY": "eroq_sk_YOUR_KEY" }
    }
  }
}
```

Restart Claude Desktop. The file holds your key: keep it out of any repository.

## Cursor

**OAuth, no key**: [`cursor-mcp.json`](cursor-mcp.json) in `~/.cursor/mcp.json` (every project) or `.cursor/mcp.json` (one project):

```json
{ "mcpServers": { "eroq": { "url": "https://eroq.ai/mcp" } } }
```

Then Cursor Settings → MCP: eroq shows "Needs login"; click it, sign in to eroq and Allow. One-click install: [eroq.ai/mcp](https://eroq.ai/mcp).

**With a key**: [`cursor-mcp-with-key.json`](cursor-mcp-with-key.json) runs the local server from the CLI, key in `env`.

## Claude Code

```bash
# Remote, OAuth: then /mcp → eroq → Authenticate
claude mcp add --transport http eroq https://eroq.ai/mcp

# Remote, with your key
claude mcp add --transport http eroq https://eroq.ai/mcp --header "Authorization: Bearer $EROQ_API_KEY"

# Local through the CLI (media saved as files in your project)
claude mcp add eroq --env EROQ_API_KEY=$EROQ_API_KEY -- npx -y @eroq/cli mcp
```

## Tools

| Tool | What it does |
| --- | --- |
| `generate_image` | Text or reference to image; waits for the render and returns the picture with a link. A slow start hands back a job id for `get_image_status`. |
| `generate_video` | Starts a clip; poll `get_video_status` with the job id. |
| `generate_speech` | Text-to-speech MP3: catalog voices, your clones, or a character's voice. |
| `generate_music` | A song with vocals from one sentence, or your style and lyrics; poll `get_music_status`. |
| `enhance_prompt` | Rewrites a draft into an engine-grade prompt. |
| `list_models`, `list_voices`, `list_characters`, `get_account` | Free discovery. |
| `list_flows`, `run_flow`, `get_flow_run` | Your Flows (automations built in the studio). |
| `make_edit` | Cuts your clips on a song's beats and answers a studio link to the edit. |

Generations cost the same credits as the API calls they wrap; failed renders refund themselves. The live list is whatever `list-tools.sh` prints.

Docs: [eroq.ai/docs/mcp](https://eroq.ai/docs/mcp) · one-click buttons for each app: [eroq.ai/mcp](https://eroq.ai/mcp)
